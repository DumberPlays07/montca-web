import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { destinoInscripcion, urlComArribar } from './enlaces.ts';
import { urlCrearEquipo } from './enlaces.ts';

describe('urlComArribar', () => {
	it('busca por nombre y localidad cuando no hay dirección', () => {
		const url = urlComArribar({ nombre: 'Poliesportiu Municipal de Cocentaina', direccion: '', localidad: 'Cocentaina' });
		assert.equal(
			url,
			'https://www.google.com/maps/search/?api=1&query=Poliesportiu%20Municipal%20de%20Cocentaina%2C%20Cocentaina',
		);
	});

	it('añade la dirección cuando la hay', () => {
		const url = urlComArribar({ nombre: 'Poliesportiu', direccion: 'Carrer Major, 1', localidad: 'Cocentaina' });
		assert.equal(url, 'https://www.google.com/maps/search/?api=1&query=Poliesportiu%2C%20Carrer%20Major%2C%201%2C%20Cocentaina');
	});

	it('codifica tildes y caracteres especiales', () => {
		const url = urlComArribar({ nombre: 'Pavelló & Pàdel', direccion: '  ', localidad: 'Muro' });
		assert.equal(url, 'https://www.google.com/maps/search/?api=1&query=Pavell%C3%B3%20%26%20P%C3%A0del%2C%20Muro');
	});
});

describe('destinoInscripcion', () => {
	it('con url: lleva a la página de inscripción', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: '/inscripcio/' } }), '/inscripcio/');
	});

	it('sin url: null (se muestra el contacto), nunca un botón roto', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: '' } }), null);
	});

	it('url con solo espacios cuenta como vacía', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: '   ' } }), null);
	});
});

describe('destinoInscripcion con idioma (spec 002, research R10, punto abierto O9)', () => {
	const PORTAL = '/esdeveniments/torneig-nadal-2026/inscripcio/';

	it('en valenciano deja la ruta como está', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: PORTAL } }, 'ca'), PORTAL);
		assert.equal(destinoInscripcion({ inscripcion: { url: PORTAL } }), PORTAL);
	});

	it('en castellano antepone /es a una ruta de la propia web', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: PORTAL } }, 'es'), `/es${PORTAL}`);
	});

	it('en castellano no repite el prefijo si la ruta ya lo lleva', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: `/es${PORTAL}` } }, 'es'), `/es${PORTAL}`);
	});

	it('una dirección externa no se toca en ningún idioma', () => {
		const externa = 'https://ejemplo.org/inscripcio/';
		assert.equal(destinoInscripcion({ inscripcion: { url: externa } }, 'es'), externa);
	});

	it('sin url sigue siendo null en castellano', () => {
		assert.equal(destinoInscripcion({ inscripcion: { url: '' } }, 'es'), null);
	});

	it('la dirección del YAML del torneo es la del portal, y en castellano lleva /es', () => {
		const yaml = readFileSync(new URL('../../content/eventos/torneig-nadal-2026.yaml', import.meta.url), 'utf8');
		const url = /^\s+url:\s*"([^"]*)"/m.exec(yaml)?.[1] ?? '';
		assert.equal(url, PORTAL);
		assert.equal(destinoInscripcion({ inscripcion: { url } }, 'es'), `/es${PORTAL}`);
	});
});

describe('urlCrearEquipo (US18, diseno.md pieza 9)', () => {
	const con = (url: string) => ({ inscripcion: { url } });

	it('cuelga crear-equip/ del portal de inscripción, en cada idioma', () => {
		const evento = con('/esdeveniments/torneig-nadal-2026/inscripcio/');
		assert.equal(urlCrearEquipo(evento), '/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip/');
		assert.equal(urlCrearEquipo(evento, 'es'), '/es/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip/');
	});

	it('pone la barra si la dirección no la trae', () => {
		assert.equal(urlCrearEquipo(con('/inscripcio')), '/inscripcio/crear-equip/');
	});

	it('sin dirección de inscripción, o con una de fuera de la web, no hay a dónde llevar', () => {
		for (const url of ['', '   ', 'https://ejemplo.com/formulario', '//ejemplo.com/formulario']) {
			assert.equal(urlCrearEquipo(con(url)), null, url);
		}
	});
});
