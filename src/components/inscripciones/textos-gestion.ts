/**
 * Props del panel del capitán (S7) y de «He perdut l'enllaç del panell», armadas desde el diccionario
 * (`textos-inscripciones.ts`, T189). Los componentes no escriben ningún texto; lo que depende de los datos del
 * equipo (cifras y estado) lo escribe el script con el mismo diccionario. Función pura, sin Astro.
 */
import type { Idioma } from '../textos-navegacion';
import { textosConfirmacionEquipo } from './textos-crear-equipo.ts';
import { t } from './textos-inscripciones.ts';
import { t as tProvisional } from './textos-provisionales.ts';
import type { TextosPanelCapitan, TextosRecuperarEnlace } from './tipos-inscripciones.ts';

export function textosRecuperarEnlace(lang: Idioma): TextosRecuperarEnlace {
	return {
		etiquetaCodigo: tProvisional(lang, 'etiquetaCodigo'),
		etiquetaCorreo: t(lang, 'crear_correo_capitan'),
		ayudaCorreo: t(lang, 'recuperar_ayuda_correo'),
		boton: t(lang, 'recuperar_boton'),
		enviando: t(lang, 'comun_enviando'),
		respuesta: t(lang, 'recuperar_respuesta'),
	};
}

export function textosPanelCapitan(lang: Idioma): TextosPanelCapitan {
	return {
		titulo: t(lang, 'gestion_titulo'),
		cargando: t(lang, 'comun_cargando_equipo'),
		jugadores: t(lang, 'gestion_jugadores'),
		sinJugadores: t(lang, 'gestion_sin_jugadores'),
		notaPendiente: t(lang, 'gestion_nota_pendiente'),
		estados: {
			pagado: t(lang, 'estado_jugador_pagado'),
			inscrito_pendiente_pago: t(lang, 'estado_jugador_pendiente_pago'),
			pendiente_verificacion: t(lang, 'estado_jugador_pendiente_verificacion'),
		},
		apuntarse: t(lang, 'gestion_apuntarse'),
		// El mismo bloque que en la confirmación de crear equipo (S2): el importe no sale en esas frases.
		compartir: textosConfirmacionEquipo(lang, '').compartir,
		cerradas: t(lang, 'gestion_cerradas'),
		privadoTitulo: t(lang, 'gestion_privado_titulo'),
		privadoTexto: t(lang, 'gestion_privado_texto'),
		cambios: t(lang, 'gestion_cambios'),
		whatsapp: t(lang, 'gestion_whatsapp'),
		enlaceNoValido: t(lang, 'unirse_enlace_titulo'),
		recuperarTitulo: t(lang, 'recuperar_titulo'),
		recuperar: textosRecuperarEnlace(lang),
		servicioCaido: t(lang, 'panel_error_cargar'),
		reintentar: t(lang, 'comun_volver_a_probar'),
	};
}
