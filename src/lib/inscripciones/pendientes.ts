/**
 * Marca de los textos que la spec no escribe y que no se pueden inventar (FR-098, constitución IV).
 *
 * Un texto que lleva `MARCA_PENDIENTE` está por redactar: la persona que lo escribe quita la marca.
 * Cada diccionario lista sus claves pendientes y `diccionarios.test.ts` comprueba que la lista y las
 * marcas coinciden, así que ninguno se publica por descuido.
 */
export const MARCA_PENDIENTE = '[PENDIENTE]';

/** Claves cuyo texto, en cualquiera de los dos idiomas, lleva `MARCA_PENDIENTE`. */
export function clavesConMarcaPendiente(textos: Record<'ca' | 'es', Record<string, string>>): string[] {
	const claves = new Set<string>();
	for (const idioma of ['ca', 'es'] as const) {
		for (const [clave, texto] of Object.entries(textos[idioma])) {
			if (texto.includes(MARCA_PENDIENTE)) {
				claves.add(clave);
			}
		}
	}
	return [...claves].sort();
}
