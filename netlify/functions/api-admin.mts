/**
 * Endpoints del panel de webmaster, bajo `/api/admin/` (contracts/api-admin.md).
 *
 * El reparto y las comprobaciones comunes (`X-Montca-Panel: 1`, `Content-Type: application/json`) viven en
 * `src/lib/inscripciones/api-admin.ts`; la sesión, en `sesion-admin.ts`. Cada caso de uso se enchufa aquí; una ruta
 * sin caso responde `501`.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiAdmin, type CasoDeUsoAdmin } from '../../src/lib/inscripciones/api-admin.ts';
import { casoBorrado } from '../../src/lib/inscripciones/casos-de-uso/admin-borrado.ts';
import { casoCorreos } from '../../src/lib/inscripciones/casos-de-uso/admin-correos.ts';
import { casoBorrarEquipo, casoRenombrarEquipo } from '../../src/lib/inscripciones/casos-de-uso/admin-equipo.ts';
import { casoCambiarInscripciones } from '../../src/lib/inscripciones/casos-de-uso/admin-inscripciones.ts';
import { casoDetalleJugador, casoSacarJugador } from '../../src/lib/inscripciones/casos-de-uso/admin-jugador.ts';
import { casoMarcarPago } from '../../src/lib/inscripciones/casos-de-uso/admin-pago.ts';
import { casoPanel } from '../../src/lib/inscripciones/casos-de-uso/admin-panel.ts';
import { casoSinImagen } from '../../src/lib/inscripciones/casos-de-uso/admin-sin-imagen.ts';
import { casoMfa, casoMfaAlta, casoSesion } from '../../src/lib/inscripciones/casos-de-uso/admin-sesion.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';

let casoPago: CasoDeUsoAdmin | undefined;

/** Se monta en la primera petición, como en `api-publica.mts`: un JSON legal roto es un `503` y no un fallo al arrancar. */
const pago: CasoDeUsoAdmin = (peticion) => {
	casoPago ??= casoMarcarPago({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
	return casoPago(peticion);
};

const casos: Record<string, CasoDeUsoAdmin> = {
	sesion: casoSesion(),
	'sesion/mfa/alta': casoMfaAlta(),
	'sesion/mfa': casoMfa(),
	panel: casoPanel(),
	jugador: casoDetalleJugador(),
	'sin-imagen': casoSinImagen(),
	pago,
	'equipo/renombrar': casoRenombrarEquipo(),
	'jugador/sacar': casoSacarJugador(),
	'equipo/borrar': casoBorrarEquipo(),
	inscripciones: casoCambiarInscripciones(),
	correos: casoCorreos(),
	borrado: casoBorrado(),
};

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiAdmin(peticion, { ip: contexto.ip }, { entorno: process.env, casos });

export const config: Config = {
	path: '/api/admin/*',
};
