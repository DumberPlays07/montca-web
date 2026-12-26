/** El formulario solo se publica con sus dos variables, y los botones de presupuesto lo siguen (spec 003, FR-016). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enlaceSolicitud, formularioDisponible } from './disponible.ts';

const URL_FALSA = 'https://ejemplo.invalid/exec';
const SECRETO_FALSO = 'secreto-falso';

describe('formularioDisponible', () => {
	it('con las dos variables, sí', () => {
		assert.equal(formularioDisponible({ SOLICITUDES_APPS_SCRIPT_URL: URL_FALSA, SOLICITUDES_SECRETO: SECRETO_FALSO }), true);
	});

	it('si falta una, está vacía o son espacios, no', () => {
		for (const entorno of [
			{},
			{ SOLICITUDES_APPS_SCRIPT_URL: URL_FALSA },
			{ SOLICITUDES_SECRETO: SECRETO_FALSO },
			{ SOLICITUDES_APPS_SCRIPT_URL: '', SOLICITUDES_SECRETO: SECRETO_FALSO },
			{ SOLICITUDES_APPS_SCRIPT_URL: URL_FALSA, SOLICITUDES_SECRETO: '   ' },
		]) {
			assert.equal(formularioDisponible(entorno), false, Object.keys(entorno).join(', '));
		}
	});
});

describe('enlaceSolicitud', () => {
	it('con el formulario lleva a su ancla, con lo que ya se sabe elegido', () => {
		assert.equal(enlaceSolicitud('/contacte/', { tipus: 'escola' }, true), '/contacte/?tipus=escola#formulari');
		assert.equal(enlaceSolicitud('/es/contacte/', { activitat: 'dia-de-campament' }, true), '/es/contacte/?activitat=dia-de-campament#formulari');
		assert.equal(enlaceSolicitud('/contacte/', {}, true), '/contacte/#formulari');
	});

	it('sin el formulario lleva a Contacte, sin ancla ni parámetros', () => {
		assert.equal(enlaceSolicitud('/contacte/', { tipus: 'escola' }, false), '/contacte/');
	});
});
