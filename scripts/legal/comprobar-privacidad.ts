/**
 * Comprueba, después de `astro build`, que la web de producción publica la política de privacidad
 * antes de abrir las inscripciones (T036, FR-099, research R8).
 *
 * Uso: `npm run comprobar:privacidad` (lo ejecuta `netlify.toml` tras el build). Con
 * `CONTEXT=production` y si `dist/` contiene páginas de inscripción, falla si
 * `dist/privacitat/index.html` o `dist/es/privacitat/index.html` no llevan la política publicada:
 * el identificador de versión (`privacidad-v1`) y el texto de un apartado de
 * `docs/legal/privacidad.md`, en el idioma de cada página. Se comprueba el contenido, no el título:
 * la página provisional («Pròximament») no lo cumple. Sin páginas de inscripción no comprueba
 * nada, para no romper la web actual.
 *
 * Nunca modifica `docs/legal/` ni `dist/`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerVersionPrivacidad } from './generar-textos.ts';

export interface EntradaComprobacion {
	/** Carpeta de salida del build (`dist/`). */
	carpetaDist: string;
	/** Contenido de `docs/legal/privacidad.md`. */
	privacidad: string;
	/** Valor de `CONTEXT` de Netlify. */
	contexto: string | undefined;
}

export interface ResultadoComprobacion {
	/** `false` si no tocaba comprobar (fuera de producción o sin páginas de inscripción). */
	comprobado: boolean;
	/** Un mensaje por cada página que no cumple; vacío si todo está bien. */
	errores: string[];
}

type IdiomaPolitica = 'ca' | 'es';

/** Las dos páginas de la política y el idioma que tiene que llevar cada una. */
const PAGINAS: readonly { idioma: IdiomaPolitica; ruta: string }[] = [
	{ idioma: 'ca', ruta: 'privacitat/index.html' },
	{ idioma: 'es', ruta: 'es/privacitat/index.html' },
];

/**
 * Apartado cuyo texto tiene que estar en la página. Es un párrafo corto, sin listas ni enlaces, y
 * está en los dos idiomas con el mismo número.
 */
const APARTADO = 6;

/** Donde `docs/legal/privacidad.md` empieza el texto en valenciano. */
const INICIO_VALENCIANO = '**Versió en valencià';

/**
 * El texto del apartado {@link APARTADO} de la política en `idioma`, sin marcas de Markdown.
 * @throws Error si el documento ya no tiene ese apartado.
 */
export function textoDeApartado(documento: string, idioma: IdiomaPolitica): string {
	const limpio = documento.replace(/\r\n/g, '\n');
	const corte = limpio.indexOf(INICIO_VALENCIANO);
	const parte = corte === -1 ? limpio : idioma === 'ca' ? limpio.slice(corte) : limpio.slice(0, corte);

	const lineas = parte.split('\n');
	const inicio = lineas.findIndex((linea) => new RegExp(`^## ${APARTADO}\\. `).test(linea));
	if (inicio === -1) {
		throw new Error(
			`privacidad.md: no encuentro el apartado ${APARTADO} («## ${APARTADO}. …») en ${idioma === 'ca' ? 'valenciano' : 'castellano'}; ` +
				'el comprobador necesita un apartado de la política para compararlo con la página publicada.',
		);
	}
	const cuerpo: string[] = [];
	for (const linea of lineas.slice(inicio + 1)) {
		if (/^(## |---)/.test(linea)) {
			break;
		}
		if (linea.trim() !== '') {
			cuerpo.push(linea.trim());
		}
	}
	if (cuerpo.length === 0) {
		throw new Error(`privacidad.md: el apartado ${APARTADO} está vacío en ${idioma === 'ca' ? 'valenciano' : 'castellano'}.`);
	}
	return normalizarTexto(sinMarcasDeMarkdown(cuerpo.join(' ')));
}

function sinMarcasDeMarkdown(texto: string): string {
	return texto
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[*_`]/g, '');
}

const ENTIDADES: Readonly<Record<string, string>> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&apos;': "'",
	'&nbsp;': ' ',
};

/** Espacios, entidades y apóstrofos iguales en el documento y en el HTML, para compararlos. */
function normalizarTexto(texto: string): string {
	return texto
		.replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(parseInt(decimal, 10)))
		.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (entidad) => ENTIDADES[entidad] ?? entidad)
		.replace(/[‘’ʼ]/g, "'")
		.replace(/\s+/g, ' ')
		.trim();
}

/** El HTML sin `<script>`, `<style>` ni comentarios: lo que de verdad es de la página. */
function sinCodigo(html: string): string {
	return html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<script\b[\s\S]*?<\/script>/gi, '')
		.replace(/<style\b[\s\S]*?<\/style>/gi, '');
}

/** El texto visible: las etiquetas de bloque separan palabras y las de línea (`<strong>`, `<span>`) no. */
function textoVisible(html: string): string {
	const sinBloques = sinCodigo(html).replace(/<\/?(?:p|div|li|ul|ol|br|h[1-6]|section|article|header|footer|main|tr|td|th)\b[^>]*>/gi, ' ');
	return normalizarTexto(sinBloques.replace(/<[^>]*>/g, ''));
}

function esCarpeta(ruta: string): boolean {
	return existsSync(ruta) && statSync(ruta).isDirectory();
}

/**
 * Verdadero si el build trae alguna página de inscripción: las rutas de `netlify.toml`
 * (`/inscripcio/`, `/es/inscripcio/`, `/esdeveniments/<evento>/inscripcio/` y su versión en castellano).
 */
function hayPaginasDeInscripcion(carpetaDist: string): boolean {
	if (esCarpeta(join(carpetaDist, 'inscripcio')) || esCarpeta(join(carpetaDist, 'es', 'inscripcio'))) {
		return true;
	}
	for (const base of [join(carpetaDist, 'esdeveniments'), join(carpetaDist, 'es', 'esdeveniments')]) {
		if (!esCarpeta(base)) {
			continue;
		}
		if (readdirSync(base).some((evento) => esCarpeta(join(base, evento, 'inscripcio')))) {
			return true;
		}
	}
	return false;
}

/** Verdadero si `html` lleva el identificador entero (`privacidad-v1` no vale dentro de `privacidad-v10`). */
function llevaIdentificador(html: string, version: string): boolean {
	const escapada = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`(?<![A-Za-z0-9_-])${escapada}(?![A-Za-z0-9_-])`).test(sinCodigo(html));
}

export function comprobarPrivacidad(entrada: EntradaComprobacion): ResultadoComprobacion {
	if (entrada.contexto !== 'production' || !hayPaginasDeInscripcion(entrada.carpetaDist)) {
		return { comprobado: false, errores: [] };
	}

	const version = leerVersionPrivacidad(entrada.privacidad.replace(/\r\n/g, '\n'));
	const errores: string[] = [];
	for (const { idioma, ruta } of PAGINAS) {
		const etiqueta = `dist/${ruta}`;
		const archivo = join(entrada.carpetaDist, ruta);
		if (!existsSync(archivo)) {
			errores.push(`${etiqueta} no existe: las inscripciones no pueden publicarse sin la política de privacidad.`);
			continue;
		}
		const html = readFileSync(archivo, 'utf8');
		const faltas: string[] = [];
		if (!llevaIdentificador(html, version)) {
			faltas.push(`el identificador de versión «${version}»`);
		}
		if (!textoVisible(html).includes(textoDeApartado(entrada.privacidad, idioma))) {
			faltas.push(`el texto del apartado ${APARTADO} de docs/legal/privacidad.md`);
		}
		if (faltas.length > 0) {
			errores.push(
				`${etiqueta} no contiene ${faltas.join(' ni ')}` +
					`${faltas.length === 2 ? ': parece la página provisional' : ''}. Publica la política aprobada (B-08) antes de abrir las inscripciones.`,
			);
		}
	}
	return { comprobado: true, errores };
}

// ---------------------------------------------------------------------------------------------
// Programa (npm run comprobar:privacidad)
// ---------------------------------------------------------------------------------------------

function ejecutar(): void {
	const raiz = new URL('../../', import.meta.url);
	const entrada: EntradaComprobacion = {
		carpetaDist: fileURLToPath(new URL('dist/', raiz)),
		privacidad: readFileSync(new URL('docs/legal/privacidad.md', raiz), 'utf8'),
		contexto: process.env.CONTEXT,
	};
	const resultado = comprobarPrivacidad(entrada);
	if (!resultado.comprobado) {
		console.log('Política de privacidad: no se comprueba (fuera de producción o sin páginas de inscripción en dist/).');
		return;
	}
	if (resultado.errores.length > 0) {
		for (const error of resultado.errores) {
			console.error(`Política de privacidad: ${error}`);
		}
		process.exitCode = 1;
		return;
	}
	console.log('Política de privacidad: publicada en las dos lenguas.');
}

if (import.meta.main) {
	try {
		ejecutar();
	} catch (error) {
		console.error(`No se ha podido comprobar la política de privacidad: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
