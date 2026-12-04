import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { datosDeFuente } from './datos-fuente.ts';
import type { EstadoRemoto, ResultadoPlazas } from './fuente-plazas.ts';

const IDS = ['infantil-cadet', 'juvenil-senior'];
const estado: EstadoRemoto = { inscripcionesAbiertas: false, cierreEfectivo: '2026-12-18T20:00:00+01:00' };
const plazas = [
	{ categoria: 'infantil-cadet', equiposActuales: 5 },
	{ categoria: 'juvenil-senior', equiposActuales: 2 },
];

describe('datosDeFuente', () => {
	it('con respuesta correcta devuelve el recuento por categoría y el estado remoto', () => {
		assert.deepEqual(datosDeFuente({ tipo: 'ok', plazas, estado }, IDS), {
			recuento: { 'infantil-cadet': 5, 'juvenil-senior': 2 },
			estado,
		});
	});

	it('si falta el recuento de una categoría no lo inventa, pero el estado remoto sí vale', () => {
		assert.deepEqual(datosDeFuente({ tipo: 'ok', plazas: [plazas[0]], estado }, IDS), {
			recuento: undefined,
			estado,
		});
	});

	for (const tipo of ['sin-fuente', 'error'] as const) {
		it(`con ${tipo} no da ningún dato: la página sigue con el YAML`, () => {
			const resultado: ResultadoPlazas = { tipo };
			assert.deepEqual(datosDeFuente(resultado, IDS), {});
		});
	}
});
