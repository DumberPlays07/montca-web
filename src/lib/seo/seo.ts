/**
 * SEO técnico (B-14): qué páginas se indexan, su pareja en el otro idioma, el `sitemap.xml`, el
 * `robots.txt` y los datos estructurados de la organización. Lógica pura: no lee archivos ni usa
 * Astro, así que se prueba con `node --test` (`seo.test.ts`). Lo usan `BaseLayout`, la portada y
 * los endpoints `src/pages/sitemap.xml.ts` y `src/pages/robots.txt.ts`.
 *
 * Las direcciones absolutas (canónica, `hreflang`, sitemap) usan siempre el dominio de Montca, también
 * en las vistas previas de Netlify: así una vista previa nunca se presenta como la página buena.
 * Netlify ya pone `noindex` a las vistas previas.
 */

/** El dominio de la web. Es el mismo que `DOMINIO` de `astro.config.mjs` (lo comprueba la prueba). */
export const DOMINIO = 'https://montcactiu.com';

export type Idioma = 'ca' | 'es';

const PREFIJO_CASTELLANO = '/es';

/**
 * Rutas que no se indexan ni salen en el sitemap: la gestión de Montca, el portal y los formularios
 * de inscripción, y las páginas a las que se llega con el enlace o el código de un equipo. Son las
 * mismas que llevan `X-Robots-Tag: noindex` en `netlify.toml` (lo comprueba `scripts/seo.dist-test.ts`).
 * Se escriben sin el prefijo `/es`: valen para los dos idiomas.
 */
const RUTAS_PRIVADAS: RegExp[] = [/^\/admin\//, /^\/inscripcio\//, /^\/esdeveniments\/[^/]+\/inscripcio\//];

/**
 * Páginas públicas que no se indexan ni salen en el sitemap, pero que no son privadas (no van en
 * `robots.txt` ni en `netlify.toml`): las de agradecimiento y error del formulario de solicitudes
 * (C-03, spec 003). Llevan `noindex` en la propia página. Sin el prefijo `/es`: la castellana de
 * agradecimiento es `/es/contacte/gracias/`, por eso van las dos formas.
 */
const RUTAS_SIN_INDEXAR: RegExp[] = [/^\/contacte\/(gracies|gracias|error)\/$/];

/** Ruta sin el prefijo del castellano (`/es/agenda/` → `/agenda/`, `/es/` → `/`). */
function sinPrefijo(ruta: string): string {
	if (ruta === PREFIJO_CASTELLANO || ruta.startsWith(`${PREFIJO_CASTELLANO}/`)) {
		const resto = ruta.slice(PREFIJO_CASTELLANO.length);
		return resto === '' ? '/' : resto;
	}
	return ruta;
}

/** Idioma de una ruta: el castellano lleva `/es`; el valenciano va en la raíz. */
export function idiomaDeRuta(ruta: string): Idioma {
	return sinPrefijo(ruta) === ruta ? 'ca' : 'es';
}

/** Indica si la ruta es privada (no se indexa) en cualquiera de los dos idiomas. */
export function esRutaPrivada(ruta: string): boolean {
	const base = sinPrefijo(ruta);
	return RUTAS_PRIVADAS.some((patron) => patron.test(base));
}

/** La página de error: no tiene pareja ni se indexa. */
export function esPagina404(ruta: string): boolean {
	return /^\/404(\.html|\/)?$/.test(ruta);
}

/** Indica si la ruta sale en el sitemap y lleva canónica y `hreflang`. */
export function esIndexable(ruta: string): boolean {
	return !esPagina404(ruta) && !esRutaPrivada(ruta) && !RUTAS_SIN_INDEXAR.some((patron) => patron.test(sinPrefijo(ruta)));
}

/** La misma página en los dos idiomas. Todas las páginas públicas existen en los dos. */
export function parejaDeIdiomas(ruta: string): Record<Idioma, string> {
	const base = sinPrefijo(ruta);
	return { ca: base, es: base === '/' ? `${PREFIJO_CASTELLANO}/` : `${PREFIJO_CASTELLANO}${base}` };
}

/** Dirección absoluta de una ruta en el dominio de Montca. */
export function urlAbsoluta(ruta: string, dominio: string = DOMINIO): string {
	return new URL(ruta, dominio).href;
}

export interface Alternativa {
	hreflang: 'ca' | 'es' | 'x-default';
	href: string;
}

/**
 * Los `hreflang` de una página: `ca`, `es` y `x-default`, que es el valenciano de la raíz (el idioma
 * por defecto de la web). Una página apunta también a sí misma, como pide Google.
 */
export function alternativas(ruta: string, dominio: string = DOMINIO): Alternativa[] {
	const pareja = parejaDeIdiomas(ruta);
	return [
		{ hreflang: 'ca', href: urlAbsoluta(pareja.ca, dominio) },
		{ hreflang: 'es', href: urlAbsoluta(pareja.es, dominio) },
		{ hreflang: 'x-default', href: urlAbsoluta(pareja.ca, dominio) },
	];
}

/**
 * Ruta pública de un archivo de `src/pages`, tal como la da `import.meta.glob('./**\/*.astro')`
 * desde esa carpeta (`./es/qui-som/index.astro` → `/es/qui-som/`). Las rutas con parámetros
 * (`[evento].astro`) devuelven `null`: sus valores los pone quien llama.
 */
export function rutaDeArchivo(archivo: string): string | null {
	const relativa = archivo.replace(/^\.\//, '').replace(/\.astro$/, '');
	if (relativa.includes('[')) {
		return null;
	}
	if (relativa === 'index') {
		return '/';
	}
	if (relativa.endsWith('/index')) {
		return `/${relativa.slice(0, -'/index'.length)}/`;
	}
	// Archivo suelto (`404.astro`, `inscripcio/equip.astro`): Astro lo publica como carpeta.
	return `/${relativa}/`;
}

function escaparXml(texto: string): string {
	return texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/**
 * El `sitemap.xml` con las rutas indexables, ordenadas y sin repetir. Cada URL lleva sus
 * alternativas de idioma (`xhtml:link`), las mismas que el `<head>` de la página.
 * Sin `lastmod`: una fecha inventada es peor que ninguna.
 */
export function xmlSitemap(rutas: string[], dominio: string = DOMINIO): string {
	const indexables = [...new Set(rutas.filter(esIndexable))].sort();
	const entradas = indexables.map((ruta) => {
		const enlaces = alternativas(ruta, dominio).map(
			(alt) => `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${escaparXml(alt.href)}"/>`,
		);
		return ['  <url>', `    <loc>${escaparXml(urlAbsoluta(ruta, dominio))}</loc>`, ...enlaces, '  </url>'].join('\n');
	});
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
		...entradas,
		'</urlset>',
		'',
	].join('\n');
}

/**
 * El `robots.txt`: permite todo lo público, no deja rastrear lo privado (en los dos idiomas) ni la
 * API, y apunta al sitemap. `*` en mitad de una ruta lo entienden Google y Bing.
 */
export function textoRobots(dominio: string = DOMINIO): string {
	const privadas = ['/admin/', '/inscripcio/', '/esdeveniments/*/inscripcio/'];
	const lineas = privadas.flatMap((ruta) => [`Disallow: ${ruta}`, `Disallow: ${PREFIJO_CASTELLANO}${ruta}`]);
	// La API (funciones de Netlify) no tiene versión por idioma.
	return ['User-agent: *', 'Allow: /', ...lineas, 'Disallow: /api/', '', `Sitemap: ${urlAbsoluta('/sitemap.xml', dominio)}`, ''].join('\n');
}

export interface DatosOrganizacion {
	/** URL absoluta del logotipo (PNG). */
	logo: string;
	/** Descripción en el idioma de la página. */
	descripcion: string;
	/** Correo público de contacto (`CORREO_CONTACTO`). */
	correo: string;
	dominio?: string;
}

/**
 * `SportsOrganization` de la portada. Solo datos que ya salen en la web o en `docs/info-montca.md`.
 * Sin `address` con calle: el domicilio de Montca es una vivienda particular (decisiones, sección 5).
 * Sin `sameAs`: la web todavía no enlaza ninguna red social (TODO en `Pie.astro`).
 */
export function organizacionJsonLd({ logo, descripcion, correo, dominio = DOMINIO }: DatosOrganizacion) {
	return {
		'@context': 'https://schema.org',
		'@type': 'SportsOrganization',
		'@id': `${urlAbsoluta('/', dominio)}#organizacion`,
		name: 'Montca Actiu',
		legalName: 'Associació Juvenil i Esportiva Montca Actiu',
		url: urlAbsoluta('/', dominio),
		logo,
		description: descripcion,
		email: correo,
		address: { '@type': 'PostalAddress', addressLocality: 'Cocentaina', addressCountry: 'ES' },
		areaServed: [
			{ '@type': 'Place', name: 'Serra de Mariola' },
			{ '@type': 'AdministrativeArea', name: "l'Alcoià" },
			{ '@type': 'AdministrativeArea', name: 'el Comtat' },
		],
	};
}

