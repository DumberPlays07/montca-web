/**
 * Textos de la interfaz de Activitats (spec 004), con tuteo. Los de cada actividad van en `src/content/actividades/`.
 *
 * El valenciano lo tienen que revisar Saúl o Montca antes de publicar en producción (S-4).
 */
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
		preu: 'Preu',
		duracio: 'Duració',
		lloc: 'On',
		perPersona: 'per persona',
		perGrup: 'per grup',
		orientatiu: 'orientatiu',
		demanaPressupost: 'Demana pressupost',
		preguntaWhatsapp: 'Pregunta per WhatsApp',
		mensajeWhatsapp: 'Hola! Vull informació de {actividad}.',
		nuevaPestana: "s'obri en una pestanya nova",
		preguntaIConfirmem: "Pregunta'ns i et confirmem",
		elPreu: 'el preu',
		laDuracio: 'la duració',
		elPunt: 'el punt de trobada',
		recorregut: 'El recorregut',
		temes: 'Els temes de les rutes',
		edatRutes: "Cada ruta és per a una franja d'edat. Escriu-nos i et diem quina va bé per al teu grup.",
		inclou: 'Què inclou',
		quePortar: 'Què cal portar',
		puntTrobada: 'Punt de trobada',
		fotos: 'Fotos',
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
		preu: 'Precio',
		duracio: 'Duración',
		lloc: 'Dónde',
		perPersona: 'por persona',
		perGrup: 'por grupo',
		orientatiu: 'orientativo',
		demanaPressupost: 'Pide presupuesto',
		preguntaWhatsapp: 'Pregunta por WhatsApp',
		mensajeWhatsapp: '¡Hola! Quiero información de {actividad}.',
		nuevaPestana: 'se abre en una pestaña nueva',
		preguntaIConfirmem: 'Pregúntanos y te confirmamos',
		elPreu: 'el precio',
		laDuracio: 'la duración',
		elPunt: 'el punto de encuentro',
		recorregut: 'El recorrido',
		temes: 'Los temas de las rutas',
		edatRutes: 'Cada ruta es para una franja de edad. Escríbenos y te decimos cuál va bien para tu grupo.',
		inclou: 'Qué incluye',
		quePortar: 'Qué hay que llevar',
		puntTrobada: 'Punto de encuentro',
		fotos: 'Fotos',
		relacionades: 'También te puede gustar',
	},
} as const satisfies Record<Idioma, Record<string, string>>;

export type ClaveTextoActividad = keyof (typeof textos)['ca'];

export function t(lang: Idioma, clave: ClaveTextoActividad): string {
	return textos[lang][clave];
}
