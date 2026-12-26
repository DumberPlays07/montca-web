/**
 * Estado de las inscripciones de un evento y fechas que dependen de sus jornadas (C-04).
 *
 * Lógica pura, sin Astro: la usan las páginas al construirse y el script del navegador,
 * que la vuelve a calcular con la hora del visitante (FR-012). Reglas en
 * `specs/001-eventos-torneo/data-model.md` §2.
 */

import type { EstadoRemoto } from './fuente-plazas.ts';

export type EstadoInscripcion = 'proximament' | 'obertes' | 'completes' | 'tancades' | 'finalitzat';

/** Lo mínimo de un evento que hace falta para calcular su estado y sus fechas. */
export interface EventoParaEstado {
	jornadas: { fecha: string }[];
	inscripcion: {
		/** Instante ISO con diferencia horaria. */
		apertura: string;
		/** Cierre automático: instante ISO con diferencia horaria. */
		cierre: string;
		/**
		 * Cierre efectivo de la vista pública cuando se publicó la web, si el webmaster lo cambió (FR-080).
		 * Opcional; sin él, el efectivo es el automático.
		 */
		cierreEfectivo?: string;
		cerradaAMano: boolean;
	};
	categorias: CategoriaParaPlazas[];
}

/**
 * Lo que usa `calcularEstado`: de las jornadas solo importa la última, para saber si el evento ya terminó. Sin
 * jornadas no se da nunca por terminado.
 */
export type EventoParaCalcularEstado = Pick<EventoParaEstado, 'inscripcion' | 'categorias'> & Partial<Pick<EventoParaEstado, 'jornadas'>>;

export interface CategoriaParaPlazas {
	id: string;
	maxEquipos: number;
}

/** Equipos que ocupan plaza por `id` de categoría. */
export type EquiposPorCategoria = Record<string, number>;

/**
 * Recuentos de la fuente de plazas en un registro por categoría. Se salta las categorías que el
 * evento no tiene. Una categoría de la que no llega recuento no aparece: no se da por vacía.
 */
export function equiposPorCategoria(
	plazas: { categoria: string; equiposActuales: number }[],
	idsCategorias: string[],
): EquiposPorCategoria {
	const recuento: EquiposPorCategoria = {};
	for (const { categoria, equiposActuales } of plazas) {
		if (idsCategorias.includes(categoria)) {
			recuento[categoria] = equiposActuales;
		}
	}
	return recuento;
}

const ZONA_HORARIA_EVENTOS = 'Europe/Madrid';

/**
 * El cierre que se enseña y con el que se calcula el estado sin la vista pública: el efectivo del YAML si
 * lo hay y, si no, el automático. Con la vista, manda el `cierreEfectivo` que llega de la base.
 */
export function cierreEfectivo(inscripcion: EventoParaEstado['inscripcion']): string {
	return inscripcion.cierreEfectivo ?? inscripcion.cierre;
}

/**
 * Calcula el estado de las inscripciones en el instante `ahora`.
 * Terminado el evento es siempre `finalitzat`, digan lo que digan las fechas de inscripción y la base.
 * Sin `equiposPorCategoria` (sin fuente de plazas) nunca devuelve `completes`.
 * Con `estadoRemoto` (US18), el cierre y el cierre a mano los dice la base y no se miran el cierre ni
 * `cerradaAMano` del YAML; la apertura sigue siendo la del YAML.
 */
export function calcularEstado(
	evento: EventoParaCalcularEstado,
	ahora: Date,
	equiposPorCategoria?: EquiposPorCategoria,
	estadoRemoto?: EstadoRemoto,
): EstadoInscripcion {
	const { inscripcion, jornadas = [] } = evento;
	if (jornadas.length > 0 && esEventoPasado({ jornadas }, ahora)) {
		return 'finalitzat';
	}
	if (estadoRemoto === undefined && inscripcion.cerradaAMano) {
		return 'tancades';
	}
	const instante = ahora.getTime();
	if (instante < Date.parse(inscripcion.apertura)) {
		return 'proximament';
	}
	const cerradasEnLaBase = estadoRemoto !== undefined && !estadoRemoto.inscripcionesAbiertas;
	if (cerradasEnLaBase || instante > Date.parse(estadoRemoto?.cierreEfectivo ?? cierreEfectivo(inscripcion))) {
		return 'tancades';
	}
	if (equiposPorCategoria !== undefined && todasCompletas(evento.categorias, equiposPorCategoria)) {
		return 'completes';
	}
	return 'obertes';
}

function todasCompletas(categorias: CategoriaParaPlazas[], equipos: EquiposPorCategoria): boolean {
	return categorias.every((categoria) => {
		const recuento = equipos[categoria.id];
		// Una categoría de la que no llega recuento no se da por llena.
		return recuento !== undefined && plazasCategoria(categoria, recuento).completa;
	});
}

/** Plazas libres de una categoría: máximo menos equipos que ocupan plaza, nunca negativo. */
export function plazasCategoria(
	categoria: CategoriaParaPlazas,
	equiposActuales: number,
): { libres: number; completa: boolean } {
	const libres = Math.max(0, categoria.maxEquipos - equiposActuales);
	return { libres, completa: libres === 0 };
}

/** Verdadero cuando en Madrid ya ha terminado el día de la última jornada (FR-004). */
export function esEventoPasado(evento: Pick<EventoParaEstado, 'jornadas'>, ahora: Date): boolean {
	return fechaEnMadrid(ahora) > ultimaJornada(evento);
}

/** Fecha de la última jornada (`AAAA-MM-DD`). El esquema garantiza que hay al menos una. */
export function ultimaJornada(evento: Pick<EventoParaEstado, 'jornadas'>): string {
	return evento.jornadas[evento.jornadas.length - 1].fecha;
}

/** Fecha `AAAA-MM-DD` que marca el calendario de Madrid en el instante `ahora`. */
export function fechaEnMadrid(ahora: Date): string {
	// El formato "en-CA" escribe las fechas como AAAA-MM-DD.
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: ZONA_HORARIA_EVENTOS,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(ahora);
}
