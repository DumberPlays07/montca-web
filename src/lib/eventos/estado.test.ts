import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	type EventoParaEstado,
	calcularEstado,
	cierreEfectivo,
	equiposPorCategoria,
	esEventoPasado,
	plazasCategoria,
} from './estado.ts';

/** Torneo de Navidad con los datos de `torneig-nadal-2026.yaml`. */
function torneo(cambios: Partial<EventoParaEstado['inscripcion']> = {}): EventoParaEstado {
	return {
		jornadas: [{ fecha: '2026-12-27' }, { fecha: '2027-01-03' }],
		inscripcion: {
			apertura: '2026-11-25T00:00:00+01:00',
			cierre: '2026-12-20T23:59:59+01:00',
			cerradaAMano: false,
			...cambios,
		},
		categorias: [
			{ id: 'infantil-cadet', maxEquipos: 8 },
			{ id: 'juvenil-senior', maxEquipos: 6 },
		],
	};
}

const DENTRO_DEL_PLAZO = new Date('2026-12-01T12:00:00+01:00');

describe('calcularEstado', () => {
	it('un minuto antes de la apertura da proximament', () => {
		const ahora = new Date('2026-11-24T23:59:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora), 'proximament');
	});

	it('justo en la apertura da obertes', () => {
		const ahora = new Date('2026-11-25T00:00:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora), 'obertes');
	});

	it('a las 23:59:59 del 20/12 sigue obertes', () => {
		const ahora = new Date('2026-12-20T23:59:59+01:00');
		assert.equal(calcularEstado(torneo(), ahora), 'obertes');
	});

	it('un segundo después del cierre da tancades', () => {
		const ahora = new Date('2026-12-21T00:00:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora), 'tancades');
	});

	it('a las 23:59:59 de la última jornada aún no ha terminado', () => {
		assert.equal(calcularEstado(torneo(), new Date('2027-01-03T23:59:59+01:00')), 'tancades');
	});

	it('a las 00:00 de Madrid del día siguiente da finalitzat', () => {
		assert.equal(calcularEstado(torneo(), new Date('2027-01-04T00:00:00+01:00')), 'finalitzat');
	});

	it('finalitzat gana al cierre a mano y a una base que siga diciendo abiertas', () => {
		const ahora = new Date('2027-01-04T00:00:00+01:00');
		const base = { inscripcionesAbiertas: true, cierreEfectivo: '2027-01-31T23:59:59+01:00' };
		assert.equal(calcularEstado(torneo({ cerradaAMano: true }), ahora), 'finalitzat');
		assert.equal(calcularEstado(torneo(), ahora, undefined, base), 'finalitzat');
	});

	it('cerradaAMano da tancades aunque esté dentro del plazo', () => {
		assert.equal(calcularEstado(torneo({ cerradaAMano: true }), DENTRO_DEL_PLAZO), 'tancades');
	});

	it('cerradaAMano gana también antes de la apertura', () => {
		const ahora = new Date('2026-11-01T12:00:00+01:00');
		assert.equal(calcularEstado(torneo({ cerradaAMano: true }), ahora), 'tancades');
	});

	it('con las dos categorías llenas da completes', () => {
		const equipos = { 'infantil-cadet': 8, 'juvenil-senior': 6 };
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, equipos), 'completes');
	});

	it('con una sola categoría llena sigue obertes', () => {
		const equipos = { 'infantil-cadet': 8, 'juvenil-senior': 2 };
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, equipos), 'obertes');
	});

	it('una categoría sin recuento cuenta como con plazas', () => {
		const equipos = { 'infantil-cadet': 8 };
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, equipos), 'obertes');
	});

	it('sin recuento nunca da completes', () => {
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO), 'obertes');
	});

	it('llenas pero después del cierre da tancades', () => {
		const ahora = new Date('2026-12-22T10:00:00+01:00');
		const equipos = { 'infantil-cadet': 8, 'juvenil-senior': 6 };
		assert.equal(calcularEstado(torneo(), ahora, equipos), 'tancades');
	});
});

describe('plazasCategoria', () => {
	const categoria = { id: 'infantil-cadet', maxEquipos: 8 };

	it('resta los equipos que ocupan plaza del máximo', () => {
		assert.deepEqual(plazasCategoria(categoria, 1), { libres: 7, completa: false });
	});

	it('sin equipos quedan todas', () => {
		assert.deepEqual(plazasCategoria(categoria, 0), { libres: 8, completa: false });
	});

	it('justo en el máximo está completa', () => {
		assert.deepEqual(plazasCategoria(categoria, 8), { libres: 0, completa: true });
	});

	it('nunca da plazas negativas', () => {
		assert.deepEqual(plazasCategoria(categoria, 10), { libres: 0, completa: true });
	});
});

describe('esEventoPasado', () => {
	it('el último día de la última jornada todavía no ha pasado', () => {
		const ahora = new Date('2027-01-03T23:59:00+01:00');
		assert.equal(esEventoPasado(torneo(), ahora), false);
	});

	it('el día siguiente a la última jornada ya ha pasado', () => {
		const ahora = new Date('2027-01-04T00:00:00+01:00');
		assert.equal(esEventoPasado(torneo(), ahora), true);
	});

	it('antes del evento no ha pasado', () => {
		assert.equal(esEventoPasado(torneo(), DENTRO_DEL_PLAZO), false);
	});
});

describe('equiposPorCategoria', () => {
	const categorias = ['infantil-cadet', 'juvenil-senior'];

	it('pasa los recuentos de la fuente a un registro por categoría', () => {
		const plazas = [
			{ categoria: 'infantil-cadet', equiposActuales: 5 },
			{ categoria: 'juvenil-senior', equiposActuales: 2 },
		];
		assert.deepEqual(equiposPorCategoria(plazas, categorias), { 'infantil-cadet': 5, 'juvenil-senior': 2 });
	});

	it('una categoría con cero equipos cuenta cero', () => {
		const plazas = [
			{ categoria: 'infantil-cadet', equiposActuales: 0 },
			{ categoria: 'juvenil-senior', equiposActuales: 0 },
		];
		assert.deepEqual(equiposPorCategoria(plazas, categorias), { 'infantil-cadet': 0, 'juvenil-senior': 0 });
	});

	it('una categoría que no llega no aparece: no se da por vacía', () => {
		const plazas = [{ categoria: 'infantil-cadet', equiposActuales: 3 }];
		assert.deepEqual(equiposPorCategoria(plazas, categorias), { 'infantil-cadet': 3 });
	});

	it('ignora las categorías que el evento no tiene', () => {
		const plazas = [
			{ categoria: 'veterans', equiposActuales: 4 },
			{ categoria: 'infantil-cadet', equiposActuales: 1 },
		];
		assert.deepEqual(equiposPorCategoria(plazas, categorias), { 'infantil-cadet': 1 });
	});

	it('con todas las categorías llenas, el estado pasa a completes', () => {
		const plazas = [
			{ categoria: 'infantil-cadet', equiposActuales: 8 },
			{ categoria: 'juvenil-senior', equiposActuales: 6 },
		];
		const recuento = equiposPorCategoria(plazas, categorias);
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, recuento), 'completes');
	});

	it('con una sola categoría llena, el estado sigue siendo obertes', () => {
		const plazas = [
			{ categoria: 'infantil-cadet', equiposActuales: 8 },
			{ categoria: 'juvenil-senior', equiposActuales: 2 },
		];
		const recuento = equiposPorCategoria(plazas, categorias);
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, recuento), 'obertes');
	});
});

describe('calcularEstado con el estado de la base (US18)', () => {
	const ABIERTAS = { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T23:59:59+01:00' };
	const CERRADAS = { ...ABIERTAS, inscripcionesAbiertas: false };
	const LLENAS = { 'infantil-cadet': 8, 'juvenil-senior': 6 };

	it('antes de la apertura del YAML da proximament, aunque la base diga cerradas', () => {
		const ahora = new Date('2026-11-24T23:59:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora, undefined, CERRADAS), 'proximament');
	});

	it('cerradas en la base da tancades dentro del plazo, aun con las categorías llenas', () => {
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, undefined, CERRADAS), 'tancades');
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, LLENAS, CERRADAS), 'tancades');
	});

	it('pasado el cierre efectivo da tancades aunque la respuesta dijera abiertas', () => {
		const cierre = { ...ABIERTAS, cierreEfectivo: '2026-11-30T20:00:00+01:00' };
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, undefined, cierre), 'tancades');
	});

	it('justo en el cierre efectivo sigue obertes', () => {
		const ahora = new Date('2026-12-20T23:59:59+01:00');
		assert.equal(calcularEstado(torneo(), ahora, undefined, ABIERTAS), 'obertes');
	});

	it('reabiertas con otra fecha: obertes después del cierre del YAML', () => {
		const reabiertas = { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-23T22:59:59+00:00' };
		const ahora = new Date('2026-12-22T10:00:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora, undefined, reabiertas), 'obertes');
	});

	it('abiertas y todas las categorías llenas da completes', () => {
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, LLENAS, ABIERTAS), 'completes');
	});

	it('abiertas con una categoría libre, o sin recuento, da obertes', () => {
		const unaLibre = { 'infantil-cadet': 8, 'juvenil-senior': 5 };
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, unaLibre, ABIERTAS), 'obertes');
		assert.equal(calcularEstado(torneo(), DENTRO_DEL_PLAZO, undefined, ABIERTAS), 'obertes');
	});

	it('el cerradaAMano del YAML no cuenta cuando manda la base', () => {
		assert.equal(calcularEstado(torneo({ cerradaAMano: true }), DENTRO_DEL_PLAZO, undefined, ABIERTAS), 'obertes');
	});
});

describe('cierreEfectivo (FR-080)', () => {
	const REABIERTAS_HASTA = '2026-12-23T23:59:00+01:00';

	it('sin cierre efectivo en el YAML, es el automático', () => {
		assert.equal(cierreEfectivo(torneo().inscripcion), '2026-12-20T23:59:59+01:00');
	});

	it('con cierre efectivo en el YAML, es ese', () => {
		assert.equal(cierreEfectivo(torneo({ cierreEfectivo: REABIERTAS_HASTA }).inscripcion), REABIERTAS_HASTA);
	});

	it('sin la vista, el estado sale del cierre efectivo del YAML: obertes después del automático', () => {
		const ahora = new Date('2026-12-22T10:00:00+01:00');
		assert.equal(calcularEstado(torneo(), ahora), 'tancades');
		assert.equal(calcularEstado(torneo({ cierreEfectivo: REABIERTAS_HASTA }), ahora), 'obertes');
	});

	it('con la vista, manda el cierre de la vista aunque el YAML diga otro', () => {
		const vista = { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-21T23:59:00+01:00' };
		const ahora = new Date('2026-12-22T10:00:00+01:00');
		assert.equal(calcularEstado(torneo({ cierreEfectivo: REABIERTAS_HASTA }), ahora, undefined, vista), 'tancades');
	});
});
