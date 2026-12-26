/**
 * Plantilla común de los correos C1 a C8 y del aviso de borrado (diseno.md pieza 10,
 * contracts/correos.md).
 *
 * SOLO ESTRUCTURA Y REGLAS COMUNES. Aquí no hay frases de ningún correo: lo fijo (marca, rótulos
 * de «Què passa ara» y «Avís», pie con contacto y política) sale de `textos-correos.ts`, y todo lo
 * demás (título, contexto, bloque clave, botón, detalles, pasos, aviso, motivo del pie) llega ya
 * redactado en `ContenidoCorreo`. Cada correo concreto lo monta la tarea de ese correo.
 *
 * Reglas que cumple siempre:
 * - Una columna de 600 px como máximo, HTML con tablas y estilos en línea, sin imágenes ni `<style>`.
 * - Versión en texto plano con el mismo orden de bloques (salvo `avisoAntesDelCodigo`).
 * - Una sola acción principal (botón de 44 px de alto); las demás, enlaces de texto con la dirección
 *   completa debajo por si el botón no se pinta.
 * - El código nunca va en el asunto ni en la vista previa: sale en la pantalla bloqueada del móvil.
 * - Todo texto libre se escapa en el HTML (nombres de equipo y de jugador los escribe cualquiera).
 * - Los enlaces son absolutos `http(s)`; el fragmento (`#token`) se conserva tal cual.
 *
 * Una plantilla no comprueba el significado de lo que se le pasa (por ejemplo, que no haya una
 * fecha límite de pago, FR-059): eso lo prueba el test de cada correo.
 */
import { textosInscripciones } from '../../../components/inscripciones/textos-inscripciones.ts';
import { rellenar, textosCorreos } from './textos-correos.ts';

export type IdiomaCorreo = 'ca' | 'es';

export interface EnlaceCorreo {
	texto: string;
	/** Absoluta, con `http://` o `https://`. */
	url: string;
}

/** Un rótulo y su valor: salen en la misma línea, el rótulo en negrita con «:» y el valor sin ella. */
export interface DatoConRotulo {
	etiqueta: string;
	valor: string;
	/** El valor es una dirección absoluta: en el HTML se puede pulsar. */
	esEnlace?: boolean;
}

export interface ContenidoCorreo {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»), del YAML del evento. */
	evento: string;
	/** Título del correo; también es el asunto. */
	titulo: string;
	/** Frase oculta que resume el correo en la bandeja. Sin ella no se pone ninguna. */
	vistaPrevia?: string;
	introduccion?: string;
	/**
	 * Lo único que hay que buscar (código, importe e IBAN…), una línea por elemento. Un texto suelto sale en grande
	 * (el código de C2); un dato con rótulo, con la letra normal.
	 */
	bloqueClave?: (string | DatoConRotulo)[];
	/** Casillas con su estado en palabra y su texto completo (C6 y C7). Van tras los detalles. */
	autorizaciones?: { estado: string; texto: string }[];
	/**
	 * Para un correo cuyo cuerpo lleva datos que no pueden verse en la bandeja (C6): rellena tras la vista previa para
	 * que el programa de correo no siga leyendo.
	 */
	vistaPreviaAislada?: boolean;
	/** El código secreto de 6 cifras, si el correo lo lleva: se rechaza en el asunto y la vista previa. */
	codigoSecreto?: string;
	accionPrincipal?: EnlaceCorreo;
	enlaces?: EnlaceCorreo[];
	detalles?: DatoConRotulo[];
	pasos?: string[];
	aviso?: string;
	/**
	 * Para un correo cuya vista previa es el propio aviso (C2): en texto plano el aviso va antes del bloque clave, y
	 * en HTML se rellena tras la vista previa para que el programa de correo no siga leyendo hasta el código.
	 */
	avisoAntesDelCodigo?: boolean;
	/** Por qué recibe el correo, ya con los huecos rellenados. */
	motivoPie: string;
	/** URL de producción de la web (`URL` de Netlify), con o sin barra final. */
	urlBase: string;
	/** Correo público de contacto de Montca. */
	responderA: string;
}

export interface CorreoConstruido {
	asunto: string;
	texto: string;
	html: string;
}

// Colores del sistema (DESIGN.md).
const BOIRA = '#f1f6ef';
const HERBA_CLARA = '#dff3d7';
const PEDRA = '#f3e6c8';
const TINTA = '#1f3324';
const VERD_BOSC = '#375639';
const TEULA = '#9c5530';
const BLANCO = '#ffffff';

/**
 * Los programas de correo no cargan la web font: Overpass solo si el equipo la tiene (pieza 10). Por eso la negrita
 * es 700 y no 800 o 600 como en la web: Arial y Helvetica solo tienen normal y negrita.
 */
const TIPOGRAFIA = 'Overpass, Arial, Helvetica, sans-serif';
const ANCHO_MAXIMO_PX = 600;
const ALTO_BOTON_PX = 44;
/** Como `--radio-boton`. Outlook de escritorio no lo pinta y deja la esquina recta: no pierde nada. */
const RADIO_PX = 6;
const REPETICIONES_DE_RELLENO = 60;

export function construirCorreo(contenido: ContenidoCorreo): CorreoConstruido {
	validar(contenido);
	return {
		asunto: contenido.titulo,
		texto: construirTexto(contenido),
		html: construirHtml(contenido),
	};
}

function validar(contenido: ContenidoCorreo): void {
	const codigo = (contenido.codigoSecreto ?? '').replace(/\D/g, '');
	if (codigo !== '') {
		for (const [lugar, texto] of [
			['el asunto', contenido.titulo],
			['la vista previa', contenido.vistaPrevia ?? ''],
		] as const) {
			if (texto.replace(/\D/g, '').includes(codigo)) {
				throw new Error(`El código no puede aparecer en ${lugar}: sale en la pantalla bloqueada.`);
			}
		}
	}
	const enlaces = [contenido.accionPrincipal, ...(contenido.enlaces ?? [])];
	for (const enlace of enlaces) {
		if (enlace !== undefined) {
			comprobarEnlace(enlace.url);
		}
	}
	for (const dato of [...(contenido.bloqueClave ?? []), ...(contenido.detalles ?? [])]) {
		if (typeof dato !== 'string' && dato.esEnlace) {
			comprobarEnlace(dato.valor);
		}
	}
}

/** Solo direcciones absolutas `http(s)`: nunca `javascript:`, `data:` ni rutas relativas. */
function comprobarEnlace(url: string): void {
	let direccion: URL;
	try {
		direccion = new URL(url);
	} catch {
		throw new Error('Un enlace del correo no es una dirección absoluta válida.');
	}
	if (direccion.protocol !== 'https:' && direccion.protocol !== 'http:') {
		throw new Error('Un enlace del correo debe empezar por http:// o https://.');
	}
}

function escapar(texto: string): string {
	return texto
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function direccionPolitica(contenido: ContenidoCorreo): string {
	const base = contenido.urlBase.replace(/\/+$/, '');
	return contenido.idioma === 'es' ? `${base}/es/privacitat` : `${base}/privacitat`;
}

function marca(contenido: ContenidoCorreo): string {
	return rellenar(textosCorreos[contenido.idioma].marca, { evento: contenido.evento });
}

// --- Texto plano ----------------------------------------------------------------------------

function datoEnTexto({ etiqueta, valor }: DatoConRotulo): string {
	return `${etiqueta}: ${valor}`;
}

function construirTexto(contenido: ContenidoCorreo): string {
	const textos = textosCorreos[contenido.idioma];
	const bloques: string[] = [marca(contenido), contenido.titulo];
	if (contenido.introduccion) {
		bloques.push(contenido.introduccion);
	}
	const aviso = contenido.aviso ? `${textos.titulo_aviso}\n${contenido.aviso}` : null;
	if (aviso !== null && contenido.avisoAntesDelCodigo) {
		bloques.push(aviso);
	}
	if (contenido.bloqueClave?.length) {
		bloques.push(contenido.bloqueClave.map((linea) => (typeof linea === 'string' ? linea : datoEnTexto(linea))).join('\n'));
	}
	if (contenido.accionPrincipal) {
		bloques.push(`${contenido.accionPrincipal.texto}\n${contenido.accionPrincipal.url}`);
	}
	for (const enlace of contenido.enlaces ?? []) {
		bloques.push(`${enlace.texto}\n${enlace.url}`);
	}
	if (contenido.detalles?.length) {
		bloques.push(contenido.detalles.map(datoEnTexto).join('\n'));
	}
	if (contenido.autorizaciones?.length) {
		bloques.push(contenido.autorizaciones.map((autorizacion) => `${autorizacion.estado}: ${autorizacion.texto}`).join('\n'));
	}
	if (contenido.pasos?.length) {
		const pasos = contenido.pasos.map((paso, indice) => `${indice + 1}. ${paso}`).join('\n');
		bloques.push(`${textos.titulo_siguientes_pasos}\n${pasos}`);
	}
	if (aviso !== null && !contenido.avisoAntesDelCodigo) {
		bloques.push(aviso);
	}
	bloques.push(
		[
			contenido.motivoPie,
			`${textos.pie_contacto}: ${contenido.responderA}`,
			`${textos.pie_politica}: ${direccionPolitica(contenido)}`,
		].join('\n'),
	);
	return bloques.join('\n\n') + '\n';
}

// --- HTML -----------------------------------------------------------------------------------

const ESTILO_CELDA_BASE = `font-family:${TIPOGRAFIA};color:${TINTA};font-size:16px;line-height:1.5;`;

function fila(estilo: string, interior: string): string {
	return `<tr><td style="${ESTILO_CELDA_BASE}${estilo}">${interior}</td></tr>`;
}

/** Una línea por dato. `user-select:all` (donde el programa lo respete) selecciona el valor entero sin el rótulo. */
function datoEnHtml({ etiqueta, valor, esEnlace }: DatoConRotulo): string {
	const texto = escapar(valor);
	const interior = esEnlace
		? `<a href="${texto}" style="color:${VERD_BOSC};text-decoration:underline;word-break:break-all;">${texto}</a>`
		: texto;
	return `<div><strong>${escapar(etiqueta)}:</strong> <span style="user-select:all;">${interior}</span></div>`;
}

function enlaceDeTexto(enlace: EnlaceCorreo): string {
	const url = escapar(enlace.url);
	return (
		`<a href="${url}" style="color:${VERD_BOSC};text-decoration:underline;">${escapar(enlace.texto)}</a>` +
		`<br><span style="font-size:14px;word-break:break-all;">${url}</span>`
	);
}

function construirHtml(contenido: ContenidoCorreo): string {
	const textos = textosCorreos[contenido.idioma];
	const filas: string[] = [];

	filas.push(fila(`padding:24px 24px 0;font-size:14px;font-weight:700;color:${VERD_BOSC};`, escapar(marca(contenido))));
	filas.push(fila(`padding:8px 24px 0;font-size:24px;line-height:1.25;font-weight:700;color:${VERD_BOSC};`, escapar(contenido.titulo)));
	if (contenido.introduccion) {
		filas.push(fila('padding:12px 24px 0;', escapar(contenido.introduccion)));
	}
	if (contenido.bloqueClave?.length) {
		const lineas = contenido.bloqueClave
			.map((linea) => (typeof linea === 'string' ? `<div style="font-size:20px;font-weight:700;">${escapar(linea)}</div>` : datoEnHtml(linea)))
			.join('');
		filas.push(
			fila(
				'padding:16px 24px 0;',
				`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${ESTILO_CELDA_BASE}background-color:${HERBA_CLARA};padding:16px;border-radius:${RADIO_PX}px;word-break:break-word;">${lineas}</td></tr></table>`,
			),
		);
	}
	if (contenido.accionPrincipal) {
		const url = escapar(contenido.accionPrincipal.url);
		const boton =
			`<a href="${url}" data-boton="principal" style="display:inline-block;min-height:${ALTO_BOTON_PX}px;line-height:${ALTO_BOTON_PX}px;padding:0 24px;background-color:${TEULA};color:${BLANCO};font-family:${TIPOGRAFIA};font-weight:700;text-decoration:none;border-radius:${RADIO_PX}px;">${escapar(contenido.accionPrincipal.texto)}</a>` +
			`<br><span style="font-size:14px;word-break:break-all;">${url}</span>`;
		filas.push(fila('padding:16px 24px 0;', boton));
	}
	for (const enlace of contenido.enlaces ?? []) {
		filas.push(fila('padding:12px 24px 0;', enlaceDeTexto(enlace)));
	}
	if (contenido.detalles?.length) {
		filas.push(fila('padding:16px 24px 0;word-break:break-word;', contenido.detalles.map(datoEnHtml).join('')));
	}
	if (contenido.autorizaciones?.length) {
		const autorizaciones = contenido.autorizaciones
			.map((autorizacion) => `<li style="margin:0 0 8px;"><strong>${escapar(autorizacion.estado)}</strong>: ${escapar(autorizacion.texto)}</li>`)
			.join('');
		filas.push(fila('padding:16px 24px 0;', `<ul style="margin:0;padding-left:20px;">${autorizaciones}</ul>`));
	}
	if (contenido.pasos?.length) {
		const pasos = contenido.pasos.map((paso) => `<li style="margin:0 0 4px;">${escapar(paso)}</li>`).join('');
		filas.push(
			fila(
				'padding:16px 24px 0;',
				`<strong style="color:${VERD_BOSC};">${escapar(textos.titulo_siguientes_pasos)}</strong><ol style="margin:8px 0 0;padding-left:20px;">${pasos}</ol>`,
			),
		);
	}
	if (contenido.aviso) {
		filas.push(
			fila(
				'padding:16px 24px 0;',
				`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${ESTILO_CELDA_BASE}background-color:${PEDRA};padding:16px;border-radius:${RADIO_PX}px;"><strong>${escapar(textos.titulo_aviso)}</strong><br>${escapar(contenido.aviso)}</td></tr></table>`,
			),
		);
	}
	const politica = escapar(direccionPolitica(contenido));
	filas.push(
		fila(
			`padding:24px;font-size:14px;`,
			`<hr style="border:0;border-top:1px solid ${VERD_BOSC};margin:0 0 16px;">` +
				`${escapar(contenido.motivoPie)}<br>` +
				`<a href="mailto:${escapar(contenido.responderA)}" style="color:${VERD_BOSC};">${escapar(textos.pie_contacto)}</a> · ` +
				`<a href="${politica}" style="color:${VERD_BOSC};">${escapar(textos.pie_politica)}</a>`,
		),
	);

	const vistaPrevia = contenido.vistaPrevia
		? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;">${escapar(contenido.vistaPrevia)}</div>`
		: '';

	// Caracteres invisibles que ocupan el resto de la línea de la bandeja, también ocultos.
	const relleno = contenido.avisoAntesDelCodigo || contenido.vistaPreviaAislada
		? `<div style="display:none;max-height:0;overflow:hidden;">${'&#847;&zwnj;&nbsp;'.repeat(REPETICIONES_DE_RELLENO)}</div>`
		: '';

	return (
		`<!DOCTYPE html><html lang="${contenido.idioma}"><head><meta charset="utf-8">` +
		`<meta name="viewport" content="width=device-width, initial-scale=1">` +
		`<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">` +
		`</head><body style="margin:0;padding:0;background-color:${BOIRA};">` +
		vistaPrevia +
		relleno +
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BOIRA};"><tr><td align="center" style="padding:0;">` +
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${ANCHO_MAXIMO_PX}px;width:100%;background-color:${BOIRA};">` +
		filas.join('') +
		`</table></td></tr></table></body></html>`
	);
}

// --- C1 · equipo creado (T069, FR-022, contracts/correos.md, diseno.md pieza 10) ------------------

export interface DatosC1 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	/** `categoria` es el identificador del equipo (`juvenil-senior` o `infantil-cadet`), no su nombre. */
	equipo: { nombre: string; categoria: string };
	/** Los 6 dígitos sin espacio, tal como están guardados. */
	codigo: string;
	/** Absoluto, con el token en el fragmento (`#t=`). */
	enlaceInvitacion: string;
	/** Absoluto, con el token en el fragmento (`#g=`). */
	enlaceGestion: string;
	urlBase: string;
	responderA: string;
}

const NOMBRE_DE_CATEGORIA = {
	'juvenil-senior': 'categoria_juvenil_senior',
	'infantil-cadet': 'categoria_infantil_cadet',
} as const;

/** El nombre de la categoría en el idioma del correo. Lanza si el diccionario no la tiene. */
function nombreDeCategoria(categoria: string, idioma: IdiomaCorreo, tipo: string): string {
	const clave = NOMBRE_DE_CATEGORIA[categoria as keyof typeof NOMBRE_DE_CATEGORIA];
	if (clave === undefined) {
		throw new Error(`${tipo}: la categoría «${categoria}» no tiene nombre en el diccionario de correos.`);
	}
	return textosCorreos[idioma][clave];
}

const CATEGORIA_INFANTIL = 'infantil-cadet';
const CIFRAS_POR_GRUPO_DEL_CODIGO = 3;

/** «048 213», como en la pantalla donde se escribe. */
function enGrupos(codigo: string): string {
	return `${codigo.slice(0, CIFRAS_POR_GRUPO_DEL_CODIGO)} ${codigo.slice(CIFRAS_POR_GRUPO_DEL_CODIGO)}`;
}

/**
 * C1: al crear el equipo, al capitán (juvenil/sénior) o al tutor (infantil/cadete). Lleva el código, el
 * enlace de invitación y el de gestión. En infantil/cadete añade el aviso de que el capitán aún no está
 * inscrito y un botón para inscribirlo: va al enlace de invitación, porque el tutor inscribe al capitán
 * con el mismo formulario que al resto del equipo (diseno.md S1 y S5).
 *
 * El código sale en dos grupos de tres («048 213»), como en la pantalla de confirmación. Nunca va en el
 * asunto ni en la vista previa: `construirCorreo` lo rechaza si aparece.
 */
export function construirC1(datos: DatosC1): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	const categoria = nombreDeCategoria(datos.equipo.categoria, datos.idioma, 'C1');
	const esInfantil = datos.equipo.categoria === CATEGORIA_INFANTIL;
	const codigoEnGrupos = enGrupos(datos.codigo);

	const aviso = [
		esInfantil ? textos.c1_aviso_capitan_no_inscrito : null,
		textos.c1_aviso_panel,
		// En infantil/cadete el pago llega con C5, tras verificar al capitán: el recordatorio es de C4.
		esInfantil ? null : textos.c1_aviso_pago,
	]
		.filter((frase) => frase !== null)
		.join(' ');

	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: rellenar(textos.titulo_c1, { equipo: datos.equipo.nombre }),
		vistaPrevia: rellenar(textos.c1_vista_previa, { equipo: datos.equipo.nombre }),
		introduccion: textos.c1_intro,
		bloqueClave: [
			{ etiqueta: textos.c1_codigo, valor: codigoEnGrupos },
			{ etiqueta: textos.c1_enlace_invitacion, valor: datos.enlaceInvitacion, esEnlace: true },
		],
		codigoSecreto: datos.codigo,
		accionPrincipal: esInfantil ? { texto: textos.boton_inscribir_capitan, url: datos.enlaceInvitacion } : undefined,
		enlaces: [{ texto: textos.boton_abrir_panel, url: datos.enlaceGestion }],
		detalles: [
			{ etiqueta: textos.detalle_equipo, valor: datos.equipo.nombre },
			{ etiqueta: textos.detalle_categoria, valor: categoria },
		],
		aviso,
		motivoPie: rellenar(textos.pie_motivo_c1, { equipo: datos.equipo.nombre }),
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- C2 · código de verificación del tutor (T109, FR-045, contracts/correos.md, diseno.md pieza 10) ---

export interface DatosC2 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	/** Solo para el motivo del pie. */
	equipo: { nombre: string };
	/** Los 6 dígitos sin espacio. */
	codigo: string;
	/** Absoluto, con el token en el fragmento (`#v=`). */
	enlaceReanudacion: string;
	urlBase: string;
	responderA: string;
}

/**
 * C2: al enviar el formulario del tutor (y al pedir un código nuevo). **No lleva ningún dato del menor**, ni
 * siquiera el nombre: va a un correo escrito a mano que puede estar equivocado. Por eso los datos de entrada no
 * tienen ningún campo suyo y la plantilla solo copia los que declara.
 *
 * Sin introducción. La vista previa es el aviso: sin una propia, el programa de correo enseñaría el principio del
 * cuerpo, con el código. El código nunca va en el asunto ni en ella: `construirCorreo` lo rechaza.
 */
export function construirC2(datos: DatosC2): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c2,
		vistaPrevia: textos.c2_aviso,
		avisoAntesDelCodigo: true,
		bloqueClave: [enGrupos(datos.codigo)],
		codigoSecreto: datos.codigo,
		enlaces: [{ texto: textos.c2_enlace_verificacion, url: datos.enlaceReanudacion }],
		aviso: textos.c2_aviso,
		motivoPie: rellenar(textos.pie_motivo_c2, { equipo: datos.equipo.nombre }),
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- C3 · recordatorio de verificación a las 24 h (T125, FR-049) ----------------------------------------

export interface DatosC3 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	equipo: { nombre: string };
	/** Solo sale en los detalles del cuerpo: nunca en el asunto ni en la vista previa. */
	menor: { nombre: string };
	/** Absoluto, con el token en el fragmento (`#v=`). */
	enlaceReanudacion: string;
	/** El instante en que se borra: 48 horas después del envío del formulario. */
	borradoEn: Date;
	urlBase: string;
	responderA: string;
}

/** Fecha y hora de Madrid con la zona escrita («18:30 CET»), sea cual sea la del servidor. */
function fechaYHora(instante: Date, idioma: IdiomaCorreo): string {
	return new Intl.DateTimeFormat(idioma === 'ca' ? 'ca-ES' : 'es-ES', {
		timeZone: 'Europe/Madrid',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZoneName: 'short',
	}).format(instante);
}

/**
 * C3: al tutor, a las 24 h sin verificar. Como C2, va a un correo escrito a mano y sin verificar: el asunto y la
 * vista previa (que es el aviso) no dicen nada del menor. Su nombre sale solo en los detalles, bajo el botón.
 */
export function construirC3(datos: DatosC3): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	if (Number.isNaN(datos.borradoEn.getTime())) {
		throw new Error('C3: la fecha del borrado no es válida.');
	}
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c3,
		vistaPrevia: textos.c3_aviso,
		bloqueClave: [{ etiqueta: textos.c3_borrado_el, valor: fechaYHora(datos.borradoEn, datos.idioma) }],
		accionPrincipal: { texto: textos.boton_verificar_ahora, url: datos.enlaceReanudacion },
		detalles: [
			{ etiqueta: textos.detalle_equipo, valor: datos.equipo.nombre },
			{ etiqueta: textos.detalle_menor, valor: datos.menor.nombre },
		],
		aviso: textos.c3_aviso,
		motivoPie: rellenar(textos.pie_motivo_c3, { equipo: datos.equipo.nombre }),
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- C4 y C5 · cómo pagar (T141, FR-057 a FR-060, contracts/correos.md, diseno.md pieza 10) ----------

export interface DatosPago {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	equipo: { nombre: string };
	/** C4: el jugador que paga. C5: el menor. */
	jugador: { nombre: string };
	/** `torneo.importe_centimos`. */
	importeCentimos: number;
	/** De `IBAN_ASOCIACION`: nunca escrito en el repositorio (FR-060). */
	iban: string;
	urlBase: string;
	responderA: string;
}

const CENTIMOS_POR_EURO = 100;

/** «10 €», o «12,50 €» si hay céntimos. */
function enEuros(centimos: number): string {
	const euros = centimos / CENTIMOS_POR_EURO;
	return `${Number.isInteger(euros) ? String(euros) : euros.toFixed(2).replace('.', ',')} €`;
}

/** C4: al jugador juvenil/sénior, al enviar su formulario (también el capitán). */
export function construirC4(datos: DatosPago): CorreoConstruido {
	return construirCorreoDePago(datos, 'pie_motivo_c4');
}

/** C5: al tutor, y solo después de verificar el código. */
export function construirC5(datos: DatosPago): CorreoConstruido {
	return construirCorreoDePago(datos, 'pie_motivo_c5');
}

/**
 * Cada dato va en una línea («Rótulo: valor») y el valor se puede seleccionar entero para copiarlo a la aplicación
 * del banco. Sin fecha límite (FR-059). El concepto no se traduce ni se recorta: «Equipo - Jugador».
 * Los mensajes de error no repiten ningún dato.
 */
function construirCorreoDePago(datos: DatosPago, motivo: 'pie_motivo_c4' | 'pie_motivo_c5'): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	const iban = datos.iban.trim();
	if (iban === '') {
		throw new Error('Correo de pago: falta el IBAN.');
	}
	if (!Number.isInteger(datos.importeCentimos) || datos.importeCentimos <= 0) {
		throw new Error('Correo de pago: el importe no es válido.');
	}
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c4_c5,
		vistaPrevia: textos.pago_aviso,
		bloqueClave: [
			{ etiqueta: textos.pago_metodo, valor: textos.pago_transferencia },
			{ etiqueta: textos.pago_importe, valor: enEuros(datos.importeCentimos) },
			{ etiqueta: textos.pago_iban, valor: iban },
			{ etiqueta: textos.pago_concepto, valor: `${datos.equipo.nombre} - ${datos.jugador.nombre}` },
		],
		aviso: textos.pago_aviso,
		motivoPie: rellenar(textos[motivo], { equipo: datos.equipo.nombre }),
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- C6 y C7 · confirmación al marcar el pago (T158 y T161, FR-061, FR-062, contracts/correos.md) ----

/** Una casilla tal como se guardó: el texto que vio quien la marcó (o no). Nunca sale del diccionario. */
export interface Autorizacion {
	texto: string;
	aceptada: boolean;
}

/** Una casilla del formulario de adulto, por su clave: en C7 sale su título corto, no el texto. */
export interface ConsentimientoAdulto {
	casilla: string;
	aceptada: boolean;
}

export interface DatosC6 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	equipo: { nombre: string; categoria: string };
	/** `fechaNacimiento` como `AAAA-MM-DD`. Nada de esto sale en el asunto ni en la vista previa. */
	menor: { nombre: string; fechaNacimiento: string };
	correoVerificado: string;
	autorizadoEn: Date;
	versionPrivacidad: string;
	/** Las siete del formulario del tutor, marcadas o no, en su orden. */
	autorizaciones: Autorizacion[];
	urlBase: string;
	responderA: string;
}

export interface DatosC7 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	equipo: { nombre: string; categoria: string };
	/** `fechas` y `lugar` del evento, del JSON legal (los mismos que llevan las casillas). */
	celebracion: { fechas: string; lugar: string };
	/** Las casillas del jugador, en el orden del formulario; solo se resumen las aceptadas. */
	consentimientos: ConsentimientoAdulto[];
	urlBase: string;
	responderA: string;
}

/** El texto de una casilla sin la sintaxis de enlace (`[palabras](ruta)` deja las palabras). */
function sinEnlaces(texto: string): string {
	return texto.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

/** Lanza si falta algo: un justificante incompleto no sale, queda en la cola. El mensaje no repite ningún dato. */
function exigir(condicion: boolean, tipo: string, que: string): void {
	if (!condicion) {
		throw new Error(`${tipo}: falta ${que}.`);
	}
}

function conPalabra(autorizaciones: Autorizacion[], idioma: IdiomaCorreo): { estado: string; texto: string }[] {
	const textos = textosCorreos[idioma];
	exigir(autorizaciones.length > 0 && autorizaciones.every((autorizacion) => autorizacion.texto.trim() !== ''), 'C6', 'el texto de las autorizaciones');
	return autorizaciones.map((autorizacion) => ({
		estado: autorizacion.aceptada ? textos.autorizacion_aceptada : textos.autorizacion_no_aceptada,
		texto: sinEnlaces(autorizacion.texto),
	}));
}

/** Las casillas del formulario de adulto (`jugador_consentimiento.codigo`) y la clave de su título corto. */
const TITULOS_DE_CASILLA = {
	normas: 'casilla_titulo_normas',
	aptitud: 'casilla_titulo_aptitud',
	proteccion_datos: 'casilla_titulo_proteccion_datos',
	imagen: 'casilla_titulo_imagen',
	info_actividades: 'casilla_titulo_info_actividades',
} as const;

/** Lo que aceptó el adulto, con el título corto de cada casilla. Las opcionales sin marcar no salen. */
function resumenDeAceptado(consentimientos: ConsentimientoAdulto[], idioma: IdiomaCorreo): { estado: string; texto: string }[] {
	const aceptadas = consentimientos.filter((consentimiento) => consentimiento.aceptada);
	exigir(aceptadas.length > 0, 'C7', 'lo que aceptó');
	return aceptadas.map(({ casilla }) => {
		exigir(Object.hasOwn(TITULOS_DE_CASILLA, casilla), 'C7', 'el título de una casilla');
		const clave = TITULOS_DE_CASILLA[casilla as keyof typeof TITULOS_DE_CASILLA];
		return { estado: textosCorreos[idioma].autorizacion_aceptada, texto: textosInscripciones[idioma][clave] };
	});
}

/** Una fecha sin hora (`AAAA-MM-DD`): se formatea en UTC para que ninguna zona la mueva de día. */
function fechaSinHora(fecha: string, idioma: IdiomaCorreo): string {
	const instante = new Date(`${fecha}T00:00:00Z`);
	exigir(!Number.isNaN(instante.getTime()), 'C6', 'la fecha de nacimiento');
	return new Intl.DateTimeFormat(idioma === 'ca' ? 'ca-ES' : 'es-ES', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(instante);
}

/**
 * C6: al tutor, la primera vez que se marca el pago de un menor. Es el justificante de lo que autorizó, con los datos
 * del registro (`registro_autorizacion`). No lleva datos de salud: no hay ningún campo para ellos.
 *
 * El asunto no nombra al menor y la vista previa es el motivo del pie, aislado del resto: como en C2 y C3, nada del
 * menor se ve en la bandeja. Por eso el equipo y la categoría van antes que él.
 */
export function construirC6(datos: DatosC6): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	exigir(datos.menor.nombre.trim() !== '', 'C6', 'el nombre del menor');
	exigir(datos.correoVerificado.trim() !== '', 'C6', 'el correo verificado');
	exigir(datos.versionPrivacidad.trim() !== '', 'C6', 'la versión de la política');
	exigir(!Number.isNaN(datos.autorizadoEn.getTime()), 'C6', 'la fecha de la autorización');
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c6,
		vistaPrevia: textos.pie_motivo_c6,
		vistaPreviaAislada: true,
		bloqueClave: [
			{ etiqueta: textos.detalle_equipo, valor: datos.equipo.nombre },
			{ etiqueta: textos.detalle_categoria, valor: nombreDeCategoria(datos.equipo.categoria, datos.idioma, 'C6') },
			{ etiqueta: textos.detalle_menor, valor: datos.menor.nombre },
			{ etiqueta: textos.detalle_nacimiento, valor: fechaSinHora(datos.menor.fechaNacimiento, datos.idioma) },
			{ etiqueta: textos.detalle_autorizado, valor: fechaYHora(datos.autorizadoEn, datos.idioma) },
			{ etiqueta: textos.detalle_correo_verificado, valor: datos.correoVerificado },
			{ etiqueta: textos.detalle_version_privacidad, valor: datos.versionPrivacidad },
		],
		autorizaciones: conPalabra(datos.autorizaciones, datos.idioma),
		motivoPie: textos.pie_motivo_c6,
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

/** C7: al jugador adulto, la primera vez que se marca su pago. Resume lo que aceptó con los títulos de las casillas. */
export function construirC7(datos: DatosC7): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	exigir(datos.celebracion.fechas.trim() !== '' && datos.celebracion.lugar.trim() !== '', 'C7', 'las fechas o el lugar del torneo');
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c7,
		bloqueClave: [
			{ etiqueta: textos.detalle_equipo, valor: datos.equipo.nombre },
			{ etiqueta: textos.detalle_categoria, valor: nombreDeCategoria(datos.equipo.categoria, datos.idioma, 'C7') },
			{ etiqueta: textos.detalle_fechas, valor: datos.celebracion.fechas },
			{ etiqueta: textos.detalle_lugar, valor: datos.celebracion.lugar },
		],
		autorizaciones: resumenDeAceptado(datos.consentimientos, datos.idioma),
		motivoPie: textos.pie_motivo_c7,
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- C8 · enlace del panel del equipo (T188, FR-075, contracts/correos.md) --------------------------

export interface DatosC8 {
	idioma: IdiomaCorreo;
	/** Nombre del evento para la marca («Torneig de Nadal»). */
	evento: string;
	equipo: { nombre: string };
	/** El enlace privado del panel, con el token en el fragmento. */
	enlaceGestion: string;
	urlBase: string;
	responderA: string;
}

/**
 * C8: a quien creó el equipo, cuando pide su enlace. Solo lleva el panel: ni el código ni la invitación. El aviso de
 * que es privado es el mismo que en C1 y hace de vista previa, para que en la bandeja no se vea nada más.
 */
export function construirC8(datos: DatosC8): CorreoConstruido {
	const textos = textosCorreos[datos.idioma];
	return construirCorreo({
		idioma: datos.idioma,
		evento: datos.evento,
		titulo: textos.titulo_c8,
		vistaPrevia: textos.c1_aviso_panel,
		accionPrincipal: { texto: textos.boton_abrir_panel, url: datos.enlaceGestion },
		detalles: [{ etiqueta: textos.detalle_equipo, valor: datos.equipo.nombre }],
		aviso: textos.c1_aviso_panel,
		motivoPie: rellenar(textos.pie_motivo_c8, { equipo: datos.equipo.nombre }),
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}

// --- Aviso de borrado a los webmasters (T181, FR-081, FR-085, contracts/correos.md) ------------------

export interface DatosAvisoBorrado {
	tipo: 'inscripciones' | 'registros';
	evento: string;
	/** Desde cuándo se puede borrar (la fecha de data-model §8.4). */
	desde: Date;
	urlBase: string;
	responderA: string;
}

/**
 * Solo en valenciano: de los webmasters no se guarda idioma (decidido el 05/12/2026). El botón se nombra como el
 * título de su fila en el panel.
 */
export function construirAvisoBorrado(datos: DatosAvisoBorrado): CorreoConstruido {
	const textos = textosCorreos.ca;
	if (Number.isNaN(datos.desde.getTime())) {
		throw new Error('Aviso de borrado: la fecha no es válida.');
	}
	const fecha = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' }).format(datos.desde);
	return construirCorreo({
		idioma: 'ca',
		evento: datos.evento,
		titulo: rellenar(textos.titulo_aviso_de_borrado, { tipo: textos[`aviso_borrado_tipo_${datos.tipo}`] }),
		introduccion: rellenar(textos.aviso_borrado_texto, { fecha, boton: textosInscripciones.ca[`panel_borrado_titulo_${datos.tipo}`] }),
		accionPrincipal: { texto: textos.boton_abrir_panel, url: `${datos.urlBase.replace(/\/+$/, '')}/admin/` },
		aviso: textos.aviso_borrado_exportaciones,
		motivoPie: textos.pie_motivo_aviso_de_borrado,
		urlBase: datos.urlBase,
		responderA: datos.responderA,
	});
}
