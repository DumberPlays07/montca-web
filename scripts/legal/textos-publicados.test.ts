import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { huellaTexto } from './generar-textos.ts';

const leer = (ruta: string) => JSON.parse(readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8'));

describe('textos-publicados.json (T214)', () => {
	const publicados: Record<string, string> = leer('scripts/legal/textos-publicados.json');
	const { casillas } = leer('src/content/legal/textos-legales.generated.json');

	it('tiene la huella de cada casilla que sale a producción, en los dos idiomas', () => {
		const textos = Object.values<any>(casillas).flatMap((casilla) => [casilla.ca, casilla.es]);
		assert.equal(textos.length, 24);
		for (const { idTexto, plantilla } of textos) {
			assert.equal(publicados[idTexto], huellaTexto(plantilla), idTexto);
		}
	});
});
