/**
 * Textos de la página de unirse a un equipo (`PaginaUnirse`, T082/T084, US5): arma `TextosPaginaUnirse` desde el
 * diccionario (`textos-inscripciones.ts`) y desde las frases que nadie ha redactado todavía
 * (`textos-pendientes-unirse.ts`, con la marca `[PENDIENTE]`). Cuando esas dos se aprueben y pasen al
 * diccionario, solo cambian las dos líneas marcadas aquí.
 *
 * `completoTitulo` y `completoFrase` conservan sus huecos `{equipo}` y `{max}`: los rellena el script con la
 * respuesta de la API, para que el nombre del equipo no esté nunca en el HTML publicado (FR-088).
 */
import type { Idioma } from '../textos-navegacion';
import { textosUnirsePendientes } from './textos-pendientes-unirse.ts';
import { t } from './textos-inscripciones.ts';
import type { TextosPaginaUnirse } from './tipos-inscripciones.ts';

export function textosPaginaUnirse(lang: Idioma): TextosPaginaUnirse {
	return {
		etiquetaCabecera: t(lang, 'unirse_etiqueta_cabecera'),
		cargando: t(lang, 'comun_cargando_equipo'),
		enlaceNoValidoTitulo: t(lang, 'unirse_enlace_titulo'),
		enlaceNoValidoFrase: t(lang, 'unirse_enlace_frase'),
		cerradasTitulo: t(lang, 'unirse_cerradas_titulo'),
		cerradasFrase: textosUnirsePendientes[lang].unirse_cerradas_frase,
		volverTorneo: t(lang, 'crear_volver_torneo'),
		completoTitulo: t(lang, 'unirse_completo_titulo'),
		completoFrase: t(lang, 'unirse_completo_frase'),
		volverInscripcion: t(lang, 'unirse_volver_inscripcion'),
		servicioCaidoTitulo: t(lang, 'comun_servicio_caido_titulo'),
		servicioCaidoFrase: textosUnirsePendientes[lang].unirse_servicio_caido_frase,
		reintentar: t(lang, 'comun_volver_a_probar'),
	};
}
