/**
 * SEO técnico (B-14) sobre el `dist/` real: el sitemap, el robots, la canónica, los `hreflang` y el
 * `SportsOrganization` de la portada. Corre después del build (`postbuild`), como los demás
 * `.dist-test.ts`: en Netlify las pruebas normales van antes de construir.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it } from 'node:test';
import { DOMINIO } from '../src/lib/seo/seo.ts';

const RAIZ = join(import.meta.dirname, '..');
const DIST = join(RAIZ, 'dist');

function leerDist(ruta: string): string {
	return readFileSync(join(DIST, ruta), 'utf8');
}

/** HTML de una ruta pública (`/es/contacte/` → `dist/es/contacte/index.html`). */
function htmlDe(ruta: string): string {
	return leerDist(join(ruta, 'index.html'));
}

/** Todas las páginas HTML de `dist/`, como rutas públicas. */
function paginasDist(carpeta = DIST): string[] {
	return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
		const completa = join(carpeta, entrada.name);
		if (entrada.isDirectory()) {
			return paginasDist(completa);
		}
		if (entrada.name !== 'index.html') {
			return [];
		}
		const carpetaRelativa = relative(DIST, carpeta).split(sep).join('/');
		return [carpetaRelativa === '' ? '/' : `/${carpetaRelativa}/`];
	});
}

const NOINDEX = /<meta name="robots" content="noindex/;

function canonica(html: string): string | undefined {
	return html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
}

function alternativas(html: string): Record<string, string> {
	return Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
}

/** Los `for` de netlify.toml con `X-Robots-Tag = "noindex"`, como expresiones regulares. */
function patronesNoindexNetlify(): RegExp[] {
	const toml = readFileSync(join(RAIZ, 'netlify.toml'), 'utf8');
	return [...toml.matchAll(/for = "([^"]+)"\s+\[headers\.values\]\s+X-Robots-Tag = "noindex"/g)].map(
		(m) => new RegExp(`^${m[1].replaceAll('*', '[^/]*')}`),
	);
}

const sitemap = leerDist('sitemap.xml');
const urlsSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const rutasSitemap = urlsSitemap.map((url) => new URL(url).pathname);

describe('sitemap.xml en dist/', () => {
	it('es un urlset con alguna URL, todas del dominio de Montca', () => {
		assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset /);
		assert.ok(urlsSitemap.length > 0);
		for (const url of urlsSitemap) {
			assert.ok(url.startsWith(`${DOMINIO}/`), url);
		}
	});

	it('cada URL existe, no lleva noindex y su canónica es ella misma', () => {
		for (const ruta of rutasSitemap) {
			assert.ok(existsSync(join(DIST, ruta, 'index.html')), `no existe ${ruta}`);
			const html = htmlDe(ruta);
			assert.doesNotMatch(html, NOINDEX, `${ruta} lleva noindex`);
			assert.equal(canonica(html), `${DOMINIO}${ruta}`, ruta);
		}
	});

	it('no lleva ninguna ruta con noindex en netlify.toml', () => {
		const patrones = patronesNoindexNetlify();
		assert.ok(patrones.length >= 6, 'no se han leído los noindex de netlify.toml');
		for (const ruta of rutasSitemap) {
			assert.ok(!patrones.some((patron) => patron.test(ruta)), `${ruta} tiene noindex en netlify.toml`);
		}
	});

	it('no falta ninguna página pública de dist/', () => {
		const patrones = patronesNoindexNetlify();
		const publicas = paginasDist().filter(
			(ruta) => !NOINDEX.test(htmlDe(ruta)) && !patrones.some((patron) => patron.test(ruta)),
		);
		assert.deepEqual([...publicas].sort(), [...rutasSitemap].sort());
	});
});

describe('hreflang en dist/', () => {
	it('cada página del sitemap apunta a su pareja real, y la pareja le devuelve el enlace', () => {
		for (const ruta of rutasSitemap) {
			const alt = alternativas(htmlDe(ruta));
			assert.deepEqual(Object.keys(alt).sort(), ['ca', 'es', 'x-default'], ruta);
			assert.equal(alt['x-default'], alt.ca, `${ruta}: x-default tiene que ser el valenciano`);
			assert.ok(new URL(alt.es).pathname.startsWith('/es/'), `${ruta}: la pareja en castellano va en /es/`);
			for (const idioma of ['ca', 'es']) {
				const pareja = new URL(alt[idioma]).pathname;
				assert.ok(existsSync(join(DIST, pareja, 'index.html')), `${ruta}: no existe su pareja ${pareja}`);
				assert.deepEqual(alternativas(htmlDe(pareja)), alt, `${ruta} y ${pareja} no coinciden`);
			}
		}
	});

	it('el lang del html coincide con el idioma de la ruta', () => {
		for (const ruta of rutasSitemap) {
			const lang = htmlDe(ruta).match(/<html lang="([^"]+)"/)?.[1];
			assert.equal(lang, ruta.startsWith('/es/') ? 'es' : 'ca', ruta);
		}
	});

	it('la 404 enlaza en cada idioma a las páginas de ese idioma', () => {
		const html = leerDist('404.html');
		const bloque = (lang: string) => html.match(new RegExp(`<section[^>]*lang="${lang}"[\\s\\S]*?</section>`))?.[0] ?? '';
		const internos = (lang: string) => [...bloque(lang).matchAll(/href="(\/[^"]*)"/g)].map((enlace) => enlace[1]);
		assert.deepEqual(internos('ca'), ['/', '/agenda/', '/activitats/']);
		assert.deepEqual(internos('es'), ['/es/', '/es/agenda/', '/es/activitats/']);
	});

	it('las páginas privadas y la 404 no llevan canónica ni hreflang', () => {
		for (const ruta of ['/admin/', '/inscripcio/equip/', '/es/inscripcio/gestio/', '/esdeveniments/torneig-nadal-2026/inscripcio/']) {
			const html = htmlDe(ruta);
			assert.equal(canonica(html), undefined, ruta);
			assert.deepEqual(alternativas(html), {}, ruta);
		}
		assert.equal(canonica(leerDist('404.html')), undefined);
	});
});

describe('títulos y descripciones', () => {
	it('cada página del sitemap tiene un título y una descripción que no repite otra de su idioma', () => {
		for (const idioma of ['ca', 'es']) {
			const rutas = rutasSitemap.filter((ruta) => ruta.startsWith('/es/') === (idioma === 'es'));
			const titulos = rutas.map((ruta) => htmlDe(ruta).match(/<title>([^<]+)<\/title>/)?.[1]);
			const descripciones = rutas.map((ruta) => htmlDe(ruta).match(/<meta name="description" content="([^"]+)"/)?.[1]);
			const repetidos = (lista: (string | undefined)[]) => lista.filter((valor, i) => valor === undefined || lista.indexOf(valor) !== i);
			assert.deepEqual(repetidos(titulos), [], `${idioma}: títulos repetidos o vacíos`);
			assert.deepEqual(repetidos(descripciones), [], `${idioma}: descripciones repetidas o vacías`);
		}
	});
});

describe('datos para compartir (Open Graph)', () => {
	const meta = (html: string, propiedad: string) => html.match(new RegExp(`<meta property="${propiedad}" content="([^"]*)"`))?.[1];

	it('cada página del sitemap lleva su URL canónica, su idioma y una imagen que existe', () => {
		for (const ruta of rutasSitemap) {
			const html = htmlDe(ruta);
			assert.equal(meta(html, 'og:url'), canonica(html), ruta);
			assert.equal(meta(html, 'og:locale'), ruta.startsWith('/es/') ? 'es_ES' : 'ca_ES', ruta);
			assert.equal(meta(html, 'og:type'), 'website', ruta);
			assert.ok(existsSync(join(DIST, new URL(meta(html, 'og:image')!).pathname)), `${ruta}: og:image`);
		}
	});

	it('las páginas que no se indexan no llevan og:url', () => {
		for (const ruta of ['/inscripcio/equip/', '/es/inscripcio/gestio/']) {
			assert.equal(meta(htmlDe(ruta), 'og:url'), undefined, ruta);
		}
	});
});

describe('robots.txt en dist/', () => {
	const robots = leerDist('robots.txt');

	it('apunta al sitemap del dominio', () => {
		assert.ok(robots.includes(`Sitemap: ${DOMINIO}/sitemap.xml`));
	});

	it('bloquea cada ruta con noindex de netlify.toml', () => {
		const toml = readFileSync(join(RAIZ, 'netlify.toml'), 'utf8');
		const rutas = [...toml.matchAll(/for = "([^"]+)"\s+\[headers\.values\]\s+X-Robots-Tag = "noindex"/g)].map((m) => m[1].replace(/\*$/, ''));
		for (const ruta of rutas) {
			assert.ok(robots.includes(`Disallow: ${ruta}\n`), `falta Disallow: ${ruta}`);
		}
	});
});

describe('SportsOrganization de la portada en dist/', () => {
	for (const ruta of ['/', '/es/']) {
		it(`${ruta}: JSON-LD válido con nombre, URL y un logo que existe`, () => {
			const bloques = [...htmlDe(ruta).matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => JSON.parse(m[1]));
			const organizacion = bloques.find((bloque) => bloque['@type'] === 'SportsOrganization');
			assert.ok(organizacion, 'no hay SportsOrganization');
			assert.equal(organizacion['@context'], 'https://schema.org');
			assert.equal(organizacion.name, 'Montca Actiu');
			assert.equal(organizacion.url, `${DOMINIO}/`);
			const logo = new URL(organizacion.logo);
			assert.equal(logo.origin, DOMINIO);
			assert.ok(existsSync(join(DIST, logo.pathname)), `no existe el logo ${logo.pathname}`);
		});
	}
});
