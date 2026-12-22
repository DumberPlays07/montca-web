/**
 * Preguntas frecuentes de Escoles i AMPA (B-11). Las escribe Montca en
 * `src/data/preguntas-escoles-ampa.json`: una lista de objetos
 * `{ "pregunta": { "ca": "…", "es": "…" }, "respuesta": { "ca": "…", "es": "…" } }`.
 *
 * Con la lista vacía (`[]`), la página no enseña la sección. Si una pregunta está a medias (falta
 * un idioma o un texto está vacío), el build falla con su posición: es mejor no publicar que
 * publicar una pregunta sin respuesta o en un solo idioma.
 */
import type { Idioma } from '../../components/textos-navegacion';

export type TextoBilingue = Record<Idioma, string>;

export interface PreguntaFrecuente {
	pregunta: TextoBilingue;
	respuesta: TextoBilingue;
}

const IDIOMAS: Idioma[] = ['ca', 'es'];

function textoBilingue(valor: unknown, ruta: string): TextoBilingue {
	if (typeof valor !== 'object' || valor === null) {
		throw new Error(`Preguntas de Escoles i AMPA: falta «${ruta}» con los textos "ca" y "es".`);
	}
	const datos = valor as Record<string, unknown>;
	for (const idioma of IDIOMAS) {
		const texto = datos[idioma];
		if (typeof texto !== 'string' || texto.trim() === '') {
			throw new Error(`Preguntas de Escoles i AMPA: falta el texto "${idioma}" de «${ruta}».`);
		}
	}
	return { ca: (datos.ca as string).trim(), es: (datos.es as string).trim() };
}

/**
 * Comprueba y devuelve las preguntas leídas del JSON.
 * @throws Error si no es una lista o si a alguna pregunta le falta un texto.
 */
export function leerPreguntas(datos: unknown): PreguntaFrecuente[] {
	if (!Array.isArray(datos)) {
		throw new Error('Preguntas de Escoles i AMPA: el archivo tiene que ser una lista ([] si no hay ninguna).');
	}
	return datos.map((item, posicion) => {
		const fila = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
		return {
			pregunta: textoBilingue(fila.pregunta, `[${posicion}].pregunta`),
			respuesta: textoBilingue(fila.respuesta, `[${posicion}].respuesta`),
		};
	});
}
