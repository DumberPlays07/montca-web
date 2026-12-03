/**
 * `POST /api/admin/jugador { jugadorId }` (detalle, FR-089, FR-090) y `POST /api/admin/jugador/sacar { jugadorId }`
 * (FR-068) (T148, US14, contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. El detalle es el único camino por el que salen el DNI del tutor y la salud. Ni uno ni otro se
 * escriben en ningún registro: el registro técnico solo lleva el endpoint, el código de error y la duración.
 */
import { datosMalFormados, exito } from '../http.ts';
import { FORMATO_UUID } from '../lectura-peticion.ts';
import { casoAdmin, equipoDelPanel, errorDeRpc, objeto, type AccionAdmin } from './admin-comun.ts';

/** El id de la petición, o `null` si no tiene la forma de un uuid. */
export function leerId(valor: unknown): string | null {
	return typeof valor === 'string' && FORMATO_UUID.test(valor) ? valor.toLowerCase() : null;
}

export const accionDetalleJugador: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const jugadorId = leerId(cuerpo.jugadorId);
	if (jugadorId === null) {
		return datosMalFormados({ jugadorId: 'formato' });
	}
	const rpc = await repositorio.admin_detalle_jugador({ p_webmaster: webmasterId, p_jugador: jugadorId });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error);
	}
	const jugador = objeto(rpc.jugador);
	const tutor = rpc.tutor === null || rpc.tutor === undefined ? null : objeto(rpc.tutor);
	const salud = rpc.salud === null || rpc.salud === undefined ? null : objeto(rpc.salud);
	return exito({
		jugador: {
			id: jugador.id,
			nombre: jugador.nombre,
			fechaNacimiento: jugador.fecha_nacimiento,
			estado: jugador.estado,
			esCapitan: jugador.es_capitan,
			equipo: jugador.equipo,
			categoria: jugador.categoria,
			correo: jugador.correo,
			telefono: jugador.telefono,
			contactoEmergencia: jugador.contacto_emergencia_nombre
				? { nombre: jugador.contacto_emergencia_nombre, telefono: jugador.contacto_emergencia_telefono }
				: null,
			imagenAceptada: jugador.imagen_aceptada,
		},
		tutor: tutor && {
			nombre: tutor.nombre_completo,
			dni: tutor.dni,
			fechaNacimiento: tutor.fecha_nacimiento,
			correo: tutor.correo,
			telefono: tutor.telefono,
			relacion: tutor.relacion,
			contacto2: tutor.contacto2_nombre
				? { nombre: tutor.contacto2_nombre, telefono: tutor.contacto2_telefono, relacion: tutor.contacto2_relacion }
				: null,
		},
		salud: salud && {
			alergias: salud.alergias,
			lesiones: salud.lesiones,
			enfermedad: salud.enfermedad,
			medicacion: salud.medicacion,
			observaciones: salud.observaciones,
		},
	});
};

export const accionSacarJugador: AccionAdmin = async ({ cuerpo, webmasterId }, { repositorio }) => {
	const jugadorId = leerId(cuerpo.jugadorId);
	if (jugadorId === null) {
		return datosMalFormados({ jugadorId: 'formato' });
	}
	const rpc = await repositorio.admin_sacar_jugador({ p_webmaster: webmasterId, p_jugador: jugadorId });
	if (!rpc.ok) {
		return errorDeRpc(rpc.error);
	}
	return exito({ jugadorId, equipo: equipoDelPanel(objeto(rpc.equipo)) });
};

export const casoDetalleJugador = () => casoAdmin(accionDetalleJugador);
export const casoSacarJugador = () => casoAdmin(accionSacarJugador);
