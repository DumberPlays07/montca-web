/**
 * Props de los componentes de «crear equipo» (T056 y T059), armadas desde el diccionario
 * (`textos-inscripciones.ts`, T054) y el JSON legal generado (`textos-legales.generated.json`).
 *
 * Los componentes de Pablo (`FormularioCrearEquipo`, `PortalInscripcion`, `ConfirmacionEquipo`) no escriben
 * ningún texto: reciben estos objetos, que cumplen las interfaces de `tipos-inscripciones.ts`. Este módulo
 * es lo único que junta las dos zonas, así que las dos páginas de cada idioma lo comparten.
 *
 * Funciones puras (sin Astro): las usa también el script del navegador y los tests.
 */
import {
	renderizarCasilla,
	renderizarTexto,
	type TextosLegales,
} from '../../lib/inscripciones/textos-legales.ts';
import type { Idioma } from '../textos-navegacion';
import type {
	CasillasJuvenilSenior,
	CasillaLegalProp,
	TextoLegalProp,
	TextosConfirmacionEquipo,
	TextosFormularioCrearEquipo,
	TextosPortalInscripcion,
} from './tipos-inscripciones.ts';
import { rellenar, t } from './textos-inscripciones.ts';

export function textosFormularioCrearEquipo(lang: Idioma, fechaCierre: string): TextosFormularioCrearEquipo {
	return {
		tituloFecha: t(lang, 'crear_titulo_fecha'),
		etiquetaFecha: t(lang, 'crear_etiqueta_fecha'),
		etiquetasFecha: {
			dia: t(lang, 'crear_fecha_dia'),
			mes: t(lang, 'crear_fecha_mes'),
			anyo: t(lang, 'crear_fecha_anyo'),
		},
		continuar: t(lang, 'crear_continuar'),
		resumenFecha: t(lang, 'crear_etiqueta_fecha'),
		resumenCategoria: t(lang, 'crear_resumen_categoria'),
		cambiar: t(lang, 'crear_cambiar'),
		// Llevan huecos que rellena el script con lo que sabe en cada momento (`{anyo}`, `{categoriaCorrecta}`…).
		sinCategoria: t(lang, 'error_sin_categoria'),
		avisoPista: t(lang, 'error_fuera_de_categoria'),
		comprobandoPlazas: t(lang, 'crear_comprobando_plazas'),
		tituloDatosCapitan: t(lang, 'crear_titulo_datos_capitan'),
		nombreCapitan: t(lang, 'crear_nombre_capitan'),
		correoCapitan: t(lang, 'crear_correo_capitan'),
		telefonoCapitan: t(lang, 'crear_telefono_capitan'),
		tituloContactoEmergencia: t(lang, 'crear_titulo_emergencia'),
		nombreEmergencia: t(lang, 'crear_nombre_emergencia'),
		telefonoEmergencia: t(lang, 'crear_telefono_emergencia'),
		tituloCondiciones: t(lang, 'crear_titulo_condiciones'),
		tituloAvisoMenor: t(lang, 'crear_titulo_aviso_menor'),
		avisoMenor: t(lang, 'crear_aviso_menor'),
		tituloTutor: t(lang, 'crear_titulo_tutor'),
		correoTutor: t(lang, 'crear_correo_tutor'),
		ayudaCorreoTutor: t(lang, 'crear_ayuda_correo_tutor'),
		telefonoTutor: t(lang, 'crear_telefono_tutor'),
		tituloEquipo: t(lang, 'crear_titulo_equipo'),
		nombreEquipo: t(lang, 'crear_nombre_equipo'),
		crearEquipo: t(lang, 'crear_boton'),
		creandoEquipo: t(lang, 'comun_enviando'),
		nuevaPestana: t(lang, 'crear_nueva_pestana'),
		cerradasTitulo: t(lang, 'crear_cerradas_titulo'),
		cerradasFrase: rellenar(t(lang, 'crear_cerradas_frase'), { fecha: fechaCierre }),
		volverTorneo: t(lang, 'crear_volver_torneo'),
		categoriaCompletaTitulo: t(lang, 'crear_completa_titulo'),
		categoriaCompletaFrase: t(lang, 'crear_completa_frase'),
		tengoCodigo: t(lang, 'crear_tengo_codigo'),
	};
}

export function textosPortalInscripcion(lang: Idioma): TextosPortalInscripcion {
	return {
		titulo: t(lang, 'portal_titulo'),
		crearTitulo: t(lang, 'portal_crear_titulo'),
		crearIntro: t(lang, 'portal_crear_intro'),
		crearEquipo: t(lang, 'portal_crear_boton'),
	};
}

/** `importe` es el precio ya escrito («10 €»): sale del YAML del evento, no del diccionario. */
export function textosConfirmacionEquipo(lang: Idioma, importe: string): TextosConfirmacionEquipo {
	return {
		titulo: t(lang, 'conf_titulo'),
		introCompartir: t(lang, 'conf_intro_compartir'),
		compartir: {
			tituloEnlace: t(lang, 'conf_enlace_titulo'),
			tituloCodigo: t(lang, 'conf_codigo_titulo'),
			copiarEnlace: t(lang, 'conf_copiar_enlace'),
			copiarCodigo: t(lang, 'conf_copiar_codigo'),
			copiado: t(lang, 'conf_copiado'),
			compartir: t(lang, 'conf_compartir'),
			seleccioneYCopie: t(lang, 'conf_seleccione_y_copie'),
		},
		tituloQuePasaAhora: t(lang, 'conf_que_pasa'),
		juvenilInscrito: t(lang, 'conf_juvenil_inscrito'),
		juvenilCorreo: rellenar(t(lang, 'conf_juvenil_correo'), { importe }),
		infantilCapitan: t(lang, 'conf_infantil_capitan'),
		tambienPorCorreo: t(lang, 'conf_tambien_correo'),
		avisoCorreo: t(lang, 'conf_aviso_correo'),
		tituloPanelPrivado: t(lang, 'conf_titulo_panel'),
		textoPanelPrivado: t(lang, 'conf_texto_panel'),
		abrirPanel: t(lang, 'conf_abrir_panel'),
	};
}

/** Los textos legales de «crear equipo», ya con los huecos del evento rellenos. */
export interface TextosLegalesCrearEquipo {
	casillas: CasillasJuvenilSenior;
	capaJuvenilSenior: TextoLegalProp;
	capaInfantilCadet: TextoLegalProp;
	privacidadLeida: CasillaLegalProp;
}

const CASILLAS_DEL_FORMULARIO = [
	{ clave: 'normas', codigo: 'normas', titulo: 'casilla_titulo_normas' },
	{ clave: 'aptitud', codigo: 'aptitud', titulo: 'casilla_titulo_aptitud' },
	{ clave: 'proteccionDatos', codigo: 'proteccion_datos', titulo: 'casilla_titulo_proteccion_datos' },
	{ clave: 'imagen', codigo: 'imagen', titulo: 'casilla_titulo_imagen' },
	{ clave: 'infoActividades', codigo: 'info_actividades', titulo: 'casilla_titulo_info_actividades' },
] as const;

/**
 * Las cinco casillas del capitán juvenil/sénior, los dos recuadros y la casilla «he leído la política» del
 * capitán infantil/cadete, desde el JSON legal. Falla (y con él el build) si falta algo: es mejor que
 * publicar un formulario sin su texto legal (FR-098).
 */
export function textosLegalesCrearEquipo(textos: TextosLegales, torneo: string, lang: Idioma): TextosLegalesCrearEquipo {
	const datosEvento = textos.datosEvento[torneo];
	if (datosEvento === undefined) {
		throw new Error(`El JSON legal no tiene datos del evento «${torneo}». Ejecute «npm run generar:legal».`);
	}
	const casillaDe = (codigo: string) => {
		const casilla = Object.values(textos.casillas).find((c) => c.codigo === codigo && c.formulario === 'adulto');
		if (casilla === undefined) {
			throw new Error(`El JSON legal no tiene la casilla de adulto «${codigo}». Ejecute «npm run generar:legal».`);
		}
		return casilla;
	};

	const casillas = {} as CasillasJuvenilSenior;
	for (const { clave, codigo, titulo } of CASILLAS_DEL_FORMULARIO) {
		const casilla = casillaDe(codigo);
		casillas[clave] = {
			titulo: t(lang, titulo),
			texto: renderizarCasilla(casilla, datosEvento, lang).textoMostrado,
			// Sin nota en el documento de origen no se pinta ninguna (textos-legales.md).
			nota: casilla[lang].nota ?? '',
			borrador: casilla[lang].borrador,
		};
	}

	const capa = (clave: string) => {
		const recuadro = textos.capas[clave];
		if (recuadro === undefined) {
			throw new Error(`El JSON legal no tiene el recuadro «${clave}». Ejecute «npm run generar:legal».`);
		}
		return recuadro;
	};
	const juvenil = capa('capa-crear-equipo-juvenil-senior');
	const infantil = capa('capa-crear-equipo-infantil-cadet');
	if (infantil.casilla === undefined) {
		throw new Error('El recuadro de crear equipo infantil/cadete no trae la casilla «he leído la política».');
	}
	return {
		casillas,
		capaJuvenilSenior: {
			texto: renderizarTexto(juvenil[lang].plantilla, datosEvento, lang),
			borrador: juvenil[lang].borrador,
		},
		capaInfantilCadet: {
			texto: renderizarTexto(infantil[lang].plantilla, datosEvento, lang),
			borrador: infantil[lang].borrador,
		},
		privacidadLeida: {
			titulo: t(lang, 'casilla_titulo_privacidad_leida'),
			texto: infantil.casilla[lang],
			// La nota de esta casilla no está en los documentos: es la de la casilla de protección de datos
			// del adulto, que también es obligatoria y dice lo mismo («Sin marcarla no puede inscribirse»).
			nota: casillaDe('proteccion_datos')[lang].nota ?? '',
			borrador: infantil[lang].borrador,
		},
	};
}

/**
 * Mensaje que el capitán envía a sus amigos con «Compartir» (diseno.md D3). No es un formulario, un texto
 * legal ni un correo de la web: el tuteo está permitido (constitución II), por eso no vive en el diccionario
 * de los formularios, que prohíbe el tuteo. La versión castellana traduce el ejemplo valenciano de D3.
 */
const MENSAJES_COMPARTIR: Record<Idioma, string> = {
	ca: "Apunta't al nostre equip {equipo} al {torneo}: {enlace} · Codi: {codigo}",
	es: 'Apúntate a nuestro equipo {equipo} en el {torneo}: {enlace} · Código: {codigo}',
};

export function mensajeCompartir(
	lang: Idioma,
	datos: { equipo: string; torneo: string; enlace: string; codigo: string },
): string {
	return rellenar(MENSAJES_COMPARTIR[lang], datos);
}
