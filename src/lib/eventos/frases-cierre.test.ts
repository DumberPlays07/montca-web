/**
 * Las frases del cierre toman el cierre efectivo de la vista pública (FR-080): «Què cal saber», la explicación
 * de crear equipo y la pantalla de cerradas no pueden quedarse con otra fecha que la línea de estado.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pintarFrasesDeCierre } from '../../scripts/frases-cierre.ts';
import { el } from '../inscripciones/dom-falso.ts';

/** El cierre de la vista pública tras la reapertura: 23/12 a las 23:59 en Madrid. */
const CIERRE_VISTA = '2026-12-23T22:59:00+00:00';

describe('pintarFrasesDeCierre', () => {
	it('pone el cierre de la vista en los huecos {fecha} y {fechaCompleta}', () => {
		const plazo = el('dd', { 'data-plantilla-cierre': 'Del 25/11/2026 al {fechaCompleta}, o abans si les places es completen.' }, 'Del 25/11/2026 al 20/12/2026, o abans si les places es completen.');
		const punto = el('p', { 'data-plantilla-cierre': 'Les inscripcions tanquen el {fecha}.' }, 'Les inscripcions tanquen el 20/12.');
		const raiz = el('main', {}, el('div', {}, plazo), punto);

		pintarFrasesDeCierre(raiz, CIERRE_VISTA);

		assert.equal(plazo.textContent, 'Del 25/11/2026 al 23/12/2026, o abans si les places es completen.');
		assert.equal(punto.textContent, 'Les inscripcions tanquen el 23/12.');
	});

	it('usa el día de Madrid aunque en UTC sea otro', () => {
		const punto = el('p', { 'data-plantilla-cierre': 'Las inscripciones cierran el {fecha}.' });
		pintarFrasesDeCierre(el('main', {}, punto), '2026-12-23T23:30:00Z');
		assert.equal(punto.textContent, 'Las inscripciones cierran el 24/12.');
	});

	it('no toca lo que no lleva plantilla', () => {
		const otra = el('p', {}, 'Del 25/11/2026 al 20/12/2026');
		pintarFrasesDeCierre(el('main', {}, otra), CIERRE_VISTA);
		assert.equal(otra.textContent, 'Del 25/11/2026 al 20/12/2026');
	});
});
