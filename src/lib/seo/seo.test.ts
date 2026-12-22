import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
	DOMINIO,
	alternativas,
	esIndexable,
	esRutaPrivada,
	idiomaDeRuta,
	organizacionJsonLd,
	parejaDeIdiomas,
	rutaDeArchivo,
	textoRobots,
	xmlSitemap,
} from './seo.ts';

describe('dominio', () => {
	it('es el mismo que DOMINIO de astro.config.mjs', () => {
		const config = readFileSync(new URL('../../../astro.config.mjs', import.meta.url), 'utf8');
		assert.match(config, new RegExp(`const DOMINIO = '${DOMINIO}'`));
	});
});

describe('rutas privadas e indexables', () => {
	const privadas = [
		'/admin/',
		'/es/admin/',
		'/inscripcio/equip/',
		'/es/inscripcio/gestio/',
		'/inscripcio/verificar/',
		'/esdeveniments/torneig-nadal-2026/inscripcio/',
		'/es/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip/',
	];
	for (const ruta of privadas) {
		it(`${ruta} es privada y no se indexa`, () => {
			assert.equal(esRutaPrivada(ruta), true);
			assert.equal(esIndexable(ruta), false);
		});
	}

	const publicas = ['/', '/es/', '/qui-som/', '/es/contacte/', '/esdeveniments/', '/esdeveniments/torneig-nadal-2026/', '/es/esdeveniments/torneig-nadal-2026/normes/'];
	for (const ruta of publicas) {
		it(`${ruta} se indexa`, () => {
			assert.equal(esIndexable(ruta), true);
		});
	}

	it('las páginas de agradecimiento y error del formulario (C-03) no se indexan, pero no son privadas', () => {
		for (const ruta of ['/contacte/gracies/', '/es/contacte/gracias/', '/contacte/error/', '/es/contacte/error/']) {
			assert.equal(esIndexable(ruta), false, ruta);
			assert.equal(esRutaPrivada(ruta), false, ruta);
		}
	});

	it('la 404 no se indexa', () => {
		assert.equal(esIndexable('/404/'), false);
		assert.equal(esIndexable('/404.html'), false);
	});

	it('una ruta que empieza por «es» sin barra no es castellano', () => {
		assert.equal(idiomaDeRuta('/escoles-i-ampa/'), 'ca');
		assert.equal(idiomaDeRuta('/esdeveniments/'), 'ca');
		assert.equal(idiomaDeRuta('/es/escoles-i-ampa/'), 'es');
	});
});

describe('pareja de idiomas y hreflang', () => {
	it('la portada: / y /es/', () => {
		assert.deepEqual(parejaDeIdiomas('/'), { ca: '/', es: '/es/' });
		assert.deepEqual(parejaDeIdiomas('/es/'), { ca: '/', es: '/es/' });
	});

	it('una página interior, desde cualquiera de los dos idiomas', () => {
		assert.deepEqual(parejaDeIdiomas('/es/qui-som/'), { ca: '/qui-som/', es: '/es/qui-som/' });
		assert.deepEqual(parejaDeIdiomas('/escoles-i-ampa/'), { ca: '/escoles-i-ampa/', es: '/es/escoles-i-ampa/' });
	});

	it('ca, es y x-default (el valenciano), con el dominio de Montca', () => {
		assert.deepEqual(alternativas('/es/contacte/'), [
			{ hreflang: 'ca', href: 'https://montcactiu.com/contacte/' },
			{ hreflang: 'es', href: 'https://montcactiu.com/es/contacte/' },
			{ hreflang: 'x-default', href: 'https://montcactiu.com/contacte/' },
		]);
	});
});

describe('rutaDeArchivo', () => {
	it('convierte los archivos de src/pages en rutas', () => {
		assert.equal(rutaDeArchivo('./index.astro'), '/');
		assert.equal(rutaDeArchivo('./es/index.astro'), '/es/');
		assert.equal(rutaDeArchivo('./es/qui-som/index.astro'), '/es/qui-som/');
		assert.equal(rutaDeArchivo('./inscripcio/equip.astro'), '/inscripcio/equip/');
		assert.equal(rutaDeArchivo('./404.astro'), '/404/');
	});

	it('las rutas con parámetros devuelven null', () => {
		assert.equal(rutaDeArchivo('./esdeveniments/[evento].astro'), null);
	});
});

describe('sitemap.xml', () => {
	const xml = xmlSitemap(['/es/', '/', '/admin/', '/404/', '/qui-som/', '/qui-som/', '/inscripcio/equip/']);

	it('solo lleva las indexables, ordenadas y sin repetir', () => {
		const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
		assert.deepEqual(locs, ['https://montcactiu.com/', 'https://montcactiu.com/es/', 'https://montcactiu.com/qui-som/']);
	});

	it('cada URL lleva sus tres alternativas', () => {
		assert.equal((xml.match(/<xhtml:link /g) ?? []).length, 9);
		assert.match(xml, /hreflang="x-default" href="https:\/\/montcactiu.com\/qui-som\/"/);
	});

	it('es XML con los espacios de nombres del sitemap y de xhtml', () => {
		assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
		assert.match(xml, /xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
		assert.match(xml, /xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
	});
});

describe('robots.txt', () => {
	const robots = textoRobots();

	it('permite lo público y apunta al sitemap', () => {
		assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
		assert.match(robots, /\nSitemap: https:\/\/montcactiu.com\/sitemap.xml\n$/);
	});

	it('no deja rastrear lo privado en los dos idiomas', () => {
		for (const ruta of ['/admin/', '/inscripcio/', '/esdeveniments/*/inscripcio/']) {
			assert.ok(robots.includes(`Disallow: ${ruta}\n`), ruta);
			assert.ok(robots.includes(`Disallow: /es${ruta}\n`), `/es${ruta}`);
		}
	});

	it('no deja rastrear la API', () => {
		assert.ok(robots.includes('Disallow: /api/\n'));
	});

	it('no bloquea ninguna página pública', () => {
		assert.doesNotMatch(robots, /Disallow: \/\n/);
		assert.doesNotMatch(robots, /Disallow: \/es\/\n/);
	});
});

describe('SportsOrganization', () => {
	const datos = organizacionJsonLd({ logo: 'https://montcactiu.com/_astro/logo.png', descripcion: 'Lema', correo: 'correo@example.test' });

	it('lleva nombre, URL, logo, correo y zona', () => {
		assert.equal(datos['@type'], 'SportsOrganization');
		assert.equal(datos.name, 'Montca Actiu');
		assert.equal(datos.url, 'https://montcactiu.com/');
		assert.equal(datos.logo, 'https://montcactiu.com/_astro/logo.png');
		assert.equal(datos.email, 'correo@example.test');
		assert.deepEqual(
			datos.areaServed.map((zona) => zona.name),
			['Serra de Mariola', "l'Alcoià", 'el Comtat'],
		);
	});

	it('no publica la calle: solo la localidad', () => {
		assert.deepEqual(Object.keys(datos.address).sort(), ['@type', 'addressCountry', 'addressLocality']);
	});
});
