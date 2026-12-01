/**
 * Reparto de rutas de la API de administración (`netlify/functions/api-admin.mts`,
 * contracts/api-admin.md).
 *
 * ESQUELETO: exige `X-Montca-Panel: 1` y `Content-Type: application/json` (si no, `400`), reparte
 * por ruta y todavía no valida la sesión del webmaster ni toca la base. Misma forma de respuestas
 * y de registro que `api-publica.ts`.
 */
import { hashearIp } from './codigos.ts';
import type { CasoDeUso, ContextoApi, OpcionesApi } from './api-publica.ts';
import { leerConfiguracion, type Requisitos } from './configuracion.ts';
import {
	conRegistro,
	leerCuerpoJson,
	metodoNoPermitido,
	noDisponible,
	noEncontrada,
	noImplementado,
	peticionNoValida,
} from './http.ts';

export type CasoDeUsoAdmin = CasoDeUso;

/** Rutas bajo `/api/admin/`. `correo`: las que pueden enviar correo (pago envía C6/C7; correos reenvía). */
export const RUTAS_ADMIN: Readonly<Record<string, Requisitos>> = {
	sesion: {},
	'sesion/mfa/alta': {},
	'sesion/mfa': {},
	panel: {},
	jugador: {},
	'sin-imagen': {},
	pago: { correo: true },
	'equipo/renombrar': {},
	'jugador/sacar': {},
	'equipo/borrar': {},
	inscripciones: {},
	correos: { correo: true },
	borrado: {},
};

const PREFIJO = '/api/admin/';
const ENDPOINT_DESCONOCIDO = 'admin/desconocido';
const CABECERA_PANEL = 'x-montca-panel';

function rutaDe(peticion: Request): string | null {
	const { pathname } = new URL(peticion.url);
	if (!pathname.startsWith(PREFIJO)) {
		return null;
	}
	const ruta = pathname.slice(PREFIJO.length).replace(/\/+$/, '');
	return Object.hasOwn(RUTAS_ADMIN, ruta) ? ruta : null;
}

/** `POST` en todas; la sesión también admite `DELETE` para cerrarla (api-admin.md). */
function metodoPermitido(ruta: string, metodo: string): boolean {
	return metodo === 'POST' || (ruta === 'sesion' && metodo === 'DELETE');
}

export async function manejarApiAdmin(
	peticion: Request,
	contexto: ContextoApi,
	opciones: OpcionesApi,
): Promise<Response> {
	const ruta = rutaDe(peticion);
	return conRegistro(ruta === null ? ENDPOINT_DESCONOCIDO : `admin/${ruta}`, async () => {
		if (ruta === null) {
			return noEncontrada();
		}
		if (!metodoPermitido(ruta, peticion.method)) {
			return metodoNoPermitido();
		}
		// Una cabecera propia que un formulario de otro sitio no puede añadir sin permiso (api-admin.md).
		if (peticion.headers.get(CABECERA_PANEL) !== '1') {
			return peticionNoValida();
		}
		const resultado = leerConfiguracion(opciones.entorno, RUTAS_ADMIN[ruta]);
		if (!resultado.ok || contexto.ip.trim() === '') {
			return noDisponible();
		}
		let cuerpo: Record<string, unknown> = {};
		if (peticion.method === 'POST') {
			const leido = await leerCuerpoJson(peticion, { exigirJson: true });
			if (!leido.ok) {
				return leido.respuesta;
			}
			cuerpo = leido.cuerpo;
		} else if (!(peticion.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
			// `DELETE` de la sesión: sin cuerpo, pero con el mismo `Content-Type` que el resto.
			return peticionNoValida();
		}
		const caso = opciones.casos?.[ruta];
		if (caso === undefined) {
			return noImplementado();
		}
		return caso({
			ruta,
			cuerpo,
			ipHash: hashearIp(contexto.ip, opciones.entorno),
			configuracion: resultado.configuracion,
		});
	});
}
