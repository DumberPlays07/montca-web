/**
 * Caso de uso «unirse a un equipo juvenil/sénior» (T101, US8, `POST /api/jugadores/adulto`, contracts/api-publica.md,
 * FR-028, FR-032 a FR-034).
 *
 * SOLO DE SERVIDOR. Hace, por este orden:
 *   1. Rechaza un `codigo`: el equipo se resuelve **solo por el token de invitación** (FR-028), que la interfaz ya
 *      tiene (`/api/acceso` canjea el código por él). Una petición con `codigo` es `400 datos_no_validos`, venga o
 *      no con token, sin llamar a la base. Un token sin la forma de un token es `enlace_no_valido`.
 *   2. Valida **todo** en el servidor (FR-030), aunque el formulario ya lo haya hecho: una petición manipulada se
 *      rechaza igual. Un fallo de campo vuelve como `400 datos_no_validos` con un código por campo; una casilla
 *      obligatoria sin marcar, como `400 casilla_obligatoria`.
 *   3. Comprueba la categoría con el año de nacimiento (`comprobaciones.ts`): este endpoint es solo juvenil/sénior,
 *      así que un menor (2011 a 2014) o un nacido en 2015 o después se rechaza aquí, sin llegar a la base.
 *   4. Resuelve el texto de cada casilla desde el JSON legal, en el idioma **de la petición** (nunca el del
 *      navegador, nunca uno enviado por el cliente), y calcula su SHA-256: lo que se guarda es lo que se mostró.
 *      Las opcionales sin marcar se guardan como no aceptadas.
 *   5. Llama a `inscribir_jugador_adulto`, que bloquea el equipo y repite lo que protege un máximo (abiertas, cupo,
 *      categoría, jugador único).
 *   6. Despacha el C4 que la RPC dejó en cola. Si un correo con plantilla no sale, el jugador sigue inscrito y la
 *      respuesta lleva `avisoCorreo: true` (FR-024). Sin plantilla (C4 llega con US13) la fila queda `pendiente` y
 *      no se avisa: no es un fallo del proveedor.
 *
 * Este endpoint no usa la IP: no tiene límite por IP (api-publica.md), así que `ipHash` no llega aquí. La respuesta
 * es una lista blanca (`jugador.estado`, `equipo.nombre`, `reutilizado`): nunca lleva datos del jugador, tokens ni el
 * código del equipo, y nunca texto para la persona, solo códigos (api-publica.md, «Reglas comunes»).
 *
 * La lectura de campos repite la de `crear-equipo.ts` (segunda copia). Cuando llegue `inscribir-menor` (la tercera),
 * se extraerá a un módulo común.
 */
import { createHash } from 'node:crypto';
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { categoriaPorFecha, type LimitesCategoria } from '../categoria.ts';
import { crearProveedorCorreo, type CorreoSaliente, type ProveedorCorreo } from '../correo/proveedor.ts';
import { despachar } from '../correo/despachar.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { identidadNormalizada, limpiarNombre, normalizarCorreo } from '../normalizar.ts';
import { repositorioSupabase, type Repositorio, type ResultadoRpc } from '../repositorio.ts';
import { renderizarCasilla, type Casilla, type TextosLegales } from '../textos-legales.ts';
import { esCorreoValido, esFechaFutura, esTelefonoValido, parsearFecha } from '../validaciones.ts';
import { comprobarCategoriaDelJugador, errorDeCategoriaARespuesta, traducirViolacionUnica } from './comprobaciones.ts';

export type IdiomaPeticion = 'ca' | 'es';

/** Lo que necesita la plantilla de C4 (cómo pagar). La plantilla concreta llega con US13. */
export interface DatosCorreoJugador {
	tipo: 'C4';
	idioma: IdiomaPeticion;
	/** Destinatario: el propio jugador. */
	para: string;
	nombre: string;
	equipo: { nombre: string };
}

export type ConstructorDeCorreoJugador = (datos: DatosCorreoJugador) => CorreoSaliente | Promise<CorreoSaliente>;

export interface DependenciasInscribirAdulto {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	textosLegales: TextosLegales;
	/** Identificador del torneo (`torneo.id`); también la clave de `datosEvento` en el JSON legal. */
	torneo: string;
	/** Reloj de la Function: solo se usa para saber si una fecha de nacimiento es futura. */
	hoy: () => Date;
	limites?: LimitesCategoria;
	/** Sin plantilla, la fila queda `pendiente` y no se envía nada. */
	construirCorreo: { C4?: ConstructorDeCorreoJugador };
}

export interface EntradaInscribirAdulto {
	cuerpo: Record<string, unknown>;
}

/** La categoría de este endpoint: se la pasa a la base para que un equipo de otra categoría no se inscriba por aquí. */
const CATEGORIA = 'juvenil-senior';
const IDIOMAS: readonly IdiomaPeticion[] = ['ca', 'es'];
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Los tokens son de 22 caracteres en base64url (research R4); el margen deja pasar los de las pruebas. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const ZONA_HORARIA = 'Europe/Madrid';

/** Errores de la RPC que tienen texto en la interfaz (api-publica.md). Cualquier otro es «servicio caído». */
const ERRORES_DE_NEGOCIO = new Set([
	'enlace_no_valido',
	'inscripciones_cerradas',
	'equipo_completo',
	'jugador_duplicado',
	'sin_categoria',
	'fuera_de_categoria',
	'casilla_obligatoria',
]);

/** Las cinco casillas del jugador: nombre en la petición → `codigo` en el JSON legal y en la base. */
const CASILLAS_ADULTO = [
	{ campo: 'normas', codigo: 'normas' },
	{ campo: 'aptitud', codigo: 'aptitud' },
	{ campo: 'proteccionDatos', codigo: 'proteccion_datos' },
	{ campo: 'imagen', codigo: 'imagen' },
	{ campo: 'infoActividades', codigo: 'info_actividades' },
] as const;

type Campos = Record<string, string>;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string | undefined {
	return typeof valor === 'string' ? valor : undefined;
}

function cadena(valor: unknown): string {
	return typeof valor === 'string' ? valor : '';
}

/** `AAAA-MM-DD` de hoy en Madrid. */
function hoyEnMadrid(ahora: Date): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/** Valida un nombre y anota el código del fallo en `campos[ruta]`. Devuelve el valor limpio o `null`. */
function leerNombre(valor: unknown, ruta: string, campos: Campos): string | null {
	const resultado = limpiarNombre(texto(valor) ?? '');
	if (resultado.ok) {
		return resultado.valor;
	}
	campos[ruta] = resultado.motivo === 'vacio' ? 'obligatorio' : resultado.motivo === 'demasiado_largo' ? 'demasiado_largo' : 'formato';
	return null;
}

function leerCorreo(valor: unknown, ruta: string, campos: Campos): string | null {
	const correo = (texto(valor) ?? '').trim();
	if (correo === '') {
		campos[ruta] = 'obligatorio';
		return null;
	}
	if (!esCorreoValido(correo)) {
		campos[ruta] = 'formato';
		return null;
	}
	return normalizarCorreo(correo);
}

function leerTelefono(valor: unknown, ruta: string, campos: Campos): string | null {
	const telefono = (texto(valor) ?? '').trim();
	if (telefono === '') {
		campos[ruta] = 'obligatorio';
		return null;
	}
	if (!esTelefonoValido(telefono)) {
		campos[ruta] = 'formato';
		return null;
	}
	return telefono;
}

interface CasillaGuardada {
	codigo: string;
	id_texto: string;
	idioma: IdiomaPeticion;
	texto: string;
	sha256: string;
	obligatoria: boolean;
	aceptada: boolean;
}

interface ParametroJugador {
	nombre: string;
	fecha_nacimiento: string;
	identidad_norm: string;
	correo: string;
	correo_norm: string;
	telefono: string;
	emergencia_nombre: string | null;
	emergencia_telefono: string | null;
	casillas: CasillaGuardada[];
}

interface DatosValidos {
	idioma: IdiomaPeticion;
	claveEnvio: string;
	token: string;
	jugador: ParametroJugador;
}

type ResultadoValidacion = { ok: true; datos: DatosValidos } | { ok: false; respuesta: Response };

/** El token limpio de espacios, o `null` si no es un texto con la forma de un token. */
function leerToken(valor: unknown): string | null {
	const token = texto(valor)?.trim();
	return token !== undefined && FORMATO_TOKEN.test(token) ? token : null;
}

function validar(cuerpo: Record<string, unknown>, dependencias: DependenciasInscribirAdulto): ResultadoValidacion {
	// FR-028: el código no vale aquí, ni solo ni con el token. No se elige por la persona.
	if (cuerpo.codigo !== undefined) {
		return { ok: false, respuesta: datosMalFormados({ codigo: 'formato' }) };
	}
	if (cuerpo.token === undefined) {
		return { ok: false, respuesta: datosMalFormados({ token: 'obligatorio' }) };
	}

	const campos: Campos = {};
	const idioma = IDIOMAS.find((candidato) => candidato === cuerpo.idioma);
	if (idioma === undefined) {
		campos.idioma = 'formato';
	}
	const claveEnvio = texto(cuerpo.claveEnvio);
	if (claveEnvio === undefined || !FORMATO_UUID.test(claveEnvio)) {
		campos.claveEnvio = 'formato';
	}
	if (idioma === undefined || claveEnvio === undefined || Object.keys(campos).length > 0) {
		return { ok: false, respuesta: datosMalFormados(campos) };
	}
	const token = leerToken(cuerpo.token);
	if (token === null) {
		return { ok: false, respuesta: errorDeNegocio('enlace_no_valido') };
	}

	const datosJugador = esObjeto(cuerpo.jugador) ? cuerpo.jugador : {};
	const fecha = (texto(datosJugador.fechaNacimiento) ?? '').trim();
	if (fecha === '') {
		campos['jugador.fechaNacimiento'] = 'obligatorio';
	} else if (parsearFecha(fecha) === null) {
		campos['jugador.fechaNacimiento'] = 'formato';
	} else if (esFechaFutura(fecha, hoyEnMadrid(dependencias.hoy()))) {
		campos['jugador.fechaNacimiento'] = 'futura';
	} else {
		const errorDeCategoria = comprobarCategoriaDelJugador(fecha, CATEGORIA, dependencias.limites);
		if (errorDeCategoria !== null) {
			return { ok: false, respuesta: errorDeCategoriaARespuesta(errorDeCategoria) };
		}
	}

	const nombre = leerNombre(datosJugador.nombre, 'jugador.nombre', campos);
	const correo = leerCorreo(datosJugador.correo, 'jugador.correo', campos);
	const telefono = leerTelefono(datosJugador.telefono, 'jugador.telefono', campos);

	// Contacto de emergencia opcional: con nombre hace falta el teléfono; un teléfono solo se admite.
	let emergenciaNombre: string | null = null;
	let emergenciaTelefono: string | null = null;
	const emergencia = esObjeto(datosJugador.contactoEmergencia) ? datosJugador.contactoEmergencia : {};
	const nombreEscrito = (texto(emergencia.nombre) ?? '').trim();
	const telefonoEscrito = (texto(emergencia.telefono) ?? '').trim();
	if (nombreEscrito !== '') {
		emergenciaNombre = leerNombre(nombreEscrito, 'jugador.contactoEmergencia.nombre', campos);
	}
	if (nombreEscrito !== '' || telefonoEscrito !== '') {
		emergenciaTelefono = leerTelefono(telefonoEscrito, 'jugador.contactoEmergencia.telefono', campos);
	}

	const casillas = leerCasillas(cuerpo.casillas, idioma, campos, dependencias);
	const identidad = nombre === null ? null : identidadNormalizada(nombre, fecha);

	if (Object.keys(campos).length > 0 || nombre === null || correo === null || telefono === null || casillas === null || identidad === null) {
		// Los campos que faltan van antes que las casillas: sin los datos, marcar una casilla no arregla nada.
		const soloCasillas = Object.keys(campos).every((ruta) => ruta.startsWith('casillas.'));
		if (soloCasillas && Object.keys(campos).length > 0) {
			return { ok: false, respuesta: errorDeNegocio('casilla_obligatoria', { campos }) };
		}
		return { ok: false, respuesta: datosMalFormados(campos) };
	}
	return {
		ok: true,
		datos: {
			idioma,
			claveEnvio,
			token,
			jugador: {
				nombre,
				fecha_nacimiento: fecha,
				identidad_norm: identidad,
				correo,
				correo_norm: correo,
				telefono,
				emergencia_nombre: emergenciaNombre,
				emergencia_telefono: emergenciaTelefono,
				casillas,
			},
		},
	};
}

/**
 * Las cinco casillas del jugador, con el texto del idioma de la petición y su hash. `null` si falta una
 * obligatoria (queda anotada en `campos`). Las cinco se guardan, marcadas o no (textos-legales.md).
 */
function leerCasillas(
	valor: unknown,
	idioma: IdiomaPeticion,
	campos: Campos,
	dependencias: DependenciasInscribirAdulto,
): CasillaGuardada[] | null {
	const enviadas = esObjeto(valor) ? valor : {};
	const datosEvento = dependencias.textosLegales.datosEvento[dependencias.torneo];
	if (datosEvento === undefined) {
		throw new Error(`El JSON legal no tiene datos del evento «${dependencias.torneo}».`);
	}
	const guardadas: CasillaGuardada[] = [];
	for (const { campo, codigo } of CASILLAS_ADULTO) {
		const casilla = buscarCasilla(dependencias.textosLegales, codigo);
		const obligatoria = casilla.obligatoria === true;
		const aceptada = enviadas[campo] === true;
		if (obligatoria && !aceptada) {
			campos[`casillas.${campo}`] = 'obligatoria';
		}
		const { idTexto, texto: textoGuardado } = renderizarCasilla(casilla, datosEvento, idioma);
		guardadas.push({
			codigo,
			id_texto: idTexto,
			idioma,
			texto: textoGuardado,
			sha256: createHash('sha256').update(textoGuardado, 'utf8').digest('hex'),
			obligatoria,
			aceptada,
		});
	}
	return guardadas.some((casilla) => casilla.obligatoria && !casilla.aceptada) ? null : guardadas;
}

function buscarCasilla(textos: TextosLegales, codigo: string): Casilla {
	const casilla = Object.values(textos.casillas).find((candidata) => candidata.codigo === codigo && candidata.formulario === 'adulto');
	if (casilla === undefined) {
		throw new Error(`El JSON legal no tiene la casilla de adulto «${codigo}». Ejecute «npm run generar:legal».`);
	}
	return casilla;
}

/**
 * Despacha el C4 que la RPC dejó en cola. Verdadero si hay que avisar a la persona (`avisoCorreo`): un correo con
 * plantilla que no salió. Un C4 sin plantilla no ha fallado: queda `pendiente` (llega con US13).
 */
async function despacharC4(rpc: Record<string, unknown>, datos: DatosValidos, equipo: string, dependencias: DependenciasInscribirAdulto): Promise<boolean> {
	const constructor = dependencias.construirCorreo.C4;
	const filas = Array.isArray(rpc.correos) ? (rpc.correos as { id?: unknown; tipo?: unknown }[]) : [];
	let fallo = false;
	for (const fila of filas) {
		if (fila.tipo !== 'C4' || typeof fila.id !== 'string' || constructor === undefined) {
			continue;
		}
		const resultado = await despachar({
			repositorio: dependencias.repositorio,
			proveedor: dependencias.proveedor,
			id: fila.id,
			construir: () =>
				constructor({
					tipo: 'C4',
					idioma: datos.idioma,
					para: datos.jugador.correo,
					nombre: datos.jugador.nombre,
					equipo: { nombre: equipo },
				}),
		});
		fallo = fallo || !resultado.enviado;
	}
	return fallo;
}

function errorDeLaRpc(resultado: Extract<ResultadoRpc, { ok: false }>, datos: DatosValidos, dependencias: DependenciasInscribirAdulto): Response {
	// Si la base devuelve el nombre del índice único de jugador en vez de «jugador_duplicado», es lo mismo.
	const error = traducirViolacionUnica(resultado.error) ?? resultado.error;
	if (!ERRORES_DE_NEGOCIO.has(error)) {
		return noDisponible();
	}
	if (error === 'fuera_de_categoria') {
		// La base solo dice que el equipo no es de esta categoría; la correcta sale de la fecha, como en `comprobaciones.ts`.
		const categoriaCorrecta = categoriaPorFecha(datos.jugador.fecha_nacimiento, dependencias.limites);
		return errorDeNegocio(error, categoriaCorrecta === null || categoriaCorrecta === 'sin-categoria' ? {} : { categoriaCorrecta });
	}
	return errorDeNegocio(error);
}

/** `POST /api/jugadores/adulto`: ver la cabecera del archivo. */
export async function inscribirAdulto(entrada: EntradaInscribirAdulto, dependencias: DependenciasInscribirAdulto): Promise<Response> {
	const validacion = validar(entrada.cuerpo, dependencias);
	if (!validacion.ok) {
		return validacion.respuesta;
	}
	const { datos } = validacion;

	const rpc = await dependencias.repositorio.inscribir_jugador_adulto({
		p_token: datos.token,
		p_categoria: CATEGORIA,
		p_idioma: datos.idioma,
		p_clave_envio: datos.claveEnvio,
		p_jugador: datos.jugador,
	});
	if (!rpc.ok) {
		return errorDeLaRpc(rpc, datos, dependencias);
	}

	const { jugador, equipo } = rpc;
	if (!esObjeto(jugador) || typeof jugador.estado !== 'string' || !esObjeto(equipo) || typeof equipo.nombre !== 'string') {
		return noDisponible();
	}
	const avisoCorreo = await despacharC4(rpc, datos, equipo.nombre, dependencias);
	return exito({
		jugador: { estado: jugador.estado },
		equipo: { nombre: equipo.nombre },
		reutilizado: rpc.reutilizado === true,
		...(avisoCorreo ? { avisoCorreo: true } : {}),
	});
}

export interface OpcionesCasoInscribirAdulto {
	textosLegales: TextosLegales;
	torneo: string;
	/** Solo para las pruebas (E2E): un proveedor que la prueba puede leer. Por defecto, el que dice `CORREO_PROVEEDOR`. */
	proveedor?: ProveedorCorreo;
	/** Solo para las pruebas. */
	hoy?: () => Date;
	/** Hasta que exista la plantilla de C4 (US13), ninguna: la fila queda pendiente. */
	construirCorreo?: DependenciasInscribirAdulto['construirCorreo'];
}

/** El caso de uso listo para `manejarApiPublica`: monta el repositorio y el proveedor con la configuración de la petición. */
export function casoInscribirAdulto(opciones: OpcionesCasoInscribirAdulto): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null) {
			return noDisponible();
		}
		return inscribirAdulto(
			{ cuerpo: peticion.cuerpo },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				hoy: opciones.hoy ?? (() => new Date()),
				construirCorreo: opciones.construirCorreo ?? {},
			},
		);
	};
}
