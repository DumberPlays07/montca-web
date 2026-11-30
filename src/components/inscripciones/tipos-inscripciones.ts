/**
 * Tipos de las props de los componentes de las pantallas de inscripción (spec 002).
 *
 * Los componentes no escriben ningún texto: reciben los de interfaz del diccionario
 * `{ ca, es }` (`textos-inscripciones.ts`, tarea T054 de Saúl) y los legales del JSON generado
 * de `docs/legal/` (contracts/textos-legales.md). Estas interfaces son el acuerdo entre las dos
 * zonas: el diccionario tiene que poder rellenarlas sin cambios.
 */

/** Texto legal ya renderizado (`renderizarTexto`), en el idioma de la página. */
export interface TextoLegalProp {
	/** Párrafos separados por una línea en blanco, `**negrita**` y `[texto](/ruta)`. */
	texto: string;
	/** `borrador` del texto en este idioma: sale «TEXT PROVISIONAL / TEXTO PROVISIONAL». */
	borrador?: boolean;
}

/** Una casilla legal: lo que `CasillaLegal` necesita además de su identificador. */
export interface CasillaLegalProp extends TextoLegalProp {
	/** Nombre corto de la casilla («Normes i condicions»). */
	titulo: string;
	/** Nota literal de `consentimientos.md` («Obligatòria. Sense marcar-la no pot inscriure's.»). */
	nota: string;
}

/** Las cinco casillas del capitán juvenil/sénior, con el nombre de campo de `POST /api/equipos`. */
export interface CasillasJuvenilSenior {
	normas: CasillaLegalProp;
	aptitud: CasillaLegalProp;
	proteccionDatos: CasillaLegalProp;
	imagen: CasillaLegalProp;
	infoActividades: CasillaLegalProp;
}

/** Textos de interfaz de `FormularioCrearEquipo` (diseno.md S1). */
export interface TextosFormularioCrearEquipo {
	// Paso de la fecha
	tituloFecha: string;
	etiquetaFecha: string;
	ayudaFecha?: string;
	etiquetasFecha: { dia: string; mes: string; anyo: string };
	continuar: string;
	/** Etiquetas del resumen: «Data de naixement» y «Categoria». Los valores los pone el script. */
	resumenFecha: string;
	resumenCategoria: string;
	cambiar: string;
	/** Aviso de 2015 o después. Puede llevar el hueco `{anyo}`; lo sustituye el script. */
	sinCategoria: string;
	/** Aviso de pista `?categoria=` que no cuadra. Puede llevar el hueco `{categoria}`. */
	avisoPista: string;
	comprobandoPlazas: string;

	// Variante juvenil/sénior
	tituloDatosCapitan: string;
	nombreCapitan: string;
	correoCapitan: string;
	telefonoCapitan: string;
	tituloContactoEmergencia: string;
	nombreEmergencia: string;
	telefonoEmergencia: string;
	tituloCondiciones: string;

	// Variante infantil/cadete
	tituloAvisoMenor: string;
	avisoMenor: string;
	tituloTutor: string;
	correoTutor: string;
	ayudaCorreoTutor: string;
	telefonoTutor: string;

	// Comunes a las dos variantes
	tituloEquipo: string;
	nombreEquipo: string;
	crearEquipo: string;
	creandoEquipo: string;
	/** Frase que dice «s'obri en una pestanya nova» a los lectores de pantalla. */
	nuevaPestana: string;

	// Pantallas de estado (se muestran por script en lugar del formulario)
	cerradasTitulo: string;
	cerradasFrase: string;
	volverTorneo: string;
	/** Puede llevar el hueco `{categoria}`; lo sustituye el script. */
	categoriaCompletaTitulo: string;
	categoriaCompletaFrase: string;
	tengoCodigo: string;
}

/** Textos de interfaz de `PortalInscripcion` (diseno.md P). */
export interface TextosPortalInscripcion {
	titulo: string;
	crearTitulo: string;
	crearIntro: string;
	crearEquipo: string;
}
