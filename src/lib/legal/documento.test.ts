import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { textoDeApartado } from '../../../scripts/legal/comprobar-privacidad.ts';
import { COOKIE_ACCESO, COOKIE_REFRESCO } from '../inscripciones/sesion-admin.ts';
import { FECHA_ACTUALIZACION, htmlLegal } from './documento.ts';

const leer = (nombre: string) => readFileSync(new URL(`../../../docs/legal/${nombre}`, import.meta.url), 'utf8');
const PRIVACIDAD = leer('privacidad.md');
const visible = (html: string) => html.replace(/<\/?(?:strong|em|a|code)\b[^>]*>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

/** Un documento mínimo con la forma de los de `docs/legal/`. */
const documento = (es: string, ca = es) =>
	`# Título\n\nNota interna.\n\n---\n\n# Hola\n\n${es}\n\n---\n\n**Versió en valencià · \`x-ca\`**\n\n# Bon dia\n\n${ca}\n\n---\n\n## Notas finales\n\nNo se publica.\n`;

describe('htmlLegal: qué parte se publica', () => {
	it('cada idioma lleva solo su texto: ni las notas internas ni el otro idioma', () => {
		const es = htmlLegal(documento('Texto.', 'Text.'), 'es');
		const ca = htmlLegal(documento('Texto.', 'Text.'), 'ca');
		assert.equal(es, '<h1>Hola</h1>\n<p>Texto.</p>');
		assert.equal(ca, '<h1>Bon dia</h1>\n<p>Text.</p>');
	});

	it('admite finales de línea de Windows', () => {
		assert.equal(htmlLegal(documento('Texto.').replace(/\n/g, '\r\n'), 'es'), '<h1>Hola</h1>\n<p>Texto.</p>');
	});

	it('falla si el documento no tiene la forma esperada', () => {
		assert.throws(() => htmlLegal('# Solo un título', 'es'), /no encuentro/);
		assert.throws(() => htmlLegal('# Solo un título', 'ca'), /no encuentro/);
	});
});

describe('htmlLegal: formato', () => {
	const html = (texto: string) => htmlLegal(documento(texto), 'es').replace('<h1>Hola</h1>\n', '');

	it('títulos, listas, negrita, cursiva y código', () => {
		assert.equal(html('## Uno\n\n### Dos\n\n- **a:** *b*\n- `c`'), '<h2>Uno</h2>\n<h3>Dos</h3>\n<ul><li><strong>a:</strong> <em>b</em></li><li><code>c</code></li></ul>');
	});

	it('listas numeradas (las usan las normas del torneo)', () => {
		assert.equal(html('1. uno\n2. **dos**'), '<ol><li>uno</li><li><strong>dos</strong></li></ol>');
	});

	it('cada celda lleva el nombre de su columna, para apilar la tabla en el móvil', () => {
		const tabla = html(['| A | B |', '| --- | --- |', '| 1 | 2 |'].join(String.fromCharCode(10)));
		assert.match(tabla, /^<table><thead><tr><th scope="col">A<\/th><th scope="col">B<\/th><\/tr><\/thead>/);
		assert.match(tabla, /<tbody><tr><td data-columna="A">1<\/td><td data-columna="B">2<\/td><\/tr><\/tbody><\/table>$/);
	});

	it('el punto entre dos datos se dibuja con CSS; el de «sol·licitud» se queda', () => {
		assert.equal(html('v1 · Fecha sol·licitud'), '<p>v1 <span class="punto" aria-hidden="true"></span><span class="solo-lector">·</span> Fecha sol·licitud</p>');
	});

	it('escapa el HTML del documento', () => {
		assert.equal(html('a <script> & "b"'), '<p>a &lt;script&gt; &amp; &quot;b&quot;</p>');
	});

	it('falla ante un formato que no sabe publicar', () => {
		for (const texto of ['> cita', '#### cuatro', '1. uno\nsuelto']) {
			assert.throws(() => html(texto), /formato/, texto);
		}
	});
});

describe('htmlLegal: enlaces, fecha y datos', () => {
	it('los enlaces internos de los documentos pasan a la ruta real de cada idioma', () => {
		const texto = '[a](/aviso-legal) [p](/privacidad) [c](/cookies)';
		assert.match(htmlLegal(documento(texto), 'ca'), /href="\/avis-legal\/">a<.*href="\/privacitat\/">p<.*href="\/cookies\/">c</);
		assert.match(htmlLegal(documento(texto), 'es'), /href="\/es\/avis-legal\/">a<.*href="\/es\/privacitat\/">p<.*href="\/es\/cookies\/">c</);
	});

	it('un enlace externo se queda igual y un interno desconocido falla', () => {
		assert.match(htmlLegal(documento('[x](https://www.aepd.es)'), 'es'), /href="https:\/\/www\.aepd\.es"/);
		assert.throws(() => htmlLegal(documento('[x](/otra)'), 'es'), /\/otra/);
	});

	it('pone la fecha de actualización en los dos idiomas', () => {
		assert.equal(FECHA_ACTUALIZACION, '04/12/2026');
		const doc = documento('Última actualización: [fecha de publicación]', 'Última actualització: [data de publicació]');
		assert.match(htmlLegal(doc, 'es'), /Última actualización: 04\/12\/2026/);
		assert.match(htmlLegal(doc, 'ca'), /Última actualització: 04\/12\/2026/);
	});

	it('rellena los datos que se le pasan y falla si queda alguno sin rellenar', () => {
		assert.match(htmlLegal(documento('Casa: {{domicilio}}'), 'es', { domicilio: 'Calle <1>' }), /Casa: Calle &lt;1&gt;/);
		assert.throws(() => htmlLegal(documento('Casa: {{domicilio}}'), 'es'), /domicilio/);
	});
});

describe('privacidad.md publicada', () => {
	for (const lang of ['ca', 'es'] as const) {
		const html = htmlLegal(PRIVACIDAD, lang);

		it(`${lang}: lleva la versión, la fecha y lo que exige comprobar:privacidad`, () => {
			assert.match(html, /privacidad-v2/);
			assert.match(html, /(?:Última actualización|Última actualització): 23\/12\/2026/);
			assert.ok(visible(html).includes(textoDeApartado(PRIVACIDAD, lang)));
		});

		it(`${lang}: Google no está entre los proveedores con contrato, y se dice que la cuenta es gratuita`, () => {
			const apartado = html.slice(html.indexOf('<h2>5. '), html.indexOf('<h2>6. '));
			const conContrato = apartado.slice(0, apartado.indexOf('</ul>'));
			assert.match(conContrato, /Supabase/);
			assert.doesNotMatch(conContrato, /Google/);
			assert.match(visible(apartado.slice(conContrato.length)), /(?:Con Google no tenemos ese contrato|Amb Google no tenim aquest contracte)\..*(?:cuenta gratuita|compte gratuït) de Google/);
		});

		it(`${lang}: sin marcas de Markdown, marcadores ni notas internas`, () => {
			assert.doesNotMatch(visible(html), /\*\*|\]\(|\[(fecha|data) de|B-08|Términos decididos/);
		});
	}
});

describe('cookies.md publicada', () => {
	const COOKIES = readFileSync(new URL('../../../docs/legal/cookies.md', import.meta.url), 'utf8');

	for (const lang of ['ca', 'es'] as const) {
		it(`${lang}: nombra las cookies que de verdad pone el panel`, () => {
			const html = htmlLegal(COOKIES, lang);
			assert.ok(html.includes(`<code>${COOKIE_ACCESO}</code>`));
			assert.ok(html.includes(`<code>${COOKIE_REFRESCO}</code>`));
			assert.ok(html.includes(`href="${lang === 'ca' ? '' : '/es'}/privacitat/"`));
		});
	}
});
