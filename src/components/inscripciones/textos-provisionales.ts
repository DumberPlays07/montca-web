/**
 * PROVISIONAL (T063 y T091): textos de `ExplicacionInscripcion` y `EntrarConCodigo`.
 *
 * Es el mismo recurso que `textos-eventos.ts` y `textos-navegacion.ts`: el diccionario de las
 * inscripciones (`textos-inscripciones.ts`, T062 y T090, zona de Saúl) todavía no existe y este
 * módulo deja los textos escritos en valenciano y castellano para que, cuando exista, solo haya que
 * **mover cada clave a su diccionario** y cambiar los `import` de los dos componentes. Cuando se haga,
 * este archivo se borra. Los textos de interfaz de formularios van de vosté (constitución II).
 *
 * Las cifras (equipos, jugadores, años, precio y fecha de cierre) **no están aquí**: los componentes las
 * leen de `src/content/eventos/` y las meten en los huecos entre llaves con `rellenar()` (FR-015,
 * constitución III). Los textos son propuestas de `diseno.md` S1 y S3 y los revisa Montca antes de publicar.
 */
import type { Idioma } from '../textos-navegacion';

const textos = {
	ca: {
		// ExplicacionInscripcion (S1, HU-02)
		tituloExplicacion: 'Com funciona',
		tablaCategorias: 'Categories i límits',
		nacidos: 'Nascuts: {nacidos}',
		equiposMaximo: '{max} equips',
		jugadoresRango: 'De {min} a {max} jugadors',
		punto1: "Qui crea l'equip és el capità. La categoria la decideix el seu any de naixement.",
		punto2:
			"Si el capità és infantil/cadet, cal el correu del seu tutor legal i un telèfon de contacte. El tutor l'inscriurà després, com la resta de l'equip.",
		punto3: "Rebrà un enllaç i un codi de 6 xifres perquè els companys s'hi apunten.",
		punto4: 'Cada jugador (o el seu tutor, si és infantil/cadet) emplena el seu propi formulari.',
		punto5: '{precio}. La plaça només és vàlida quan Montca confirma el pagament.',
		punto6: 'Les inscripcions tanquen el {fecha}.',
		// EntrarConCodigo (S3)
		tituloCodigo: "Tinc un codi d'equip",
		etiquetaCodigo: "Codi de l'equip (6 xifres)",
		entrar: 'Entrar',
		entrando: 'Entrant…',
	},
	es: {
		tituloExplicacion: 'Cómo funciona',
		tablaCategorias: 'Categorías y límites',
		nacidos: 'Nacidos: {nacidos}',
		equiposMaximo: '{max} equipos',
		jugadoresRango: 'De {min} a {max} jugadores',
		punto1: 'Quien crea el equipo es el capitán. La categoría la decide su año de nacimiento.',
		punto2:
			'Si el capitán es infantil/cadete, hace falta el correo de su tutor legal y un teléfono de contacto. El tutor lo inscribirá después, como al resto del equipo.',
		punto3: 'Recibirá un enlace y un código de 6 cifras para que se apunten los compañeros.',
		punto4: 'Cada jugador (o su tutor, si es infantil/cadete) rellena su propio formulario.',
		punto5: '{precio}. La plaza solo es válida cuando Montca confirma el pago.',
		punto6: 'Las inscripciones cierran el {fecha}.',
		tituloCodigo: 'Tengo un código de equipo',
		etiquetaCodigo: 'Código del equipo (6 cifras)',
		entrar: 'Entrar',
		entrando: 'Entrando…',
	},
} as const;

export type ClaveTextoProvisional = keyof (typeof textos)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: Idioma, clave: ClaveTextoProvisional): string {
	return textos[lang][clave];
}
