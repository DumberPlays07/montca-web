/** PROTOTIPO C-01: textos de la interfaz de Activitats, con tuteo. Los de cada actividad, en `src/content/actividades/`. */
import type { Idioma } from '../textos-navegacion';

const textos = {
	ca: {
		descripcionLista: 'Totes les activitats de Montca: scape room, supervivència, campament, rutes, torneigs i el Repte 5 Cims.',
		intro: 'Tria per format. Quasi totes es fan en grup, i les pots demanar per a la teua escola, AMPA o ajuntament.',
		formato_activitats: 'Activitats Montca',
		formato_rutes: 'Montca Rutes',
		formato_sports: 'Montca Sports',
		formato_repte: 'Montca Repte',
		formato_camp: 'Montca Camp',
		formato_aventura: 'Aventura',
		proximament: 'Pròximament',
		perA: 'Per a',
		grup: 'Grup',
		demanaPressupost: 'Demana pressupost',
		preguntaWhatsapp: 'Pregunta per WhatsApp',
		mensajeWhatsapp: 'Hola! Vull informació de {actividad}.',
		nuevaPestana: "s'obri en una pestanya nova",
		faltan: "El preu, la duració i el punt de trobada te'ls confirmem quan ens preguntes.",
		recorregut: 'El recorregut',
		temes: 'Quatre rutes, quatre temes',
		edatRutes: "Cada ruta és per a una franja d'edat. Escriu-nos i et diem quina va bé per al teu grup.",
		relacionades: 'També et pot agradar',
	},
	es: {
		descripcionLista: 'Todas las actividades de Montca: scape room, supervivencia, campamento, rutas, torneos y el Repte 5 Cims.',
		intro: 'Elige por formato. Casi todas se hacen en grupo, y las puedes pedir para tu colegio, AMPA o ayuntamiento.',
		formato_activitats: 'Activitats Montca',
		formato_rutes: 'Montca Rutes',
		formato_sports: 'Montca Sports',
		formato_repte: 'Montca Repte',
		formato_camp: 'Montca Camp',
		formato_aventura: 'Aventura',
		proximament: 'Próximamente',
		perA: 'Para',
		grup: 'Grupo',
		demanaPressupost: 'Pide presupuesto',
		preguntaWhatsapp: 'Pregunta por WhatsApp',
		mensajeWhatsapp: '¡Hola! Quiero información de {actividad}.',
		nuevaPestana: 'se abre en una pestaña nueva',
		faltan: 'El precio, la duración y el punto de encuentro te los confirmamos cuando nos preguntes.',
		recorregut: 'El recorrido',
		temes: 'Cuatro rutas, cuatro temas',
		edatRutes: 'Cada ruta es para una franja de edad. Escríbenos y te decimos cuál va bien para tu grupo.',
		relacionades: 'También te puede gustar',
	},
} as const;

export type ClaveTextoActividad = keyof (typeof textos)['ca'];

export function t(lang: Idioma, clave: ClaveTextoActividad): string {
	return textos[lang][clave];
}
