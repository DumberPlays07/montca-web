/**
 * Tests de `comprobarPrivacidad` (T036, FR-099, research R8). Los casos de fallo se prueban con un
 * `dist/` de prueba en un directorio temporal: el build real, sin páginas de inscripción, no
 * puede fallar.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { comprobarPrivacidad, textoDeApartado } from './comprobar-privacidad.ts';

const PRIVACIDAD = readFileSync(new URL('../../docs/legal/privacidad.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const RUTA_CA = 'privacitat/index.html';
const RUTA_ES = 'es/privacitat/index.html';

/** Lo que de la política tiene que llevar cada página publicada, sacado del documento como lo saca el script. */
const TEXTO_ES = textoDeApartado(PRIVACIDAD, 'es');
const TEXTO_CA = textoDeApartado(PRIVACIDAD, 'ca');

/** Una página con la política publicada: el identificador y el apartado, con marcas HTML y entidades. */
function paginaPublicada(texto: string, version = 'privacidad-v1'): string {
	const escapado = texto.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
	return `<!doctype html><html><head><title>Política</title><style>p{color:red}</style></head>
<body><main><h1>Política</h1><p>Versió: <strong>${version}</strong> · Data: 28/11/2026</p>
<section><p>${escapado.slice(0, 40)}<span>${escapado.slice(40)}</span></p></section></main>
<script>var x = "${texto}";</script></body></html>`;
}

const PAGINA_PROVISIONAL = `<!doctype html><html><head><title>Política de privacitat</title></head>
<body><main><h1>Política de privacitat</h1><p>Pròximament. Aquest text legal està en revisió.</p></main></body></html>`;

let dist: string;

function escribir(ruta: string, contenido: string): void {
	const completa = join(dist, ruta);
	mkdirSync(dirname(completa), { recursive: true });
	writeFileSync(completa, contenido, 'utf8');
}

function conPaginasDeInscripcion(ruta = 'inscripcio/index.html'): void {
	escribir(ruta, '<!doctype html><title>Inscripció</title>');
}

function conPoliticaPublicada(): void {
	escribir(RUTA_CA, paginaPublicada(TEXTO_CA));
	escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
}

/** `contexto: null` es «sin CONTEXT» (un valor por defecto no distinguiría `undefined` de «no lo pasé»). */
function comprobar(contexto: string | null = 'production') {
	return comprobarPrivacidad({ carpetaDist: dist, privacidad: PRIVACIDAD, contexto: contexto ?? undefined });
}

beforeEach(() => {
	dist = mkdtempSync(join(tmpdir(), 'montca-dist-'));
});

afterEach(() => {
	rmSync(dist, { recursive: true, force: true });
});

describe('textoDeApartado', () => {
	it('saca el texto del apartado 6 de cada idioma, sin marcas de Markdown', () => {
		assert.match(TEXTO_ES, /^Algunos de estos proveedores tratan datos en Estados Unidos/);
		assert.match(TEXTO_CA, /^Alguns d'aquests proveïdors tracten dades als Estats Units/);
		assert.ok(!/[*`\[\]]/.test(TEXTO_ES + TEXTO_CA), 'sin **, `, ni corchetes');
	});

	it('falla con un mensaje claro si el documento ya no tiene el apartado', () => {
		assert.throws(() => textoDeApartado('# Política\n\n## 1. Responsable\n\nTexto.', 'es'), /apartado 6/);
	});
});

describe('comprobarPrivacidad: cuándo no comprueba nada', () => {
	it('fuera de producción no comprueba, aunque haya páginas de inscripción y falte la política', () => {
		conPaginasDeInscripcion();
		for (const contexto of [null, 'dev', 'deploy-preview', 'branch-deploy']) {
			assert.deepEqual(comprobar(contexto), { comprobado: false, errores: [] });
		}
	});

	it('en producción, sin páginas de inscripción, no comprueba nada: no rompe la web actual', () => {
		escribir(RUTA_CA, PAGINA_PROVISIONAL);
		escribir(RUTA_ES, PAGINA_PROVISIONAL);
		assert.deepEqual(comprobar(), { comprobado: false, errores: [] });
	});

	it('en producción, con un dist vacío, tampoco comprueba (no hay inscripciones)', () => {
		assert.deepEqual(comprobar(), { comprobado: false, errores: [] });
	});
});

describe('comprobarPrivacidad: detecta las páginas de inscripción', () => {
	for (const ruta of [
		'inscripcio/equip/index.html',
		'es/inscripcio/index.html',
		'esdeveniments/torneig-nadal-2026/inscripcio/index.html',
		'es/esdeveniments/torneig-nadal-2026/inscripcio/equip/index.html',
	]) {
		it(`con ${ruta} comprueba la política`, () => {
			conPaginasDeInscripcion(ruta);
			const resultado = comprobar();
			assert.equal(resultado.comprobado, true);
			assert.equal(resultado.errores.length, 2, 'faltan las dos páginas de privacidad');
		});
	}

	it('una página que solo se llama parecido a inscripción no cuenta', () => {
		escribir('esdeveniments/torneig-nadal-2026/inscripcions-info/index.html', '<title>x</title>');
		escribir('blog/inscripcio-tardana/index.html', '<title>x</title>');
		assert.equal(comprobar().comprobado, false);
	});
});

describe('comprobarPrivacidad: con páginas de inscripción', () => {
	it('con la política publicada en las dos lenguas, pasa', () => {
		conPaginasDeInscripcion();
		conPoliticaPublicada();
		assert.deepEqual(comprobar(), { comprobado: true, errores: [] });
	});

	it('el texto de la página puede llevar marcas HTML y entidades (&#39;, &amp;) y aun así coincide', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_CA));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		assert.ok(readFileSync(join(dist, RUTA_CA), 'utf8').includes('&#39;'), 'la página de prueba usa entidades');
		assert.deepEqual(comprobar().errores, []);
	});

	it('si falta una de las dos páginas, falla y dice cuál', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_CA));
		const { comprobado, errores } = comprobar();
		assert.equal(comprobado, true);
		assert.equal(errores.length, 1);
		assert.match(errores[0], /dist\/es\/privacitat\/index\.html.*no existe/s);
	});

	it('la página provisional falla en las dos lenguas', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, PAGINA_PROVISIONAL);
		escribir(RUTA_ES, PAGINA_PROVISIONAL);
		const { errores } = comprobar();
		assert.equal(errores.length, 2);
		for (const error of errores) {
			assert.match(error, /provisional|no tiene|no contiene/i);
		}
	});

	it('se comprueba el contenido, no el título: un título correcto con la página vacía falla', () => {
		conPaginasDeInscripcion();
		const soloTitulo = '<!doctype html><title>Política de privacitat · privacidad-v1</title><h1>Política de privacitat</h1>';
		escribir(RUTA_CA, soloTitulo);
		escribir(RUTA_ES, soloTitulo);
		assert.equal(comprobar().errores.length, 2);
	});

	it('con el apartado pero sin el identificador de versión, falla', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_CA, 'v1'));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		const { errores } = comprobar();
		assert.equal(errores.length, 1);
		assert.match(errores[0], /privacitat.*privacidad-v1/s);
	});

	it('con una versión anterior publicada (privacidad-v0), falla', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_CA, 'privacidad-v0'));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		assert.equal(comprobar().errores.length, 1);
	});

	it('con el identificador pero sin el texto del apartado, falla', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada('Un texto cualquiera que no es la política.'));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		const { errores } = comprobar();
		assert.equal(errores.length, 1);
		assert.match(errores[0], /texto del apartado 6/);
	});

	it('un texto en el idioma equivocado falla: la página en castellano no vale para el valenciano', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_ES));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		const { errores } = comprobar();
		assert.equal(errores.length, 1);
		assert.match(errores[0], /dist\/privacitat\/index\.html/);
	});

	it('el identificador que se exige sale del documento: si sube de versión, la página tiene que subir', () => {
		conPaginasDeInscripcion();
		conPoliticaPublicada();
		const v2 = PRIVACIDAD.replaceAll('privacidad-v1', 'privacidad-v2');
		const { errores } = comprobarPrivacidad({ carpetaDist: dist, privacidad: v2, contexto: 'production' });
		assert.equal(errores.length, 2);
		assert.match(errores[0], /privacidad-v2/);
	});

	it('el identificador no vale dentro de otro: privacidad-v10 no cumple privacidad-v1', () => {
		conPaginasDeInscripcion();
		escribir(RUTA_CA, paginaPublicada(TEXTO_CA, 'privacidad-v10'));
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES, 'privacidad-v10'));
		assert.equal(comprobar().errores.length, 2);
	});

	it('el texto del <script> o del <style> no cuenta como contenido de la página', () => {
		conPaginasDeInscripcion();
		const soloEnScript = `<!doctype html><title>x</title><script>var a = "privacidad-v1 ${TEXTO_CA}";</script>`;
		escribir(RUTA_CA, soloEnScript);
		escribir(RUTA_ES, paginaPublicada(TEXTO_ES));
		assert.equal(comprobar().errores.length, 1);
	});
});
