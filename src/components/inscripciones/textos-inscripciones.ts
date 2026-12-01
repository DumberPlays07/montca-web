/**
 * PROVISIONAL (hasta B-07): textos comunes y mensajes de error de las pantallas de inscripción (spec 002).
 *
 * Es el mismo recurso que `textos-eventos.ts` y `textos-navegacion.ts`: `{ ca, es }`, `t()` y
 * `rellenar()`. Cuando exista `src/i18n` (B-07) se mueve allí. Los textos son propuestas de
 * `diseno.md` que revisa Montca antes de publicar. Cada historia que necesita más textos
 * (formularios, pantallas de estado, paneles) añade sus claves aquí o en un diccionario hermano.
 *
 * Trato (FR-094, constitución II): formularios, errores y avisos, de usted (vosté en valenciano). Las
 * pantallas del portal y de los paneles usan frases neutras; no hay ninguna aquí todavía.
 *
 * Reglas de este diccionario:
 * - El servidor devuelve solo un código de error (contracts/api-publica.md) y la interfaz muestra
 *   `error_<código>`. Las cuatro frases literales de las historias van en castellano tal cual, sin
 *   punto final, porque así están escritas («Ya hay un equipo con este nombre»…).
 * - Las frases en valenciano salen de `diseno.md` (§2, S1, S3, S4, S5 y S6); las castellanas son su
 *   traducción, salvo las literales de las historias.
 * - Huecos: `{espera}` lleva ya su unidad («8 minuts», «40 segons»); `{categoria}`, `{categoriaCorrecta}`
 *   y `{categoriaPedida}` llevan el nombre de la categoría en el idioma de la página; `{desde}`, `{hasta}`
 *   y `{anyo}` salen de los años del YAML del evento (constitución III), no de aquí.
 * - Lo que la spec no escribe no se inventa: se deja sin texto y se pide a quien lo redacta.
 */
import { rellenar } from '../textos-eventos.ts';
import type { Idioma } from '../textos-navegacion';

export { rellenar };

export const textosInscripciones = {
	ca: {
		// --- Códigos de error de contracts/api-publica.md -------------------------------------
		error_inscripciones_cerradas: 'Les inscripcions estan tancades.',
		error_categoria_completa: "Ja no queden places d'equip en {categoria}.",
		error_equipo_completo: '{equipo} ja està complet: té el màxim de {max} jugadors.',
		error_nombre_repetido: 'Ja hi ha un equip amb aquest nom',
		error_nombre_ofensivo: 'Aquest nom no està permès per ser ofensiu',
		error_jugador_duplicado: 'Aquest jugador ja està inscrit en un altre equip del torneig',
		error_sin_categoria:
			'Per a aquesta edat no hi ha categoria en el torneig. Hi poden participar els nascuts el {anyo} o abans.',
		error_fuera_de_categoria: "Per l'any de naixement, l'equip serà {categoriaCorrecta}, no {categoriaPedida}.",
		// Mismo código `fuera_de_categoria`, según quién lo recibe: S4 (jugador de infantil/cadet en un equipo
		// juvenil/sènior) y S5 (menor fuera de los años del equipo infantil/cadet).
		error_fuera_de_categoria_jugador_infantil:
			"Pel seu any de naixement, la seua categoria és infantil/cadet: l'ha d'inscriure el seu tutor legal en un equip infantil/cadet.",
		error_fuera_de_categoria_equipo_infantil:
			'En aquest equip només es poden inscriure nascuts del {desde} al {hasta}.',
		error_codigo_no_valido: 'Codi no vàlid',
		error_enlace_no_valido:
			"Aquest enllaç no funciona. Pot ser que estiga incomplet o que l'equip ja no existisca. Si té el codi de l'equip, escriga'l ací.",
		error_limite_intentos: "Massa intents seguits. Torne-ho a provar d'ací a {espera}.",
		// Mismo código `limite_intentos` al crear equipos (FR-106) y al enviar el formulario del tutor (FR-106).
		error_limite_equipos:
			"Des d'aquesta connexió ja s'han creat diversos equips en poc de temps. Torne-ho a provar d'ací a {espera}.",
		error_limite_formularios:
			"Des d'aquesta connexió s'han enviat molts formularis en poc de temps. Torne-ho a provar d'ací a {espera}.",
		error_inscripcion_bloqueada:
			"Per seguretat, aquesta inscripció ja no admet més codis. Si vosté és el tutor, torne a emplenar el formulari amb el seu correu: la inscripció nova substituirà aquesta.",
		error_salud_sin_consentimiento:
			'Ha emplenat dades de salut. Per a tractar-les necessitem el seu consentiment exprés: marque la casella A4 o esborre les dades de salut.',
		error_casilla_obligatoria: 'Ha de marcar aquesta casella per a continuar',
		error_no_disponible: "No s'ha pogut enviar. Les seues dades continuen ací.",
		// Variante de S1: crear equipo.
		error_no_disponible_crear_equipo:
			"No s'ha pogut crear l'equip. Les seues dades continuen ací. Torne-ho a provar d'ací a uns minuts.",
		// Códigos que el contrato nombra en cada endpoint y no en la tabla común.
		error_dni_no_valido: 'La lletra del DNI no és correcta. Revise el número i la lletra.',
		error_tutor_menor_de_edad: "Qui autoritza ha de ser major d'edat",
		error_codigo_incorrecto: 'El codi no és correcte. Li queden {intentos} intents.',
		// Singular del mismo mensaje: «Li queden 1 intents» sería incorrecto.
		error_codigo_incorrecto_uno: 'El codi no és correcte. Li queda 1 intent.',
		error_codigo_anulado: "Ha fallat {fallos} vegades i aquest codi s'ha anul·lat. Demane'n un de nou.",
		error_codigo_caducado: "El codi ha caducat: dura {minutos} minuts. Demane'n un de nou.",
		error_inscripcion_caducada:
			"La inscripció ha caducat. Han passat més de {horas} hores sense verificar i hem esborrat les dades. Per a inscriure el menor, cal emplenar el formulari de nou amb l'enllaç o el codi de l'equip.",
		error_reenvio_demasiado_pronto: "Espere un moment: podrà demanar un codi nou d'ací a {espera}.",

		// --- Textos comunes de diseno.md §2 -----------------------------------------------------
		comun_cargando_equipo: "Carregant l'equip…",
		comun_enviando: 'Enviant…',
		comun_volver_a_probar: 'Tornar a provar',
		comun_servicio_caido_titulo: 'Ara no es pot completar la inscripció',
		comun_sin_javascript:
			"Per a inscriure's cal tindre JavaScript activat. Active'l al navegador i torne a carregar la pàgina.",

		// Resumen de errores (diseno.md §2) y unidades del tiempo de espera de `{espera}`.
		comun_resumen_errores: 'Hi ha {n} coses per corregir',
		comun_resumen_errores_uno: 'Hi ha 1 cosa per corregir',
		comun_segundos: '{n} segons',
		comun_segundos_uno: '1 segon',
		comun_minutos: '{n} minuts',
		comun_minutos_uno: '1 minut',
	},
	es: {
		error_inscripciones_cerradas: 'Las inscripciones están cerradas.',
		error_categoria_completa: 'Ya no quedan plazas de equipo en {categoria}.',
		error_equipo_completo: '{equipo} ya está completo: tiene el máximo de {max} jugadores.',
		// Literales de las historias (HU-01, HU-05, HU-05b; FR-004, FR-010): tal cual.
		error_nombre_repetido: 'Ya hay un equipo con este nombre',
		error_nombre_ofensivo: 'Este nombre no está permitido por ser ofensivo',
		error_jugador_duplicado: 'Este jugador ya está inscrito en otro equipo del torneo',
		error_sin_categoria:
			'Para esta edad no hay categoría en el torneo. Pueden participar los nacidos en {anyo} o antes.',
		error_fuera_de_categoria: 'Por el año de nacimiento, el equipo será {categoriaCorrecta}, no {categoriaPedida}.',
		error_fuera_de_categoria_jugador_infantil:
			'Por su año de nacimiento, su categoría es infantil/cadete: su tutor legal debe inscribirlo en un equipo infantil/cadete.',
		error_fuera_de_categoria_equipo_infantil:
			'En este equipo solo se pueden inscribir nacidos de {desde} a {hasta}.',
		error_codigo_no_valido: 'Código no válido',
		error_enlace_no_valido:
			'Este enlace no funciona. Puede que esté incompleto o que el equipo ya no exista. Si tiene el código del equipo, escríbalo aquí.',
		error_limite_intentos: 'Demasiados intentos seguidos. Vuelva a probar dentro de {espera}.',
		error_limite_equipos:
			'Desde esta conexión ya se han creado varios equipos en poco tiempo. Vuelva a probar dentro de {espera}.',
		error_limite_formularios:
			'Desde esta conexión se han enviado muchos formularios en poco tiempo. Vuelva a probar dentro de {espera}.',
		error_inscripcion_bloqueada:
			'Por seguridad, esta inscripción ya no admite más códigos. Si usted es el tutor, vuelva a rellenar el formulario con su correo: la nueva inscripción sustituirá a esta.',
		error_salud_sin_consentimiento:
			'Ha rellenado datos de salud. Para tratarlos necesitamos su consentimiento expreso: marque la casilla A4 o borre los datos de salud.',
		error_casilla_obligatoria: 'Debe marcar esta casilla para continuar',
		error_no_disponible: 'No se ha podido enviar. Sus datos siguen aquí.',
		error_no_disponible_crear_equipo:
			'No se ha podido crear el equipo. Sus datos siguen aquí. Vuelva a probar dentro de unos minutos.',
		error_dni_no_valido: 'La letra del DNI no es correcta. Revise el número y la letra.',
		error_tutor_menor_de_edad: 'Quien autoriza debe ser mayor de edad',
		error_codigo_incorrecto: 'El código no es correcto. Le quedan {intentos} intentos.',
		error_codigo_incorrecto_uno: 'El código no es correcto. Le queda 1 intento.',
		error_codigo_anulado: 'Ha fallado {fallos} veces y este código se ha anulado. Pida uno nuevo.',
		error_codigo_caducado: 'El código ha caducado: dura {minutos} minutos. Pida uno nuevo.',
		error_inscripcion_caducada:
			'La inscripción ha caducado. Han pasado más de {horas} horas sin verificar y hemos borrado los datos. Para inscribir al menor, hay que rellenar el formulario de nuevo con el enlace o el código del equipo.',
		error_reenvio_demasiado_pronto: 'Espere un momento: podrá pedir un código nuevo dentro de {espera}.',

		comun_cargando_equipo: 'Cargando el equipo…',
		comun_enviando: 'Enviando…',
		comun_volver_a_probar: 'Volver a probar',
		comun_servicio_caido_titulo: 'Ahora no se puede completar la inscripción',
		comun_sin_javascript:
			'Para inscribirse hace falta tener JavaScript activado. Actívelo en el navegador y vuelva a cargar la página.',

		// Resumen de errores (diseno.md §2) y unidades del tiempo de espera de `{espera}`.
		comun_resumen_errores: 'Hay {n} cosas que corregir',
		comun_resumen_errores_uno: 'Hay 1 cosa que corregir',
		comun_segundos: '{n} segundos',
		comun_segundos_uno: '1 segundo',
		comun_minutos: '{n} minutos',
		comun_minutos_uno: '1 minuto',
	},
} as const;

export type ClaveTextoInscripcion = keyof (typeof textosInscripciones)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: Idioma, clave: ClaveTextoInscripcion): string {
	return textosInscripciones[lang][clave];
}
