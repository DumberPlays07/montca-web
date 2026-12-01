/**
 * Endpoints públicos de inscripción, bajo `/api/` (contracts/api-publica.md).
 *
 * El reparto y las respuestas comunes viven en `src/lib/inscripciones/api-publica.ts`, donde se prueban
 * sin Netlify. Cada caso de uso se enchufa en `casos` cuando existe; una ruta sin caso responde `501`.
 * La ruta de administración (`/api/admin/*`) es de `api-admin.mts` y se excluye aquí.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica, type CasoDeUso } from '../../src/lib/inscripciones/api-publica.ts';
import { casoCrearEquipo } from '../../src/lib/inscripciones/casos-de-uso/crear-equipo.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';

/**
 * El torneo de esta edición: es el `id` del YAML del evento y la clave de `datosEvento` en el JSON legal.
 * Las Functions no leen el YAML (`yaml` es una `devDependency`), así que el identificador se escribe aquí.
 * Una edición nueva cambia este valor y la semilla del torneo a la vez.
 */
const TORNEO = 'torneig-nadal-2026';

let casoEquipos: CasoDeUso | undefined;

/**
 * El caso de uso se monta en la primera petición y dentro del reparto: un JSON legal roto es un `503`
 * registrado por `conRegistro`, no una excepción sin control al arrancar la Function.
 */
const equipos: CasoDeUso = (peticion) => {
	casoEquipos ??= casoCrearEquipo({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO,
		origen: (process.env.URL ?? '').trim(),
		// TODO: C1 llega con la plantilla de la US3 (T069) y C4 con la de la US13; hasta entonces las filas quedan `pendiente`.
		construirCorreo: {},
	});
	return casoEquipos(peticion);
};

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiPublica(peticion, { ip: contexto.ip }, { entorno: process.env, casos: { equipos } });

export const config: Config = {
	path: '/api/*',
	excludedPath: '/api/admin/*',
};
