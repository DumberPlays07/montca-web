/**
 * Normalización de nombres y correos antes de llegar a la base (research R13, FR-004, FR-010).
 *
 * La RPC recibe `nombre_norm`, `identidad_norm` y `correo_norm` ya calculados: la regla vive aquí,
 * con tests, y los índices únicos de la base actúan sobre su resultado. El valor que se **guarda**
 * para mostrar es el que escribió la persona (`limpiarNombre`), con sus tildes, ñ y comillas.
 */
import { parsearFecha } from './validaciones.ts';

/** Longitud máxima de un nombre (de equipo o de persona), en caracteres. */
export const LONGITUD_MAXIMA_NOMBRE = 100;

/** Control (Cc) y formato invisible (Cf, como el cambio de sentido de escritura). */
const CARACTERES_NO_VALIDOS = /[\p{Cc}\p{Cf}]/u;
const MARCAS_DE_TILDE = /\p{M}/gu;
// La ñ es otra letra, no una n con tilde: se protege antes de quitar las tildes.
const MARCA_ENIE = '\u0001';

export type ResultadoNombre =
	| { ok: true; valor: string }
	| { ok: false; motivo: 'vacio' | 'caracteres_no_validos' | 'demasiado_largo' };

/**
 * Minúsculas, sin tildes ni diéresis, con los espacios colapsados y recortados. «Los Rayos»,
 * «los rayos» y «Los  Ráyos» dan el mismo resultado. La ñ se iguala a n y la ç a c: solo sirve para
 * comparar duplicados; el valor que se guarda conserva la ñ (`limpiarNombre`).
 */
export function normalizarNombre(texto: string): string {
	return texto
		.normalize('NFC')
		.toLowerCase()
		.normalize('NFD')
		.replace(MARCAS_DE_TILDE, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Comprueba un nombre escrito por la persona y devuelve el valor a guardar: el mismo texto, sin los
 * espacios de los extremos. Rechaza vacío, caracteres de control y textos de más de `maximo` caracteres.
 */
export function limpiarNombre(texto: string, maximo: number = LONGITUD_MAXIMA_NOMBRE): ResultadoNombre {
	const valor = texto.trim();
	if (valor === '') {
		return { ok: false, motivo: 'vacio' };
	}
	if (CARACTERES_NO_VALIDOS.test(valor)) {
		return { ok: false, motivo: 'caracteres_no_validos' };
	}
	// `Array.from` cuenta caracteres reales: un emoji ocupa dos unidades de `length`.
	if (Array.from(valor).length > maximo) {
		return { ok: false, motivo: 'demasiado_largo' };
	}
	return { ok: true, valor };
}

/**
 * Identidad de una persona para la regla de «un jugador, un equipo» (RN-15): nombre normalizado,
 * una barra vertical y la fecha de nacimiento. Devuelve `null` si el nombre queda vacío o la fecha
 * no es válida.
 */
export function identidadNormalizada(nombre: string, fechaNacimiento: string): string | null {
	const nombreNormalizado = normalizarNombre(nombre);
	if (nombreNormalizado === '' || parsearFecha(fechaNacimiento) === null) {
		return null;
	}
	return `${nombreNormalizado}|${fechaNacimiento}`;
}

/** Minúsculas y sin espacios en los extremos. No toca puntos ni lo que va detrás de un `+`. */
export function normalizarCorreo(correo: string): string {
	return correo.trim().toLowerCase();
}
