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
 *   6. Despacha el C4 que la RPC dejó en cola. Si no sale, el jugador sigue inscrito, la respuesta lleva
 *      `avisoCorreo: true` (FR-024) y la fila queda para el reintento.
 *
 * Este endpoint no usa la IP: no tiene límite por IP (api-publica.md), así que `ipHash` no llega aquí. La respuesta
 * es una lista blanca (`jugador.estado`, `equipo.nombre`, `reutilizado`): nunca lleva datos del jugador, tokens ni el
 * código del equipo, y nunca texto para la persona, solo códigos (api-publica.md, «Reglas comunes»).
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { categoriaPorFecha, type LimitesCategoria } from '../categoria.ts';
import { crearProveedorCorreo, type CorreoSaliente, type ProveedorCorreo } from '../correo/proveedor.ts';
import { despachar } from '../correo/despachar.ts';
import { correoDePago } from '../correo/pago.ts';
import { CASILLAS_ADULTO, FORMATO_UUID, IDIOMAS, esObjeto, hoyEnMadrid, leerCasillas, leerCorreo, leerNombre, leerTelefono, leerToken, texto, type Campos, type CasillaGuardada, type IdiomaPeticion } from '../lectura-peticion.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { identidadNormalizada } from '../normalizar.ts';
import { repositorioSupabase, type Repositorio, type ResultadoRpc } from '../repositorio.ts';
import type { TextosLegales } from '../textos-legales.ts';
import { esFechaFutura, parsearFecha } from '../validaciones.ts';
import { comprobarCategoriaDelJugador, errorDeCategoriaARespuesta, traducirViolacionUnica } from './comprobaciones.ts';

export type { IdiomaPeticion };

/** Lo que necesita la plantilla de C4 (cómo pagar). */
export interface DatosCorreoJugador {
	tipo: 'C4';
	idioma: IdiomaPeticion;
	/** Destinatario: el propio jugador. */
	para: string;
	nombre: string;
	equipo: { nombre: string };
	/** `torneo.importe_centimos`, tal como lo devuelve la RPC. */
	importeCentimos: number;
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

/** La categoría de este endpoint: con ella se comprueba el año antes de llamar a la base. La RPC comprueba la suya. */
const CATEGORIA = 'juvenil-senior';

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

	const casillas = casillasDelAdulto(cuerpo.casillas, idioma, campos, dependencias);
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

/** Las cinco casillas del adulto; `null` si falta una obligatoria (queda anotada en `campos`). */
function casillasDelAdulto(valor: unknown, idioma: IdiomaPeticion, campos: Campos, dependencias: DependenciasInscribirAdulto): CasillaGuardada[] | null {
	const guardadas = leerCasillas(valor, idioma, campos, {
		formulario: 'adulto',
		casillas: CASILLAS_ADULTO,
		textosLegales: dependencias.textosLegales,
		torneo: dependencias.torneo,
	});
	return guardadas.some((casilla) => casilla.obligatoria && !casilla.aceptada) ? null : guardadas;
}

/**
 * Despacha el C4 que la RPC dejó en cola. Verdadero si hay que avisar a la persona (`avisoCorreo`): un correo con
 * plantilla que no salió. Un C4 sin plantilla no ha fallado: queda `pendiente` (llega con US13).
 */
async function despacharC4(rpc: Record<string, unknown>, datos: DatosValidos, equipo: string, dependencias: DependenciasInscribirAdulto): Promise<boolean> {
	// `Number(undefined)` es NaN y la plantilla lo rechaza: nunca sale un correo con un importe inventado.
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
					importeCentimos: Number(rpc.importe_centimos),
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
	/** Origen público de la web (`URL` de Netlify), para el enlace a la política en el pie de C4. */
	origen: string;
	/** Solo para las pruebas (E2E): un proveedor que la prueba puede leer. Por defecto, el que dice `CORREO_PROVEEDOR`. */
	proveedor?: ProveedorCorreo;
	/** Solo para las pruebas. */
	hoy?: () => Date;
	/** Solo para las pruebas. Por defecto, la plantilla de C4. */
	construirCorreo?: DependenciasInscribirAdulto['construirCorreo'];
}

/** La plantilla de C4. Sin IBAN no hay: la fila queda `pendiente` (FR-060). */
function plantillasPorDefecto(opciones: OpcionesCasoInscribirAdulto, responderA: string, iban: string | null): DependenciasInscribirAdulto['construirCorreo'] {
	const datosEvento = opciones.textosLegales.datosEvento[opciones.torneo];
	if (datosEvento === undefined) {
		throw new Error(`El JSON legal no tiene datos del evento «${opciones.torneo}».`);
	}
	if (iban === null) {
		return {};
	}
	return {
		C4: (datos) =>
			correoDePago('C4', {
				para: datos.para,
				idioma: datos.idioma,
				evento: datosEvento[datos.idioma].evento,
				equipo: datos.equipo,
				jugador: { nombre: datos.nombre },
				importeCentimos: datos.importeCentimos,
				iban,
				urlBase: opciones.origen,
				responderA,
			}),
	};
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
				construirCorreo: opciones.construirCorreo ?? plantillasPorDefecto(opciones, configuracion.correo.responderA, configuracion.iban),
			},
		);
	};
}
