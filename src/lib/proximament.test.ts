import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ruta, t as tNavegacion } from '../components/textos-navegacion.ts';
import { SECCIONES_PROXIMAMENT, fraseDe } from '../components/textos-proximament.ts';

const IDIOMAS = ['ca', 'es'] as const;

describe('páginas Pròximament', () => {
	it('cada sección tiene una frase no vacía en valenciano y en castellano', () => {
		for (const lang of IDIOMAS) {
			for (const seccion of SECCIONES_PROXIMAMENT) {
				assert.notEqual(fraseDe(lang, seccion).trim(), '', `${lang} ${seccion}`);
			}
		}
	});

	it('cada sección es una ruta del menú o del pie con su título', () => {
		for (const lang of IDIOMAS) {
			for (const seccion of SECCIONES_PROXIMAMENT) {
				assert.ok(ruta(lang, seccion).startsWith(lang === 'ca' ? '/' : '/es/'), `${lang} ${seccion}`);
				assert.notEqual(tNavegacion(lang, seccion).trim(), '', `${lang} ${seccion}`);
			}
		}
	});

	it('las páginas legales ya no son provisionales (B-08)', () => {
		for (const legal of ['avisoLegal', 'privacidad', 'cookies']) {
			assert.ok(!(SECCIONES_PROXIMAMENT as readonly string[]).includes(legal), legal);
		}
	});

	it('Activitats y Montca Rutes ya no son provisionales (C-01)', () => {
		for (const seccion of ['actividades', 'rutas']) {
			assert.ok(!(SECCIONES_PROXIMAMENT as readonly string[]).includes(seccion), seccion);
		}
		assert.equal(ruta('ca', 'rutas'), '/rutes/');
		assert.equal(ruta('es', 'rutas'), '/es/rutes/');
		assert.equal(tNavegacion('ca', 'rutas'), 'Montca Rutes');
		assert.equal(tNavegacion('es', 'rutas'), 'Montca Rutes');
	});

	it('Galeria tiene su página en /galeria/ y /es/galeria/, y va en el pie', () => {
		assert.ok(SECCIONES_PROXIMAMENT.includes('galeria'));
		assert.equal(ruta('ca', 'galeria'), '/galeria/');
		assert.equal(ruta('es', 'galeria'), '/es/galeria/');
		assert.equal(tNavegacion('ca', 'galeria'), 'Galeria');
		assert.equal(tNavegacion('es', 'galeria'), 'Galería');
	});

	it('no hay secciones repetidas', () => {
		assert.equal(new Set(SECCIONES_PROXIMAMENT).size, SECCIONES_PROXIMAMENT.length);
	});
});
