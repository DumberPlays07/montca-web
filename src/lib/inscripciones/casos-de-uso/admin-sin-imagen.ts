/**
 * `POST /api/admin/sin-imagen` (T151, US14, FR-108; contracts/api-admin.md): la lista «Sin permiso de imagen» que se
 * pasa a quienes llevan las redes sociales (T5).
 *
 * SOLO DE SERVIDOR. Lista blanca: nombre y equipo de cada jugador, nada más, aunque la base devolviera otra cosa.
 */
import { exito } from '../http.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin, errorDeRpc, lista, type AccionAdmin } from './admin-comun.ts';

export const accionSinImagen: AccionAdmin = async ({ webmasterId }, { repositorio }) => {
	const rpc = await repositorio.admin_sin_imagen({ p_webmaster: webmasterId, p_torneo: TORNEO_ACTUAL });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error);
	}
	return exito({ jugadores: lista(rpc.jugadores).map((jugador) => ({ nombre: jugador.nombre, equipo: jugador.equipo })) });
};

export const casoSinImagen = () => casoAdmin(accionSinImagen);
