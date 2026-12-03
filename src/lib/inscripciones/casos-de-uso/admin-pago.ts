/**
 * `POST /api/admin/pago { jugadorId, pagado }` (T148, T158 y T161, US14 a US16, FR-061 a FR-063, FR-066, FR-071;
 * contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. La RPC cambia el estado, anota en `pago_historial` y, **solo la primera vez que se marca**,
 * encola C6 (menor) o C7 (adulto) y devuelve lo que hace falta para construirlo. Aquí se envía al momento; si no
 * sale, la fila queda para la función programada y el pago sigue marcado. Devuelve el jugador ya actualizado;
 * `confirmacionEnviada` dice al panel si la próxima vez tiene que pedir confirmación (diseno.md S8, O5).
 */
import { correoDeConfirmacion } from '../correo/confirmacion.ts';
import { despachar } from '../correo/despachar.ts';
import { esFila } from '../correo/fila.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from '../correo/proveedor.ts';
import { datosMalFormados, exito, noDisponible } from '../http.ts';
import type { TextosLegales } from '../textos-legales.ts';
import { casoAdmin, errorDeRpc, objeto, type AccionAdmin } from './admin-comun.ts';
import { leerId } from './admin-jugador.ts';

export interface OpcionesMarcarPago {
	/** De aquí salen el nombre, las fechas y el lugar del evento. */
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify), para el enlace a la política en el pie. */
	origen: string;
	/** Solo para las pruebas: un proveedor que la prueba puede leer. */
	proveedor?: ProveedorCorreo;
}

export function accionMarcarPago(opciones: OpcionesMarcarPago): AccionAdmin {
	return async ({ cuerpo, webmasterId, configuracion }, { repositorio }) => {
		const jugadorId = leerId(cuerpo.jugadorId);
		if (jugadorId === null) {
			return datosMalFormados({ jugadorId: 'formato' });
		}
		if (typeof cuerpo.pagado !== 'boolean') {
			return datosMalFormados({ pagado: 'formato' });
		}
		// Antes de marcar: si algo de esto falla, mejor un 503 sin haber cambiado nada.
		const datosEvento = opciones.textosLegales.datosEvento[opciones.torneo];
		if (datosEvento === undefined) {
			return noDisponible();
		}
		// La ruta ya exige el correo (api-admin.ts); sin él, la confirmación se queda en la cola.
		const { correo } = configuracion;
		const envio = correo === null ? null : { responderA: correo.responderA, proveedor: opciones.proveedor ?? crearProveedorCorreo(correo) };

		const rpc = await repositorio.admin_marcar_pago({ p_webmaster: webmasterId, p_jugador: jugadorId, p_pagado: cuerpo.pagado });
		if (!rpc.ok) {
			return errorDeRpc(rpc.error, ['jugador_no_verificado']);
		}

		// La base solo devuelve un correo la primera vez que se marca (FR-063).
		if (envio !== null && Array.isArray(rpc.correos)) {
			for (const fila of rpc.correos) {
				if (esFila(fila) && typeof fila.id === 'string' && (fila.tipo === 'C6' || fila.tipo === 'C7')) {
					const tipo = fila.tipo;
					await despachar({
						repositorio,
						proveedor: envio.proveedor,
						id: fila.id,
						construir: () => correoDeConfirmacion(tipo, fila, { origen: opciones.origen, responderA: envio.responderA, datosEvento }),
					});
				}
			}
		}

		const jugador = objeto(rpc.jugador);
		return exito({
			jugador: { id: jugador.id, estado: jugador.estado, pagado: jugador.pagado, confirmacionEnviada: jugador.confirmacion_enviada },
		});
	};
}

export const casoMarcarPago = (opciones: OpcionesMarcarPago) => casoAdmin(accionMarcarPago(opciones));
