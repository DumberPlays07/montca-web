/**
 * Textos de la página Escoles i AMPA (B-11), con tuteo.
 *
 * Las actividades no viven aquí: salen de `src/content/actividades/` (spec 004, FR-005).
 * Las preguntas frecuentes no viven aquí: van en `src/data/preguntas-escoles-ampa.json`.
 */
import type { Idioma } from './textos-navegacion';

export const textosEscoles = {
	ca: {
		descripcion:
			'Activitats a mida a la Serra de Mariola per a escoles, AMPA i grups: escape room, gimcanes, dia de campament, rutes i torneigs.',
		intro:
			"Activitats a la Serra de Mariola per al teu grup: escoles, AMPA, ajuntaments i grups d'amics. Les adaptem a l'edat i a quantes persones sou.",
		pedirPresupuesto: 'Demana pressupost',
		escribirWhatsapp: 'Pregunta per WhatsApp',
		nuevaPestana: "s'obri en una pestanya nova",
		mensajeWhatsapp: "Hola! Vull informació d'una activitat de Montca per a un grup (escola, AMPA o grup).",
		tituloActividades: 'Què podem fer amb el teu grup',
		etiquetaPublico: 'Per a',
		etiquetaGrupo: 'Grup',
		tituloPasos: 'Com ho demanes',
		pasos: [
			"Escriu-nos per WhatsApp o per correu: quina activitat t'interessa, l'edat del grup, quantes persones sou i una data aproximada.",
			'Et responem en menys de 24 hores.',
			"Adaptem l'activitat al teu grup i et passem el pressupost.",
		],
		tituloEnlaces: 'També et pot servir',
		frasesEnlaces: {
			actividades: 'Totes les activitats de Montca.',
			eventos: 'Torneigs i dates obertes a tothom.',
			contacto: 'WhatsApp i correu.',
		},
	},
	es: {
		descripcion:
			'Actividades a medida en la Serra de Mariola para escuelas, AMPA y grupos: escape room, gymkanas, día de campamento, rutas y torneos.',
		intro:
			'Actividades en la Serra de Mariola para tu grupo: escuelas, AMPA, ayuntamientos y grupos de amigos. Las adaptamos a la edad y a cuántas personas sois.',
		pedirPresupuesto: 'Pide presupuesto',
		escribirWhatsapp: 'Pregunta por WhatsApp',
		nuevaPestana: 'se abre en una pestaña nueva',
		mensajeWhatsapp: '¡Hola! Quiero información de una actividad de Montca para un grupo (escuela, AMPA o grupo).',
		tituloActividades: 'Qué podemos hacer con tu grupo',
		etiquetaPublico: 'Para',
		etiquetaGrupo: 'Grupo',
		tituloPasos: 'Cómo lo pides',
		pasos: [
			'Escríbenos por WhatsApp o por correo: qué actividad te interesa, la edad del grupo, cuántas personas sois y una fecha aproximada.',
			'Te respondemos en menos de 24 horas.',
			'Adaptamos la actividad a tu grupo y te pasamos el presupuesto.',
		],
		tituloEnlaces: 'También te puede servir',
		frasesEnlaces: {
			actividades: 'Todas las actividades de Montca.',
			eventos: 'Torneos y fechas abiertas a todo el mundo.',
			contacto: 'WhatsApp y correo.',
		},
	},
} as const satisfies Record<Idioma, unknown>;
