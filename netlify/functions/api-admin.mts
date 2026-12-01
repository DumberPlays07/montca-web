/**
 * Endpoints del panel de webmaster, bajo `/api/admin/` (contracts/api-admin.md).
 *
 * Esqueleto: exige `X-Montca-Panel: 1` y `Content-Type: application/json`. La sesión con segundo
 * paso y las acciones se añaden en sus tareas; el reparto vive en `src/lib/inscripciones/api-admin.ts`.
 */
import { manejarApiAdmin } from '../../src/lib/inscripciones/api-admin.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiAdmin(peticion, { ip: contexto.ip }, { entorno: process.env });

export const config: Config = {
	path: '/api/admin/*',
};
