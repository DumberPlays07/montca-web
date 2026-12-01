/**
 * C1 listo para enviar: la plantilla (`construirC1`) más el destinatario. Lo usan el envío inmediato de
 * `POST /api/equipos` y el reintento de la función programada, para que sean el mismo correo.
 */
import { construirC1, type DatosC1 } from './plantillas.ts';
import type { CorreoSaliente } from './proveedor.ts';

export function correoC1(datos: DatosC1 & { para: string }): CorreoSaliente {
	const { asunto, texto, html } = construirC1(datos);
	return { para: datos.para, asunto, texto, html, responderA: datos.responderA };
}
