/**
 * Textos de la página Repte 5 Cims (B-16), con tuteo.
 *
 * Todo sale de «Montca Repte · Passaport dels 5 Cims» en `docs/info-montca.md`. No consta que los puntos de
 * sellado estén puestos ni que el Passaport se venda: por eso va en futuro y `avisoPendiente` dice que el Repte
 * no ha empezado. Los nombres de los cinco cims, las fechas de las salidas y el precio del Passaport están
 * pendientes y ningún otro texto los adelanta. Tampoco se nombra lo que pasa al completar los cinco, porque Montca no lo
 * ha confirmado. El castellano está pendiente de que Montca lo revise.
 */
import type { Idioma } from './textos-navegacion';

interface TextosRepte {
	descripcion: string;
	lema: string;
	intro: string;
	/** Lo que se lee en el dibujo del pasaporte. */
	passaport: string;
	passaportPie: string;
	escribirWhatsapp: string;
	nuevaPestana: string;
	mensajeWhatsapp: string;
	avisoPendiente: string;
	tituloPasos: string;
	pasos: readonly string[];
	tituloFormas: string;
	formas: readonly { nombre: string; descripcion: string }[];
	tituloPublico: string;
	publico: string;
	tituloEnlaces: string;
	frasesEnlaces: Record<'actividades' | 'eventos' | 'contacto', string>;
}

export const textosRepte: Record<Idioma, TextosRepte> = {
	ca: {
		descripcion:
			'Podràs pujar a cinc dels cims més emblemàtics del Comtat i segellar un Passaport en cadascun, per lliure o amb eixides guiades. Encara no ha començat.',
		lema: 'Descobreix el Comtat, cim a cim.',
		intro:
			'Serà un repte per a conéixer cinc dels cims més emblemàtics del Comtat i completar un Passaport amb el segell de cadascun. No serà una competició: sense ordre ni data, aniràs al teu ritme.',
		passaport: 'Passaport',
		passaportPie: 'Un segell per cada cim',
		escribirWhatsapp: 'Pregunta per WhatsApp',
		nuevaPestana: "s'obri en una pestanya nova",
		mensajeWhatsapp: 'Hola! Vull informació del Repte 5 Cims.',
		avisoPendiente: 'El Repte encara no ha començat, a falta que Montca ho confirme. Montca anunciarà els noms dels cinc cims, les dates de les eixides guiades i el preu del Passaport.',
		tituloPasos: 'Com funcionarà',
		pasos: [
			"Aconseguiràs el Passaport. El podràs comprar sense haver d'apuntar-te a cap eixida guiada.",
			"Pujaràs als cinc cims, en l'ordre que vulgues.",
			'Segellaràs el Passaport en cada cim fins a completar els cinc.',
		],
		tituloFormas: 'Dos maneres de fer-lo',
		formas: [
			{
				nombre: 'Per lliure',
				descripcion:
					'En cada cim hi haurà un punt de segellat, com en el geocaching. El buscaràs, segellaràs el Passaport i et faràs una foto al cim.',
			},
			{
				nombre: 'Amb eixides guiades',
				descripcion:
					"Cada cim es pujarà dos vegades a l'any: deu eixides en total. Es publicaran en un calendari, amb inscripció.",
			},
		],
		tituloPublico: 'Per a qui és',
		publico: 'Per a joves i adults que vulguen descobrir les muntanyes del Comtat, a soles, en família o amb amistats.',
		tituloEnlaces: 'També et pot interessar',
		frasesEnlaces: {
			actividades: 'Totes les activitats de Montca.',
			eventos: 'Torneigs i dates obertes a tothom.',
			contacto: 'WhatsApp i correu.',
		},
	},
	es: {
		descripcion:
			'Podrás subir a cinco de las cimas más emblemáticas del Comtat y sellar un Passaport en cada una, por libre o con salidas guiadas. Todavía no ha empezado.',
		lema: 'Descubre el Comtat, cima a cima.',
		intro:
			'Será un reto para conocer cinco de las cimas más emblemáticas del Comtat y completar un Passaport con el sello de cada una. No será una competición: sin orden ni fecha, irás a tu ritmo.',
		passaport: 'Passaport',
		passaportPie: 'Un sello por cada cima',
		escribirWhatsapp: 'Pregunta por WhatsApp',
		nuevaPestana: 'se abre en una pestaña nueva',
		mensajeWhatsapp: '¡Hola! Quiero información del Repte 5 Cims.',
		avisoPendiente: 'El Repte todavía no ha empezado, a falta de que Montca lo confirme. Montca anunciará los nombres de las cinco cimas, las fechas de las salidas guiadas y el precio del Passaport.',
		tituloPasos: 'Cómo funcionará',
		pasos: [
			'Conseguirás el Passaport. Lo podrás comprar sin tener que apuntarte a ninguna salida guiada.',
			'Subirás a las cinco cimas, en el orden que quieras.',
			'Sellarás el Passaport en cada cima hasta completar las cinco.',
		],
		tituloFormas: 'Dos maneras de hacerlo',
		formas: [
			{
				nombre: 'Por libre',
				descripcion:
					'En cada cima habrá un punto de sellado, como en el geocaching. Lo buscarás, sellarás el Passaport y te harás una foto en la cima.',
			},
			{
				nombre: 'Con salidas guiadas',
				descripcion:
					'Cada cima se subirá dos veces al año: diez salidas en total. Se publicarán en un calendario, con inscripción.',
			},
		],
		tituloPublico: 'Para quién es',
		publico: 'Para jóvenes y adultos que quieran descubrir las montañas del Comtat, solos, en familia o con amistades.',
		tituloEnlaces: 'También te puede interesar',
		frasesEnlaces: {
			actividades: 'Todas las actividades de Montca.',
			eventos: 'Torneos y fechas abiertas a todo el mundo.',
			contacto: 'WhatsApp y correo.',
		},
	},
};
