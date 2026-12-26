/**
 * Catálogo del formulario de solicitudes (spec 003, data-model §1 y §2, G2).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACTIVIDADES, LIMITES, TIPOS, camposDelTipo, esActividad, esTipo, nombreActividad, nombreTipo } from './catalogo.ts';

describe('tipos de solicitante (D2)', () => {
	it('son los cinco decididos, en este orden', () => {
		assert.deepEqual(
			TIPOS.map((tipo) => tipo.id),
			['particular', 'grup', 'escola', 'empresa', 'entitat'],
		);
	});

	it('cada tipo tiene nombre en valenciano y en castellano', () => {
		for (const tipo of TIPOS) {
			assert.ok(tipo.nombre.ca.trim() !== '', tipo.id);
			assert.ok(tipo.nombre.es.trim() !== '', tipo.id);
		}
		assert.equal(nombreTipo('escola', 'ca'), 'Escola o AMPA');
		assert.equal(nombreTipo('entitat', 'es'), 'Ayuntamiento o entidad');
	});

	it('los campos extra de cada tipo son los de D4', () => {
		assert.deepEqual(camposDelTipo('particular'), []);
		assert.deepEqual(camposDelTipo('grup'), ['personas', 'edades', 'fecha']);
		for (const tipo of ['escola', 'empresa', 'entitat'] as const) {
			assert.deepEqual(camposDelTipo(tipo), ['entidad', 'personas', 'edades', 'fecha']);
		}
	});

	it('esTipo solo acepta los identificadores del catálogo', () => {
		assert.equal(esTipo('escola'), true);
		for (const valor of ['', 'Escola', 'colegio', undefined, null, 3]) {
			assert.equal(esTipo(valor), false, String(valor));
		}
	});
});

describe('actividades (G2), leídas de src/content/actividades/', () => {
	it('son las siete decididas, con «No ho sé / altra» al final', () => {
		assert.deepEqual(
			ACTIVIDADES.map((actividad) => actividad.id),
			['scape-room-castell', 'ultim-refugi', 'dia-de-campament', 'rutes', 'sports', 'repte-5-cims', 'no-ho-se'],
		);
		assert.equal(nombreActividad('repte-5-cims', 'ca'), 'Repte 5 Cims');
		assert.equal(nombreActividad('no-ho-se', 'ca'), 'No ho sé / altra');
		assert.equal(nombreActividad('no-ho-se', 'es'), 'No lo sé / otra');
	});

	it('ninguna menciona el pasaporte ni Montca Camp', () => {
		for (const actividad of ACTIVIDADES) {
			for (const nombre of [actividad.nombre.ca, actividad.nombre.es, actividad.id]) {
				assert.doesNotMatch(nombre, /passaport|pasaporte|camp\b/i, nombre);
			}
		}
	});

	it('esActividad solo acepta los identificadores del catálogo', () => {
		assert.equal(esActividad('rutes'), true);
		for (const valor of ['', 'montca-camp', 'passaport-5-cims', undefined]) {
			assert.equal(esActividad(valor), false, String(valor));
		}
	});
});

describe('límites (data-model §3)', () => {
	it('son los de la spec', () => {
		assert.deepEqual(LIMITES, {
			nombre: 200,
			entidad: 200,
			edades: 200,
			fecha: 100,
			mensaje: 3000,
			correo: 254,
			personasMinimo: 1,
			personasMaximo: 1000,
			telefonoMinimoCifras: 9,
			telefonoMaximoCifras: 15,
			tiempoMinimoMs: 3000,
		});
	});
});
