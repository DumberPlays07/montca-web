/**
 * Props de `FormularioTutor` (S5, T113 y T120), armadas desde el diccionario (`textos-inscripciones.ts`) y el JSON
 * legal, como `textos-adulto.ts`. Los años salen de los datos del evento (constitución III). Nombre, fecha, correo y
 * teléfono usan las mismas etiquetas que S1 y S4.
 */
import { renderizarCasilla, renderizarTexto, type TextosLegales } from '../../lib/inscripciones/textos-legales.ts';
import type { Idioma } from '../textos-navegacion';
import { rellenar, t } from './textos-inscripciones.ts';
import type { CasillaTutorProp, TextoLegalProp, TextosFormularioTutor } from './tipos-inscripciones.ts';

export function textosFormularioTutor(lang: Idioma, anios: { desde: number; hasta: number }): TextosFormularioTutor {
	return {
		categoriaLinea: rellenar(t(lang, 'tutor_categoria_linea'), anios),
		avisoTitulo: t(lang, 'tutor_aviso_titulo'),
		avisoTexto: t(lang, 'tutor_aviso_texto'),
		indiceTitulo: t(lang, 'tutor_indice_titulo'),
		tramoTutor: t(lang, 'tutor_tramo_tutor'),
		tramoMenor: t(lang, 'tutor_tramo_menor'),
		tramoEmergencia: t(lang, 'tutor_tramo_emergencia'),
		tramoSalud: t(lang, 'tutor_tramo_salud'),
		tramoAutorizaciones: t(lang, 'tutor_tramo_autorizaciones'),
		nombre: t(lang, 'crear_nombre_capitan'),
		dni: t(lang, 'tutor_dni'),
		dniAyuda: t(lang, 'tutor_dni_ayuda'),
		etiquetaFecha: t(lang, 'crear_etiqueta_fecha'),
		etiquetasFecha: { dia: t(lang, 'crear_fecha_dia'), mes: t(lang, 'crear_fecha_mes'), anyo: t(lang, 'crear_fecha_anyo') },
		correo: t(lang, 'crear_correo_capitan'),
		correoAyuda: t(lang, 'tutor_correo_ayuda'),
		telefono: t(lang, 'crear_telefono_capitan'),
		telefonoAyuda: t(lang, 'tutor_telefono_ayuda'),
		relacion: t(lang, 'tutor_relacion'),
		relaciones: [
			{ valor: 'padre', etiqueta: t(lang, 'tutor_relacion_padre') },
			{ valor: 'madre', etiqueta: t(lang, 'tutor_relacion_madre') },
			{ valor: 'tutor_legal', etiqueta: t(lang, 'tutor_relacion_tutor_legal') },
		],
		menorFechaAyuda: rellenar(t(lang, 'tutor_menor_fecha_ayuda'), anios),
		emergenciaTexto: t(lang, 'tutor_emergencia_texto'),
		contacto2Anadir: t(lang, 'tutor_contacto2_anadir'),
		contacto2Quitar: t(lang, 'tutor_contacto2_quitar'),
		saludTexto: t(lang, 'tutor_salud_texto'),
		saludAnadir: t(lang, 'tutor_salud_anadir'),
		saludAlergias: t(lang, 'tutor_salud_alergias'),
		saludLesiones: t(lang, 'tutor_salud_lesiones'),
		saludEnfermedad: t(lang, 'tutor_salud_enfermedad'),
		saludMedicacion: t(lang, 'tutor_salud_medicacion'),
		saludObservaciones: t(lang, 'tutor_salud_observaciones'),
		// Con `{n}`: el contador lo rellena el script.
		saludResumen: t(lang, 'tutor_salud_resumen'),
		saludResumenUno: t(lang, 'tutor_salud_resumen_uno'),
		saludBorrar: t(lang, 'tutor_salud_borrar'),
		saludAvisoA4: t(lang, 'tutor_salud_aviso_a4'),
		autorizacionesTexto: t(lang, 'tutor_autorizaciones_texto'),
		casillasLeyenda: t(lang, 'casillas_leyenda'),
		casillaObligatoria: t(lang, 'casilla_obligatoria_lectores'),
		enviar: t(lang, 'tutor_boton'),
		enviando: t(lang, 'comun_enviando'),
		nuevaPestana: t(lang, 'crear_nueva_pestana'),
	};
}

/** Orden del Anexo A (A1 a A7) con su título corto. */
const CASILLAS_DEL_TUTOR = [
	['A1', 'casilla_titulo_representacion'],
	['A2', 'casilla_titulo_participacion'],
	['A3', 'casilla_titulo_proteccion_datos'],
	['A4', 'casilla_titulo_salud'],
	['A5', 'casilla_titulo_emergencias'],
	['A6', 'casilla_titulo_imagen'],
	['A7', 'casilla_titulo_info_actividades'],
] as const;

/** Las siete casillas de menores y la capa `capa-inscripcion-infantil-cadet`. Falla el build si falta algo (FR-098). */
export function textosLegalesTutor(
	textos: TextosLegales,
	torneo: string,
	lang: Idioma,
): { casillas: CasillaTutorProp[]; capa: TextoLegalProp } {
	const datosEvento = textos.datosEvento[torneo];
	const capa = textos.capas['capa-inscripcion-infantil-cadet'];
	if (datosEvento === undefined || capa === undefined) {
		throw new Error('El JSON legal no tiene lo que pide el formulario del tutor. Ejecute «npm run generar:legal».');
	}
	const casillas = CASILLAS_DEL_TUTOR.map(([codigo, titulo]) => {
		const casilla = Object.values(textos.casillas).find((otra) => otra.codigo === codigo && otra.formulario === 'tutor');
		if (casilla === undefined) {
			throw new Error(`El JSON legal no tiene la casilla «${codigo}». Ejecute «npm run generar:legal».`);
		}
		return {
			codigo,
			titulo: t(lang, titulo),
			texto: renderizarCasilla(casilla, datosEvento, lang).textoMostrado,
			obligatoria: casilla.obligatoria !== false,
			borrador: casilla[lang].borrador,
		};
	});
	return {
		casillas,
		capa: { texto: renderizarTexto(capa[lang].plantilla, datosEvento, lang), borrador: capa[lang].borrador },
	};
}
