/**
 * Endpoints públicos de inscripción, bajo `/api/` (contracts/api-publica.md).
 *
 * El reparto y las respuestas comunes viven en `src/lib/inscripciones/api-publica.ts`, donde se prueban
 * sin Netlify. Cada caso de uso se enchufa en `casos`.
 * La ruta de administración (`/api/admin/*`) es de `api-admin.mts` y la del formulario de solicitudes
 * (`/api/solicitud`, spec 003) es de `solicitud.mts`: las dos se excluyen aquí.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica, type CasoDeUso } from '../../src/lib/inscripciones/api-publica.ts';
import { casoAcceso } from '../../src/lib/inscripciones/casos-de-uso/acceso.ts';
import { casoCrearEquipo } from '../../src/lib/inscripciones/casos-de-uso/crear-equipo.ts';
import { casoEstadoVerificacion } from '../../src/lib/inscripciones/casos-de-uso/estado-verificacion.ts';
import { casoInscribirAdulto } from '../../src/lib/inscripciones/casos-de-uso/inscribir-adulto.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import { casoPanelCapitan } from '../../src/lib/inscripciones/casos-de-uso/panel-capitan.ts';
import { casoRecuperarGestion } from '../../src/lib/inscripciones/casos-de-uso/recuperar-gestion.ts';
import { casoReenviar } from '../../src/lib/inscripciones/casos-de-uso/reenviar.ts';
import { casoVerificar } from '../../src/lib/inscripciones/casos-de-uso/verificar.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';

let casoEquipos: CasoDeUso | undefined;

/**
 * El caso de uso se monta en la primera petición y dentro del reparto: un JSON legal roto es un `503`
 * registrado por `conRegistro`, no una excepción sin control al arrancar la Function.
 */
const equipos: CasoDeUso = (peticion) => {
	casoEquipos ??= casoCrearEquipo({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoEquipos(peticion);
};

const acceso: CasoDeUso = casoAcceso();

let casoAdulto: CasoDeUso | undefined;

/** Igual que `equipos`: se monta en la primera petición para que un JSON legal roto sea un `503` y no un fallo al arrancar. */
const jugadoresAdulto: CasoDeUso = (peticion) => {
	casoAdulto ??= casoInscribirAdulto({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoAdulto(peticion);
};

let casoMenor: CasoDeUso | undefined;

const inscripcionesMenor: CasoDeUso = (peticion) => {
	casoMenor ??= casoInscribirMenor({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoMenor(peticion);
};

let casoCodigo: CasoDeUso | undefined;

const verificarCodigo: CasoDeUso = (peticion) => {
	casoCodigo ??= casoVerificar({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoCodigo(peticion);
};

let casoCodigoNuevo: CasoDeUso | undefined;

const reenviarCodigo: CasoDeUso = (peticion) => {
	casoCodigoNuevo ??= casoReenviar({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoCodigoNuevo(peticion);
};

const estado: CasoDeUso = casoEstadoVerificacion();

const panel: CasoDeUso = casoPanelCapitan({ origen: (process.env.URL ?? '').trim() });

let casoRecuperar: CasoDeUso | undefined;

const recuperar: CasoDeUso = (peticion) => {
	casoRecuperar ??= casoRecuperarGestion({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoRecuperar(peticion);
};

export const casos: Record<string, CasoDeUso> = { equipos, acceso, 'jugadores/adulto': jugadoresAdulto, 'inscripciones/menor': inscripcionesMenor, 'inscripciones/menor/verificar': verificarCodigo, 'inscripciones/menor/reenviar': reenviarCodigo, 'inscripciones/menor/estado': estado, 'gestion/panel': panel, 'gestion/recuperar': recuperar };

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiPublica(peticion, { ip: contexto.ip, waitUntil: contexto.waitUntil?.bind(contexto) }, { entorno: process.env, casos });

export const config: Config = {
	path: '/api/*',
	excludedPath: ['/api/admin/*', '/api/solicitud'],
};
