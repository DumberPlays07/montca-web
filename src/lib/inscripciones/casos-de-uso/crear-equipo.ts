/**
 * Caso de uso «crear equipo» (T052, US1, `POST /api/equipos`, contracts/api-publica.md).
 *
 * SOLO DE SERVIDOR. Hace, por este orden:
 *   1. Valida **todo** en el servidor (FR-030), aunque el formulario ya lo haya hecho: una petición
 *      manipulada se rechaza igual. Un fallo de campo vuelve como `400 datos_no_validos` con un código por
 *      campo (`obligatorio`, `formato`, `demasiado_largo`, `futura`); una casilla obligatoria sin marcar,
 *      como `400 casilla_obligatoria`.
 *   2. Decide la categoría con la fecha del capitán (`categoria.ts`). Si no coincide con la enviada,
 *      `fuera_de_categoria`: el formulario manda siempre la que sale de la fecha, así que solo pasa con
 *      peticiones manipuladas.
 *   3. **Descarta la fecha del capitán infantil/cadete** (FR-014): solo sirve para el paso 2 y no llega
 *      a la RPC, a la respuesta ni a ningún registro.
 *   4. Resuelve el texto de cada casilla del capitán adulto desde el JSON legal, en el idioma **de la
 *      petición** (nunca el del navegador), y calcula su SHA-256: lo que se guarda es lo que se mostró.
 *   5. Consulta el límite por IP sin contar (`registrar_intento`, `contar: false`), llama a `crear_equipo`
 *      y cuenta el intento después **solo si el alta es nueva**: un doble clic no gasta el límite (FR-106).
 *   6. Despacha los correos que la RPC dejó en cola. Si un correo no sale, el equipo sigue creado y la
 *      respuesta lleva `avisoCorreo: true` (FR-024).
 *
 * La respuesta nunca lleva texto para la persona: solo códigos (api-publica.md, «Reglas comunes»).
 */
import { createHash } from 'node:crypto';
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import type { Categoria, LimitesCategoria } from '../categoria.ts';
import { crearProveedorCorreo, type CorreoSaliente, type ProveedorCorreo } from '../correo/proveedor.ts';
import { correoC1 } from '../correo/c1.ts';
import { despachar } from '../correo/despachar.ts';
import { enlacesDelEquipo } from '../enlaces-equipo.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { identidadNormalizada, limpiarNombre, normalizarCorreo, normalizarNombre } from '../normalizar.ts';
import { repositorioSupabase, type Repositorio, type ResultadoRpc } from '../repositorio.ts';
import { renderizarCasilla, type Casilla, type TextosLegales } from '../textos-legales.ts';
import { esCorreoValido, esFechaFutura, esTelefonoValido, parsearFecha } from '../validaciones.ts';
import { comprobarCategoriaDelJugador, errorDeCategoriaARespuesta, traducirViolacionUnica } from './comprobaciones.ts';

export type IdiomaPeticion = 'ca' | 'es';
export type TipoCorreoDeEquipo = 'C1' | 'C4';

/** Lo que necesita una plantilla para montar C1 o C4 (las plantillas concretas llegan con sus historias). */
export interface DatosCorreoEquipo {
	tipo: TipoCorreoDeEquipo;
	idioma: IdiomaPeticion;
	/** Destinatario: el capitán juvenil/sénior o, en infantil/cadete, el tutor. */
	para: string;
	equipo: { nombre: string; categoria: string };
	codigo: string;
	enlaceInvitacion: string;
	enlaceGestion: string;
}

export type ConstructorDeCorreo = (datos: DatosCorreoEquipo) => CorreoSaliente | Promise<CorreoSaliente>;

export interface DependenciasCrearEquipo {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	textosLegales: TextosLegales;
	/** Identificador del torneo (`torneo.id`); también la clave de `datosEvento` en el JSON legal. */
	torneo: string;
	/** Origen público de la web (`URL` de Netlify). Vacío: la respuesta lleva rutas relativas. */
	origen: string;
	/** Reloj de la Function: solo se usa para saber si una fecha de nacimiento es futura. */
	hoy: () => Date;
	limites?: LimitesCategoria;
	/** Una plantilla por tipo de correo. Sin plantilla, la fila queda `pendiente` y no se envía nada. */
	construirCorreo: Partial<Record<TipoCorreoDeEquipo, ConstructorDeCorreo>>;
}

export interface EntradaCrearEquipo {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'crear_equipo';
const CATEGORIAS: readonly Categoria[] = ['juvenil-senior', 'infantil-cadet'];
const IDIOMAS: readonly IdiomaPeticion[] = ['ca', 'es'];
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZONA_HORARIA = 'Europe/Madrid';

/** Errores de la RPC que tienen texto en la interfaz (api-publica.md). Cualquier otro es «servicio caído». */
const ERRORES_DE_NEGOCIO = new Set([
	'inscripciones_cerradas',
	'categoria_completa',
	'nombre_repetido',
	'nombre_ofensivo',
	'jugador_duplicado',
	'sin_categoria',
	'fuera_de_categoria',
	'casilla_obligatoria',
]);

/** Casillas del capitán juvenil/sénior: nombre en la petición → `codigo` en el JSON legal y en la base. */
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

/** La fecha del capitán, vista desde donde la mande el formulario de cada categoría. */
function fechaEnviada(cuerpo: Record<string, unknown>): unknown {
	const capitan = cuerpo.capitan;
	return esObjeto(capitan) && capitan.fechaNacimiento !== undefined ? capitan.fechaNacimiento : cuerpo.fechaNacimientoCapitan;
}

interface DatosValidos {
	idioma: IdiomaPeticion;
	claveEnvio: string;
	categoria: Categoria;
	nombreEquipo: string;
	/** Contacto del equipo: el del capitán (juvenil/sénior) o el del tutor (infantil/cadete). */
	correo: string;
	telefono: string;
	/** Solo juvenil/sénior. */
	capitan: ParametroCapitan | null;
}

interface ParametroCapitan {
	nombre: string;
	fecha_nacimiento: string;
	identidad_norm: string;
	correo_norm: string;
	emergencia_nombre: string | null;
	emergencia_telefono: string | null;
	casillas: CasillaGuardada[];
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

type ResultadoValidacion = { ok: true; datos: DatosValidos } | { ok: false; respuesta: Response };

function validar(cuerpo: Record<string, unknown>, dependencias: DependenciasCrearEquipo): ResultadoValidacion {
	const campos: Campos = {};
	const idioma = IDIOMAS.find((candidato) => candidato === cuerpo.idioma);
	if (idioma === undefined) {
		campos.idioma = 'formato';
	}
	const claveEnvio = texto(cuerpo.claveEnvio);
	if (claveEnvio === undefined || !FORMATO_UUID.test(claveEnvio)) {
		campos.claveEnvio = 'formato';
	}
	const categoria = CATEGORIAS.find((candidata) => candidata === cuerpo.categoria);
	if (categoria === undefined) {
		campos.categoria = 'formato';
	}
	if (idioma === undefined || claveEnvio === undefined || categoria === undefined || Object.keys(campos).length > 0) {
		return { ok: false, respuesta: datosMalFormados(campos) };
	}

	// La fecha del capitán decide la categoría. Una fecha futura es un fallo de campo, no de categoría.
	const fecha = (texto(fechaEnviada(cuerpo)) ?? '').trim();
	const rutaFecha = categoria === 'juvenil-senior' ? 'capitan.fechaNacimiento' : 'fechaNacimientoCapitan';
	if (fecha === '') {
		campos[rutaFecha] = 'obligatorio';
	} else if (parsearFecha(fecha) === null) {
		campos[rutaFecha] = 'formato';
	} else if (esFechaFutura(fecha, hoyEnMadrid(dependencias.hoy()))) {
		campos[rutaFecha] = 'futura';
	} else {
		const errorDeCategoria = comprobarCategoriaDelJugador(fecha, categoria, dependencias.limites);
		if (errorDeCategoria !== null) {
			return { ok: false, respuesta: errorDeCategoriaARespuesta(errorDeCategoria) };
		}
	}

	const equipo = esObjeto(cuerpo.equipo) ? cuerpo.equipo : {};
	const nombreEquipo = leerNombre(equipo.nombre, 'equipo.nombre', campos);

	const resultado =
		categoria === 'juvenil-senior'
			? validarJuvenil(cuerpo, fecha, idioma, campos, dependencias)
			: validarInfantil(cuerpo, campos);

	if (Object.keys(campos).length > 0 || nombreEquipo === null || resultado === null) {
		// Los campos que faltan van antes que las casillas: sin los datos, marcar una casilla no arregla nada.
		const soloCasillas = Object.keys(campos).every((ruta) => ruta.startsWith('casillas.') || ruta === 'privacidadLeida');
		if (soloCasillas && Object.keys(campos).length > 0) {
			return { ok: false, respuesta: errorDeNegocio('casilla_obligatoria', { campos }) };
		}
		return { ok: false, respuesta: datosMalFormados(campos) };
	}
	return { ok: true, datos: { idioma, claveEnvio, categoria, nombreEquipo, ...resultado } };
}

type DatosDeCategoria = Pick<DatosValidos, 'correo' | 'telefono' | 'capitan'>;

function validarInfantil(cuerpo: Record<string, unknown>, campos: Campos): DatosDeCategoria | null {
	const contacto = esObjeto(cuerpo.contacto) ? cuerpo.contacto : {};
	const correo = leerCorreo(contacto.correo, 'contacto.correo', campos);
	const telefono = leerTelefono(contacto.telefono, 'contacto.telefono', campos);
	// La casilla de «he leído la política» no es un consentimiento (FR-043): sin ella no se sigue.
	if (cuerpo.privacidadLeida !== true) {
		campos.privacidadLeida = 'obligatoria';
	}
	return correo === null || telefono === null ? null : { correo, telefono, capitan: null };
}

function validarJuvenil(
	cuerpo: Record<string, unknown>,
	fecha: string,
	idioma: IdiomaPeticion,
	campos: Campos,
	dependencias: DependenciasCrearEquipo,
): DatosDeCategoria | null {
	const capitan = esObjeto(cuerpo.capitan) ? cuerpo.capitan : {};
	const nombre = leerNombre(capitan.nombre, 'capitan.nombre', campos);
	const correo = leerCorreo(capitan.correo, 'capitan.correo', campos);
	const telefono = leerTelefono(capitan.telefono, 'capitan.telefono', campos);

	// Contacto de emergencia opcional: con nombre hace falta el teléfono; un teléfono solo se admite.
	let emergenciaNombre: string | null = null;
	let emergenciaTelefono: string | null = null;
	const emergencia = esObjeto(capitan.contactoEmergencia) ? capitan.contactoEmergencia : {};
	const nombreEscrito = (texto(emergencia.nombre) ?? '').trim();
	const telefonoEscrito = (texto(emergencia.telefono) ?? '').trim();
	if (nombreEscrito !== '') {
		emergenciaNombre = leerNombre(nombreEscrito, 'capitan.contactoEmergencia.nombre', campos);
	}
	if (nombreEscrito !== '' || telefonoEscrito !== '') {
		emergenciaTelefono = leerTelefono(telefonoEscrito, 'capitan.contactoEmergencia.telefono', campos);
	}

	const casillas = leerCasillas(cuerpo.casillas, idioma, campos, dependencias);
	const identidad = nombre === null ? null : identidadNormalizada(nombre, fecha);
	if (nombre === null || correo === null || telefono === null || casillas === null || identidad === null) {
		return null;
	}
	return {
		correo,
		telefono,
		capitan: {
			nombre,
			fecha_nacimiento: fecha,
			identidad_norm: identidad,
			correo_norm: correo,
			emergencia_nombre: emergenciaNombre,
			emergencia_telefono: emergenciaTelefono,
			casillas,
		},
	};
}

/**
 * Las cinco casillas del capitán adulto, con el texto del idioma de la petición y su hash. `null` si falta
 * una obligatoria (queda anotada en `campos`). Las cinco se guardan, marcadas o no (textos-legales.md).
 */
function leerCasillas(
	valor: unknown,
	idioma: IdiomaPeticion,
	campos: Campos,
	dependencias: DependenciasCrearEquipo,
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

function cadena(valor: unknown): string {
	return typeof valor === 'string' ? valor : '';
}

/**
 * Despacha C1 y C4 en orden. Verdadero si hay que avisar a la persona (`avisoCorreo`): un correo con
 * plantilla que no salió (fallo del proveedor o de construcción) o un C1 sin plantilla. C1 es el que lleva
 * el enlace y el código que la pantalla ya muestra (FR-023). Un C4 sin plantilla (llega con US13) no ha
 * fallado: queda `pendiente` y no se avisa, para que un capitán cuyo C1 sí salió no vea un aviso falso.
 */
async function despacharCorreos(
	rpc: Record<string, unknown>,
	datos: DatosValidos,
	enlace: { enlaceInvitacion: string; enlaceGestion: string },
	dependencias: DependenciasCrearEquipo,
): Promise<boolean> {
	const filas = Array.isArray(rpc.correos) ? (rpc.correos as { id?: unknown; tipo?: unknown }[]) : [];
	const equipo = esObjeto(rpc.equipo) ? rpc.equipo : {};
	let faltaAlguno = false;
	for (const fila of filas) {
		const tipo = fila.tipo === 'C1' || fila.tipo === 'C4' ? fila.tipo : null;
		const constructor = tipo === null ? undefined : dependencias.construirCorreo[tipo];
		if (tipo === null || constructor === undefined || typeof fila.id !== 'string') {
			// Sin plantilla no se inventa un texto: la fila queda pendiente para cuando exista.
			faltaAlguno = faltaAlguno || tipo !== 'C4';
			continue;
		}
		const resultado = await despachar({
			repositorio: dependencias.repositorio,
			proveedor: dependencias.proveedor,
			id: fila.id,
			construir: () =>
				constructor({
					tipo,
					idioma: datos.idioma,
					para: datos.correo,
					equipo: { nombre: cadena(equipo.nombre), categoria: cadena(equipo.categoria) },
					codigo: cadena(rpc.codigo),
					...enlace,
				}),
		});
		if (!resultado.enviado) {
			faltaAlguno = true;
		}
	}
	return faltaAlguno;
}

function errorDeLaRpc(resultado: Extract<ResultadoRpc, { ok: false }>): Response {
	// Si la base devuelve el nombre del índice único de jugador en vez de «jugador_duplicado», es lo mismo.
	const error = traducirViolacionUnica(resultado.error) ?? resultado.error;
	return ERRORES_DE_NEGOCIO.has(error) ? errorDeNegocio(error) : noDisponible();
}

/** `POST /api/equipos`: ver la cabecera del archivo. */
export async function crearEquipo(entrada: EntradaCrearEquipo, dependencias: DependenciasCrearEquipo): Promise<Response> {
	const validacion = validar(entrada.cuerpo, dependencias);
	if (!validacion.ok) {
		return validacion.respuesta;
	}
	const { datos } = validacion;
	if (entrada.ipHash.trim() === '') {
		return noDisponible();
	}

	// El límite se consulta antes y se cuenta después, solo si el alta es nueva (FR-106).
	const limite = await dependencias.repositorio.registrar_intento({ p_ip_hash: entrada.ipHash, p_accion: ACCION_LIMITE, p_contar: false });
	if (!limite.ok) {
		return noDisponible();
	}
	if (limite.permitido === false) {
		return errorDeNegocio('limite_intentos', { reintentarEnSegundos: Number(limite.reintentar_en) });
	}

	const rpc = await dependencias.repositorio.crear_equipo({
		p_torneo: dependencias.torneo,
		p_categoria: datos.categoria,
		p_nombre: datos.nombreEquipo,
		p_nombre_norm: normalizarNombre(datos.nombreEquipo),
		p_correo: datos.correo,
		p_telefono: datos.telefono,
		p_idioma: datos.idioma,
		p_clave_envio: datos.claveEnvio,
		p_capitan: datos.capitan,
	});
	if (!rpc.ok) {
		return errorDeLaRpc(rpc);
	}

	const reutilizado = rpc.reutilizado === true;
	if (!reutilizado) {
		// El equipo ya existe: si el contador falla, no se deshace nada (el límite es una defensa, no un dato).
		await dependencias.repositorio.registrar_intento({ p_ip_hash: entrada.ipHash, p_accion: ACCION_LIMITE, p_contar: true });
	}

	const enlace = enlacesDelEquipo(dependencias.origen, datos.idioma, cadena(rpc.token_invitacion), cadena(rpc.token_gestion));
	const avisoCorreo = await despacharCorreos(rpc, datos, enlace, dependencias);
	return exito({
		equipo: rpc.equipo,
		codigo: rpc.codigo,
		...enlace,
		reutilizado,
		...(avisoCorreo ? { avisoCorreo: true } : {}),
	});
}

/**
 * Las plantillas que ya existen: C1 (T069). C4 llega con la historia del pago (US13); hasta entonces su fila
 * queda `pendiente` y la función programada no la coge (solo pide los tipos que sabe construir).
 */
function plantillasPorDefecto(opciones: OpcionesCasoCrearEquipo, responderA: string): DependenciasCrearEquipo['construirCorreo'] {
	const datosEvento = opciones.textosLegales.datosEvento[opciones.torneo];
	if (datosEvento === undefined) {
		throw new Error(`El JSON legal no tiene datos del evento «${opciones.torneo}».`);
	}
	return {
		C1: (datos) =>
			correoC1({
				para: datos.para,
				idioma: datos.idioma,
				evento: datosEvento[datos.idioma].evento,
				equipo: datos.equipo,
				codigo: datos.codigo,
				enlaceInvitacion: datos.enlaceInvitacion,
				enlaceGestion: datos.enlaceGestion,
				urlBase: opciones.origen,
				responderA,
			}),
	};
}

export interface OpcionesCasoCrearEquipo {
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify); vacío en local si Netlify no lo define. */
	origen: string;
	construirCorreo?: DependenciasCrearEquipo['construirCorreo'];
	/** Solo para las pruebas (E2E): un proveedor que la prueba puede leer. Por defecto, el que dice `CORREO_PROVEEDOR`. */
	proveedor?: ProveedorCorreo;
	/** Solo para las pruebas. */
	hoy?: () => Date;
}

/** El caso de uso listo para `manejarApiPublica`: monta el repositorio y el proveedor con la configuración de la petición. */
export function casoCrearEquipo(opciones: OpcionesCasoCrearEquipo): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null) {
			return noDisponible();
		}
		return crearEquipo(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				origen: opciones.origen,
				hoy: opciones.hoy ?? (() => new Date()),
				construirCorreo: opciones.construirCorreo ?? plantillasPorDefecto(opciones, configuracion.correo.responderA),
			},
		);
	};
}
