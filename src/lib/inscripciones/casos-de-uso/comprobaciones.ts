/**
 * Comprobaciones que repiten varios casos de uso de jugador (T094, US7, FR-003, FR-004, FR-029, FR-030):
 * `crear-equipo`, `inscribir-adulto` e `inscribir-menor`. Viven aquí para que la regla esté escrita una sola vez.
 *
 * SOLO DE SERVIDOR. Dos piezas:
 *   - La categoría del jugador frente a la del equipo. Se decide por el **año** de nacimiento (`categoria.ts`).
 *     Con 2015 o después no hay categoría (`sin_categoria`, gana a cualquier otra). Si el año cae en la otra
 *     categoría, `fuera_de_categoria` con la `categoriaCorrecta`, para que la interfaz sepa a qué equipo llevar
 *     a la persona. Una fecha que no existe no es un error de categoría: devuelve `null` y la valida quien llama.
 *   - La traducción de la violación de un índice único de `jugador` a `jugador_duplicado`: dos altas del mismo
 *     jugador a la vez pasan las dos la comprobación previa y solo las separa el índice (SC-003).
 */
import { categoriaPorFecha, type Categoria, type LimitesCategoria } from '../categoria.ts';
import { errorDeNegocio } from '../http.ts';

export type ErrorDeCategoria = { error: 'sin_categoria' } | { error: 'fuera_de_categoria'; categoriaCorrecta: Categoria };

/** `null` si la fecha cuadra con la categoría del equipo (o no es una fecha válida). */
export function comprobarCategoriaDelJugador(
	fecha: string,
	categoriaDelEquipo: Categoria,
	limites?: LimitesCategoria,
): ErrorDeCategoria | null {
	const categoriaDeLaFecha = categoriaPorFecha(fecha, limites);
	if (categoriaDeLaFecha === null) {
		return null;
	}
	if (categoriaDeLaFecha === 'sin-categoria') {
		return { error: 'sin_categoria' };
	}
	return categoriaDeLaFecha === categoriaDelEquipo ? null : { error: 'fuera_de_categoria', categoriaCorrecta: categoriaDeLaFecha };
}

/** La respuesta HTTP del error de categoría (`409`, con `categoriaCorrecta` si toca). */
export function errorDeCategoriaARespuesta(error: ErrorDeCategoria): Response {
	return error.error === 'fuera_de_categoria'
		? errorDeNegocio('fuera_de_categoria', { categoriaCorrecta: error.categoriaCorrecta })
		: errorDeNegocio('sin_categoria');
}

/**
 * Los índices únicos de `jugador` que significan «ya está inscrito»: mismo nombre y fecha en otro equipo
 * (inscrito o pendiente de verificación) o mismo correo (research O4). Son los nombres de
 * `20261130120002_datos_de_inscripcion.sql`; las RPC capturan la violación por este mismo nombre.
 */
export const INDICES_UNICOS_DE_JUGADOR: ReadonlySet<string> = new Set([
	'jugador_identidad_inscrito_unica',
	'jugador_identidad_pendiente_unica',
	'jugador_correo_unico',
]);

/**
 * `jugador_duplicado` si la restricción violada es uno de esos índices; `null` en cualquier otro caso, para
 * que un nombre de equipo repetido, un código repetido o un error de programación no se disfracen de duplicado.
 */
export function traducirViolacionUnica(restriccion: string): 'jugador_duplicado' | null {
	return INDICES_UNICOS_DE_JUGADOR.has(restriccion) ? 'jugador_duplicado' : null;
}
