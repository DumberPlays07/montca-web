/**
 * Props de `FormularioAdulto` (S4, T103), armadas desde el diccionario (`textos-inscripciones.ts`) y el JSON legal.
 * Como `textos-crear-equipo.ts`: funciones puras que juntan las dos zonas.
 *
 * Los campos, los títulos de tramo y las casillas de S4 son los de S1 (`crear_*`). `completoFrase` y `exitoFrase`
 * conservan sus huecos `{equipo}` y `{max}`: los rellena el script con la respuesta de la API, para que el nombre del
 * equipo no esté nunca en el HTML publicado (FR-088). El año y el importe salen de los datos del evento.
 */
import { renderizarTexto, type TextosLegales } from '../../lib/inscripciones/textos-legales.ts';
import type { Idioma } from '../textos-navegacion';
import { textosLegalesCrearEquipo } from './textos-crear-equipo.ts';
import { rellenar, t } from './textos-inscripciones.ts';
import type { CasillasJuvenilSenior, TextoLegalProp, TextosFormularioAdulto } from './tipos-inscripciones.ts';

/** `importe` es el precio ya escrito («10 €»); `hasta`, el último año de nacimiento de juvenil/sénior. */
export function textosFormularioAdulto(lang: Idioma, datos: { importe: string; hasta: number }): TextosFormularioAdulto {
	return {
		categoriaLinea: rellenar(t(lang, 'adulto_categoria_linea'), { hasta: datos.hasta }),
		tituloDatos: t(lang, 'crear_titulo_datos_capitan'),
		nombre: t(lang, 'crear_nombre_capitan'),
		etiquetaFecha: t(lang, 'crear_etiqueta_fecha'),
		etiquetasFecha: {
			dia: t(lang, 'crear_fecha_dia'),
			mes: t(lang, 'crear_fecha_mes'),
			anyo: t(lang, 'crear_fecha_anyo'),
		},
		correo: t(lang, 'crear_correo_capitan'),
		telefono: t(lang, 'crear_telefono_capitan'),
		tituloEmergencia: t(lang, 'crear_titulo_emergencia'),
		nombreEmergencia: t(lang, 'crear_nombre_emergencia'),
		telefonoEmergencia: t(lang, 'crear_telefono_emergencia'),
		tituloCondiciones: t(lang, 'crear_titulo_condiciones'),
		casillasLeyenda: t(lang, 'casillas_leyenda'),
		casillaObligatoria: t(lang, 'casilla_obligatoria_lectores'),
		enviar: t(lang, 'adulto_boton'),
		enviando: t(lang, 'comun_enviando'),
		nuevaPestana: t(lang, 'crear_nueva_pestana'),
		completoTitulo: t(lang, 'adulto_completo_titulo'),
		completoFrase: t(lang, 'adulto_completo_frase'),
		volverInscripcion: t(lang, 'unirse_volver_inscripcion'),
		exitoTitulo: t(lang, 'adulto_exito_titulo'),
		exitoFrase: t(lang, 'adulto_exito_frase'),
		exitoEtiqueta: t(lang, 'adulto_exito_etiqueta'),
		exitoPago: rellenar(t(lang, 'adulto_exito_pago'), { importe: datos.importe }),
		exitoSinCorreo: t(lang, 'adulto_exito_sin_correo'),
	};
}

/** Las cinco casillas de adulto (las mismas que las del capitán) y la capa `capa-inscripcion-juvenil-senior`. */
export function textosLegalesAdulto(
	textos: TextosLegales,
	torneo: string,
	lang: Idioma,
): { casillas: CasillasJuvenilSenior; capa: TextoLegalProp } {
	const { casillas } = textosLegalesCrearEquipo(textos, torneo, lang);
	const capa = textos.capas['capa-inscripcion-juvenil-senior'];
	if (capa === undefined) {
		throw new Error('El JSON legal no tiene el recuadro «capa-inscripcion-juvenil-senior». Ejecute «npm run generar:legal».');
	}
	return {
		casillas,
		capa: {
			texto: renderizarTexto(capa[lang].plantilla, textos.datosEvento[torneo]!, lang),
			borrador: capa[lang].borrador,
		},
	};
}
