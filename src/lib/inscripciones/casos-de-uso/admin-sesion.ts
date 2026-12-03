/**
 * Las rutas de la sesión del panel (T148 y T150, contracts/api-admin.md «Sesión»): `POST` y `DELETE
 * /api/admin/sesion`, `POST /api/admin/sesion/mfa/alta` y `POST /api/admin/sesion/mfa`. La lógica está en
 * `sesion-admin.ts`; aquí solo se enchufa a `manejarApiAdmin`.
 */
import type { CasoDeUsoAdmin } from '../api-admin.ts';
import type { Configuracion } from '../configuracion.ts';
import { altaMfa, cerrarSesion, iniciarSesion, verificarMfa, type DependenciasSesion } from '../sesion-admin.ts';
import { dependenciasAdmin } from './admin-comun.ts';

type Crear = (configuracion: Configuracion) => DependenciasSesion;

/** `POST` entra con contraseña; `DELETE` sale. */
export function casoSesion(crear: Crear = dependenciasAdmin): CasoDeUsoAdmin {
	return async (peticion) => {
		const dependencias = crear(peticion.configuracion);
		return peticion.metodo === 'DELETE'
			? cerrarSesion({ cookies: peticion.cookies }, dependencias)
			: iniciarSesion({ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash }, dependencias);
	};
}

export function casoMfaAlta(crear: Crear = dependenciasAdmin): CasoDeUsoAdmin {
	return async (peticion) => altaMfa({ cookies: peticion.cookies }, crear(peticion.configuracion));
}

export function casoMfa(crear: Crear = dependenciasAdmin): CasoDeUsoAdmin {
	return async (peticion) =>
		verificarMfa({ cuerpo: peticion.cuerpo, cookies: peticion.cookies, ipHash: peticion.ipHash }, crear(peticion.configuracion));
}
