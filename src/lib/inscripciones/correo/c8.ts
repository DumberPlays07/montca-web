/**
 * C8 listo para enviar: la plantilla (`construirC8`) más el destinatario. Lo usan el envío de
 * `POST /api/gestion/recuperar` y el reintento de la función programada, para que sean el mismo correo.
 */
import { construirC8, type DatosC8 } from './plantillas.ts';
import type { CorreoSaliente } from './proveedor.ts';

export function correoC8(datos: DatosC8 & { para: string }): CorreoSaliente {
	const { asunto, texto, html } = construirC8(datos);
	return { para: datos.para, asunto, texto, html, responderA: datos.responderA };
}
