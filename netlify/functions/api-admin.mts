/**
 * Endpoints del panel de webmaster, bajo `/api/admin/` (contracts/api-admin.md).
 *
 * El reparto y las comprobaciones comunes (`X-Montca-Panel: 1`, `Content-Type: application/json`) viven en
 * `src/lib/inscripciones/api-admin.ts`; la sesión, en `sesion-admin.ts`. Cada caso de uso se enchufa aquí; una ruta
 * sin caso responde `501`.
 */
import { manejarApiAdmin, type CasoDeUsoAdmin } from '../../src/lib/inscripciones/api-admin.ts';
import { casoCorreos } from '../../src/lib/inscripciones/casos-de-uso/admin-correos.ts';
import { casoBorrarEquipo, casoRenombrarEquipo } from '../../src/lib/inscripciones/casos-de-uso/admin-equipo.ts';
import { casoCambiarInscripciones } from '../../src/lib/inscripciones/casos-de-uso/admin-inscripciones.ts';
import { casoDetalleJugador, casoSacarJugador } from '../../src/lib/inscripciones/casos-de-uso/admin-jugador.ts';
import { casoMarcarPago } from '../../src/lib/inscripciones/casos-de-uso/admin-pago.ts';
import { casoPanel } from '../../src/lib/inscripciones/casos-de-uso/admin-panel.ts';
import { casoSinImagen } from '../../src/lib/inscripciones/casos-de-uso/admin-sin-imagen.ts';
import { casoMfa, casoMfaAlta, casoSesion } from '../../src/lib/inscripciones/casos-de-uso/admin-sesion.ts';
import type { Config, Context } from '../../src/lib/inscripciones/netlify-tipos.ts';

const casos: Record<string, CasoDeUsoAdmin> = {
	sesion: casoSesion(),
	'sesion/mfa/alta': casoMfaAlta(),
	'sesion/mfa': casoMfa(),
	panel: casoPanel(),
	jugador: casoDetalleJugador(),
	'sin-imagen': casoSinImagen(),
	pago: casoMarcarPago(),
	'equipo/renombrar': casoRenombrarEquipo(),
	'jugador/sacar': casoSacarJugador(),
	'equipo/borrar': casoBorrarEquipo(),
	inscripciones: casoCambiarInscripciones(),
	correos: casoCorreos(),
};

export default async (peticion: Request, contexto: Context): Promise<Response> =>
	manejarApiAdmin(peticion, { ip: contexto.ip }, { entorno: process.env, casos });

export const config: Config = {
	path: '/api/admin/*',
};
