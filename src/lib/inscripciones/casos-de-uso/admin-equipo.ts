/**
 * `POST /api/admin/equipo/renombrar { equipoId, nombre }` (FR-067, FR-010) y `POST /api/admin/equipo/borrar
 * { equipoId }` (FR-069) (T148, US14, contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. El nombre se limpia y se normaliza como al crear el equipo (research R13); el repetido y el
 * ofensivo los decide la RPC con las mismas reglas.
 */
import { datosMalFormados, exito } from '../http.ts';
import { leerNombre, type Campos } from '../lectura-peticion.ts';
import { normalizarNombre } from '../normalizar.ts';
import { casoAdmin, equipoDelPanel, errorDeRpc, objeto, type AccionAdmin } from './admin-comun.ts';
import { leerId } from './admin-jugador.ts';

export const accionRenombrarEquipo: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const equipoId = leerId(cuerpo.equipoId);
	if (equipoId === null) {
		return datosMalFormados({ equipoId: 'formato' });
	}
	const campos: Campos = {};
	const nombre = leerNombre(cuerpo.nombre, 'nombre', campos);
	if (nombre === null) {
		return datosMalFormados(campos);
	}
	const rpc = await repositorio.admin_renombrar_equipo({
		p_webmaster: webmasterId,
		p_equipo: equipoId,
		p_nombre: nombre,
		p_nombre_norm: normalizarNombre(nombre),
	});
	if (!rpc.ok) {
		return errorDeRpc(rpc.error, ['nombre_repetido', 'nombre_ofensivo']);
	}
	return exito({ equipo: equipoDelPanel(objeto(rpc.equipo)) });
};

export const accionBorrarEquipo: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const equipoId = leerId(cuerpo.equipoId);
	if (equipoId === null) {
		return datosMalFormados({ equipoId: 'formato' });
	}
	const rpc = await repositorio.admin_borrar_equipo({ p_webmaster: webmasterId, p_equipo: equipoId });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error);
	}
	const categoria = objeto(rpc.categoria);
	return exito({ equipoId: rpc.equipo_id, categoria: { id: categoria.id, equipos: categoria.equipos, maxEquipos: categoria.max_equipos } });
};

export const casoRenombrarEquipo = () => casoAdmin(accionRenombrarEquipo);
export const casoBorrarEquipo = () => casoAdmin(accionBorrarEquipo);
