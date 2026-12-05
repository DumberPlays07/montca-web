/**
 * `POST /api/admin/borrado { tipo, confirmacion }` (T182, US19, FR-081 a FR-084; contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. El webmaster sale de la sesión. La fecha, que el borrado de inscripciones esté hecho antes del de
 * registros y que la confirmación sea el nombre exacto del torneo lo decide la base, en la misma transacción que borra:
 * la confirmación viaja tal cual.
 */
import { datosMalFormados, errorDeNegocio, exito } from '../http.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin, errorDeRpc, type AccionAdmin } from './admin-comun.ts';

export const accionBorrado: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const { tipo, confirmacion } = cuerpo;
	if (tipo !== 'inscripciones' && tipo !== 'registros') {
		return datosMalFormados({ tipo: 'formato' });
	}
	if (typeof confirmacion !== 'string') {
		return datosMalFormados({ confirmacion: 'formato' });
	}

	const borrar = tipo === 'inscripciones' ? repositorio.admin_borrar_datos_inscripcion : repositorio.admin_borrar_registros_autorizacion;
	const rpc = await borrar({ p_webmaster: webmasterId, p_torneo: TORNEO_ACTUAL, p_confirmacion: confirmacion });
	if (!rpc.ok) {
		if (rpc.error === 'plazo_no_cumplido') {
			return errorDeNegocio(rpc.error, { disponibleDesde: rpc.disponible_desde });
		}
		return errorDeRpc(rpc.error, ['confirmacion_incorrecta', 'inscripciones_sin_borrar']);
	}
	return exito({});
};

export const casoBorrado = () => casoAdmin(accionBorrado);
