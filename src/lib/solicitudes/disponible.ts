/**
 * Si el formulario de solicitudes se publica o no (spec 003, FR-016), y adónde llevan los botones de presupuesto.
 *
 * El formulario solo sirve con el Apps Script montado y sus dos variables en Netlify: sin ellas, enviar daría siempre
 * error. Por eso se decide al construir: si falta alguna, Contacte se queda con WhatsApp y el correo. Al ponerlas hay que
 * volver a publicar (`docs/guia-solicitudes-apps-script.md`, paso 8).
 *
 * Aquí solo se mira si las variables existen. Su valor no se devuelve, no se escribe en ningún registro y no llega a
 * `dist/` (lo comprueba `scripts/solicitudes.dist-test.ts`). Se llama desde el servidor de Astro con `process.env`; nunca
 * con `import.meta.env`, que copiaría el valor en el código construido.
 */
import type { IdActividad, IdTipo } from './catalogo.ts';

export const VARIABLES_FORMULARIO = ['SOLICITUDES_APPS_SCRIPT_URL', 'SOLICITUDES_SECRETO'] as const;

/** `true` solo si las dos variables tienen algo escrito, con el mismo criterio que la Function. */
export function formularioDisponible(entorno: Record<string, string | undefined>): boolean {
	return VARIABLES_FORMULARIO.every((nombre) => (entorno[nombre] ?? '').trim() !== '');
}

export interface Preseleccion {
	tipus?: IdTipo;
	activitat?: IdActividad;
}

/**
 * Enlace de un botón de presupuesto. Con el formulario, a su ancla y con lo que ya se sabe elegido; sin él, a Contacte
 * sin más, donde están WhatsApp y el correo.
 */
export function enlaceSolicitud(rutaContacto: string, preseleccion: Preseleccion, disponible: boolean): string {
	if (!disponible) {
		return rutaContacto;
	}
	const parametros = new URLSearchParams({ ...preseleccion }).toString();
	return `${rutaContacto}${parametros === '' ? '' : `?${parametros}`}#formulari`;
}
