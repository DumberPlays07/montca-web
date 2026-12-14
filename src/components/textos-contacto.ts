/**
 * Textos de la página de contacto (B-11).
 *
 * Vive aquí, como `textos-navegacion.ts` y `textos-eventos.ts`, porque `src/i18n` todavía está vacío.
 * Los datos de la asociación salen de `docs/info-montca.md`; los teléfonos y el correo, de `contacto.ts`.
 */
import type { Idioma } from './textos-navegacion';

/** Nombre legal de la asociación: es un nombre propio, igual en los dos idiomas. */
export const NOMBRE_LEGAL = 'Associació Juvenil i Esportiva Montca Actiu';

/** Número en el Registro Autonómico de Asociaciones de la Comunitat Valenciana. */
export const NUMERO_REGISTRO = 'CV-03-069000-A';

export const textosContacto = {
	ca: {
		descripcion: 'WhatsApp i correu de Montca Actiu. Responem en menys de 24 hores.',
		intro: 'Escriu-nos per WhatsApp o per correu. Responem en menys de 24 hores.',
		tituloWhatsapp: 'WhatsApp',
		escribirAl: 'Escriu al',
		otroNumero: 'També tenim este altre número:',
		nuevaPestana: "s'obri en una pestanya nova",
		tituloCorreo: 'Correu',
		tituloEnlaces: 'També et pot servir',
		escuelas: 'Activitats per a escoles, AMPA i grups.',
		eventos: 'Dates i inscripcions.',
		registro: "Inscrita en el Registre Autonòmic d'Associacions de la Comunitat Valenciana amb el número",
	},
	es: {
		descripcion: 'WhatsApp y correo de Montca Actiu. Respondemos en menos de 24 horas.',
		intro: 'Escríbenos por WhatsApp o por correo. Respondemos en menos de 24 horas.',
		tituloWhatsapp: 'WhatsApp',
		escribirAl: 'Escribe al',
		otroNumero: 'También tenemos este otro número:',
		nuevaPestana: 'se abre en una pestaña nueva',
		tituloCorreo: 'Correo',
		tituloEnlaces: 'También te puede servir',
		escuelas: 'Actividades para escuelas, AMPA y grupos.',
		eventos: 'Fechas e inscripciones.',
		registro: 'Inscrita en el Registro Autonómico de Asociaciones de la Comunitat Valenciana con el número',
	},
} as const satisfies Record<Idioma, Record<string, string>>;
