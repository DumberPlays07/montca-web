/**
 * Convierte un documento de `docs/legal/` en el HTML que se publica (B-08), para que las páginas
 * legales salgan del mismo texto que aprueba Montca y no de una copia.
 *
 * Los documentos tienen: notas internas, `---`, el texto en castellano, `---`, el marcador
 * «**Versió en valencià · `…`**», el texto en valenciano y, si hay, `---` y más notas.
 *
 * Solo entiende el formato que usan esos documentos (títulos de 1 a 3, párrafos, listas con guion,
 * listas numeradas, tablas, negrita, cursiva, código y enlaces). Ante otra cosa, falla en vez de publicarla mal.
 */
import { type ClaveRuta, type Idioma, ruta } from '../../components/textos-navegacion.ts';

/** Fecha de «Última actualización». Se cambia cuando cambie un texto publicado. */
export const FECHA_ACTUALIZACION = '04/12/2026';

const MARCADOR_FECHA = /\[(?:fecha de publicación|data de publicació)\]/g;
const MARCADOR_VALENCIANO = /^\*\*Versió en valencià ·/;

/** Rutas con las que los documentos se enlazan entre sí. */
const ENLACES_INTERNOS: Readonly<Record<string, ClaveRuta>> = {
	'/aviso-legal': 'avisoLegal',
	'/privacidad': 'privacidad',
	'/cookies': 'cookies',
};

/** Las líneas del texto publicado en `lang`. */
function lineasPublicadas(documento: string, lang: Idioma): string[] {
	const lineas = documento.replace(/\r\n/g, '\n').split('\n');
	const marca = lang === 'ca' ? lineas.findIndex((l) => MARCADOR_VALENCIANO.test(l)) : lineas.indexOf('---');
	if (marca === -1) {
		throw new Error(`Documento legal: no encuentro dónde empieza el texto en «${lang}».`);
	}
	const resto = lineas.slice(marca + 1);
	const fin = resto.indexOf('---', resto.findIndex((l) => l.startsWith('# ')));
	return fin === -1 ? resto : resto.slice(0, fin);
}

function escapar(texto: string): string {
	return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function destino(href: string, lang: Idioma): string {
	if (/^(https:|mailto:|tel:)/.test(href)) {
		return href;
	}
	const clave = ENLACES_INTERNOS[href];
	if (!clave) {
		throw new Error(`Documento legal: no sé a qué página lleva el enlace «${href}».`);
	}
	return ruta(lang, clave);
}

/** Marcas dentro de una línea. El texto se escapa antes de añadir etiquetas. */
function enLinea(texto: string, lang: Idioma): string {
	return escapar(texto)
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, visible: string, href: string) => `<a href="${destino(href, lang)}">${visible}</a>`)
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		// Regla del punto flotante (DESIGN.md): el «·» entre dos datos se dibuja con CSS.
		.replace(/ · /g, ' <span class="punto" aria-hidden="true"></span><span class="solo-lector">·</span> ');
}

const celdas = (fila: string) => fila.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** Cada celda lleva el nombre de su columna: en el móvil la tabla se apila y la cabecera no se ve. */
function tabla(filas: string[], lang: Idioma): string {
	const [cabecera, , ...cuerpo] = filas.map(celdas);
	const titulos = cabecera.map((v) => `<th scope="col">${enLinea(v, lang)}</th>`).join('');
	const datos = cuerpo
		.map((fila) => `<tr>${fila.map((v, i) => `<td data-columna="${escapar(cabecera[i])}">${enLinea(v, lang)}</td>`).join('')}</tr>`)
		.join('');
	return `<table><thead><tr>${titulos}</tr></thead><tbody>${datos}</tbody></table>`;
}

function bloque(lineas: string[], lang: Idioma): string {
	const [primera] = lineas;
	const titulo = /^(#{1,3}) (.+)$/.exec(primera);
	if (titulo && lineas.length === 1) {
		const nivel = titulo[1].length;
		return `<h${nivel}>${enLinea(titulo[2], lang)}</h${nivel}>`;
	}
	if (lineas.every((l) => l.startsWith('- '))) {
		return `<ul>${lineas.map((l) => `<li>${enLinea(l.slice(2), lang)}</li>`).join('')}</ul>`;
	}
	if (lineas.every((l) => /^\d+\. /.test(l))) {
		return `<ol>${lineas.map((l) => `<li>${enLinea(l.replace(/^\d+\. /, ''), lang)}</li>`).join('')}</ol>`;
	}
	if (lineas.length > 2 && lineas.every((l) => l.startsWith('|'))) {
		return tabla(lineas, lang);
	}
	if (lineas.some((l) => /^(#|>|\||- |\d+\. |\s)/.test(l))) {
		throw new Error(`Documento legal: no sé publicar este formato: «${primera}».`);
	}
	return `<p>${enLinea(lineas.join(' '), lang)}</p>`;
}

/**
 * El HTML del texto publicado en `lang`. `datos` rellena los marcadores `{{nombre}}`.
 * @throws Error si falta un dato, un enlace no lleva a ninguna página o hay un formato desconocido.
 */
export function htmlLegal(documento: string, lang: Idioma, datos: Record<string, string> = {}): string {
	const texto = lineasPublicadas(documento, lang)
		.join('\n')
		.replace(MARCADOR_FECHA, FECHA_ACTUALIZACION)
		.replace(/\{\{(\w+)\}\}/g, (_, nombre: string) => {
			const valor = datos[nombre];
			if (!valor) {
				throw new Error(`Documento legal: falta el dato «${nombre}».`);
			}
			return valor;
		});
	return texto
		.split(/\n{2,}/)
		.map((parte) => parte.trim())
		.filter((parte) => parte !== '')
		.map((parte) => bloque(parte.split('\n'), lang))
		.join('\n');
}
