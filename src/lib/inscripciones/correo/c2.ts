/**
 * C2 listo para enviar: la plantilla (`construirC2`) más el destinatario. Solo se envía al momento: el código en
 * claro no se guarda, así que la función programada no puede volver a construirlo (research R7).
 */
import { construirC2, type DatosC2 } from './plantillas.ts';
import type { CorreoSaliente } from './proveedor.ts';

export function correoC2(datos: DatosC2 & { para: string }): CorreoSaliente {
	const { asunto, texto, html } = construirC2(datos);
	return { para: datos.para, asunto, texto, html, responderA: datos.responderA };
}
