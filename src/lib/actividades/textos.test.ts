/** Las frases del precio y de los datos que faltan (spec 004, FR-009 y FR-010). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fraseFaltan } from './faltan.ts';
import { textoPrecio } from './precio.ts';

/** `Intl` separa el importe y el símbolo con un espacio duro. */
const normal = (texto: string) => texto.replace(/\u00a0/g, ' ');

describe('textoPrecio', () => {
	it('dice que es orientativo y si es por persona o por grupo', () => {
		assert.equal(normal(textoPrecio('ca', { importeCentimos: 1000, por: 'persona' })), '10 € per persona, orientatiu');
		assert.equal(normal(textoPrecio('es', { importeCentimos: 25000, por: 'grup' })), '250 € por grupo, orientativo');
	});

	it('enseña los céntimos solo si los hay', () => {
		assert.equal(normal(textoPrecio('es', { importeCentimos: 1250, por: 'persona' })), '12,50 € por persona, orientativo');
	});
});

describe('fraseFaltan', () => {
	it('nombra los tres datos si faltan los tres', () => {
		assert.equal(fraseFaltan('ca', {}), "Pregunta'ns i et confirmem el preu, la duració i el punt de trobada.");
		assert.equal(fraseFaltan('es', {}), 'Pregúntanos y te confirmamos el precio, la duración y el punto de encuentro.');
	});

	it('nombra solo lo que falta', () => {
		assert.equal(fraseFaltan('ca', { precio: {}, duracion: {} }), "Pregunta'ns i et confirmem el punt de trobada.");
		assert.equal(fraseFaltan('es', { duracion: {} }), 'Pregúntanos y te confirmamos el precio y el punto de encuentro.');
	});

	it('no sale si no falta nada', () => {
		assert.equal(fraseFaltan('ca', { precio: {}, duracion: {}, puntoEncuentro: {} }), null);
	});
});
