/**
 * Textos de la página de unirse (`PaginaUnirse`, US5) que ni la spec ni `diseno.md` escriben y que nadie ha
 * redactado todavía. No se inventan: llevan la marca de pendiente, entre corchetes y en mayúsculas, al principio (con una propuesta detrás, para que quien los
 * redacte vea qué se pide) y se piden a quien los redacte.
 *
 * Están **fuera de `textos-inscripciones.ts`** a propósito: `diccionarios.test.ts` exige que ese diccionario no
 * tenga ninguna marca. Mientras haya marcas aquí, el build de producción falla (`npm run comprobar:textos`); fuera
 * de producción solo avisa. Cuando alguien los apruebe, se pasan a `textos-inscripciones.ts` y este archivo se
 * borra. Vosté / usted: son frases de un formulario.
 */
export const textosUnirsePendientes = {
	ca: {
		unirse_cerradas_frase: '[PENDIENTE] Ja no es poden apuntar més jugadors al torneig.',
		unirse_servicio_caido_frase: "[PENDIENTE] No hem pogut carregar l'equip. Torne-ho a provar d'ací a uns minuts.",
	},
	es: {
		unirse_cerradas_frase: '[PENDIENTE] Ya no se pueden apuntar más jugadores al torneo.',
		unirse_servicio_caido_frase: '[PENDIENTE] No hemos podido cargar el equipo. Vuelva a probar dentro de unos minutos.',
	},
} as const;

export type ClaveTextoUnirsePendiente = keyof (typeof textosUnirsePendientes)['ca'];
