/**
 * `sitemap.xml` (B-14): todas las páginas públicas de `src/pages`, en los dos idiomas, más una por
 * evento de la colección. Lo que no se indexa (gestión, inscripción, páginas con enlace de equipo,
 * 404) lo quita `xmlSitemap` con `esIndexable`. `scripts/seo.dist-test.ts` comprueba, tras el build,
 * que cada URL existe, no lleva `noindex` y que no falta ninguna página pública.
 */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { rutaDeArchivo, xmlSitemap } from '../lib/seo/seo';

// Rutas con parámetros: de dónde salen sus valores. Si se añade otra, el build falla hasta ponerla aquí.
const RUTAS_CON_PARAMETROS: Record<string, () => Promise<string[]>> = {
	'./esdeveniments/[evento].astro': async () => (await getCollection('eventos')).map((evento) => `/esdeveniments/${evento.id}/`),
	'./es/esdeveniments/[evento].astro': async () => (await getCollection('eventos')).map((evento) => `/es/esdeveniments/${evento.id}/`),
	'./activitats/[actividad].astro': async () => (await actividadesConPagina()).map(({ id }) => `/activitats/${id}/`),
	'./es/activitats/[actividad].astro': async () => (await actividadesConPagina()).map(({ id }) => `/es/activitats/${id}/`),
};

/** PROTOTIPO C-01: las mismas que `getStaticPaths` de `activitats/[actividad].astro`. */
function actividadesConPagina() {
	return getCollection('actividades', ({ data }) => data.categoria === 'activitats');
}

export const GET: APIRoute = async () => {
	const archivos = Object.keys(import.meta.glob('./**/*.astro'));
	const rutas: string[] = [];
	for (const archivo of archivos) {
		const ruta = rutaDeArchivo(archivo);
		if (ruta !== null) {
			rutas.push(ruta);
			continue;
		}
		const valores = RUTAS_CON_PARAMETROS[archivo];
		if (valores === undefined) {
			throw new Error(`sitemap.xml: falta decir en RUTAS_CON_PARAMETROS qué páginas genera ${archivo}.`);
		}
		rutas.push(...(await valores()));
	}
	return new Response(xmlSitemap(rutas), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
