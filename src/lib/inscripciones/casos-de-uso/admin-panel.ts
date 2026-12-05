/**
 * `POST /api/admin/panel { filtro?, busqueda? }` (T148, US14, FR-065, FR-069; contracts/api-admin.md).
 *
 * SOLO DE SERVIDOR. Un solo filtro; la búsqueda se normaliza aquí como los nombres guardados (research R13), así la
 * base compara sin tildes ni mayúsculas. Sin DNI ni salud: eso solo sale por el detalle.
 */
import { datosMalFormados, exito } from '../http.ts';
import { normalizarNombre } from '../normalizar.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin, equipoDelPanel, errorDeRpc, lista, objeto, type AccionAdmin } from './admin-comun.ts';

const FILTROS = new Set(['todos', 'creado', 'inscrito', 'completo', 'pendiente_pago']);
const LONGITUD_MAXIMA_BUSQUEDA = 100;

export const accionPanel: AccionAdmin = async ({ cuerpo, webmasterId, configuracion }, { repositorio }) => {
	const { filtro = 'todos', busqueda } = cuerpo;
	if (typeof filtro !== 'string' || !FILTROS.has(filtro)) {
		return datosMalFormados({ filtro: 'formato' });
	}
	if (busqueda !== undefined && busqueda !== null
		&& (typeof busqueda !== 'string' || Array.from(busqueda.trim()).length > LONGITUD_MAXIMA_BUSQUEDA)) {
		return datosMalFormados({ busqueda: 'formato' });
	}
	const normalizada = typeof busqueda === 'string' ? normalizarNombre(busqueda) : '';

	const rpc = await repositorio.admin_panel({
		p_webmaster: webmasterId,
		p_torneo: TORNEO_ACTUAL,
		p_filtro: filtro,
		p_busqueda: normalizada === '' ? null : normalizada,
	});
	if (!rpc.ok) {
		return errorDeRpc(rpc.error);
	}
	const torneo = objeto(rpc.torneo);
	return exito({
		torneo: {
			nombre: torneo.nombre,
			inscripcionesAbiertas: torneo.inscripciones_abiertas,
			cierreEfectivo: torneo.cierre_efectivo,
			cerradaAMano: torneo.cerrada_a_mano,
			// El IBAN no está en la base (FR-060): sin él, el panel no deja abrir las inscripciones.
			ibanConfigurado: configuracion.iban !== null,
		},
		categorias: lista(rpc.categorias).map((categoria) => ({
			id: categoria.id,
			equipos: categoria.equipos,
			maxEquipos: categoria.max_equipos,
			equiposList: lista(categoria.equipos_lista).map(equipoDelPanel),
		})),
		avisosBorrado: lista(rpc.avisos_borrado).map((aviso) => ({
			tipo: aviso.tipo,
			fecha: aviso.fecha,
			disponible: aviso.disponible,
			hecho: aviso.hecho,
			hechoEn: aviso.hecho_en,
		})),
		correosFallidos: rpc.correos_fallidos,
	});
};

export const casoPanel = () => casoAdmin(accionPanel);
