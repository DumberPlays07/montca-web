/**
 * `POST /api/solicitud`: formulario de solicitudes de Contacte (spec 003, contracts/api-solicitud.md).
 *
 * La lógica vive en `src/lib/solicitudes/api-solicitud.ts`, donde se prueba sin Netlify. Esta Function
 * solo une la petición con las variables de Netlify (`SOLICITUDES_APPS_SCRIPT_URL`,
 * `SOLICITUDES_SECRETO` e `IP_HASH_PEPPER`) y con la versión de la política vigente.
 * `api-publica.mts` excluye esta ruta para que no la reciba ella.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { manejarSolicitud } from '../../src/lib/solicitudes/api-solicitud.ts';

export default async function solicitud(peticion: Request, contexto: Context): Promise<Response> {
	return manejarSolicitud(peticion, { ip: contexto.ip ?? '' }, {
		entorno: process.env,
		versionPrivacidad: textosLegalesGenerados.versionPrivacidad,
	});
}

export const config: Config = {
	path: '/api/solicitud',
};
