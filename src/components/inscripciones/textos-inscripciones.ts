/**
 * PROVISIONAL (hasta B-07): textos comunes y mensajes de error de las pantallas de inscripción (spec 002).
 *
 * Es el mismo recurso que `textos-eventos.ts` y `textos-navegacion.ts`: `{ ca, es }`, `t()` y
 * `rellenar()`. Cuando exista `src/i18n` (B-07) se mueve allí. Los textos son propuestas de
 * `diseno.md` que revisa Montca antes de publicar. Cada historia que necesita más textos
 * (formularios, pantallas de estado, paneles) añade sus claves aquí o en un diccionario hermano.
 *
 * Trato (FR-094, constitución II): formularios, errores y avisos, de usted (vosté en valenciano). Las
 * pantallas del portal y de los paneles usan frases neutras: las claves `panel_*` (S8).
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

		// --- S1 · Crear equipo (T054, diseno.md S1) ---------------------------------------------
		crear_titulo_fecha: 'Data de naixement del capità',
		crear_etiqueta_fecha: 'Data de naixement',
		crear_fecha_dia: 'Dia',
		crear_fecha_mes: 'Mes',
		crear_fecha_anyo: 'Any',
		crear_continuar: 'Continuar',
		crear_resumen_categoria: 'Categoria',
		crear_cambiar: 'Canviar',
		crear_comprobando_plazas: 'Comprovant les places…',
		crear_titulo_datos_capitan: 'Les seues dades',
		crear_nombre_capitan: 'Nom i cognoms',
		crear_correo_capitan: 'Correu electrònic',
		crear_telefono_capitan: 'Telèfon',
		crear_titulo_emergencia: "Contacte d'emergència (opcional)",
		crear_nombre_emergencia: 'Nom (opcional)',
		crear_telefono_emergencia: 'Telèfon (opcional)',
		crear_titulo_condiciones: 'Condicions',
		crear_titulo_aviso_menor: "El capità és menor d'edat",
		crear_aviso_menor:
			"Cal el correu del seu tutor legal i un telèfon de contacte. El tutor rebrà l'enllaç i el codi, i haurà d'inscriure el capità com la resta de l'equip.",
		crear_titulo_tutor: 'Contacte del tutor legal',
		crear_correo_tutor: 'Correu del tutor legal',
		crear_ayuda_correo_tutor: "Ací rebrà l'enllaç i el codi",
		crear_telefono_tutor: 'Telèfon de contacte',
		crear_titulo_equipo: "L'equip",
		crear_nombre_equipo: "Nom de l'equip",
		crear_boton: "Crear l'equip",
		crear_nueva_pestana: "s'obri en una pestanya nova",
		casillas_leyenda: 'Les caselles amb * són obligatòries.',
		casilla_obligatoria_lectores: '(obligatòria)',
		// Pantallas de estado de S1. El título y la acción salen de diseno.md; la frase no.
		crear_cerradas_titulo: 'Les inscripcions estan tancades',
		crear_cerradas_frase: 'Es van tancar el {fecha} i ja no es poden crear equips.',
		crear_volver_torneo: 'Tornar al torneig',
		crear_completa_titulo: "Ja no queden places d'equip en {categoria}",
		crear_completa_frase: "Si un equip ja creat li ha passat el codi o l'enllaç, encara pot unir-s'hi.",
		crear_tengo_codigo: "Tinc un codi d'equip",
		// Mensaje que el capitán envía a sus amigos (diseno.md D3). Es la única frase de este diccionario con tuteo: no es un formulario, un texto legal ni un correo de la web.
		crear_mensaje_compartir: "Apunta't al nostre equip {equipo} al {torneo}: {enlace} · Codi: {codigo}",
		// Título corto de cada casilla del capitán juvenil/sénior: el nombre de la tabla de consentimientos.md (el valenciano no está en los documentos).
		casilla_titulo_normas: 'Normes i condicions',
		casilla_titulo_aptitud: "Declaració d'aptitud",
		casilla_titulo_proteccion_datos: 'Protecció de dades',
		casilla_titulo_imagen: "Drets d'imatge",
		casilla_titulo_info_actividades: 'Informació sobre futures activitats',
		casilla_titulo_privacidad_leida: 'Política de privacitat',
		// Error de cada campo (`campos` de la respuesta 400). diseno.md S1 dice «error en cada campo» y no escribe las frases.
		campo_obligatorio: 'Aquest camp és obligatori',
		campo_formato: 'El format no és correcte. Revise-ho',
		campo_correo: 'Escriga un correu vàlid, per exemple nom@exemple.com',
		campo_telefono: 'Escriga un telèfon vàlid: 9 xifres, o amb el prefix internacional (+)',
		campo_fecha: 'Escriga una data vàlida: dia, mes i any',
		campo_fecha_futura: 'La data no pot ser posterior a hui',
		campo_demasiado_largo: 'Com a màxim {max} caràcters',
		// El contacte d'emergència és opcional, però el nom i el telèfon van junts.
		campo_emergencia_falta_telefono: "Escriga també el telèfon del contacte d'emergència, o esborre'n el nom.",
		campo_emergencia_falta_nombre: "Escriga també el nom del contacte d'emergència, o esborre'n el telèfon.",

		// --- Portal de inscripción (P, diseno.md) ------------------------------------------------
		portal_titulo: 'Inscripció',
		portal_crear_titulo: 'Crear un equip',
		portal_crear_intro: "Qui crea l'equip és el capità.",
		portal_crear_boton: 'Crear un equip',
		// Nombre accesible del botón de cada categoría: hay dos con el mismo texto visible (diseno.md, pieza 9).
		portal_crear_boton_categoria: 'Crear un equip {categoria}',
		// Estados de las plazas (diseno.md P). Dicen lo mismo que la página del torneo (`textos-eventos.ts`).
		portal_completas: 'Places completes',
		portal_cerradas: 'Inscripcions tancades',
		portal_error_plazas: "No s'han pogut carregar les places",

		// --- S2 · Confirmación de equipo creado (diseno.md S2) ----------------------------------
		conf_titulo: 'Equip creat',
		conf_intro_compartir: "Passe l'enllaç o el codi als companys perquè s'hi apunten.",
		conf_enlace_titulo: "Enllaç d'invitació",
		conf_codigo_titulo: "Codi de l'equip",
		conf_copiar_enlace: "Copiar l'enllaç",
		conf_copiar_codigo: 'Copiar el codi',
		conf_copiado: 'Copiat',
		conf_compartir: "Compartir amb l'equip",
		conf_seleccione_y_copie: "Seleccione el text i copie'l",
		conf_que_pasa: 'Què passa ara',
		conf_juvenil_inscrito: 'Vosté ja està inscrit com a primer jugador.',
		conf_juvenil_correo:
			"Li hem enviat un correu amb l'enllaç i el codi. En un altre correu rebrà les dades per a pagar la seua inscripció.",
		conf_infantil_capitan:
			"El capità encara no està inscrit. Hem enviat al correu del tutor l'enllaç, el codi i un enllaç perquè l'inscriga.",
		conf_tambien_correo: 'Aquesta informació també li arriba per correu.',
		conf_aviso_correo:
			"Ara mateix no hem pogut enviar el correu; ho tornarem a intentar. Guarde l'enllaç i el codi d'aquesta pantalla.",
		conf_titulo_panel: "Panell de l'equip (privat)",
		conf_texto_panel: "Per a veure qui s'ha apuntat. No el passe al grup.",
		conf_abrir_panel: 'Obrir el panell',

		// Explicació de «crear equip» (S1, FR-015). Les xifres no són ací: surten de les dades de l'esdeveniment.
		expl_titulo: 'Com funciona',
		expl_tabla_categorias: 'Categories i límits',
		expl_nacidos: 'Nascuts: {nacidos}',
		expl_equipos_maximo: '{max} equips',
		expl_jugadores_rango: 'De {min} a {max} jugadors',
		expl_punto1: "Qui crea l'equip és el capità. La categoria la decideix el seu any de naixement.",
		expl_punto2:
			"Si el capità és infantil/cadet, cal el correu del seu tutor legal i un telèfon de contacte. El tutor l'inscriurà després, com la resta de l'equip.",
		expl_punto3: "Rebrà un enllaç i un codi de 6 xifres perquè els companys s'hi apunten.",
		expl_punto4: 'Cada jugador (o el seu tutor, si és infantil/cadet) emplena el seu propi formulari.',
		expl_punto5: '{precio}. La plaça només és vàlida quan Montca confirma el pagament.',
		expl_punto6: 'Les inscripcions tanquen el {fecha}.',

		// Estados de equipo y de jugador (US4, FR-096): siempre con su palabra, para `EtiquetaEstado`.
		estado_equipo_creado: 'creat',
		estado_equipo_inscrito: 'inscrit',
		estado_equipo_completo: 'complet',
		estado_jugador_pagado: 'pagat',
		estado_jugador_pendiente_pago: 'pendent de pagament',
		estado_jugador_pendiente_verificacion: 'pendent de verificació',

		// Página de unirse (US5, diseno.md S3 «Página de unirse»). Las dos frases que diseno.md no escribía las dio Montca.
		unirse_etiqueta_cabecera: "Inscripció a l'equip",
		unirse_enlace_titulo: 'Aquest enllaç no funciona',
		unirse_enlace_frase:
			"Pot ser que estiga incomplet o que l'equip ja no existisca. Si té el codi de l'equip, escriga'l ací.",
		unirse_cerradas_titulo: 'Les inscripcions estan tancades',
		unirse_cerradas_frase: 'Ja no es poden afegir jugadors als equips.',
		unirse_completo_titulo: '{equipo} ja està complet',
		unirse_completo_frase: 'Té el màxim de {max} jugadors.',
		unirse_volver_inscripcion: 'Tornar a la inscripció',
		unirse_servicio_caido_frase: "Ara no es pot obrir el formulari de l'equip. Torne-ho a provar d'ací a uns minuts.",
		// Entrada por código (US6, diseno.md S3). «Codi no vàlid» y el aviso del límite son `error_codigo_no_valido` y
		// `error_limite_intentos`.
		codigo_error_formato: 'El codi té 6 xifres',

		// Inscripció juvenil/sènior (S4, US7 i US8, diseno.md S4). Els títols de tramo, els camps i les casilles són els de S1 (`crear_*`).
		// «Ja inscrit en un altre equip» és `error_jugador_duplicado`; l'any fora de categoria, `error_fuera_de_categoria_jugador_infantil`.
		// «Per a aquesta edat no hi ha categoria» de S4 no porta la frase dels anys de S1: aquí només la primera.
		error_sin_categoria_jugador: 'Per a aquesta edat no hi ha categoria en el torneig.',
		adulto_categoria_linea: 'Juvenil/sènior · nascuts el {hasta} o abans',
		adulto_boton: 'Enviar la inscripció',
		adulto_completo_titulo: "L'equip s'ha completat mentre emplenava el formulari",
		adulto_completo_frase: '{equipo} ha arribat al màxim de {max} jugadors.',
		// Èxit: sense data límit de pagament (FR-059). `{importe}` ix amb la xifra i la unitat de l'esdeveniment.
		adulto_exito_titulo: 'Inscripció feta',
		adulto_exito_frase: 'Ja forma part de {equipo}.',
		adulto_exito_etiqueta: 'inscrit, pendent de pagament',
		adulto_exito_pago: 'Li hem enviat un correu amb les instruccions per a pagar els {importe}. La plaça és vàlida quan Montca confirma el pagament.',
		adulto_exito_sin_correo: 'Ara mateix no hem pogut enviar el correu amb les instruccions de pagament; ho tornarem a intentar. La plaça és vàlida quan Montca confirma el pagament.',

		// --- S5 · formulari del tutor, trams 1 a 3 (T112, diseno.md S5) ---
		tutor_categoria_linea: 'Infantil/cadet · nascuts del {desde} al {hasta}',
		tutor_aviso_titulo: 'Per al pare, la mare o el tutor legal',
		tutor_aviso_texto: "L'ha d'emplenar el pare, la mare o el tutor legal del menor, no el menor. Quan l'envie, rebrà un codi al correu: el menor no queda inscrit fins que el verifique.",
		tutor_indice_titulo: 'En aquest formulari',
		tutor_tramo_tutor: 'Dades del tutor',
		tutor_tramo_menor: 'Dades del menor',
		tutor_tramo_emergencia: "Contactes d'emergència",
		tutor_tramo_salud: 'Salut (opcional)',
		tutor_tramo_autorizaciones: 'Autoritzacions',
		tutor_dni: 'DNI o NIE',
		tutor_dni_ayuda: '8 números i una lletra, o el NIE (X, Y o Z)',
		tutor_correo_ayuda: 'Ací rebrà el codi de verificació',
		tutor_telefono_ayuda: "També és el contacte d'emergència principal",
		tutor_relacion: 'Relació amb el menor',
		tutor_relacion_padre: 'Pare',
		tutor_relacion_madre: 'Mare',
		tutor_relacion_tutor_legal: 'Tutor legal',
		tutor_menor_fecha_ayuda: 'Nascuts del {desde} al {hasta}',
		tutor_emergencia_texto: 'El telèfon del tutor és el contacte principal.',
		tutor_contacto2_anadir: 'Afegir un segon contacte',
		tutor_contacto2_quitar: 'Llevar el segon contacte',

		// --- S5 · segon contacte a mitges i etiquetes del resum d'errors, aprovats el 03/12/2026 ---
		campo_contacto2_falta_nombre: "Escriga també el nom del segon contacte, o lleve'l.",
		campo_contacto2_falta_telefono: "Escriga també el telèfon del segon contacte, o lleve'l.",
		campo_contacto2_falta_relacion: "Escriga també la relació del segon contacte amb el menor, o lleve'l.",
		tutor_resumen_nombre_tutor: 'Nom i cognoms del tutor',
		tutor_resumen_nombre_menor: 'Nom i cognoms del menor',
		tutor_resumen_nombre_contacto2: 'Nom i cognoms del segon contacte',
		tutor_resumen_fecha_tutor: 'Data de naixement del tutor',
		tutor_resumen_fecha_menor: 'Data de naixement del menor',
		tutor_resumen_telefono_tutor: 'Telèfon del tutor',
		tutor_resumen_telefono_contacto2: 'Telèfon del segon contacte',
		tutor_resumen_relacion_tutor: 'Relació del tutor amb el menor',
		tutor_resumen_relacion_contacto2: 'Relació del segon contacte amb el menor',

		// --- S5 · formulari del tutor, trams 4 i 5 (T119, diseno.md S5). Títols d'A2, A4 i A5 i el singular, aprovats el 02/12/2026 ---
		tutor_salud_texto: "Només si cal per a la seguretat del menor. Si no n'emplena cap, no guardem cap dada de salut.",
		tutor_salud_anadir: 'Afegir informació de salut',
		tutor_salud_alergias: 'Al·lèrgies',
		tutor_salud_lesiones: 'Lesions actuals',
		tutor_salud_enfermedad: 'Malaltia o circumstància rellevant per a la pràctica esportiva',
		tutor_salud_medicacion: "Medicació d'emergència",
		tutor_salud_observaciones: 'Altres observacions',
		tutor_salud_resumen: 'Informació de salut ({n} camps emplenats)',
		tutor_salud_resumen_uno: 'Informació de salut (1 camp emplenat)',
		tutor_salud_borrar: 'Esborrar la informació de salut',
		tutor_salud_aviso_a4: 'Com ha emplenat dades de salut, en les autoritzacions apareix la casella A4, que és obligatòria.',
		tutor_autorizaciones_texto: 'Llija-les i marque cada una per separat.',
		casilla_titulo_representacion: 'Declaració de representació legal',
		casilla_titulo_participacion: 'Autorització de participació',
		casilla_titulo_salud: 'Consentiment específic de dades de salut',
		casilla_titulo_emergencias: 'Emergències mèdiques',
		tutor_boton: 'Enviar i rebre el codi',

		// --- S6 · verificació del codi (T131, diseno.md S6). El que ja tenia text es compartix (textos-verificacion.test.ts) ---
		verif_cargando: "Carregant l'equip…",
		verif_titulo: 'Verifique el seu correu',
		verif_enviado_a: 'Hem enviat un codi de 6 xifres a {correo}.',
		verif_codigo: 'Codi de verificació',
		verif_boton: 'Verificar',
		verif_verificando: 'Verificant…',
		verif_valido_hasta: 'El codi és vàlid fins a les {hora}.',
		verif_no_llega_titulo: 'No li ha arribat?',
		verif_no_llega_texto: 'Revise la carpeta de correu brossa.',
		verif_reenviar: 'Enviar un codi nou',
		verif_reenviar_espera: "Podrà demanar-ne un altre d'ací a 1 minut",
		verif_reenviado: "Li hem enviat un codi nou. L'anterior ja no val.",
		verif_correo_equivocado_titulo: "S'ha equivocat de correu?",
		verif_correo_equivocado_texto: 'Torne a emplenar el formulari amb el correu correcte. La nova inscripció substituirà aquesta i aquest codi deixarà de valer.',
		verif_volver_formulario: 'Torne a emplenar el formulari',
		verif_aviso_titulo: 'Pot tornar més tard',
		verif_aviso_texto: "Pot tancar aquesta pàgina i tornar amb l'enllaç del correu.",
		verif_aviso_plazo: 'Si no verifica abans del {fecha}, esborrarem la inscripció i les dades.',
		// Cuando C2 no sale (`avisoCorreo`), al venir de S5 y al reenviar.
		verif_correo_no_enviado: 'No hem pogut enviar el correu amb el codi. Espere un minut i polse "Enviar un codi nou".',
		// El `{fecha}` de la frase anterior, como lo escribe diseno.md S6: «dimarts 01/12 a les 18:12».
		verif_fecha_plazo: '{dia} {fecha} a les {hora}',
		verif_caducada_titulo: 'La inscripció ha caducat',
		verif_caducada_frase: "Han passat més de {horas} hores sense verificar i hem esborrat les dades. Per a inscriure el menor, cal emplenar el formulari de nou amb l'enllaç o el codi de l'equip.",
		verif_completo_titulo: "L'equip s'ha completat",
		verif_completo_frase: '{equipo} ha arribat al màxim de {max} jugadors abans de la verificació. Hem esborrat les dades del menor.',
		verif_bloqueada_titulo: "S'han fet massa intents",
		verif_enlace_titulo: 'Aquest enllaç ja no funciona',
		verif_enlace_frase: "Pot ser que la inscripció haja caducat o que s'haja tornat a emplenar el formulari del menor. Si ha rebut un codi més nou, use l'enllaç d'aquell correu.",
		verif_exito_titulo: 'Inscripció completada',
		verif_exito_frase: 'El menor ja està inscrit a {equipo}.',

		// --- S8 · panell de webmaster (T149, diseno.md S8). Frases neutres; el que ja tenia text es compartix (textos-panel.test.ts) ---
		// Entrar y segundo paso.
		panel_entrar: 'Entrar',
		panel_entrando: 'Entrant…',
		panel_error_entrar: "No s'ha pogut entrar. Cal tornar-ho a provar.",
		panel_error_salir: "No s'ha pogut eixir. Cal tornar-ho a provar.",
		panel_error_cargar_datos: "No s'han pogut carregar les dades. Cal tornar-ho a provar.",
		panel_sin_javascript: 'Cal activar JavaScript per a usar el panell.',
		panel_mfa_alta_titulo: 'Cal activar la verificació en dos passos',
		panel_error_credenciales: 'El correu o la contrasenya no són correctes',
		panel_error_codigo_mfa: 'El codi no és correcte',
		panel_error_limite_intentos: 'Massa intents seguits. Cal esperar {espera}.',
		panel_error_sin_sesion: 'La sessió ha caducat. Cal tornar a entrar.',
		panel_error_no_autorizado: 'Aquest usuari no té accés al panell.',
		// Barra y correos fallidos.
		panel_titulo: 'Inscripcions · {torneo}',
		panel_salir: 'Eixir',
		panel_correos_fallidos: "{n} correus no s'han pogut enviar",
		panel_correos_fallidos_uno: "1 correu no s'ha pogut enviar",
		panel_revisar: 'Revisar',
		panel_reenviar: 'Reenviar',
		panel_correo_no_reenviable: 'El tutor ha de demanar un codi nou des de la pàgina de verificació.',
		// Búsqueda y filtros.
		panel_buscar: 'Cerca jugador o equip',
		panel_mostrar: 'Mostrar',
		panel_filtro_todos: 'Tots',
		panel_filtro_creado: 'Creats',
		panel_filtro_inscrito: 'Inscrits',
		panel_filtro_completo: 'Complets',
		panel_filtro_pendiente_pago: 'Pendents de pagament',
		// Categorías, equipos y jugadores.
		panel_categoria_equipos: '{categoria} · {n} de {max} equips',
		panel_equipo_jugadores: '{n} jugadors ({minimo}–{maximo})',
		panel_equipo_jugadores_uno: '1 jugador ({minimo}–{maximo})',
		panel_equipo_pagados: '{n} pagats',
		panel_equipo_pagados_uno: '1 pagat',
		panel_equipo_destacado: 'No arriba al mínim i les inscripcions estan tancades',
		panel_casilla_pagado: 'Pagat',
		panel_ver_datos: 'Veure dades',
		panel_no_verificado: 'No es pot marcar fins que el tutor verifique.',
		panel_contacto_tutor: 'Tutor: {telefono} · {correo}',
		panel_contacto: '{telefono} · {correo}',
		panel_cambiar_nombre: 'Canviar el nom',
		panel_borrar_equipo: "Esborrar l'equip",
		// Confirmaciones en línea y guardado.
		panel_confirmar: 'Confirmar',
		panel_cancelar: 'Cancel·lar',
		panel_desar: 'Desar',
		panel_desando: 'Desant…',
		panel_error_desar: "No s'ha pogut desar. Cal tornar-ho a provar.",
		panel_sacar: "Treure de l'equip",
		panel_sacar_boton: 'Treure',
		panel_sacar_confirmar: "Treure {nombre} de {equipo}? S'esborraran les seues dades i no es pot desfer.",
		// Detalle del jugador.
		panel_tancar: 'Tancar',
		panel_salud_titulo: 'Dades de salut · confidencials',
		// Sin permiso de imagen.
		panel_sin_imagen_titulo: "Sense permís d'imatge",
		panel_sin_imagen_recuento: '{n} jugadors',
		panel_sin_imagen_recuento_uno: '1 jugador',
		panel_sin_imagen_ver: 'Veure la llista',
		panel_sin_imagen_para: 'Per a passar-la a qui porta les xarxes socials.',
		panel_sin_imagen_vacia: "Tots els jugadors inscrits han donat permís d'imatge.",
		panel_columna_nombre: 'Nom',
		panel_columna_equipo: 'Equip',
		// Estados de la tabla de S8.
		panel_cargando: 'Carregant les inscripcions…',
		panel_categoria_vacia: 'Encara no hi ha cap equip en aquesta categoria.',
		panel_busqueda_vacia: 'Cap equip ni jugador coincideix amb «{busqueda}».',
		panel_borrar_busqueda: 'Esborrar la cerca',
		panel_filtro_vacio: 'Cap equip en aquest estat.',
		panel_pago_guardado: 'Pagament desat',
		panel_nombre_cambiado: 'Nom canviat',
		// Frases que S8 no escribía (T149, parte 2). El detalle del jugador reutiliza los tramos de S5 y las etiquetas de los formularios.
		panel_contrasena: 'Contrasenya',
		panel_mfa_clave_manual: 'Clau per a escriure-la a mà',
		panel_mfa_qr_alt: "Codi QR per a afegir el compte a l'aplicació d'autenticació",
		panel_error_cargar: "No s'ha pogut carregar el panell",
		panel_capitan: 'capità/ana',
		panel_pago_confirmar: "Marcar el pagament de {nombre}? S'enviarà un correu de confirmació.",
		panel_borrar_equipo_confirmar: "Esborrar {equipo}? S'esborraran els seus jugadors i les seues dades, i la plaça quedarà lliure. No es pot desfer.",
		panel_jugador_sacado: "S'ha tret {nombre} de {equipo}.",
		panel_equipo_borrado: "S'ha esborrat {equipo}.",
		panel_correo_reenviado: 'Correu reenviat.',
		panel_correo_tipo_c1: 'Equip creat',
		panel_correo_tipo_c2: 'Codi de verificació',
		panel_correo_tipo_c3: 'Recordatori de verificació',
		panel_correo_tipo_c4: 'Pagament (jugador)',
		panel_correo_tipo_c5: 'Pagament (tutor)',
		panel_correo_tipo_c6: 'Confirmació (menor)',
		panel_correo_tipo_c7: 'Confirmació (jugador)',
		panel_correo_tipo_c8: 'Enllaç del panell',
		panel_correo_fallo: 'Ha fallat el {fecha}',
		panel_datos_jugador: 'Dades del jugador',
		// Obrir i tancar (T165, diseno.md S8). «Tancar» i «Cancel·lar» de la confirmació: `panel_tancar` i `panel_cancelar`.
		panel_inscripciones_abiertas: 'Inscripcions obertes fins al {fecha} a les {hora}',
		panel_inscripciones_cerradas: 'Inscripcions tancades',
		panel_inscripciones_cerradas_a_mano: 'Inscripcions tancades a mà',
		panel_cerrar_inscripciones: 'Tancar les inscripcions',
		panel_abrir_inscripciones: 'Obrir les inscripcions',
		panel_cerrar_confirmar: "Ningú no podrà crear equips ni inscriure's. Els pagaments es poden continuar marcant.",
		panel_error_iban_no_configurado:
			'No es poden obrir les inscripcions: falta el compte bancari (IBAN) per als correus de pagament. Cal configurar-lo a Netlify.',
		panel_error_cierre_en_el_pasado: 'La data de tancament ha de ser posterior a ara',
		panel_nueva_fecha_cierre: 'Nova data de tancament',
		panel_hora_cierre: 'Hora (de Madrid, per exemple 23:59)',
		panel_aviso_inscripciones_abiertas: 'Inscripcions obertes',

		// --- S7 · Panel del capitán (T189, diseno.md S7). Frases neutras. «Equip creat» es `conf_titulo` y «Carregant l'equip…», `comun_cargando_equipo` ---
		gestion_titulo: "Panell de l'equip",
		gestion_faltan: 'Falten {n} jugadors per a arribar al mínim de {min}.',
		gestion_faltan_uno: 'Falta 1 jugador per a arribar al mínim de {min}.',
		gestion_quedan: 'Queden {n} places de {max}',
		gestion_quedan_uno: 'Queda 1 plaça de {max}',
		gestion_completo: 'Equip complet',
		gestion_marcador: '{n} de {max} · mínim {min}',
		gestion_jugadores: 'Jugadors',
		gestion_resumen_pagados: '{n} pagats',
		gestion_resumen_pagados_uno: '1 pagat',
		gestion_resumen_pendientes_pago: '{n} pendents de pagament',
		gestion_resumen_pendientes_pago_uno: '1 pendent de pagament',
		gestion_resumen_pendientes_verificacion: '{n} pendents de verificació',
		gestion_resumen_pendientes_verificacion_uno: '1 pendent de verificació',
		gestion_nota_pendiente: '«Pendent de verificació» no compta fins que el tutor verifica el correu.',
		gestion_apuntarse: 'Per a apuntar-se',
		gestion_privado_titulo: 'Enllaç privat',
		gestion_privado_texto: "Aquest panell és només per a qui ha creat l'equip. Al grup, cal passar l'enllaç d'invitació o el codi.",
		gestion_cambios: 'Per a canviar el nom o donar de baixa un jugador, cal escriure a Montca.',
		gestion_whatsapp: 'WhatsApp',
		gestion_sin_jugadores: "Encara no s'hi ha apuntat ningú. El capità també s'ha d'inscriure: ho fa el seu tutor amb l'enllaç d'invitació.",
		gestion_cerradas: "Ja no s'hi pot apuntar ningú",
		// --- «He perdut l'enllaç del panell» (diseno.md P): es un formulario, de vosté ---
		recuperar_titulo: "He perdut l'enllaç del panell",
		recuperar_boton: "Enviar l'enllaç",
		recuperar_respuesta: "Si el codi i el correu coincideixen, rebrà l'enllaç en uns minuts.",

		// Aviso de la página provisional: se quita con ella (T191).
		gestion_proximamente:
			"El panell de l'equip estarà disponible pròximament. Aquest enllaç continuarà sent vàlid: no cal demanar-ne un altre. Mentrestant, els companys es poden apuntar amb l'enllaç d'invitació o el codi de l'equip del correu.",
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

		// --- S1 · Crear equipo (T054, diseno.md S1) ---------------------------------------------
		crear_titulo_fecha: 'Fecha de nacimiento del capitán',
		crear_etiqueta_fecha: 'Fecha de nacimiento',
		crear_fecha_dia: 'Día',
		crear_fecha_mes: 'Mes',
		crear_fecha_anyo: 'Año',
		crear_continuar: 'Continuar',
		crear_resumen_categoria: 'Categoría',
		crear_cambiar: 'Cambiar',
		crear_comprobando_plazas: 'Comprobando las plazas…',
		crear_titulo_datos_capitan: 'Sus datos',
		crear_nombre_capitan: 'Nombre y apellidos',
		crear_correo_capitan: 'Correo electrónico',
		crear_telefono_capitan: 'Teléfono',
		crear_titulo_emergencia: 'Contacto de emergencia (opcional)',
		crear_nombre_emergencia: 'Nombre (opcional)',
		crear_telefono_emergencia: 'Teléfono (opcional)',
		crear_titulo_condiciones: 'Condiciones',
		crear_titulo_aviso_menor: 'El capitán es menor de edad',
		crear_aviso_menor:
			'Hace falta el correo de su tutor legal y un teléfono de contacto. El tutor recibirá el enlace y el código, y tendrá que inscribir al capitán como al resto del equipo.',
		crear_titulo_tutor: 'Contacto del tutor legal',
		crear_correo_tutor: 'Correo del tutor legal',
		crear_ayuda_correo_tutor: 'Aquí recibirá el enlace y el código',
		crear_telefono_tutor: 'Teléfono de contacto',
		crear_titulo_equipo: 'El equipo',
		crear_nombre_equipo: 'Nombre del equipo',
		crear_boton: 'Crear el equipo',
		crear_nueva_pestana: 'se abre en una pestaña nueva',
		casillas_leyenda: 'Las casillas con * son obligatorias.',
		casilla_obligatoria_lectores: '(obligatoria)',
		crear_cerradas_titulo: 'Las inscripciones están cerradas',
		crear_cerradas_frase: 'Se cerraron el {fecha} y ya no se pueden crear equipos.',
		crear_volver_torneo: 'Volver al torneo',
		crear_completa_titulo: 'Ya no quedan plazas de equipo en {categoria}',
		crear_completa_frase: 'Si un equipo ya creado le ha pasado el código o el enlace, todavía puede unirse a él.',
		crear_tengo_codigo: 'Tengo un código de equipo',
		crear_mensaje_compartir: 'Apúntate a nuestro equipo {equipo} en el {torneo}: {enlace} · Código: {codigo}',
		casilla_titulo_normas: 'Normas y condiciones',
		casilla_titulo_aptitud: 'Declaración de aptitud',
		casilla_titulo_proteccion_datos: 'Protección de datos',
		casilla_titulo_imagen: 'Derechos de imagen',
		casilla_titulo_info_actividades: 'Información sobre futuras actividades',
		casilla_titulo_privacidad_leida: 'Política de privacidad',
		campo_obligatorio: 'Este campo es obligatorio',
		campo_formato: 'El formato no es correcto. Revíselo',
		campo_correo: 'Escriba un correo válido, por ejemplo nombre@ejemplo.com',
		campo_telefono: 'Escriba un teléfono válido: 9 cifras, o con el prefijo internacional (+)',
		campo_fecha: 'Escriba una fecha válida: día, mes y año',
		campo_fecha_futura: 'La fecha no puede ser posterior a hoy',
		campo_demasiado_largo: 'Como máximo {max} caracteres',
		campo_emergencia_falta_telefono: 'Escriba también el teléfono del contacto de emergencia, o borre su nombre.',
		campo_emergencia_falta_nombre: 'Escriba también el nombre del contacto de emergencia, o borre su teléfono.',

		portal_titulo: 'Inscripción',
		portal_crear_titulo: 'Crear un equipo',
		portal_crear_intro: 'Quien crea el equipo es el capitán.',
		portal_crear_boton: 'Crear un equipo',
		portal_crear_boton_categoria: 'Crear un equipo {categoria}',
		portal_completas: 'Plazas completas',
		portal_cerradas: 'Inscripciones cerradas',
		portal_error_plazas: 'No se han podido cargar las plazas',

		conf_titulo: 'Equipo creado',
		conf_intro_compartir: 'Pase el enlace o el código a los compañeros para que se apunten.',
		conf_enlace_titulo: 'Enlace de invitación',
		conf_codigo_titulo: 'Código del equipo',
		conf_copiar_enlace: 'Copiar el enlace',
		conf_copiar_codigo: 'Copiar el código',
		conf_copiado: 'Copiado',
		conf_compartir: 'Compartir con el equipo',
		conf_seleccione_y_copie: 'Seleccione el texto y cópielo',
		conf_que_pasa: 'Qué pasa ahora',
		conf_juvenil_inscrito: 'Usted ya está inscrito como primer jugador.',
		conf_juvenil_correo:
			'Le hemos enviado un correo con el enlace y el código. En otro correo recibirá los datos para pagar su inscripción.',
		conf_infantil_capitan:
			'El capitán todavía no está inscrito. Hemos enviado al correo del tutor el enlace, el código y un enlace para que lo inscriba.',
		conf_tambien_correo: 'Esta información también le llega por correo.',
		conf_aviso_correo:
			'Ahora mismo no hemos podido enviar el correo; lo volveremos a intentar. Guarde el enlace y el código de esta pantalla.',
		conf_titulo_panel: 'Panel del equipo (privado)',
		conf_texto_panel: 'Para ver quién se ha apuntado. No lo pase al grupo.',
		conf_abrir_panel: 'Abrir el panel',

		// Explicación de «crear equipo» (S1, FR-015). Las cifras no están aquí: salen de los datos del evento.
		expl_titulo: 'Cómo funciona',
		expl_tabla_categorias: 'Categorías y límites',
		expl_nacidos: 'Nacidos: {nacidos}',
		expl_equipos_maximo: '{max} equipos',
		expl_jugadores_rango: 'De {min} a {max} jugadores',
		expl_punto1: 'Quien crea el equipo es el capitán. La categoría la decide su año de nacimiento.',
		expl_punto2:
			'Si el capitán es infantil/cadete, hace falta el correo de su tutor legal y un teléfono de contacto. El tutor lo inscribirá después, como al resto del equipo.',
		expl_punto3: 'Recibirá un enlace y un código de 6 cifras para que se apunten los compañeros.',
		expl_punto4: 'Cada jugador (o su tutor, si es infantil/cadete) rellena su propio formulario.',
		expl_punto5: '{precio}. La plaza solo es válida cuando Montca confirma el pago.',
		expl_punto6: 'Las inscripciones cierran el {fecha}.',

		estado_equipo_creado: 'creado',
		estado_equipo_inscrito: 'inscrito',
		estado_equipo_completo: 'completo',
		estado_jugador_pagado: 'pagado',
		estado_jugador_pendiente_pago: 'pendiente de pago',
		estado_jugador_pendiente_verificacion: 'pendiente de verificación',

		unirse_etiqueta_cabecera: 'Inscripción al equipo',
		unirse_enlace_titulo: 'Este enlace no funciona',
		unirse_enlace_frase:
			'Puede que esté incompleto o que el equipo ya no exista. Si tiene el código del equipo, escríbalo aquí.',
		unirse_cerradas_titulo: 'Las inscripciones están cerradas',
		unirse_cerradas_frase: 'Ya no se pueden añadir jugadores a los equipos.',
		unirse_completo_titulo: '{equipo} ya está completo',
		unirse_completo_frase: 'Tiene el máximo de {max} jugadores.',
		unirse_volver_inscripcion: 'Volver a la inscripción',
		unirse_servicio_caido_frase:
			'Ahora no se puede abrir el formulario del equipo. Vuelva a probarlo dentro de unos minutos.',
		codigo_error_formato: 'El código tiene 6 cifras',

		error_sin_categoria_jugador: 'Para esta edad no hay categoría en el torneo.',
		adulto_categoria_linea: 'Juvenil/sénior · nacidos en {hasta} o antes',
		adulto_boton: 'Enviar la inscripción',
		adulto_completo_titulo: 'El equipo se ha completado mientras rellenaba el formulario',
		adulto_completo_frase: '{equipo} ha alcanzado el máximo de {max} jugadores.',
		adulto_exito_titulo: 'Inscripción hecha',
		adulto_exito_frase: 'Ya forma parte de {equipo}.',
		adulto_exito_etiqueta: 'inscrito, pendiente de pago',
		adulto_exito_pago: 'Le hemos enviado un correo con las instrucciones para pagar los {importe}. La plaza es válida cuando Montca confirma el pago.',
		adulto_exito_sin_correo: 'Ahora mismo no hemos podido enviar el correo con las instrucciones de pago; lo volveremos a intentar. La plaza es válida cuando Montca confirma el pago.',

		// --- S5 · formulari del tutor, trams 1 a 3 (T112, diseno.md S5) ---
		tutor_categoria_linea: 'Infantil/cadete · nacidos de {desde} a {hasta}',
		tutor_aviso_titulo: 'Para el padre, la madre o el tutor legal',
		tutor_aviso_texto: 'Debe rellenarlo el padre, la madre o el tutor legal del menor, no el menor. Cuando lo envíe, recibirá un código en el correo: el menor no queda inscrito hasta que lo verifique.',
		tutor_indice_titulo: 'En este formulario',
		tutor_tramo_tutor: 'Datos del tutor',
		tutor_tramo_menor: 'Datos del menor',
		tutor_tramo_emergencia: 'Contactos de emergencia',
		tutor_tramo_salud: 'Salud (opcional)',
		tutor_tramo_autorizaciones: 'Autorizaciones',
		tutor_dni: 'DNI o NIE',
		tutor_dni_ayuda: '8 números y una letra, o el NIE (X, Y o Z)',
		tutor_correo_ayuda: 'Aquí recibirá el código de verificación',
		tutor_telefono_ayuda: 'También es el contacto de emergencia principal',
		tutor_relacion: 'Relación con el menor',
		tutor_relacion_padre: 'Padre',
		tutor_relacion_madre: 'Madre',
		tutor_relacion_tutor_legal: 'Tutor legal',
		tutor_menor_fecha_ayuda: 'Nacidos de {desde} a {hasta}',
		tutor_emergencia_texto: 'El teléfono del tutor es el contacto principal.',
		tutor_contacto2_anadir: 'Añadir un segundo contacto',
		tutor_contacto2_quitar: 'Quitar el segundo contacto',

		// --- S5 · segon contacte a mitges i etiquetes del resum d'errors, aprovats el 03/12/2026 ---
		campo_contacto2_falta_nombre: 'Escriba también el nombre del segundo contacto, o quítelo.',
		campo_contacto2_falta_telefono: 'Escriba también el teléfono del segundo contacto, o quítelo.',
		campo_contacto2_falta_relacion: 'Escriba también la relación del segundo contacto con el menor, o quítelo.',
		tutor_resumen_nombre_tutor: 'Nombre y apellidos del tutor',
		tutor_resumen_nombre_menor: 'Nombre y apellidos del menor',
		tutor_resumen_nombre_contacto2: 'Nombre y apellidos del segundo contacto',
		tutor_resumen_fecha_tutor: 'Fecha de nacimiento del tutor',
		tutor_resumen_fecha_menor: 'Fecha de nacimiento del menor',
		tutor_resumen_telefono_tutor: 'Teléfono del tutor',
		tutor_resumen_telefono_contacto2: 'Teléfono del segundo contacto',
		tutor_resumen_relacion_tutor: 'Relación del tutor con el menor',
		tutor_resumen_relacion_contacto2: 'Relación del segundo contacto con el menor',

		// --- S5 · formulari del tutor, trams 4 i 5 (T119, diseno.md S5). Títols d'A2, A4 i A5 i el singular, aprovats el 02/12/2026 ---
		tutor_salud_texto: 'Solo si hace falta para la seguridad del menor. Si no rellena ninguno, no guardamos ningún dato de salud.',
		tutor_salud_anadir: 'Añadir información de salud',
		tutor_salud_alergias: 'Alergias',
		tutor_salud_lesiones: 'Lesiones actuales',
		tutor_salud_enfermedad: 'Enfermedad o circunstancia relevante para la práctica deportiva',
		tutor_salud_medicacion: 'Medicación de emergencia',
		tutor_salud_observaciones: 'Otras observaciones',
		tutor_salud_resumen: 'Información de salud ({n} campos rellenados)',
		tutor_salud_resumen_uno: 'Información de salud (1 campo rellenado)',
		tutor_salud_borrar: 'Borrar la información de salud',
		tutor_salud_aviso_a4: 'Como ha rellenado datos de salud, en las autorizaciones aparece la casilla A4, que es obligatoria.',
		tutor_autorizaciones_texto: 'Léalas y marque cada una por separado.',
		casilla_titulo_representacion: 'Declaración de representación legal',
		casilla_titulo_participacion: 'Autorización de participación',
		casilla_titulo_salud: 'Consentimiento específico de datos de salud',
		casilla_titulo_emergencias: 'Emergencias médicas',
		tutor_boton: 'Enviar y recibir el código',

		// --- S6 · verificación del código (T131, diseno.md S6) ---
		verif_cargando: 'Cargando el equipo…',
		verif_titulo: 'Verifique su correo',
		verif_enviado_a: 'Hemos enviado un código de 6 cifras a {correo}.',
		verif_codigo: 'Código de verificación',
		verif_boton: 'Verificar',
		verif_verificando: 'Verificando…',
		verif_valido_hasta: 'El código es válido hasta las {hora}.',
		verif_no_llega_titulo: '¿No le ha llegado?',
		verif_no_llega_texto: 'Revise la carpeta de correo no deseado.',
		verif_reenviar: 'Enviar un código nuevo',
		verif_reenviar_espera: 'Podrá pedir otro dentro de 1 minuto',
		verif_reenviado: 'Le hemos enviado un código nuevo. El anterior ya no vale.',
		verif_correo_equivocado_titulo: '¿Se ha equivocado de correo?',
		verif_correo_equivocado_texto: 'Vuelva a rellenar el formulario con el correo correcto. La nueva inscripción sustituirá a esta y este código dejará de valer.',
		verif_volver_formulario: 'Vuelva a rellenar el formulario',
		verif_aviso_titulo: 'Puede volver más tarde',
		verif_aviso_texto: 'Puede cerrar esta página y volver con el enlace del correo.',
		verif_aviso_plazo: 'Si no verifica antes del {fecha}, borraremos la inscripción y los datos.',
		verif_correo_no_enviado: 'No hemos podido enviar el correo con el código. Espere un minuto y pulse "Enviar un código nuevo".',
		verif_fecha_plazo: '{dia} {fecha} a las {hora}',
		verif_caducada_titulo: 'La inscripción ha caducado',
		verif_caducada_frase: 'Han pasado más de {horas} horas sin verificar y hemos borrado los datos. Para inscribir al menor, hay que rellenar el formulario de nuevo con el enlace o el código del equipo.',
		verif_completo_titulo: 'El equipo se ha completado',
		verif_completo_frase: '{equipo} ha llegado al máximo de {max} jugadores antes de la verificación. Hemos borrado los datos del menor.',
		verif_bloqueada_titulo: 'Se han hecho demasiados intentos',
		verif_enlace_titulo: 'Este enlace ya no funciona',
		verif_enlace_frase: 'Puede que la inscripción haya caducado o que se haya vuelto a rellenar el formulario del menor. Si ha recibido un código más nuevo, use el enlace de ese correo.',
		verif_exito_titulo: 'Inscripción completada',
		verif_exito_frase: 'El menor ya está inscrito en {equipo}.',

		// --- S8 · panel de webmaster (T149, diseno.md S8) ---
		// Entrar y segundo paso.
		panel_entrar: 'Entrar',
		panel_entrando: 'Entrando…',
		panel_error_entrar: 'No se ha podido entrar. Hay que volver a intentarlo.',
		panel_error_salir: 'No se ha podido salir. Hay que volver a intentarlo.',
		panel_error_cargar_datos: 'No se han podido cargar los datos. Hay que volver a intentarlo.',
		panel_sin_javascript: 'Hay que activar JavaScript para usar el panel.',
		panel_mfa_alta_titulo: 'Hay que activar la verificación en dos pasos',
		panel_error_credenciales: 'El correo o la contraseña no son correctos',
		panel_error_codigo_mfa: 'El código no es correcto',
		panel_error_limite_intentos: 'Demasiados intentos seguidos. Hay que esperar {espera}.',
		panel_error_sin_sesion: 'La sesión ha caducado. Hay que volver a entrar.',
		panel_error_no_autorizado: 'Este usuario no tiene acceso al panel.',
		// Barra y correos fallidos.
		panel_titulo: 'Inscripciones · {torneo}',
		panel_salir: 'Salir',
		panel_correos_fallidos: '{n} correos no se han podido enviar',
		panel_correos_fallidos_uno: '1 correo no se ha podido enviar',
		panel_revisar: 'Revisar',
		panel_reenviar: 'Reenviar',
		panel_correo_no_reenviable: 'El tutor tiene que pedir un código nuevo desde la página de verificación.',
		// Búsqueda y filtros.
		panel_buscar: 'Buscar jugador o equipo',
		panel_mostrar: 'Mostrar',
		panel_filtro_todos: 'Todos',
		panel_filtro_creado: 'Creados',
		panel_filtro_inscrito: 'Inscritos',
		panel_filtro_completo: 'Completos',
		panel_filtro_pendiente_pago: 'Pendientes de pago',
		// Categorías, equipos y jugadores.
		panel_categoria_equipos: '{categoria} · {n} de {max} equipos',
		panel_equipo_jugadores: '{n} jugadores ({minimo}–{maximo})',
		panel_equipo_jugadores_uno: '1 jugador ({minimo}–{maximo})',
		panel_equipo_pagados: '{n} pagados',
		panel_equipo_pagados_uno: '1 pagado',
		panel_equipo_destacado: 'No llega al mínimo y las inscripciones están cerradas',
		panel_casilla_pagado: 'Pagado',
		panel_ver_datos: 'Ver datos',
		panel_no_verificado: 'No se puede marcar hasta que el tutor verifique.',
		panel_contacto_tutor: 'Tutor: {telefono} · {correo}',
		panel_contacto: '{telefono} · {correo}',
		panel_cambiar_nombre: 'Cambiar el nombre',
		panel_borrar_equipo: 'Borrar el equipo',
		// Confirmaciones en línea y guardado.
		panel_confirmar: 'Confirmar',
		panel_cancelar: 'Cancelar',
		panel_desar: 'Guardar',
		panel_desando: 'Guardando…',
		panel_error_desar: 'No se ha podido guardar. Hay que volver a intentarlo.',
		panel_sacar: 'Sacar del equipo',
		panel_sacar_boton: 'Sacar',
		panel_sacar_confirmar: '¿Sacar a {nombre} de {equipo}? Se borrarán sus datos y no se puede deshacer.',
		// Detalle del jugador.
		panel_tancar: 'Cerrar',
		panel_salud_titulo: 'Datos de salud · confidenciales',
		// Sin permiso de imagen.
		panel_sin_imagen_titulo: 'Sin permiso de imagen',
		panel_sin_imagen_recuento: '{n} jugadores',
		panel_sin_imagen_recuento_uno: '1 jugador',
		panel_sin_imagen_ver: 'Ver la lista',
		panel_sin_imagen_para: 'Para pasarla a quien lleva las redes sociales.',
		panel_sin_imagen_vacia: 'Todos los jugadores inscritos han dado permiso de imagen.',
		panel_columna_nombre: 'Nombre',
		panel_columna_equipo: 'Equipo',
		// Estados de la tabla de S8.
		panel_cargando: 'Cargando las inscripciones…',
		panel_categoria_vacia: 'Todavía no hay ningún equipo en esta categoría.',
		panel_busqueda_vacia: 'Ningún equipo ni jugador coincide con «{busqueda}».',
		panel_borrar_busqueda: 'Borrar la búsqueda',
		panel_filtro_vacio: 'Ningún equipo en este estado.',
		panel_pago_guardado: 'Pago guardado',
		panel_nombre_cambiado: 'Nombre cambiado',
		// T149, parte 2.
		panel_contrasena: 'Contraseña',
		panel_mfa_clave_manual: 'Clave para escribirla a mano',
		panel_mfa_qr_alt: 'Código QR para añadir la cuenta a la aplicación de autenticación',
		panel_error_cargar: 'No se ha podido cargar el panel',
		panel_capitan: 'capitán/a',
		panel_pago_confirmar: '¿Marcar el pago de {nombre}? Se enviará un correo de confirmación.',
		panel_borrar_equipo_confirmar: '¿Borrar {equipo}? Se borrarán sus jugadores y sus datos, y la plaza quedará libre. No se puede deshacer.',
		panel_jugador_sacado: 'Se ha sacado a {nombre} de {equipo}.',
		panel_equipo_borrado: 'Se ha borrado {equipo}.',
		panel_correo_reenviado: 'Correo reenviado.',
		panel_correo_tipo_c1: 'Equipo creado',
		panel_correo_tipo_c2: 'Código de verificación',
		panel_correo_tipo_c3: 'Recordatorio de verificación',
		panel_correo_tipo_c4: 'Pago (jugador)',
		panel_correo_tipo_c5: 'Pago (tutor)',
		panel_correo_tipo_c6: 'Confirmación (menor)',
		panel_correo_tipo_c7: 'Confirmación (jugador)',
		panel_correo_tipo_c8: 'Enlace del panel',
		panel_correo_fallo: 'Falló el {fecha}',
		panel_datos_jugador: 'Datos del jugador',
		panel_inscripciones_abiertas: 'Inscripciones abiertas hasta el {fecha} a las {hora}',
		panel_inscripciones_cerradas: 'Inscripciones cerradas',
		panel_inscripciones_cerradas_a_mano: 'Inscripciones cerradas a mano',
		panel_cerrar_inscripciones: 'Cerrar las inscripciones',
		panel_abrir_inscripciones: 'Abrir las inscripciones',
		panel_cerrar_confirmar: 'Nadie podrá crear equipos ni inscribirse. Los pagos se pueden seguir marcando.',
		panel_error_iban_no_configurado:
			'No se pueden abrir las inscripciones: falta la cuenta bancaria (IBAN) para los correos de pago. Hay que configurarla en Netlify.',
		panel_error_cierre_en_el_pasado: 'La fecha de cierre tiene que ser posterior a ahora',
		panel_nueva_fecha_cierre: 'Nueva fecha de cierre',
		panel_hora_cierre: 'Hora (de Madrid, por ejemplo 23:59)',
		panel_aviso_inscripciones_abiertas: 'Inscripciones abiertas',

		// --- S7 · Panel del capitán (T189, diseno.md S7). Frases neutras. «Equip creat» es `conf_titulo` y «Carregant l'equip…», `comun_cargando_equipo` ---
		gestion_titulo: 'Panel del equipo',
		gestion_faltan: 'Faltan {n} jugadores para llegar al mínimo de {min}.',
		gestion_faltan_uno: 'Falta 1 jugador para llegar al mínimo de {min}.',
		gestion_quedan: 'Quedan {n} plazas de {max}',
		gestion_quedan_uno: 'Queda 1 plaza de {max}',
		gestion_completo: 'Equipo completo',
		gestion_marcador: '{n} de {max} · mínimo {min}',
		gestion_jugadores: 'Jugadores',
		gestion_resumen_pagados: '{n} pagados',
		gestion_resumen_pagados_uno: '1 pagado',
		gestion_resumen_pendientes_pago: '{n} pendientes de pago',
		gestion_resumen_pendientes_pago_uno: '1 pendiente de pago',
		gestion_resumen_pendientes_verificacion: '{n} pendientes de verificación',
		gestion_resumen_pendientes_verificacion_uno: '1 pendiente de verificación',
		gestion_nota_pendiente: '«Pendiente de verificación» no cuenta hasta que el tutor verifica el correo.',
		gestion_apuntarse: 'Para apuntarse',
		gestion_privado_titulo: 'Enlace privado',
		gestion_privado_texto: 'Este panel es solo para quien ha creado el equipo. Al grupo, hay que pasar el enlace de invitación o el código.',
		gestion_cambios: 'Para cambiar el nombre o dar de baja a un jugador, hay que escribir a Montca.',
		gestion_whatsapp: 'WhatsApp',
		gestion_sin_jugadores: 'Todavía no se ha apuntado nadie. El capitán también tiene que inscribirse: lo hace su tutor con el enlace de invitación.',
		gestion_cerradas: 'Ya no se puede apuntar nadie',
		// --- «He perdut l'enllaç del panell» (diseno.md P): es un formulario, de vosté ---
		recuperar_titulo: 'He perdido el enlace del panel',
		recuperar_boton: 'Enviar el enlace',
		recuperar_respuesta: 'Si el código y el correo coinciden, recibirá el enlace en unos minutos.',

		// Aviso de la página provisional: se quita con ella (T191).
		gestion_proximamente:
			'El panel del equipo estará disponible próximamente. Este enlace seguirá siendo válido: no hace falta pedir otro. Mientras tanto, los compañeros pueden apuntarse con el enlace de invitación o el código del equipo del correo.',
	},
} as const;

export type ClaveTextoInscripcion = keyof (typeof textosInscripciones)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: Idioma, clave: ClaveTextoInscripcion): string {
	return textosInscripciones[lang][clave];
}
