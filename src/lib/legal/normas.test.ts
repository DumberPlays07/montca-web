import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { htmlLegal } from './documento.ts';

const leer = (ruta: string) => readFileSync(new URL(`../../../${ruta}`, import.meta.url), 'utf8');
const NORMAS = leer('src/content/normas/torneig-nadal-2026.md');
const EVENTO = parse(leer('src/content/eventos/torneig-nadal-2026.yaml'));
const CONSENTIMIENTOS = leer('docs/legal/consentimientos.md');
const RUTA = '/esdeveniments/torneig-nadal-2026/normes/';

describe('normas del torneo', () => {
	const ca = htmlLegal(NORMAS, 'ca');
	const es = htmlLegal(NORMAS, 'es');

	it('cada idioma lleva el nombre del torneo, los 18 apartados y el 4.1', () => {
		for (const [html, nombre] of [[ca, EVENTO.nombre.ca], [es, EVENTO.nombre.es]]) {
			assert.ok(html.replaceAll('&#39;', "'").replaceAll('’', "'").includes(nombre), nombre);
			assert.deepEqual([...html.matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1])), Array.from({ length: 18 }, (_, i) => i + 1));
			assert.match(html, /<h3>4\.1\. /);
			assert.equal(html.match(/<ol>/g)?.length, 1);
		}
	});

	it('el apartado 2 pide el formulario del tutor en infantil/cadete, no a todo menor', () => {
		assert.ok(ca.includes('En la categoria Infantil-Cadet, el formulari haurà de ser emplenat i autoritzat pel pare, la mare o el/la tutor/a legal.'));
		assert.ok(es.includes('En la categoría Infantil-Cadete, el formulario deberá ser cumplimentado y autorizado por el padre, la madre o el/la tutor/a legal.'));
		assert.doesNotMatch(ca + es, /el formulari[o]? (haurà de ser emplenat|deberá ser cumplimentado)[^.]*18/);
	});

	it('no arrastra las cabeceras del PDF ni la errata «min clasificación»', () => {
		assert.ok(es.includes('miniclasificación'));
		assert.doesNotMatch(es, /min clasificación/);
		assert.doesNotMatch(NORMAS, /MONTCA ACTIU · MONTCA SPORTS \d/);
	});

	it('la casilla de normas y el evento enlazan a la página, y las dos páginas existen', () => {
		assert.equal(EVENTO.rutaNormas, RUTA);
		assert.ok(CONSENTIMIENTOS.includes(`normas y condiciones de participación del {evento}](/es${RUTA})`), 'castellano');
		assert.ok(CONSENTIMIENTOS.includes(`normes i condicions de participació del {evento}](${RUTA})`), 'valenciano');
		assert.doesNotMatch(CONSENTIMIENTOS, /\]\(\/ruta-de-las-normas\)/);
		for (const pagina of [`src/pages${RUTA}index.astro`, `src/pages/es${RUTA}index.astro`]) {
			assert.ok(existsSync(new URL(`../../../${pagina}`, import.meta.url)), pagina);
		}
	});
});
