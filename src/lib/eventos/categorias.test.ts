import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { categoriasDeEvento } from './categorias.ts';

/** Una raíz falsa que entiende selectores de atributos, como `[data-a][data-b]`. */
function raizCon(...elementos: Record<string, string>[]) {
	return {
		querySelectorAll(selector: string) {
			const atributos = [...selector.matchAll(/\[([a-z-]+)\]/g)].map((coincidencia) => coincidencia[1]);
			return elementos
				.filter((elemento) => atributos.every((atributo) => atributo in elemento))
				.map((elemento) => ({ getAttribute: (nombre: string) => elemento[nombre] ?? null }));
		},
	};
}

describe('categoriasDeEvento', () => {
	it('lee id y máximo de cada bloque de categoría', () => {
		const raiz = raizCon(
			{ 'data-categoria': 'infantil-cadet', 'data-max-equipos': '8' },
			{ 'data-categoria': 'juvenil-senior', 'data-max-equipos': '6' },
		);
		assert.deepEqual(categoriasDeEvento(raiz), [
			{ id: 'infantil-cadet', maxEquipos: 8 },
			{ id: 'juvenil-senior', maxEquipos: 6 },
		]);
	});

	it('no toma por categorías las celdas de la tabla de «Què cal saber», que también llevan data-categoria', () => {
		const raiz = raizCon(
			{ 'data-categoria': 'infantil-cadet', 'data-max-equipos': '8' },
			{ 'data-categoria': 'Infantil/Cadet' },
		);
		assert.deepEqual(categoriasDeEvento(raiz), [{ id: 'infantil-cadet', maxEquipos: 8 }]);
	});

	it('sin bloques (la franja de la portada) no hay categorías', () => {
		assert.deepEqual(categoriasDeEvento(raizCon()), []);
	});
});
