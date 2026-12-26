/** A dónde lleva cada actividad (spec 004, data-model §2). */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { Categoria } from './esquema.ts';
import { rutaActividad, tienePaginaEnActivitats } from './rutas.ts';

const actividad = (categoria: Categoria, estado: 'publicada' | 'proximament' = 'publicada') => ({ id: 'prova', data: { categoria, estado } });

it('cada categoría publicada lleva a su página, en los dos idiomas', () => {
	const destinos: [Categoria, string | null, string | null][] = [
		['activitats', '/activitats/prova/', '/es/activitats/prova/'],
		['rutes', '/rutes/', '/es/rutes/'],
		['sports', '/esdeveniments/', '/es/esdeveniments/'],
		['repte', '/repte-5-cims/', '/es/repte-5-cims/'],
		['camp', null, null],
		['aventura', null, null],
	];
	for (const [categoria, ca, es] of destinos) {
		assert.equal(rutaActividad('ca', actividad(categoria)), ca, categoria);
		assert.equal(rutaActividad('es', actividad(categoria)), es, categoria);
	}
});

it('en «Pròximament» no lleva a ningún sitio', () => {
	assert.equal(rutaActividad('ca', actividad('activitats', 'proximament')), null);
});

it('solo las publicadas de «activitats» tienen página en /activitats/', () => {
	assert.equal(tienePaginaEnActivitats(actividad('activitats')), true);
	assert.equal(tienePaginaEnActivitats(actividad('activitats', 'proximament')), false);
	assert.equal(tienePaginaEnActivitats(actividad('rutes')), false);
});
