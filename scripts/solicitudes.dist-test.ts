/**
 * El formulario de solicitudes y sus páginas en la web publicada (spec 003, T018, T033 y FR-016). Mira el `dist/` real,
 * así que corre después del build (`postbuild`).
 *
 * El formulario solo sale si al construir están las dos variables del Apps Script. `dist/` es uno de los dos casos (el que
 * toque en este entorno); el otro se construye aquí en una carpeta temporal, con valores falsos o sin ellos. Así cada
 * build comprueba los dos. Ningún mensaje de estas pruebas escribe el valor de las variables.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ACTIVIDADES, ACTIVIDAD_POR_DEFECTO } from '../src/lib/solicitudes/catalogo.ts';
import { VARIABLES_FORMULARIO, formularioDisponible } from '../src/lib/solicitudes/disponible.ts';

const RAIZ = join(import.meta.dirname, '..');
const ASTRO = join(RAIZ, 'node_modules/astro/bin/astro.mjs');
const VALORES_FALSOS = {
	SOLICITUDES_APPS_SCRIPT_URL: 'https://ejemplo.invalid/macros/s/url-falsa-de-prueba/exec',
	SOLICITUDES_SECRETO: 'secreto-falso-de-prueba-0123456789',
};
const SIN_VARIABLES = Object.fromEntries(VARIABLES_FORMULARIO.map((nombre) => [nombre, undefined]));

const PAGINAS_CONTACTE = [
	{ archivo: 'contacte/index.html', escoles: 'escoles-i-ampa/index.html', error: 'contacte/error/index.html', ruta: '/contacte/' },
	{ archivo: 'es/contacte/index.html', escoles: 'es/escoles-i-ampa/index.html', error: 'es/contacte/error/index.html', ruta: '/es/contacte/' },
];
const PAGINAS_RESULTADO = ['contacte/gracies/index.html', 'es/contacte/gracias/index.html', 'contacte/error/index.html', 'es/contacte/error/index.html'];

/** Construye la web en `carpeta` con las variables dadas y devuelve lo que ha escrito en pantalla. */
function construir(carpeta: string, variables: Record<string, string | undefined>): string {
	return execFileSync(process.execPath, [ASTRO, 'build', '--outDir', carpeta], {
		cwd: RAIZ,
		env: { ...process.env, ...variables },
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});
}

function comprobarWeb(carpeta: () => string, conFormulario: boolean, valores: () => string[]): void {
	const leer = (ruta: string) => readFileSync(join(carpeta(), ruta), 'utf8');

	for (const { archivo, escoles, error, ruta } of PAGINAS_CONTACTE) {
		if (conFormulario) {
			it(`${archivo} lleva el formulario, que funciona sin JavaScript`, () => {
				const html = leer(archivo);
				assert.match(html, /id="formulari"/);
				assert.match(html, /<form[^>]*action="\/api\/solicitud"/);
				assert.match(html, /<form[^>]*method="post"/);
				assert.doesNotMatch(html, /<form[^>]*novalidate[^>]*data-formulario-solicitud/i, 'novalidate solo lo pone el script');
				assert.match(html, /name="sitio_web"[^>]*tabindex="-1"|tabindex="-1"[^>]*name="sitio_web"/);
				assert.match(html, /<input type="hidden" name="idioma" value="(ca|es)"/);
			});

			it(`${ruta}: Escoles y la página de error llevan al formulario`, () => {
				assert.ok(leer(escoles).includes(`href="${ruta}?tipus=escola#formulari"`));
				assert.ok(leer(error).includes(`href="${ruta}#formulari"`));
			});

			it(`${ruta}: la lista de Activitats pide presupuesto con cada actividad del formulario ya elegida`, () => {
				const lista = leer(archivo.replace('contacte', 'activitats'));
				const opciones = ACTIVIDADES.filter(({ id }) => id !== ACTIVIDAD_POR_DEFECTO);
				assert.ok(opciones.length > 0);
				for (const { id } of opciones) {
					assert.ok(lista.includes(`href="${ruta}?activitat=${id}#formulari"`), id);
					assert.ok(leer(archivo).includes(`<option value="${id}"`), id);
				}
			});
		} else {
			it(`${archivo} no lleva el formulario y sí WhatsApp y el correo`, () => {
				const html = leer(archivo);
				assert.doesNotMatch(html, /id="formulari"|<form|\/api\/solicitud/);
				const contenido = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
				assert.match(contenido, /href="https:\/\/wa\.me\//);
				assert.match(contenido, /href="mailto:/);
			});

			it(`${ruta}: Escoles y la página de error llevan a Contacte, y nada apunta a #formulari`, () => {
				for (const pagina of [escoles, error]) {
					const html = leer(pagina);
					assert.ok(html.slice(html.indexOf('<main')).includes(`href="${ruta}"`), pagina);
				}
				for (const pagina of readdirSync(carpeta(), { recursive: true, encoding: 'utf8' }).filter((nombre) => nombre.endsWith('.html'))) {
					assert.ok(!leer(pagina).includes('#formulari'), pagina);
				}
			});
		}
	}

	it('ningún archivo publicado lleva el valor ni el nombre de las variables, ni la URL de un Apps Script', () => {
		const archivos = readdirSync(carpeta(), { recursive: true, encoding: 'utf8' }).filter((ruta) => /\.(html|js|css|json|xml|txt|map)$/.test(ruta));
		for (const archivo of archivos) {
			const texto = leer(archivo);
			// `assert.ok` y no `doesNotMatch`: si falla, el mensaje solo dice el archivo.
			assert.ok(!valores().some((valor) => texto.includes(valor)), `${archivo} lleva el valor de una variable`);
			assert.ok(!/script\.google\.com\/macros|SOLICITUDES_|IP_HASH_PEPPER/.test(texto), `${archivo} nombra la configuración`);
		}
	});

	for (const ruta of PAGINAS_RESULTADO) {
		it(`${ruta} existe y lleva noindex`, () => {
			assert.match(leer(ruta), /<meta name="robots" content="noindex, nofollow"/);
		});
	}

	it('el selector de idioma del agradecimiento lleva a su traducción, que se llama distinto', () => {
		assert.match(leer('contacte/gracies/index.html'), /class="idioma" href="\/es\/contacte\/gracias\/"/);
		assert.match(leer('es/contacte/gracias/index.html'), /class="idioma" href="\/contacte\/gracies\/"/);
	});
}

const enDist = formularioDisponible(process.env);
const nombreDelCaso = (conFormulario: boolean) => (conFormulario ? 'con las variables: sale el formulario' : 'sin las variables: el formulario no sale');

describe(`dist/, ${nombreDelCaso(enDist)}`, () => {
	const valores = VARIABLES_FORMULARIO.map((nombre) => (process.env[nombre] ?? '').trim()).filter((valor) => valor !== '');
	comprobarWeb(() => join(RAIZ, 'dist'), enDist, () => valores);
});

describe(`el otro caso, ${nombreDelCaso(!enDist)}`, () => {
	let carpeta = '';
	let registro = '';
	before(() => {
		carpeta = mkdtempSync(join(tmpdir(), 'montca-solicitudes-'));
		registro = construir(carpeta, enDist ? SIN_VARIABLES : VALORES_FALSOS);
	});
	after(() => rmSync(carpeta, { recursive: true, force: true }));

	comprobarWeb(() => carpeta, !enDist, () => Object.values(VALORES_FALSOS));

	it('el registro del build no escribe el valor de las variables', () => {
		assert.ok(registro.length > 0, 'no se ha leído el registro');
		assert.ok(!Object.values(VALORES_FALSOS).some((valor) => registro.includes(valor)));
	});
});
