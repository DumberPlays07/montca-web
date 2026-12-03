/**
 * Lo común a los casos de uso del panel de webmaster (T148, US14, contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. `casoAdmin` envuelve cada acción: valida la sesión (dos pasos y tabla `webmaster`), pasa a la
 * acción el id del webmaster que sale de la sesión (nunca del cuerpo) y devuelve las cookies renovadas si hizo falta
 * renovar el token. `errorDeRpc` traduce los errores de las RPC de administración a la respuesta del contrato.
 */
import type { CasoDeUsoAdmin, PeticionAdmin } from '../api-admin.ts';
import type { Configuracion } from '../configuracion.ts';
import { errorDeNegocio, noDisponible, noEncontrada, peticionNoValida } from '../http.ts';
import { esObjeto } from '../lectura-peticion.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';
import { clienteAuth, conCookies, exigirSesion, type DependenciasSesion } from '../sesion-admin.ts';

export interface EntradaAdmin {
	cuerpo: Record<string, unknown>;
	/** De la sesión. */
	webmasterId: string;
	configuracion: Configuracion;
}

export type AccionAdmin = (entrada: EntradaAdmin, dependencias: { repositorio: Repositorio }) => Promise<Response>;

/** El cliente de Auth y el repositorio de una petición, a partir de su configuración. */
export function dependenciasAdmin(configuracion: Configuracion): DependenciasSesion {
	return {
		auth: clienteAuth({ url: configuracion.supabaseUrl, clavePublica: configuracion.clavePublica ?? '' }),
		repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
	};
}

/** Ejecuta la acción con la sesión ya validada. */
export async function conSesionAdmin(peticion: PeticionAdmin, dependencias: DependenciasSesion, accion: AccionAdmin): Promise<Response> {
	const sesion = await exigirSesion({ cookies: peticion.cookies }, dependencias);
	if (!sesion.ok) {
		return sesion.respuesta;
	}
	const respuesta = await accion(
		{ cuerpo: peticion.cuerpo, webmasterId: sesion.webmasterId, configuracion: peticion.configuracion },
		{ repositorio: dependencias.repositorio },
	);
	return conCookies(respuesta, sesion.cookies);
}

/** La acción lista para `manejarApiAdmin`. `crear` solo cambia en las pruebas. */
export function casoAdmin(accion: AccionAdmin, crear: (configuracion: Configuracion) => DependenciasSesion = dependenciasAdmin): CasoDeUsoAdmin {
	return (peticion) => conSesionAdmin(peticion, crear(peticion.configuracion), accion);
}

/**
 * Un error de una RPC de administración como respuesta. `admitidos` son los códigos de negocio que esa RPC puede
 * dar (salen tal cual, con su HTTP); `no_encontrado`, `peticion_no_valida` y `no_autorizado` valen para todas.
 * Cualquier otro es un fallo del servidor.
 */
export function errorDeRpc(error: string, admitidos: readonly string[] = []): Response {
	if (error === 'no_encontrado') {
		return noEncontrada();
	}
	if (error === 'peticion_no_valida') {
		return peticionNoValida();
	}
	if (error === 'no_autorizado' || admitidos.includes(error)) {
		return errorDeNegocio(error);
	}
	return noDisponible();
}

/** Un objeto de la respuesta de la RPC, o `{}` si no lo es (la lista blanca que sigue no deja pasar nada raro). */
export function objeto(valor: unknown): Record<string, unknown> {
	return esObjeto(valor) ? valor : {};
}

export function lista(valor: unknown): Record<string, unknown>[] {
	return Array.isArray(valor) ? valor.map(objeto) : [];
}

/** Un equipo del panel, con los nombres del contrato (api-admin.md, `POST /api/admin/panel`). */
export function equipoDelPanel(equipo: Record<string, unknown>) {
	return {
		id: equipo.id,
		nombre: equipo.nombre,
		estado: equipo.estado,
		minimo: equipo.minimo,
		maximo: equipo.maximo,
		inscritos: equipo.inscritos,
		pagados: equipo.pagados,
		destacado: equipo.destacado,
		jugadores: lista(equipo.jugadores).map((jugador) => {
			const contacto = esObjeto(jugador.contacto)
				? { contacto: { correo: jugador.contacto.correo, telefono: jugador.contacto.telefono, tutor: jugador.contacto.tutor } }
				: {};
			return {
				id: jugador.id,
				nombre: jugador.nombre,
				estado: jugador.estado,
				pagado: jugador.pagado,
				esCapitan: jugador.es_capitan,
				confirmacionEnviada: jugador.confirmacion_enviada,
				...contacto,
			};
		}),
	};
}
