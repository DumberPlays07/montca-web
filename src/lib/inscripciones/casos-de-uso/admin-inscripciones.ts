/**
 * `POST /api/admin/inscripciones` (T164, US17, FR-060, FR-070, FR-071; contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. `{ accion: "abrir", cierreEfectivo? }` o `{ accion: "cerrar" }`. Sin `IBAN_ASOCIACION` no se
 * abre, y la base ni se llama: sin él nadie recibiría cómo pagar (FR-060); cerrar funciona siempre. Que la fecha de
 * cierre sea futura lo decide la base, con su reloj.
 */
import { datosMalFormados, errorDeNegocio, exito } from '../http.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin, errorDeRpc, objeto, type AccionAdmin } from './admin-comun.ts';

/** ISO 8601 con zona (`Z` o `±hh:mm`): sin ella, la base entendería la hora en UTC. */
const FECHA_CON_ZONA = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

/** Con la forma de `FECHA_CON_ZONA` y un día que existe: `Date` convertiría el 30 de febrero en marzo. */
function esInstante(valor: unknown): valor is string {
	const partes = typeof valor === 'string' ? FECHA_CON_ZONA.exec(valor) : null;
	if (partes === null) {
		return false;
	}
	const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
	const comprobada = new Date(Date.UTC(anio, mes - 1, dia));
	return comprobada.getUTCMonth() === mes - 1 && comprobada.getUTCDate() === dia;
}

export const accionCambiarInscripciones: AccionAdmin = async ({ cuerpo, webmasterId, configuracion }, { repositorio }) => {
	const { accion } = cuerpo;
	if (accion !== 'abrir' && accion !== 'cerrar') {
		return datosMalFormados({ accion: 'formato' });
	}
	let cierre: string | null = null;
	if (accion === 'abrir') {
		const pedido = cuerpo.cierreEfectivo ?? null;
		if (pedido !== null) {
			if (!esInstante(pedido)) {
				return datosMalFormados({ cierreEfectivo: 'formato' });
			}
			cierre = pedido;
		}
		if (configuracion.iban === null) {
			return errorDeNegocio('iban_no_configurado');
		}
	}

	const rpc = await repositorio.admin_cambiar_inscripciones({
		p_webmaster: webmasterId,
		p_torneo: TORNEO_ACTUAL,
		p_accion: accion,
		p_cierre_efectivo: cierre,
	});
	if (!rpc.ok) {
		return errorDeRpc(rpc.error, ['cierre_en_el_pasado']);
	}
	const torneo = objeto(rpc.torneo);
	return exito({
		torneo: {
			inscripcionesAbiertas: torneo.inscripciones_abiertas,
			cierreEfectivo: torneo.cierre_efectivo,
			cerradaAMano: torneo.cerrada_a_mano,
		},
	});
};

export const casoCambiarInscripciones = () => casoAdmin(accionCambiarInscripciones);
