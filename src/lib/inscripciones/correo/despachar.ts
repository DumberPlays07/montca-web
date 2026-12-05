/**
 * Envío inmediato de una fila de `correo_pendiente` y su marca (T034, research R7, FR-024).
 *
 * SOLO DE SERVIDOR. Cada caso de uso que encola un correo llama aquí en vez de repetir el
 * «construir, enviar con tiempo máximo y marcar». La respuesta de la Function no depende de esto:
 * el equipo o la inscripción ya están guardados y, si el envío no sale, la fila queda para la
 * función programada (que reintenta las pendientes). Por eso `despachar` nunca lanza.
 *
 * El correo se construye aquí, al enviar, desde las tablas: la cola no guarda destinatario ni
 * contenido (research R7). Un código de error del proveedor es lo único que llega a la cola.
 */
import type { Repositorio } from '../repositorio.ts';
import type { CorreoSaliente, ProveedorCorreo, ResultadoEnvio } from './proveedor.ts';

/** Tiempo máximo del envío dentro de la petición: una Function tiene pocos segundos y la respuesta no debe alargarse. */
export const TIEMPO_MAXIMO_ENVIO_MS = 3_000;

/** Códigos que pone este archivo; los del proveedor vienen de `brevo.ts`. */
const CODIGO_TIEMPO_AGOTADO = 'tiempo_agotado';
const CODIGO_NO_SE_PUDO_CONSTRUIR = 'no_se_pudo_construir';
const CODIGO_PROVEEDOR_FALLO = 'proveedor_fallo';
const CODIGO_DESCONOCIDO = 'error_desconocido';

/** La forma de un código de error de la cola (la misma que exige `marcar_correo`). */
const FORMA_CODIGO = /^[a-z0-9_]{1,60}$/;

export interface OpcionesDespacho {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	/** `correo_pendiente.id`. */
	id: string;
	/** Construye el correo con los datos de las tablas. Si lanza, el correo queda para el reintento. */
	construir: () => CorreoSaliente | Promise<CorreoSaliente>;
	/** `false` para C2: el código en claro no se guarda, así que no se puede volver a construir. Por defecto, `true`. */
	reintentable?: boolean;
	/** Solo para las pruebas. Por defecto, `TIEMPO_MAXIMO_ENVIO_MS`. */
	tiempoMaximoMs?: number;
}

export type ResultadoDespacho =
	| { enviado: true; marcado: boolean }
	| { enviado: false; marcado: boolean; codigo: string };

/**
 * Intenta enviar una fila y la marca. `marcado: false` quiere decir que la base no recogió la
 * marca (está caída): la fila sigue reservada y la función programada la volverá a coger.
 */
export async function despachar(opciones: OpcionesDespacho): Promise<ResultadoDespacho> {
	const { repositorio, proveedor, id, construir, reintentable = true } = opciones;
	const tiempoMaximoMs = opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_ENVIO_MS;

	let correo: CorreoSaliente;
	try {
		correo = await construir();
	} catch {
		// El mensaje de la excepción puede llevar datos personales: solo se guarda el código.
		const marcado = await marcarError(repositorio, id, CODIGO_NO_SE_PUDO_CONSTRUIR, reintentable);
		return { enviado: false, marcado, codigo: CODIGO_NO_SE_PUDO_CONSTRUIR };
	}

	const envio = await enviarConLimite(proveedor, correo, tiempoMaximoMs);
	if (envio.ok) {
		const marcado = await marcar(repositorio, { p_id: id, p_resultado: 'ok' });
		return { enviado: true, marcado };
	}

	const codigo = FORMA_CODIGO.test(envio.codigo) ? envio.codigo : CODIGO_DESCONOCIDO;
	const marcado = await marcarError(repositorio, id, codigo, reintentable && envio.reintentable);
	return { enviado: false, marcado, codigo };
}

/**
 * Espera al proveedor como mucho `tiempoMaximoMs`. Si pasa el tiempo, el envío puede terminar
 * después por su cuenta; el correo se marca como error reintentable y el reintento podría
 * repetirlo. Se acepta: es preferible a alargar la respuesta (research R7).
 */
export async function enviarConLimite(
	proveedor: ProveedorCorreo,
	correo: CorreoSaliente,
	tiempoMaximoMs: number,
): Promise<ResultadoEnvio> {
	let temporizador: ReturnType<typeof setTimeout> | undefined;
	const limite = new Promise<ResultadoEnvio>((resolver) => {
		temporizador = setTimeout(
			() => resolver({ ok: false, codigo: CODIGO_TIEMPO_AGOTADO, reintentable: true }),
			tiempoMaximoMs,
		);
	});
	try {
		return await Promise.race([proveedor.enviar(correo), limite]);
	} catch {
		// El contrato dice que `enviar` no lanza; si lo hace, no se propaga ni se guarda su mensaje.
		return { ok: false, codigo: CODIGO_PROVEEDOR_FALLO, reintentable: true };
	} finally {
		clearTimeout(temporizador);
	}
}

function marcarError(repositorio: Repositorio, id: string, codigo: string, reintentable: boolean): Promise<boolean> {
	return marcar(repositorio, { p_id: id, p_resultado: 'error', p_error: codigo, p_reintentable: reintentable });
}

/** Verdadero si la base recogió la marca. Nunca lanza. */
async function marcar(repositorio: Repositorio, parametros: Record<string, unknown>): Promise<boolean> {
	try {
		const respuesta = await repositorio.marcar_correo(parametros);
		return respuesta.ok;
	} catch {
		return false;
	}
}
