/**
 * Textos de la página Escoles i AMPA (B-11), con tuteo.
 *
 * Las actividades son las del catálogo 2026-27 de `docs/info-montca.md` (formatos F1 a F3, las que
 * Montca hace para un grupo), con sus edades y aforos tal cual. Sin precios ni fechas: Montca no los
 * ha cerrado. Montca Repte (por libre) y los formatos marcados como «Pròximament» en el catálogo
 * (Montca Camp e intermediación) no salen.
 * Las preguntas frecuentes no viven aquí: van en `src/data/preguntas-escoles-ampa.json`.
 */
import type { Idioma } from './textos-navegacion';

export interface ActividadGrupo {
	nombre: string;
	/** Formato del catálogo al que pertenece. */
	formato: string;
	descripcion: string;
	/** A quién va, tal como lo dice el catálogo. */
	publico: string;
	/** Tamaño del grupo. */
	grupo: string;
}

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
		actividades: [
			{
				nombre: 'Scape Room Castell',
				formato: 'Activitats Montca',
				descripcion:
					'Proves pel recorregut que donen recompenses. Al castell, cal resoldre un misteri amb tot el que heu aconseguit.',
				publico: 'Famílies i xiquets',
				grupo: 'De 10 a 30 persones',
			},
			{
				nombre: 'Últim Refugi',
				formato: 'Activitats Montca',
				descripcion: "Gimcana de proves de supervivència en muntanya: te'n portes les tècniques apreses.",
				publico: 'Famílies i xiquets',
				grupo: 'De 10 a 30 persones',
			},
			{
				nombre: 'Dia de Campament',
				formato: 'Activitats Montca',
				descripcion: 'Un dia de campament condensat, amb una història que fila tota la jornada. Ho adaptem a cada grup.',
				publico: 'Xiquets de 8 a 16 anys',
				grupo: 'De 10 a 40 persones',
			},
			{
				nombre: 'Rutes temàtiques',
				formato: 'Montca Rutes',
				descripcion:
					'Nocturna amb estrelles, geocaching, històrica o de plantes per a licors casolans. Animació durant tota la ruta i menjar o beguda per a tothom.',
				publico: "Xiquets, joves o adults (cada ruta, per a una franja d'edat)",
				grupo: 'De 5 a 20 persones',
			},
			{
				nombre: 'Torneigs i jornades esportives',
				formato: 'Montca Sports',
				descripcion: 'Es competeix per equips.',
				publico: 'Xiquets, o joves i adults (en versions separades)',
				grupo: 'Equips de 5 a 12 persones, mínim 4 equips',
			},
		] satisfies ActividadGrupo[],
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
		actividades: [
			{
				nombre: 'Scape Room Castell',
				formato: 'Activitats Montca',
				descripcion:
					'Pruebas por el recorrido que dan recompensas. En el castillo hay que resolver un misterio con todo lo conseguido.',
				publico: 'Familias y niños',
				grupo: 'De 10 a 30 personas',
			},
			{
				nombre: 'Últim Refugi',
				formato: 'Activitats Montca',
				descripcion: 'Gymkana de pruebas de supervivencia en montaña: te llevas las técnicas aprendidas.',
				publico: 'Familias y niños',
				grupo: 'De 10 a 30 personas',
			},
			{
				nombre: 'Dia de Campament',
				formato: 'Activitats Montca',
				descripcion: 'Un día de campamento condensado, con una historia que hila toda la jornada. Lo adaptamos a cada grupo.',
				publico: 'Niños de 8 a 16 años',
				grupo: 'De 10 a 40 personas',
			},
			{
				nombre: 'Rutas temáticas',
				formato: 'Montca Rutes',
				descripcion:
					'Nocturna con estrellas, geocaching, histórica o de plantas para licores caseros. Animación durante toda la ruta y comida o bebida para todos.',
				publico: 'Niños, jóvenes o adultos (cada ruta, para una franja de edad)',
				grupo: 'De 5 a 20 personas',
			},
			{
				nombre: 'Torneos y jornadas deportivas',
				formato: 'Montca Sports',
				descripcion: 'Se compite por equipos.',
				publico: 'Niños, o jóvenes y adultos (en versiones separadas)',
				grupo: 'Equipos de 5 a 12 personas, mínimo 4 equipos',
			},
		] satisfies ActividadGrupo[],
	},
} as const satisfies Record<Idioma, unknown>;
