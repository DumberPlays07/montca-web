/**
 * Textos de la página Repte 5 Cims (B-16), con tuteo.
 *
 * Todo sale de «Montca Repte · Passaport dels 5 Cims» en `docs/info-montca.md`. Los nombres de los cinco
 * cims, las fechas de las salidas y el precio del Passaport están pendientes: lo dice `avisoPendiente` y
 * ningún otro texto los adelanta. Tampoco se nombra lo que pasa al completar los cinco, porque Montca no lo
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
			'Cinc dels cims més emblemàtics del Comtat i un Passaport per a segellar en cadascun, per lliure o amb eixides guiades.',
		lema: 'Descobreix el Comtat, cim a cim.',
		intro:
			'Un repte per a conéixer cinc dels cims més emblemàtics del Comtat i completar un Passaport amb el segell de cadascun. No és una competició: no hi ha ordre ni data, vas al teu ritme.',
		passaport: 'Passaport',
		passaportPie: 'Un segell per cada cim',
		escribirWhatsapp: 'Pregunta per WhatsApp',
		nuevaPestana: "s'obri en una pestanya nova",
		mensajeWhatsapp: 'Hola! Vull informació del Repte 5 Cims.',
		avisoPendiente: 'Montca anunciarà els noms dels cinc cims, les dates de les eixides guiades i el preu del Passaport.',
		tituloPasos: 'Com funciona',
		pasos: [
			"Aconsegueixes el Passaport. El compres sense haver d'apuntar-te a cap eixida guiada.",
			"Puges als cinc cims, en l'ordre que vulgues.",
			'Segelles el Passaport en cada cim fins a completar els cinc.',
		],
		tituloFormas: 'Dos maneres de fer-lo',
		formas: [
			{
				nombre: 'Per lliure',
				descripcion:
					"En cada cim hi ha un punt de segellat, com en el geocaching. El busques, segelles el Passaport i et fas una foto al cim.",
			},
			{
				nombre: 'Amb eixides guiades',
				descripcion:
					"Cada cim es puja dos vegades a l'any: deu eixides en total. Eixiran publicades en un calendari, amb inscripció.",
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
			'Cinco de las cimas más emblemáticas del Comtat y un Passaport para sellar en cada una, por libre o con salidas guiadas.',
		lema: 'Descubre el Comtat, cima a cima.',
		intro:
			'Un reto para conocer cinco de las cimas más emblemáticas del Comtat y completar un Passaport con el sello de cada una. No es una competición: no hay orden ni fecha, vas a tu ritmo.',
		passaport: 'Passaport',
		passaportPie: 'Un sello por cada cima',
		escribirWhatsapp: 'Pregunta por WhatsApp',
		nuevaPestana: 'se abre en una pestaña nueva',
		mensajeWhatsapp: '¡Hola! Quiero información del Repte 5 Cims.',
		avisoPendiente: 'Montca anunciará los nombres de las cinco cimas, las fechas de las salidas guiadas y el precio del Passaport.',
		tituloPasos: 'Cómo funciona',
		pasos: [
			'Consigues el Passaport. Lo compras sin tener que apuntarte a ninguna salida guiada.',
			'Subes a las cinco cimas, en el orden que quieras.',
			'Sellas el Passaport en cada cima hasta completar las cinco.',
		],
		tituloFormas: 'Dos maneras de hacerlo',
		formas: [
			{
				nombre: 'Por libre',
				descripcion:
					'En cada cima hay un punto de sellado, como en el geocaching. Lo buscas, sellas el Passaport y te haces una foto en la cima.',
			},
			{
				nombre: 'Con salidas guiadas',
				descripcion:
					'Cada cima se sube dos veces al año: diez salidas en total. Saldrán publicadas en un calendario, con inscripción.',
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
