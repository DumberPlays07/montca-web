/**
 * El formulario de solicitudes y sus páginas en la web publicada (spec 003, T018 y T033). Mira el `dist/` real, así
 * que corre después del build (`postbuild`).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const DIST = join(import.meta.dirname, '..', 'dist');
const leer = (ruta: string) => readFileSync(join(DIST, ruta), 'utf8');

describe('formulario de solicitudes en Contacte', () => {
	for (const ruta of ['contacte/index.html', 'es/contacte/index.html']) {
		it(`${ruta} lleva el formulario, que funciona sin JavaScript`, () => {
			const html = leer(ruta);
			assert.match(html, /id="formulari"/);
			assert.match(html, /<form[^>]*action="\/api\/solicitud"/);
			assert.match(html, /<form[^>]*method="post"/);
			assert.doesNotMatch(html, /<form[^>]*novalidate[^>]*data-formulario-solicitud/i, 'novalidate solo lo pone el script');
			assert.match(html, /name="sitio_web"[^>]*tabindex="-1"|tabindex="-1"[^>]*name="sitio_web"/);
			assert.match(html, /<input type="hidden" name="idioma" value="(ca|es)"/);
		});
	}

	it('el HTML no lleva la URL del Apps Script ni nombres de variables secretas', () => {
		for (const ruta of ['contacte/index.html', 'es/contacte/index.html']) {
			const html = leer(ruta);
			assert.doesNotMatch(html, /script\.google\.com|SOLICITUDES_|IP_HASH_PEPPER/);
		}
	});

	it('ningún archivo publicado lleva la URL de un Apps Script', () => {
		const archivos = readdirSync(DIST, { recursive: true, encoding: 'utf8' }).filter((ruta) => /\.(html|js)$/.test(ruta));
		for (const archivo of archivos) {
			assert.doesNotMatch(leer(archivo), /script\.google\.com\/macros/, archivo);
		}
	});
});

describe('páginas de agradecimiento y error', () => {
	const paginas = ['contacte/gracies/index.html', 'es/contacte/gracias/index.html', 'contacte/error/index.html', 'es/contacte/error/index.html'];
	for (const ruta of paginas) {
		it(`${ruta} existe y lleva noindex`, () => {
			assert.match(leer(ruta), /<meta name="robots" content="noindex, nofollow"/);
		});
	}

	it('el selector de idioma del agradecimiento lleva a su traducción, que se llama distinto', () => {
		assert.match(leer('contacte/gracies/index.html'), /class="idioma" href="\/es\/contacte\/gracias\/"/);
		assert.match(leer('es/contacte/gracias/index.html'), /class="idioma" href="\/contacte\/gracies\/"/);
	});

	it('la página de error enlaza de vuelta al formulario', () => {
		assert.match(leer('contacte/error/index.html'), /href="\/contacte\/#formulari"/);
		assert.match(leer('es/contacte/error/index.html'), /href="\/es\/contacte\/#formulari"/);
	});
});
