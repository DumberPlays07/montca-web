/**
 * Las páginas de Actividades en la web construida (spec 004). Mira el `dist/` real, así que corre después del build.
 * Vale con el formulario de solicitudes encendido o apagado; `solicitudes.dist-test.ts` construye el otro caso.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { Idioma } from '../src/components/textos-navegacion.ts';
import { ruta } from '../src/components/textos-navegacion.ts';
import { comprobarActividades } from '../src/lib/actividades/catalogo.ts';
import { rutaActividad } from '../src/lib/actividades/rutas.ts';
import { enlaceSolicitud, formularioDisponible } from '../src/lib/solicitudes/disponible.ts';
import { DOMINIO } from '../src/lib/seo/seo.ts';
import { leerArchivosDeActividades } from './actividades/generar-catalogo.ts';

const DIST = join(import.meta.dirname, '..', 'dist');
const IDIOMAS: readonly Idioma[] = ['ca', 'es'];
const actividades = comprobarActividades(leerArchivosDeActividades());
const publicadas = actividades.filter(({ data }) => data.estado === 'publicada');
const conPagina = publicadas.filter(({ data }) => data.categoria === 'activitats' || data.categoria === 'rutes');

const leer = (pagina: string) => readFileSync(join(DIST, pagina, 'index.html'), 'utf8');

/** El `<main>` sin entidades HTML, para comparar con los textos de los YAML. */
function contenido(pagina: string): string {
	const html = leer(pagina);
	return html
		.slice(html.indexOf('<main'), html.indexOf('</main>'))
		.replaceAll('&#39;', "'")
		.replaceAll('&quot;', '"')
		.replaceAll('&#38;', '&')
		.replaceAll('&amp;', '&');
}

/** Los enlaces de un trozo de HTML, con su texto tal como lo lee un lector de pantalla. */
function enlaces(html: string): { href: string; texto: string }[] {
	return [...html.matchAll(/<a\b[^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map((m) => ({
		href: m[1],
		texto: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
	}));
}

const presupuesto = (lang: Idioma, id: string) => enlaceSolicitud(ruta(lang, 'contacto'), { activitat: id }, formularioDisponible(process.env));

for (const lang of IDIOMAS) {
	describe(`página de cada actividad (${lang})`, () => {
		for (const { id, data } of conPagina) {
			const pagina = rutaActividad(lang, { id, data }) as string;

			it(`${pagina} lleva sus datos y las dos vías`, () => {
				const html = contenido(pagina);
				assert.match(html, new RegExp(`<h1[^>]*>${data.nombre[lang]}</h1>`));
				for (const texto of [data.publico, data.grupo, ...(data.temas ?? []).map((tema) => tema.nombre), ...(data.recorrido ?? []).map((hito) => hito.nombre)]) {
					assert.ok(texto !== undefined && html.includes(texto[lang]), `falta «${texto?.[lang]}»`);
				}
				const destinos = enlaces(html).map(({ href }) => href);
				const whatsapp = destinos.find((href) => href.startsWith('https://wa.me/'));
				assert.ok(whatsapp !== undefined && decodeURIComponent(whatsapp).includes(data.nombre[lang]), 'el mensaje de WhatsApp nombra la actividad');
				for (const destino of [presupuesto(lang, id), ruta(lang, 'actividades'), ruta(lang, 'agenda'), ruta(lang, 'contacto')]) {
					assert.ok(destinos.includes(destino), `falta el enlace a ${destino}`);
				}
				for (const otra of actividades.filter((candidata) => data.relacionadas.includes(candidata.id))) {
					assert.ok(destinos.includes(rutaActividad(lang, otra) as string), `falta la relacionada ${otra.id}`);
				}
			});

			it(`${pagina} no dice nada que Montca no haya dado ni enlaza Google Forms`, () => {
				const html = contenido(pagina);
				assert.doesNotMatch(html, /€|\beuros?\b/i);
				assert.doesNotMatch(html, /docs\.google|forms\.gle|google\.[a-z]+\/maps/);
				assert.doesNotMatch(html, /undefined|\[object|\{actividad\}/);
			});
		}
	});

	describe(`lista de Activitats (${lang})`, () => {
		const lista = ruta(lang, 'actividades');

		it('salen todas una vez y en orden', () => {
			const html = contenido(lista);
			const posiciones = actividades.map(({ data }) => html.indexOf(data.frase[lang]));
			assert.ok(posiciones.every((posicion) => posicion >= 0));
			assert.deepEqual(posiciones, [...posiciones].sort((a, b) => a - b));
			for (const { data } of actividades) {
				assert.equal(html.split(data.frase[lang]).length - 1, 1, data.nombre[lang]);
			}
		});

		it('cada publicada lleva a su página y a pedir presupuesto, y «Pròximament» a ningún sitio', () => {
			const esperados = publicadas.flatMap((actividad) => [rutaActividad(lang, actividad) as string, presupuesto(lang, actividad.id)]);
			assert.deepEqual(enlaces(contenido(lista)).map(({ href }) => href), esperados);
		});

		it('cada enlace dice de qué actividad es', () => {
			const textos = enlaces(contenido(lista)).map(({ texto }) => texto);
			assert.equal(new Set(textos).size, textos.length);
			publicadas.forEach(({ data }, i) => {
				assert.ok(textos[i * 2].startsWith(data.nombre[lang]), textos[i * 2]);
				assert.ok(textos[i * 2 + 1].endsWith(`: ${data.nombre[lang]}`), textos[i * 2 + 1]);
			});
		});

		it('se llega en un toque desde la barra inferior y en dos desde el mapa (SC-001)', () => {
			const portada = leer(ruta(lang, 'inicio'));
			assert.ok(enlaces(portada).some(({ href }) => href === lista));
			assert.ok(enlaces(contenido(ruta(lang, 'inicio'))).some(({ href }) => href === lista), 'el mapa no enlaza la lista');
		});
	});

	it(`Escoles i AMPA usa los mismos datos (${lang})`, () => {
		const html = contenido(ruta(lang, 'escuelas'));
		for (const { id, data } of publicadas) {
			const esDeGrupo = data.categoria !== 'repte';
			assert.equal(html.includes(`<h3`) && html.includes(`>${data.nombre[lang]}</h3>`), esDeGrupo, id);
			if (esDeGrupo) {
				for (const texto of [data.descripcion, data.publico, data.grupo]) {
					assert.ok(texto !== undefined && html.includes(texto[lang]), `${id}: falta «${texto?.[lang]}»`);
				}
			}
		}
	});
}

describe('título, idioma y terceros', () => {
	const paginas = IDIOMAS.flatMap((lang) => [ruta(lang, 'actividades'), ...conPagina.map((actividad) => rutaActividad(lang, actividad) as string)]);

	it('son diez páginas, con título y descripción que no se repiten', () => {
		assert.equal(paginas.length, 10);
		for (const etiqueta of [/<title>([^<]+)<\/title>/, /<meta name="description" content="([^"]+)"/]) {
			for (const lang of IDIOMAS) {
				const valores = paginas.filter((pagina) => pagina.startsWith('/es/') === (lang === 'es')).map((pagina) => leer(pagina).match(etiqueta)?.[1]);
				assert.ok(valores.every((valor) => valor !== undefined));
				assert.equal(new Set(valores).size, valores.length);
			}
		}
	});

	it('cada una señala su versión en el otro idioma y está en el sitemap', () => {
		const sitemap = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
		for (const pagina of paginas) {
			const otra = pagina.startsWith('/es/') ? pagina.slice(3) : `/es${pagina}`;
			assert.ok(existsSync(join(DIST, otra, 'index.html')), otra);
			assert.ok(leer(pagina).includes(`href="${DOMINIO}${otra}"`), pagina);
			assert.ok(sitemap.includes(`<loc>${DOMINIO}${pagina}</loc>`), pagina);
		}
	});

	it('no cargan nada de otros dominios (FR-027)', () => {
		for (const pagina of paginas) {
			const recursos = [...leer(pagina).matchAll(/<(?:script|img|iframe|source|link rel="(?:stylesheet|preload)")[^>]*?(?:src|srcset|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
			assert.deepEqual(recursos, [], pagina);
		}
	});
});
