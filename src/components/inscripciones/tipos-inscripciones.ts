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
	/** Sale del JSON legal. La A4 cuenta como obligatoria: solo se ve cuando lo es (FR-040). */
	obligatoria: boolean;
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

	// Casillas (las dos variantes)
	/** «Les caselles amb * són obligatòries.» */
	casillasLeyenda: string;
	/** «(obligatòria)», solo para lectores de pantalla. */
	casillaObligatoria: string;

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
	/** La misma frase con el hueco `{fecha}`: el script pone el cierre de la vista pública. */
	cerradasPlantilla: string;
	/** Cerradas a mano antes de la fecha prevista: la frase sin fecha, porque ese día aún no ha llegado. */
	cerradasSinFecha: string;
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
	/** «He perdut l'enllaç del panell»: el título del desplegable. */
	recuperarTitulo: string;
	recuperar: TextosRecuperarEnlace;
}

/** Textos de `RecuperarEnlace` (diseno.md P). Vosté: es un formulario. */
export interface TextosRecuperarEnlace {
	etiquetaCodigo: string;
	etiquetaCorreo: string;
	ayudaCorreo: string;
	boton: string;
	enviando: string;
	/** La respuesta de siempre: no dice si el código y el correo coinciden (FR-075). */
	respuesta: string;
}

/** Textos fijos de `PanelCapitan` (diseno.md S7). Frases neutras, salvo las del formulario de recuperar. */
export interface TextosPanelCapitan {
	titulo: string;
	cargando: string;
	jugadores: string;
	sinJugadores: string;
	notaPendiente: string;
	estados: Record<'pagado' | 'inscrito_pendiente_pago' | 'pendiente_verificacion', string>;
	apuntarse: string;
	compartir: TextosBloqueCompartir;
	/** Con las inscripciones cerradas, en lugar del bloque de compartir. */
	cerradas: string;
	privadoTitulo: string;
	privadoTexto: string;
	cambios: string;
	whatsapp: string;
	enlaceNoValido: string;
	recuperarTitulo: string;
	recuperar: TextosRecuperarEnlace;
	servicioCaido: string;
	reintentar: string;
}

/** Textos de interfaz de `PaginaUnirse` (diseno.md S3, «Página de unirse»). Vosté: es un formulario. */
export interface TextosPaginaUnirse {
	/** Etiqueta sobre el nombre del equipo: «Inscripció a l'equip». */
	etiquetaCabecera: string;
	/** «Carregant l'equip…» */
	cargando: string;
	/** «Aquest enllaç no funciona» */
	enlaceNoValidoTitulo: string;
	/** «Pot ser que estiga incomplet o que l'equip ja no existisca. Si té el codi de l'equip, escriga'l ací.» */
	enlaceNoValidoFrase: string;
	/** «Les inscripcions estan tancades» */
	cerradasTitulo: string;
	/** Frase que dice qué hacer (diseno.md no la escribe). */
	cerradasFrase: string;
	/** Acción de «cerradas»: «Tornar al torneig». */
	volverTorneo: string;
	/** Lleva el hueco `{equipo}`: «{equipo} ja està complet». Lo sustituye el script con `textContent`. */
	completoTitulo: string;
	/** Lleva el hueco `{max}`: «Té el màxim de {max} jugadors.» */
	completoFrase: string;
	/** Acción de «completo»: «Tornar a la inscripció». */
	volverInscripcion: string;
	/** «Ara no es pot completar la inscripció» */
	servicioCaidoTitulo: string;
	/** Frase que dice qué hacer (diseno.md no la escribe). */
	servicioCaidoFrase: string;
	/** «Tornar a provar» */
	reintentar: string;
}

/** Textos de interfaz de `BloqueCompartir` (diseno.md S2 y D3). */
export interface TextosBloqueCompartir {
	tituloEnlace: string;
	tituloCodigo: string;
	copiarEnlace: string;
	copiarCodigo: string;
	/** Lo que dice el botón unos segundos tras copiar («Copiat») y lo que anuncia `role="status"`. */
	copiado: string;
	/** Botón de la hoja de compartir del móvil («Compartir amb l'equip»). */
	compartir: string;
	/** Si el navegador no deja copiar: se selecciona el texto y se dice «Seleccione el text i copie'l». */
	seleccioneYCopie: string;
}

/** Textos de interfaz de `ConfirmacionEquipo` (diseno.md S2). Vosté, salvo el mensaje para compartir (D3). */
export interface TextosConfirmacionEquipo {
	/** «Equip creat». */
	titulo: string;
	/** «Passe l'enllaç o el codi als companys perquè s'hi apunten.» */
	introCompartir: string;
	compartir: TextosBloqueCompartir;
	/** «Què passa ara». */
	tituloQuePasaAhora: string;
	/** Juvenil/sénior: «Vosté ja està inscrit com a primer jugador.» */
	juvenilInscrito: string;
	/** Juvenil/sénior: «Li hem enviat un correu amb l'enllaç, el codi i com pagar els {importe}.» (puede llevar `{importe}`). */
	juvenilCorreo: string;
	/** Infantil/cadete: «El capità encara no està inscrit. Hem enviat al correu del tutor l'enllaç, el codi i un enllaç perquè l'inscriga.» */
	infantilCapitan: string;
	/** «Aquesta informació també li arriba per correu.» */
	tambienPorCorreo: string;
	/** Aviso de `avisoCorreo: true`: «Ara mateix no hem pogut enviar el correu; ho tornarem a intentar. Guarde l'enllaç i el codi d'aquesta pantalla.» */
	avisoCorreo: string;
	/** «Panell de l'equip (privat)». */
	tituloPanelPrivado: string;
	/** «Per a veure qui s'ha apuntat. No el passe al grup.» */
	textoPanelPrivado: string;
	/** «Obrir el panell». */
	abrirPanel: string;
}

/** Textos de interfaz de `FormularioAdulto` (diseno.md S4). */
export interface TextosFormularioAdulto {
	/** «Juvenil/sènior · nascuts el 2010 o abans», con el año ya puesto. */
	categoriaLinea: string;
	tituloDatos: string;
	nombre: string;
	etiquetaFecha: string;
	etiquetasFecha: { dia: string; mes: string; anyo: string };
	correo: string;
	telefono: string;
	tituloEmergencia: string;
	nombreEmergencia: string;
	telefonoEmergencia: string;
	tituloCondiciones: string;
	casillasLeyenda: string;
	casillaObligatoria: string;
	enviar: string;
	enviando: string;
	/** «s'obri en una pestanya nova», para los enlaces de los textos legales. */
	nuevaPestana: string;
	// Pantallas de estado (las muestra el script en lugar del formulario)
	completoTitulo: string;
	/** Lleva los huecos `{equipo}` y `{max}`: los sustituye el script. */
	completoFrase: string;
	volverInscripcion: string;
	exitoTitulo: string;
	/** Lleva el hueco `{equipo}`: lo sustituye el script. */
	exitoFrase: string;
	exitoEtiqueta: string;
	/** Con el importe ya puesto. Sin fecha límite de pago (FR-059). */
	exitoPago: string;
	/** En lugar de `exitoPago` cuando el correo no ha salido (`avisoCorreo`). */
	exitoSinCorreo: string;
}

/** Una casilla de menores, con su código del Anexo A (`A1`…`A7`). */
export interface CasillaTutorProp extends CasillaLegalProp {
	codigo: 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7';
}

/** Textos de interfaz de `FormularioTutor` (diseno.md S5). */
export interface TextosFormularioTutor {
	/** «Infantil/cadet · nascuts del 2011 al 2014», con los años ya puestos. */
	categoriaLinea: string;
	avisoTitulo: string;
	avisoTexto: string;
	indiceTitulo: string;
	tramoTutor: string;
	tramoMenor: string;
	tramoEmergencia: string;
	tramoSalud: string;
	tramoAutorizaciones: string;
	/** Nombre y apellidos: del tutor, del menor y del segundo contacto. */
	nombre: string;
	dni: string;
	dniAyuda: string;
	etiquetaFecha: string;
	etiquetasFecha: { dia: string; mes: string; anyo: string };
	correo: string;
	correoAyuda: string;
	telefono: string;
	telefonoAyuda: string;
	relacion: string;
	relaciones: { valor: string; etiqueta: string }[];
	menorFechaAyuda: string;
	emergenciaTexto: string;
	contacto2Anadir: string;
	contacto2Quitar: string;
	saludTexto: string;
	saludAnadir: string;
	saludAlergias: string;
	saludLesiones: string;
	saludEnfermedad: string;
	saludMedicacion: string;
	saludObservaciones: string;
	/** Lleva el hueco `{n}`: lo sustituye el script. */
	saludResumen: string;
	saludResumenUno: string;
	saludBorrar: string;
	saludAvisoA4: string;
	autorizacionesTexto: string;
	casillasLeyenda: string;
	casillaObligatoria: string;
	enviar: string;
	enviando: string;
	/** «s'obri en una pestanya nova», para los enlaces de los textos legales. */
	nuevaPestana: string;
}

/** `PantallaVerificacion` (S6, T132). Lo que lleva datos de la respuesta lo escribe el script. */
export interface TextosPantallaVerificacion {
	cargando: string;
	titulo: string;
	codigo: string;
	verificar: string;
	verificando: string;
	noLlegaTitulo: string;
	noLlegaTexto: string;
	reenviar: string;
	reenviarEspera: string;
	correoEquivocadoTitulo: string;
	correoEquivocadoTexto: string;
	volverFormulario: string;
	avisoTitulo: string;
	avisoTexto: string;
	caducadaTitulo: string;
	caducadaFrase: string;
	completoTitulo: string;
	/** Con los huecos `{equipo}` y `{max}`. */
	completoFrase: string;
	bloqueadaTitulo: string;
	bloqueadaFrase: string;
	enlaceTitulo: string;
	enlaceFrase: string;
	tengoCodigo: string;
	exitoTitulo: string;
	/** Con el hueco `{equipo}`. */
	exitoFrase: string;
	exitoEtiqueta: string;
	exitoPago: string;
	exitoSinCorreo: string;
}
