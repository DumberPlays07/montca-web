/**
 * PROVISIONAL: textos de las páginas "Pròximament" (`Proximament.astro`), que ocupan el sitio de
 * las secciones del menú que aún no existen.
 *
 * Vive aquí, como `textos-navegacion.ts` y `textos-eventos.ts`, porque `src/i18n` es zona de Saúl
 * y la B-07 todavía no está hecha. Al hacer la B-07 se mueve a `src/i18n`.
 *
 * **Montca tiene que revisar estos textos antes de publicar**, igual que el castellano: lo que
 * dicen de cada sección es una promesa de qué habrá, no un dato. No inventan fechas, precios ni
 * actividades.
 */
import type { Idioma } from './textos-navegacion';

/** Las secciones del menú y del pie que todavía no tienen página propia (claves de `ClaveRuta`). */
export const SECCIONES_PROXIMAMENT = [
	'agenda',
	'galeria',
] as const;

export type SeccionProximament = (typeof SECCIONES_PROXIMAMENT)[number];

const textos = {
	ca: {
		proximament: 'Pròximament',
		escribenosWhatsapp: 'Escriu-nos per WhatsApp',
		nuevaPestana: "s'obri en una pestanya nova",
		verEventos: 'Mira els esdeveniments',
		agenda: 'Les pròximes dates de les activitats de Montca, amb les places lliures per a apuntar-te.',
		galeria: 'Aviat hi haurà fotos de les nostres activitats.',
	},
	es: {
		proximament: 'Próximamente',
		escribenosWhatsapp: 'Escríbenos por WhatsApp',
		nuevaPestana: 'se abre en una pestaña nueva',
		verEventos: 'Mira los eventos',
		agenda: 'Las próximas fechas de las actividades de Montca, con las plazas libres para apuntarte.',
		galeria: 'Pronto habrá fotos de nuestras actividades.',
	},
} as const;

export type ClaveTextoProximament = keyof (typeof textos)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: Idioma, clave: ClaveTextoProximament): string {
	return textos[lang][clave];
}

/** La frase de una sección: qué habrá. */
export function fraseDe(lang: Idioma, seccion: SeccionProximament): string {
	return t(lang, seccion);
}
