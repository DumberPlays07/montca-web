/**
 * Reparto de rutas de la API de administración (`netlify/functions/api-admin.mts`,
 * contracts/api-admin.md).
 *
 * Exige `X-Montca-Panel: 1` y `Content-Type: application/json` (si no, `400`) y reparte por ruta. Cada caso de
 * uso recibe las cookies y el método: la sesión del webmaster la valida el caso de uso (`sesion-admin.ts`), que es
 * de donde sale quién es el webmaster, nunca del cuerpo. Misma forma de respuestas y de registro que `api-publica.ts`.
 */
import { hashearIp, type Entorno } from './codigos.ts';
import type { ContextoApi, PeticionApi } from './api-publica.ts';
import { leerConfiguracion, type Requisitos } from './configuracion.ts';
import {
	conRegistro,
	leerCuerpoJson,
	metodoNoPermitido,
	noDisponible,
	noEncontrada,
	peticionNoValida,
} from './http.ts';
import { leerCookies } from './sesion-admin.ts';

/** Lo que recibe un caso de uso del panel: lo de la API pública más el método y las cookies de la sesión. */
export interface PeticionAdmin extends PeticionApi {
	metodo: string;
	cookies: Record<string, string>;
}

export type CasoDeUsoAdmin = (peticion: PeticionAdmin) => Promise<Response>;

export interface OpcionesApiAdmin {
	entorno: Entorno;
	casos?: Readonly<Record<string, CasoDeUsoAdmin>>;
}

/**
 * Rutas bajo `/api/admin/`. `auth`: todas, porque la sesión pasa por Supabase Auth. `correo`: las que pueden enviar
 * correo (pago envía C6/C7; correos reenvía).
 */
export const RUTAS_ADMIN: Readonly<Record<string, Requisitos>> = {
	sesion: { auth: true },
	'sesion/mfa/alta': { auth: true },
	'sesion/mfa': { auth: true },
	panel: { auth: true },
	jugador: { auth: true },
	'sin-imagen': { auth: true },
	pago: { auth: true, correo: true },
	'equipo/renombrar': { auth: true },
	'jugador/sacar': { auth: true },
	'equipo/borrar': { auth: true },
	inscripciones: { auth: true },
	correos: { auth: true, correo: true },
	borrado: { auth: true },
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
	opciones: OpcionesApiAdmin,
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
			// Todas las rutas tienen el suyo (lo comprueba un test); si faltara, no se ha guardado nada.
			return noDisponible();
		}
		return caso({
			ruta,
			metodo: peticion.method,
			cookies: leerCookies(peticion.headers.get('cookie')),
			cuerpo,
			ipHash: hashearIp(contexto.ip, opciones.entorno),
			configuracion: resultado.configuracion,
		});
	});
}
