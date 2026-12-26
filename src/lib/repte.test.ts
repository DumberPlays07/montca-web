/** Página Repte 5 Cims (B-16): que diga lo mismo en los dos idiomas y no adelante nada que Montca no haya cerrado. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { SECCIONES_PROXIMAMENT } from '../components/textos-proximament.ts';
import { textosRepte } from '../components/textos-repte.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Todas las frases de un idioma, estén al nivel que estén. */
function frases(valor: unknown): string[] {
	return typeof valor === 'string' ? [valor] : Object.values(valor as object).flatMap(frases);
}

describe('Repte 5 Cims', () => {
	it('ya no es una página «Pròximament»', () => {
		assert.ok(!(SECCIONES_PROXIMAMENT as readonly string[]).includes('repte'));
		for (const [archivo, lang] of [['repte-5-cims', 'ca'], ['es/repte-5-cims', 'es']]) {
			const pagina = readFileSync(new URL(`../pages/${archivo}/index.astro`, import.meta.url), 'utf8');
			assert.match(pagina, new RegExp(`<PaginaRepte lang="${lang}" />`));
		}
	});

	it('los dos idiomas tienen las mismas piezas y ninguna vacía', () => {
		assert.deepEqual(Object.keys(textosRepte.ca), Object.keys(textosRepte.es));
		assert.equal(frases(textosRepte.ca).length, frases(textosRepte.es).length);
		for (const lang of IDIOMAS) {
			for (const frase of frases(textosRepte[lang])) {
				assert.notEqual(frase.trim(), '', lang);
			}
		}
	});

	it('no da precios, fechas ni horas: la única cifra es la del nombre', () => {
		for (const lang of IDIOMAS) {
			for (const frase of frases(textosRepte[lang])) {
				assert.doesNotMatch(frase.replaceAll('Repte 5 Cims', ''), /\d|€/, frase);
			}
		}
	});

	it('no promete ningún premio, que está por confirmar', () => {
		for (const lang of IDIOMAS) {
			for (const frase of frases(textosRepte[lang])) {
				assert.doesNotMatch(frase, /premi|sorte|regal|recompens|trobada|encuentro|acci[oó]n? especial/i, frase);
			}
		}
	});

	it('no da por hecho que haya empezado: ni puntos de sellado puestos ni Passaport a la venta', () => {
		assert.match(textosRepte.ca.avisoPendiente, /^El Repte encara no ha començat/);
		assert.match(textosRepte.es.avisoPendiente, /^El Repte todavía no ha empezado/);
		for (const lang of IDIOMAS) {
			for (const frase of frases(textosRepte[lang])) {
				assert.doesNotMatch(frase, /(^|[\s.,:])(hi ha|hay|es compra|se compra|compres|compras|segelles|sellas|puges|subes|es puja|se sube)([\s.,:]|$)/i, frase);
			}
		}
	});

	it('el aviso habla en primera persona, porque la web es de Montca', () => {
		for (const lang of IDIOMAS) {
			assert.doesNotMatch(textosRepte[lang].avisoPendiente, /Montca/);
		}
		assert.match(textosRepte.ca.avisoPendiente, /anunciarem/);
		assert.match(textosRepte.es.avisoPendiente, /anunciaremos/);
	});

	it('dice qué falta por anunciar: cims, fechas y precio', () => {
		assert.match(textosRepte.ca.avisoPendiente, /cims.*dates.*preu/);
		assert.match(textosRepte.es.avisoPendiente, /cimas.*fechas.*precio/);
	});
});
