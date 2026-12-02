/**
 * C4 o C5 listo para enviar: la plantilla más el destinatario. Lo usan el envío inmediato de las Functions y el
 * reintento de la función programada, para que sean el mismo correo.
 */
import { construirC4, construirC5, type DatosPago } from './plantillas.ts';
import type { CorreoSaliente } from './proveedor.ts';

const PLANTILLAS = { C4: construirC4, C5: construirC5 } as const;

export function correoDePago(tipo: keyof typeof PLANTILLAS, datos: DatosPago & { para: string }): CorreoSaliente {
	const { asunto, texto, html } = PLANTILLAS[tipo](datos);
	return { para: datos.para, asunto, texto, html, responderA: datos.responderA };
}
