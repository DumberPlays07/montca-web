/**
 * Proveedor de correo Brevo (research R6, contracts/correos.md). Solo `fetch`, sin SDK (R13).
 *
 * Confirmado en la documentación oficial el 01/12/2026
 * (https://developers.brevo.com/reference/sendtransacemail):
 * - Punto de acceso: `POST https://api.brevo.com/v3/smtp/email`.
 * - La clave va en la cabecera `api-key`.
 * - Cuerpo: `sender.email`, `to[].email`, `subject`, `htmlContent`, `textContent`, `replyTo.email`.
 * - Éxito: `201 { messageId }` (`202` si se programa).
 * - Seguimiento: la API NO tiene un interruptor por envío. Solo existe `removeTrackingPixel` por
 *   destinatario y es de Enterprise (en otros planes se ignora); `contactPixelTrackingConsent`
 *   solo anonimiza si la cuenta tiene activada esa función. Por eso la implementación no intenta
 *   desactivar nada: el seguimiento queda en el modo anónimo de la cuenta (R6).
 * - Errores: el punto de acceso solo documenta `400 { code, message }` (por ejemplo `invalid_parameter`,
 *   `not_enough_credits`, `Insufficient credits`, `unauthorized`).
 * - Revisado el 20/12/2026 (T219): la documentación general (https://developers.brevo.com/docs/how-it-works)
 *   da `402 Payment Required` = «la cuenta necesita activación o más créditos», `not_enough_credits` =
 *   «créditos insuficientes» y `429` = límite de peticiones por segundo u hora (cabeceras
 *   `x-sib-ratelimit-*`, /docs/api-limits y /docs/limit-headers). NINGUNA página dice qué responde este
 *   punto de acceso al llegar al **límite diario** del plan gratuito. Por eso se reintenta con cualquiera
 *   de las tres señales (402, 429 o código de sin créditos); falta verlo con la cuenta real.
 *
 * Nunca lanza y nunca devuelve ni registra el destinatario, el cuerpo, la clave ni el `message`
 * del proveedor (puede repetir la dirección): solo un código corto (FR-091).
 */
import type { CorreoSaliente, ProveedorCorreo, ResultadoEnvio } from './proveedor.ts';
import { limitarTiempo } from '../../tiempo-maximo.ts';

const PUNTO_DE_ACCESO = 'https://api.brevo.com/v3/smtp/email';

/** Tiempo máximo del envío dentro de la petición del usuario; si no llega, pasa a la cola (research R7). */
const TIEMPO_MAXIMO_MS = 3_000;

/** Códigos del proveedor que significan «sin cupo»: el correo sale cuando haya (cola, R6). */
const CODIGOS_SIN_CUPO: readonly string[] = ['not_enough_credits', 'Insufficient credits'];

/** Un código del proveedor solo se copia si parece un identificador, no una frase con datos. */
const FORMATO_CODIGO = /^[A-Za-z_]{1,40}$/;

export interface ConfiguracionBrevo {
	apiKey: string;
	remitente: string;
	/** Solo para las pruebas: por defecto, el `fetch` del entorno. */
	peticion?: typeof fetch;
}

export function proveedorBrevo(configuracion: ConfiguracionBrevo): ProveedorCorreo {
	return {
		async enviar(correo: CorreoSaliente): Promise<ResultadoEnvio> {
			const peticion = configuracion.peticion ?? fetch;
			let respuesta: Response;
			const tiempo = limitarTiempo(TIEMPO_MAXIMO_MS);
			try {
				respuesta = await peticion(PUNTO_DE_ACCESO, {
					method: 'POST',
					headers: {
						'api-key': configuracion.apiKey,
						'content-type': 'application/json',
						accept: 'application/json',
					},
					body: JSON.stringify({
						sender: { email: configuracion.remitente },
						to: [{ email: correo.para }],
						subject: correo.asunto,
						htmlContent: correo.html,
						textContent: correo.texto,
						replyTo: { email: correo.responderA },
					}),
					signal: tiempo.signal,
				});
			} catch {
				// Sin red o tiempo agotado: no se copia el mensaje, que podría llevar la dirección.
				return { ok: false, codigo: 'red', reintentable: true };
			} finally {
				tiempo.cancelar();
			}
			if (respuesta.ok) {
				return { ok: true };
			}
			return clasificarFallo(respuesta);
		},
	};
}

async function clasificarFallo(respuesta: Response): Promise<ResultadoEnvio> {
	const estado = respuesta.status;
	const codigoProveedor = await leerCodigo(respuesta);
	const sinCupo = codigoProveedor !== null && CODIGOS_SIN_CUPO.includes(codigoProveedor);
	const reintentable = estado === 402 || estado === 429 || estado >= 500 || sinCupo;
	return { ok: false, codigo: codigoProveedor ?? `http_${estado}`, reintentable };
}

/** El `code` de un error `400/401/403` de Brevo, o `null` si no viene o no tiene forma de código. */
async function leerCodigo(respuesta: Response): Promise<string | null> {
	try {
		const cuerpo = (await respuesta.json()) as { code?: unknown };
		if (typeof cuerpo.code !== 'string') {
			return null;
		}
		// «Insufficient credits» lleva un espacio: se acepta solo si es uno de los códigos conocidos.
		return FORMATO_CODIGO.test(cuerpo.code) || CODIGOS_SIN_CUPO.includes(cuerpo.code) ? cuerpo.code : null;
	} catch {
		return null;
	}
}
