/**
 * Los textos del panel de webmaster (S8, diseno.md; T149, US14). Frases neutras, ni tuteo ni usted (FR-094). El
 * valenciano es el literal de diseno.md S8 (o su singular, en las claves `_uno`) y el castellano su equivalente.
 * `diccionarios.test.ts` comprueba la paridad, los huecos y que no haya tuteo.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

type Fila = [ClaveTextoInscripcion, string, string];

const PROPIAS: Fila[] = [
	// Entrar y segundo paso.
	['panel_entrar', 'Entrar', 'Entrar'],
	['panel_mfa_alta_titulo', 'Cal activar la verificació en dos passos', 'Hay que activar la verificación en dos pasos'],
	['panel_error_credenciales', 'El correu o la contrasenya no són correctes', 'El correo o la contraseña no son correctos'],
	['panel_error_codigo_mfa', 'El codi no és correcte', 'El código no es correcto'],
	['panel_error_limite_intentos', 'Massa intents seguits. Cal esperar {espera}.', 'Demasiados intentos seguidos. Hay que esperar {espera}.'],
	['panel_error_sin_sesion', 'La sessió ha caducat. Cal tornar a entrar.', 'La sesión ha caducado. Hay que volver a entrar.'],
	['panel_error_no_autorizado', 'Aquest usuari no té accés al panell.', 'Este usuario no tiene acceso al panel.'],
	// Barra y correos fallidos.
	['panel_titulo', 'Inscripcions · {torneo}', 'Inscripciones · {torneo}'],
	['panel_salir', 'Eixir', 'Salir'],
	['panel_correos_fallidos', "{n} correus no s'han pogut enviar", '{n} correos no se han podido enviar'],
	['panel_correos_fallidos_uno', "1 correu no s'ha pogut enviar", '1 correo no se ha podido enviar'],
	['panel_revisar', 'Revisar', 'Revisar'],
	['panel_reenviar', 'Reenviar', 'Reenviar'],
	['panel_correo_no_reenviable', 'El tutor ha de demanar un codi nou des de la pàgina de verificació.', 'El tutor tiene que pedir un código nuevo desde la página de verificación.'],
	// Búsqueda y filtros.
	['panel_buscar', 'Cerca jugador o equip', 'Buscar jugador o equipo'],
	['panel_mostrar', 'Mostrar', 'Mostrar'],
	['panel_filtro_todos', 'Tots', 'Todos'],
	['panel_filtro_creado', 'Creats', 'Creados'],
	['panel_filtro_inscrito', 'Inscrits', 'Inscritos'],
	['panel_filtro_completo', 'Complets', 'Completos'],
	['panel_filtro_pendiente_pago', 'Pendents de pagament', 'Pendientes de pago'],
	// Categorías, equipos y jugadores.
	['panel_categoria_equipos', '{categoria} · {n} de {max} equips', '{categoria} · {n} de {max} equipos'],
	['panel_equipo_jugadores', '{n} jugadors ({minimo}–{maximo})', '{n} jugadores ({minimo}–{maximo})'],
	['panel_equipo_jugadores_uno', '1 jugador ({minimo}–{maximo})', '1 jugador ({minimo}–{maximo})'],
	['panel_equipo_pagados', '{n} pagats', '{n} pagados'],
	['panel_equipo_pagados_uno', '1 pagat', '1 pagado'],
	['panel_equipo_destacado', 'No arriba al mínim i les inscripcions estan tancades', 'No llega al mínimo y las inscripciones están cerradas'],
	['panel_casilla_pagado', 'Pagat', 'Pagado'],
	['panel_ver_datos', 'Veure dades', 'Ver datos'],
	['panel_no_verificado', 'No es pot marcar fins que el tutor verifique.', 'No se puede marcar hasta que el tutor verifique.'],
	['panel_contacto_tutor', 'Tutor: {telefono} · {correo}', 'Tutor: {telefono} · {correo}'],
	['panel_contacto', '{telefono} · {correo}', '{telefono} · {correo}'],
	['panel_cambiar_nombre', 'Canviar el nom', 'Cambiar el nombre'],
	['panel_borrar_equipo', "Esborrar l'equip", 'Borrar el equipo'],
	// Confirmaciones en línea y guardado.
	['panel_confirmar', 'Confirmar', 'Confirmar'],
	['panel_cancelar', 'Cancel·lar', 'Cancelar'],
	['panel_desar', 'Desar', 'Guardar'],
	['panel_desando', 'Desant…', 'Guardando…'],
	['panel_error_desar', "No s'ha pogut desar. Cal tornar-ho a provar.", 'No se ha podido guardar. Hay que volver a intentarlo.'],
	['panel_sacar', "Treure de l'equip", 'Sacar del equipo'],
	['panel_sacar_boton', 'Treure', 'Sacar'],
	['panel_sacar_confirmar', "Treure {nombre} de {equipo}? S'esborraran les seues dades i no es pot desfer.", '¿Sacar a {nombre} de {equipo}? Se borrarán sus datos y no se puede deshacer.'],
	// Detalle del jugador.
	['panel_tancar', 'Tancar', 'Cerrar'],
	['panel_salud_titulo', 'Dades de salut · confidencials', 'Datos de salud · confidenciales'],
	// Sin permiso de imagen.
	['panel_sin_imagen_titulo', "Sense permís d'imatge", 'Sin permiso de imagen'],
	['panel_sin_imagen_recuento', '{n} jugadors', '{n} jugadores'],
	['panel_sin_imagen_recuento_uno', '1 jugador', '1 jugador'],
	['panel_sin_imagen_ver', 'Veure la llista', 'Ver la lista'],
	['panel_sin_imagen_para', 'Per a passar-la a qui porta les xarxes socials.', 'Para pasarla a quien lleva las redes sociales.'],
	['panel_sin_imagen_vacia', "Tots els jugadors inscrits han donat permís d'imatge.", 'Todos los jugadores inscritos han dado permiso de imagen.'],
	['panel_columna_nombre', 'Nom', 'Nombre'],
	['panel_columna_equipo', 'Equip', 'Equipo'],
	// Estados de la tabla de S8.
	['panel_cargando', 'Carregant les inscripcions…', 'Cargando las inscripciones…'],
	['panel_categoria_vacia', 'Encara no hi ha cap equip en aquesta categoria.', 'Todavía no hay ningún equipo en esta categoría.'],
	['panel_busqueda_vacia', 'Cap equip ni jugador coincideix amb «{busqueda}».', 'Ningún equipo ni jugador coincide con «{busqueda}».'],
	['panel_borrar_busqueda', 'Esborrar la cerca', 'Borrar la búsqueda'],
	['panel_filtro_vacio', 'Cap equip en aquest estat.', 'Ningún equipo en este estado.'],
	['panel_pago_guardado', 'Pagament desat', 'Pago guardado'],
	['panel_nombre_cambiado', 'Nom canviat', 'Nombre cambiado'],
	// T149 parte 2: frases que S8 no escribía, redactadas y revisadas fuera de diseno.md.
	['panel_contrasena', 'Contrasenya', 'Contraseña'],
	['panel_mfa_clave_manual', 'Clau per a escriure-la a mà', 'Clave para escribirla a mano'],
	['panel_mfa_qr_alt', "Codi QR per a afegir el compte a l'aplicació d'autenticació", 'Código QR para añadir la cuenta a la aplicación de autenticación'],
	['panel_error_cargar', "No s'ha pogut carregar el panell", 'No se ha podido cargar el panel'],
	['panel_capitan', 'capità/ana', 'capitán/a'],
	['panel_pago_confirmar', "Marcar el pagament de {nombre}? S'enviarà un correu de confirmació.", '¿Marcar el pago de {nombre}? Se enviará un correo de confirmación.'],
	['panel_borrar_equipo_confirmar', "Esborrar {equipo}? S'esborraran els seus jugadors i les seues dades, i la plaça quedarà lliure. No es pot desfer.", '¿Borrar {equipo}? Se borrarán sus jugadores y sus datos, y la plaza quedará libre. No se puede deshacer.'],
	['panel_jugador_sacado', "S'ha tret {nombre} de {equipo}.", 'Se ha sacado a {nombre} de {equipo}.'],
	['panel_equipo_borrado', "S'ha esborrat {equipo}.", 'Se ha borrado {equipo}.'],
	['panel_correo_reenviado', 'Correu reenviat.', 'Correo reenviado.'],
	['panel_correo_tipo_c1', 'Equip creat', 'Equipo creado'],
	['panel_correo_tipo_c2', 'Codi de verificació', 'Código de verificación'],
	['panel_correo_tipo_c3', 'Recordatori de verificació', 'Recordatorio de verificación'],
	['panel_correo_tipo_c4', 'Pagament (jugador)', 'Pago (jugador)'],
	['panel_correo_tipo_c5', 'Pagament (tutor)', 'Pago (tutor)'],
	['panel_correo_tipo_c6', 'Confirmació (menor)', 'Confirmación (menor)'],
	['panel_correo_tipo_c7', 'Confirmació (jugador)', 'Confirmación (jugador)'],
	['panel_correo_tipo_c8', 'Enllaç del panell', 'Enlace del panel'],
	['panel_correo_fallo', 'Ha fallat el {fecha}', 'Falló el {fecha}'],
	['panel_datos_jugador', 'Dades del jugador', 'Datos del jugador'],
	// Abrir y cerrar (T165, US17).
	['panel_inscripciones_abiertas', 'Inscripcions obertes fins al {fecha} a les {hora}', 'Inscripciones abiertas hasta el {fecha} a las {hora}'],
	['panel_inscripciones_cerradas', 'Inscripcions tancades', 'Inscripciones cerradas'],
	['panel_inscripciones_cerradas_a_mano', 'Inscripcions tancades a mà', 'Inscripciones cerradas a mano'],
	['panel_cerrar_inscripciones', 'Tancar les inscripcions', 'Cerrar las inscripciones'],
	['panel_abrir_inscripciones', 'Obrir les inscripcions', 'Abrir las inscripciones'],
	['panel_cerrar_confirmar', "Ningú no podrà crear equips ni inscriure's. Els pagaments es poden continuar marcant.", 'Nadie podrá crear equipos ni inscribirse. Los pagos se pueden seguir marcando.'],
	['panel_error_iban_no_configurado', 'No es poden obrir les inscripcions: falta el compte bancari (IBAN) per als correus de pagament. Cal configurar-lo a Netlify.', 'No se pueden abrir las inscripciones: falta la cuenta bancaria (IBAN) para los correos de pago. Hay que configurarla en Netlify.'],
	['panel_error_cierre_en_el_pasado', 'La data de tancament ha de ser posterior a ara', 'La fecha de cierre tiene que ser posterior a ahora'],
	['panel_nueva_fecha_cierre', 'Nova data de tancament', 'Nueva fecha de cierre'],
	['panel_hora_cierre', 'Hora (de Madrid, per exemple 23:59)', 'Hora (de Madrid, por ejemplo 23:59)'],
	['panel_aviso_inscripciones_abiertas', 'Inscripcions obertes', 'Inscripciones abiertas'],
	['panel_abrir_confirmar', "Es podran crear equips i inscriure's fins al {fecha}.", 'Se podrán crear equipos e inscribirse hasta el {fecha}.'],
	['panel_obrir', 'Obrir', 'Abrir'],
	// Borrado por plazos (T183, US19).
	['panel_borrado_titulo_inscripciones', "Esborrar les dades d'inscripció", 'Borrar los datos de inscripción'],
	['panel_borrado_titulo_registros', "Esborrar els registres d'autorització", 'Borrar los registros de autorización'],
	['panel_borrado_seccion', 'Esborrat de dades', 'Borrado de datos'],
	['panel_borrado_disponible_desde', 'Disponible a partir del {fecha}.', 'Disponible a partir del {fecha}.'],
	['panel_borrado_boton', 'Esborrar…', 'Borrar…'],
	['panel_borrado_hecho', 'Fet el {fecha}.', 'Hecho el {fecha}.'],
	['panel_borrado_hecho_sin_fecha', 'Ja està fet.', 'Ya está hecho.'],
	['panel_borrado_se_borra_inscripciones', "S'esborraran: equips, jugadors, tutors, contactes d'emergència, dades de salut, pagaments, les caselles acceptades pels adults i la llista de qui no pot eixir en fotos.", 'Se borrarán: equipos, jugadores, tutores, contactos de emergencia, datos de salud, pagos, las casillas aceptadas por los adultos y la lista de quién no puede salir en fotos.'],
	['panel_borrado_se_conserva_inscripciones', "Es conserven: els registres d'autorització, els permisos d'imatge vigents, la llista de persones que volen rebre informació de futures activitats i el registre d'administració del torneig.", 'Se conservan: los registros de autorización, los permisos de imagen vigentes, la lista de personas que quieren recibir información de futuras actividades y el registro de administración del torneo.'],
	['panel_borrado_se_borra_registros', "S'esborraran: els registres d'autorització (amb les dades de la verificació del correu) i el registre d'administració del torneig.", 'Se borrarán: los registros de autorización (con los datos de la verificación del correo) y el registro de administración del torneo.'],
	['panel_borrado_se_conserva_registros', "Es conserven: els permisos d'imatge vigents, la llista de persones que volen rebre informació de futures activitats i l'anotació d'aquest esborrat.", 'Se conservan: los permisos de imagen vigentes, la lista de personas que quieren recibir información de futuras actividades y la anotación de este borrado.'],
	['panel_borrado_no_deshacer', 'No es pot desfer. Cal esborrar també les exportacions fetes fora de la web.', 'No se puede deshacer. Hay que borrar también las exportaciones hechas fuera de la web.'],
	['panel_borrado_escribir', 'Per a confirmar, cal escriure: {nombre}', 'Para confirmar, hay que escribir: {nombre}'],
	['panel_borrado_definitivo', 'Esborrar definitivament', 'Borrar definitivamente'],
	['panel_borrado_anuncio_inscripciones', "S'han esborrat les dades d'inscripció.", 'Se han borrado los datos de inscripción.'],
	['panel_borrado_anuncio_registros', "S'han esborrat els registres d'autorització.", 'Se han borrado los registros de autorización.'],
	['panel_error_inscripciones_sin_borrar', "Primer cal esborrar les dades d'inscripció.", 'Primero hay que borrar los datos de inscripción.'],
	['panel_error_plazo_no_cumplido', 'Encara no es pot esborrar. Disponible a partir del {fecha}.', 'Todavía no se puede borrar. Disponible a partir del {fecha}.'],
	['panel_error_confirmacion_incorrecta', "El nom no coincideix. Cal escriure'l tal com apareix.", 'El nombre no coincide. Hay que escribirlo tal como aparece.'],
];

/** Lo que S8 dice con frases que ya existen: no se duplican. */
const COMPARTIDAS: ClaveTextoInscripcion[] = [
	'verif_boton', // «Verificar»
	'verif_codigo', // «Codi de verificació»
	'crear_correo_capitan', // «Correu electrònic»
	'comun_volver_a_probar', // «Tornar a provar», error al cargar
	'error_nombre_repetido', // Canviar el nom: «con las frases de S1»
	'error_nombre_ofensivo',
	'estado_equipo_creado',
	'estado_equipo_inscrito',
	'estado_equipo_completo',
	'estado_jugador_pagado',
	'estado_jugador_pendiente_pago',
	'estado_jugador_pendiente_verificacion',
	'comun_minutos', // `{espera}` de `panel_error_limite_intentos`
	'comun_minutos_uno',
	// Detalle del jugador: los tramos de S5 y las etiquetas de los formularios.
	'tutor_tramo_tutor',
	'tutor_tramo_menor',
	'tutor_tramo_emergencia',
	'crear_nombre_capitan',
	'crear_etiqueta_fecha',
	'crear_telefono_capitan',
	'tutor_dni',
	'tutor_relacion',
	'tutor_salud_alergias',
	'tutor_salud_lesiones',
	'tutor_salud_enfermedad',
	'tutor_salud_medicacion',
	'tutor_salud_observaciones',
	// Abrir y cerrar: «Tancar» y «Cancel·lar» de la confirmación y los tres campos de la fecha nueva.
	'panel_tancar',
	'panel_cancelar',
	'crear_fecha_dia',
	'crear_fecha_mes',
	'crear_fecha_anyo',
];

describe('textos de S8 (panel de webmaster)', () => {
	for (const [clave, ca, es] of PROPIAS) {
		it(clave, () => {
			assert.equal(t('ca', clave), ca);
			assert.equal(t('es', clave), es);
		});
	}

	it('lasCompartidasExistenEnLosDosIdiomas', () => {
		for (const clave of COMPARTIDAS) {
			assert.ok(t('ca', clave) && t('es', clave), clave);
		}
	});

	it('ningunaFraseDelPanelTrataDeUsted', () => {
		// Neutras (FR-094): ni «vosté» ni las formas de usted que usan los formularios.
		const DE_USTED = /\b(vosté|usted|Revise|Torne|Espere|Escriga|Escriba|Vuelva|Pulse|Prem)\b/;
		for (const [clave] of PROPIAS) {
			assert.doesNotMatch(t('ca', clave), DE_USTED, clave);
			assert.doesNotMatch(t('es', clave), DE_USTED, clave);
		}
	});
});
