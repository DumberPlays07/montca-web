/**
 * Textos de la página "Qui som" (B-11).
 *
 * El valenciano es el texto de Montca, tal cual. El castellano es una traducción pendiente de que Montca la revise.
 * Vive aquí, como los demás `textos-*.ts`, porque `src/i18n` todavía está vacío.
 */
import type { Idioma } from './textos-navegacion';

interface TextosQuiSom {
	titulo: string;
	descripcion: string;
	/** Párrafos antes de la frase destacada. */
	parrafos: readonly string[];
	destacada: string;
	cierre: string;
	altEquipo: string;
	navegacion: string;
}

export const textosQuiSom: Record<Idioma, TextosQuiSom> = {
	ca: {
		titulo: 'Qui som?',
		descripcion: 'Montca Actiu, associació juvenil i esportiva de Cocentaina: esport, natura i aventura.',
		parrafos: [
			"Som Montca Actiu, una associació juvenil i esportiva de Cocentaina que transforma l'esport, la natura i l'aventura en experiències per a compartir, aprendre i créixer.",
			"Naixem amb la il·lusió de crear propostes diferents per a xiquets, xiquetes i joves, oferint activitats que van més enllà de l'oci convencional.",
			"Des de Cocentaina, desenvolupem projectes i activitats per diferents municipis de les comarques del Comtat i l'Alcoià, organitzant activitats esportives, excursions, campaments, jocs, tallers i experiències en el medi natural.",
			"Creiem en l'esport i la natura com a eines educatives per a fomentar valors com el respecte, la companyonia, la superació personal, el treball en equip i la convivència.",
			'Treballem per a dinamitzar el nostre territori, apropar noves experiències als joves i crear espais on cada persona puga descobrir, participar i gaudir.',
		],
		destacada: "La nostra essència és senzilla: moure'ns, descobrir i viure experiències que deixen empremta.",
		cierre: 'Això és Montca Actiu. I açò només acaba de començar.',
		altEquipo: "L'equip de Montca Actiu",
		navegacion: 'Continua per la web',
	},
	es: {
		titulo: '¿Quiénes somos?',
		descripcion: 'Montca Actiu, asociación juvenil y deportiva de Cocentaina: deporte, naturaleza y aventura.',
		parrafos: [
			'Somos Montca Actiu, una asociación juvenil y deportiva de Cocentaina que transforma el deporte, la naturaleza y la aventura en experiencias para compartir, aprender y crecer.',
			'Nacimos con la ilusión de crear propuestas diferentes para niños, niñas y jóvenes, con actividades que van más allá del ocio convencional.',
			"Desde Cocentaina, desarrollamos proyectos y actividades en distintos municipios de las comarcas de El Comtat y L'Alcoià, organizando actividades deportivas, excursiones, campamentos, juegos, talleres y experiencias en la naturaleza.",
			'Creemos en el deporte y la naturaleza como herramientas educativas para fomentar valores como el respeto, el compañerismo, la superación personal, el trabajo en equipo y la convivencia.',
			'Trabajamos para dinamizar nuestro territorio, acercar nuevas experiencias a los jóvenes y crear espacios donde cada persona pueda descubrir, participar y disfrutar.',
		],
		destacada: 'Nuestra esencia es sencilla: movernos, descubrir y vivir experiencias que dejan huella.',
		cierre: 'Esto es Montca Actiu. Y esto no ha hecho más que empezar.',
		altEquipo: 'El equipo de Montca Actiu',
		navegacion: 'Sigue por la web',
	},
};
