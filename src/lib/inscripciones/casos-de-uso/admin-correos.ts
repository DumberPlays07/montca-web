/**
 * `POST /api/admin/correos { accion: "listar" }` o `{ accion: "reenviar", id }` (T148, US14, FR-024, FR-072;
 * contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. Reenviar devuelve el correo a la cola; lo envía la tarea programada. C2 no se reenvía
 * (`correo_no_reenviable`): el código no se guarda y el tutor pide uno nuevo.
 */
import { datosMalFormados, exito } from '../http.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin, errorDeRpc, lista, objeto, type AccionAdmin } from './admin-comun.ts';
import { leerId } from './admin-jugador.ts';

export const accionCorreos: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const { accion } = cuerpo;
	if (accion !== 'listar' && accion !== 'reenviar') {
		return datosMalFormados({ accion: 'formato' });
	}
	const id = accion === 'reenviar' ? leerId(cuerpo.id) : null;
	if (accion === 'reenviar' && id === null) {
		return datosMalFormados({ id: 'formato' });
	}
	const rpc = await repositorio.admin_correos_fallidos({ p_webmaster: webmasterId, p_torneo: TORNEO_ACTUAL, p_accion: accion, p_id: id });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error, ['correo_no_reenviable']);
	}
	if (accion === 'listar') {
		return exito({
			correos: lista(rpc.correos).map((correo) => ({
				id: correo.id,
				tipo: correo.tipo,
				equipo: correo.equipo,
				jugador: correo.jugador,
				creadoEn: correo.creado_en,
				reenviable: correo.reenviable,
			})),
		});
	}
	const correo = objeto(rpc.correo);
	return exito({ correo: { id: correo.id, tipo: correo.tipo, estado: correo.estado } });
};

export const casoCorreos = () => casoAdmin(accionCorreos);
