/**
 * Respuestas JSON de las Functions y lectura del cuerpo (contracts/api-publica.md, FR-091, FR-100).
 *
 * SOLO DE SERVIDOR. El servidor no devuelve texto para la persona: devuelve un código de error
 * que la interfaz traduce. Todas las respuestas llevan `Cache-Control: no-store`.
 *
 * El registro técnico lleva solo el endpoint, el código de error y la duración: nunca el cuerpo,
 * un token, un correo ni una IP (FR-091).
 */

/** Cuerpo máximo de una petición (api-publica.md, «Cabeceras y seguridad»). */
export const LIMITE_CUERPO_BYTES = 32 * 1024;

const CABECERAS_JSON = {
	'content-type': 'application/json; charset=utf-8',
	'cache-control': 'no-store',
} as const;

/** HTTP de cada error de negocio que no es 409 (api-publica.md, tabla de códigos). */
const ESTADO_POR_ERROR: Readonly<Record<string, number>> = {
	inscripcion_caducada: 410,
	limite_intentos: 429,
	reenvio_demasiado_pronto: 429,
	salud_sin_consentimiento: 400,
	casilla_obligatoria: 400,
	cuerpo_no_valido: 400,
	no_disponible: 503,
	// Sesión del panel de webmaster (api-admin.md «Sesión»).
	credenciales: 401,
	codigo_mfa: 401,
	sin_sesion: 401,
	mfa_requerida: 403,
	no_autorizado: 403,
};
const ESTADO_ERROR_DE_NEGOCIO = 409;

function json(estado: number, cuerpo: object, cabeceras: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CABECERAS_JSON, ...cabeceras } });
}

/** `200 { ok: true, ...datos }`. */
export function exito(datos: Record<string, unknown> = {}): Response {
	return json(200, { ...datos, ok: true });
}

/**
 * Error de negocio con el HTTP que le toca. `extras` lleva lo que el contrato añade a algunos
 * errores (`reintentarEnSegundos`, `intentosRestantes`, `categoriaCorrecta`, `campos`); no puede
 * cambiar `ok` ni `error`.
 */
export function errorDeNegocio(error: string, extras: Record<string, unknown> = {}): Response {
	const estado = ESTADO_POR_ERROR[error] ?? ESTADO_ERROR_DE_NEGOCIO;
	return json(estado, { ...extras, ok: false, error });
}

/** `400` con el código de cada campo mal formado para que la interfaz los marque sin perder lo escrito. */
export function datosMalFormados(campos: Record<string, string>): Response {
	return json(400, { ok: false, error: 'datos_no_validos', campos });
}

/** `503`: falta configuración o la base no responde. No se ha guardado nada. */
export function noDisponible(): Response {
	return errorDeNegocio('no_disponible');
}

/** `404` en JSON para rutas desconocidas. */
export function noEncontrada(): Response {
	return json(404, { ok: false, error: 'no_encontrado' });
}

/** `405`: los endpoints solo aceptan `POST`. */
export function metodoNoPermitido(): Response {
	return json(405, { ok: false, error: 'metodo_no_permitido' }, { allow: 'POST' });
}

/** `400` de una petición sin las cabeceras que exige el panel. */
export function peticionNoValida(): Response {
	return json(400, { ok: false, error: 'peticion_no_valida' });
}

export type ResultadoCuerpo =
	| { ok: true; cuerpo: Record<string, unknown> }
	| { ok: false; respuesta: Response };

export interface OpcionesCuerpo {
	/** Exige `Content-Type: application/json` (el panel de webmaster, api-admin.md). */
	exigirJson?: boolean;
}

function cuerpoRechazado(error: string): ResultadoCuerpo {
	return { ok: false, respuesta: json(400, { ok: false, error }) };
}

/**
 * Lee el cuerpo como texto UTF-8 de 32 KB como máximo, o `null` si es mayor. Cuenta los bytes mientras
 * lee, así que una cabecera `Content-Length` falsa no deja pasar un cuerpo mayor. La usan
 * `leerCuerpoJson` y el formulario de solicitudes (spec 003), que también recibe formularios normales.
 */
export async function leerTextoLimitado(peticion: Request): Promise<string | null> {
	const declarado = Number(peticion.headers.get('content-length'));
	if (Number.isFinite(declarado) && declarado > LIMITE_CUERPO_BYTES) {
		return null;
	}
	const trozos: Uint8Array[] = [];
	let total = 0;
	if (peticion.body !== null) {
		const lector = peticion.body.getReader();
		for (;;) {
			const { done, value } = await lector.read();
			if (done) {
				break;
			}
			total += value.byteLength;
			if (total > LIMITE_CUERPO_BYTES) {
				await lector.cancel();
				return null;
			}
			trozos.push(value);
		}
	}
	return Buffer.concat(trozos).toString('utf8');
}

/**
 * Lee el cuerpo como un objeto JSON de 32 KB como máximo (`leerTextoLimitado`).
 */
export async function leerCuerpoJson(peticion: Request, opciones: OpcionesCuerpo = {}): Promise<ResultadoCuerpo> {
	if (opciones.exigirJson && !(peticion.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
		return cuerpoRechazado('cuerpo_no_valido');
	}
	const texto = await leerTextoLimitado(peticion);
	if (texto === null) {
		return cuerpoRechazado('cuerpo_demasiado_grande');
	}

	let valor: unknown;
	try {
		valor = JSON.parse(texto);
	} catch {
		// JSON roto o cuerpo vacío: es una petición mal hecha, no un fallo del servidor.
		return cuerpoRechazado('cuerpo_no_valido');
	}
	if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
		return cuerpoRechazado('cuerpo_no_valido');
	}
	return { ok: true, cuerpo: valor as Record<string, unknown> };
}

export interface RegistroTecnico {
	endpoint: string;
	/** Código de error de la respuesta, o `null` si fue bien. */
	error: string | null;
	duracionMs: number;
}

/** Una línea JSON por petición, con solo los tres campos de FR-091. */
export function escribirRegistro(linea: RegistroTecnico): void {
	console.log(JSON.stringify({ endpoint: linea.endpoint, error: linea.error, duracionMs: linea.duracionMs }));
}

async function codigoDeError(respuesta: Response): Promise<string | null> {
	if (respuesta.ok) {
		return null;
	}
	try {
		const cuerpo = (await respuesta.clone().json()) as { error?: unknown };
		return typeof cuerpo.error === 'string' ? cuerpo.error : 'error_desconocido';
	} catch {
		return 'error_desconocido';
	}
}

/**
 * Ejecuta el manejador de un endpoint, registra endpoint, código de error y duración, y convierte
 * cualquier excepción inesperada en `503 no_disponible`: nunca salen trazas ni el texto del fallo
 * (FR-100), que podría llevar datos personales.
 */
export async function conRegistro(
	endpoint: string,
	manejador: () => Promise<Response>,
	registrar: (linea: RegistroTecnico) => void = escribirRegistro,
): Promise<Response> {
	const inicio = performance.now();
	let respuesta: Response;
	let error: string | null;
	try {
		respuesta = await manejador();
		error = await codigoDeError(respuesta);
	} catch {
		respuesta = noDisponible();
		error = 'error_interno';
	}
	registrar({ endpoint, error, duracionMs: Math.round(performance.now() - inicio) });
	return respuesta;
}
