/**
 * Endpoints públicos de inscripción, bajo `/api/` (contracts/api-publica.md).
 *
 * Esqueleto: el reparto y las respuestas comunes viven en `src/lib/inscripciones/api-publica.ts`,
 * donde se prueban sin Netlify. Los casos de uso se añaden en `casos` cuando existan. La ruta de
 * administración (`/api/admin/*`) es de `api-admin.mts` y se excluye aquí.
 */
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiPublica(peticion, { ip: contexto.ip }, { entorno: process.env });

export const config: Config = {
	path: '/api/*',
	excludedPath: '/api/admin/*',
};
