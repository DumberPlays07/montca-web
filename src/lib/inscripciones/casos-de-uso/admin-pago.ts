/**
 * `POST /api/admin/pago { jugadorId, pagado }` (T148, US14, FR-063, FR-066, FR-071; contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. La RPC cambia el estado, anota en `pago_historial` y, la primera vez que se marca, encola C6
 * (menor) o C7 (adulto). Esos correos los envía la tarea programada cuando existan sus plantillas (US15, US16): aquí
 * no se envía nada. Devuelve el jugador ya actualizado; `confirmacionEnviada` dice al panel si la próxima vez tiene
 * que pedir confirmación (diseno.md S8, O5).
 */
import { datosMalFormados, exito } from '../http.ts';
import { casoAdmin, errorDeRpc, objeto, type AccionAdmin } from './admin-comun.ts';
import { leerId } from './admin-jugador.ts';

export const accionMarcarPago: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const jugadorId = leerId(cuerpo.jugadorId);
	if (jugadorId === null) {
		return datosMalFormados({ jugadorId: 'formato' });
	}
	if (typeof cuerpo.pagado !== 'boolean') {
		return datosMalFormados({ pagado: 'formato' });
	}
	const rpc = await repositorio.admin_marcar_pago({ p_webmaster: webmasterId, p_jugador: jugadorId, p_pagado: cuerpo.pagado });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error, ['jugador_no_verificado']);
	}
	const jugador = objeto(rpc.jugador);
	return exito({
		jugador: { id: jugador.id, estado: jugador.estado, pagado: jugador.pagado, confirmacionEnviada: jugador.confirmacion_enviada },
	});
};

export const casoMarcarPago = () => casoAdmin(accionMarcarPago);
