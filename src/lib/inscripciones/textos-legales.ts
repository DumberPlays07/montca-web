/**
 * Textos legales de las inscripciones (T017, contracts/textos-legales.md, research R8).
 *
 * La fuente son los documentos de `docs/legal/`; `scripts/legal/generar-textos.ts` los pasa a un
 * JSON y este módulo lo **valida** y **rellena los huecos** (`{evento}`, `{fechas}`, `{lugar}`).
 * Lo usan la página (al construirse, para mostrar la casilla) y la Function (para guardar el texto
 * exacto): el mismo código en los dos sitios garantiza que lo que ve la persona es lo que se guarda.
 *
 * No lee archivos ni calcula hashes: es lógica pura. Quien llama aporta el JSON ya cargado.
 */
import type { Idioma } from '../../components/textos-navegacion.ts';

/** Valores de los huecos del evento en un idioma. */
export interface DatosEvento {
	evento: string;
	fechas: string;
	lugar: string;
}

export type DatosEventoPorIdioma = Record<Idioma, DatosEvento>;

/** Enlace a la política de privacidad dentro del texto de una casilla (A3 y su equivalente adulto). */
export interface EnlaceCasilla {
	/** Palabras del texto de la casilla que forman el enlace; aparecen literalmente en `plantilla`. */
	texto: string;
	/** Ruta real de la política en el idioma: `/privacitat` (ca) o `/es/privacitat` (es). */
	href: string;
}

export interface TextoCasilla {
	/** Identificador de versión del idioma: `aptitud-adulto-v1` (es) o `aptitud-adulto-v1-ca` (ca). */
	idTexto: string;
	plantilla: string;
	/** El documento de origen lo marca `BORRADOR`: no puede salir a producción (FR-098). */
	borrador: boolean;
	/**
	 * Nota de la casilla en el documento («Obligatoria. Sin marcarla no puede inscribirse.»); `null` si no
	 * trae una pensada para quien se inscribe. No se pinta (las obligatorias llevan asterisco) ni se guarda.
	 */
	nota: string | null;
	/** Presente solo en las casillas de protección de datos. El texto guardado no lleva el enlace. */
	enlace?: EnlaceCasilla;
}

export interface Casilla {
	/** `A1`..`A7` en menores; `normas`, `aptitud`, `proteccion_datos`, `imagen` o `info_actividades` en adultos. */
	codigo: string;
	formulario: 'tutor' | 'adulto';
	/** `'si-salud'`: solo es obligatoria si se rellena algún dato de salud (A4). */
	obligatoria: boolean | 'si-salud';
	ca: TextoCasilla;
	es: TextoCasilla;
}

export interface TextoCapa {
	plantilla: string;
	borrador: boolean;
}

export interface Capa {
	ca: TextoCapa;
	es: TextoCapa;
	/**
	 * Casilla propia del recuadro, con su enlace ya a la ruta real (`[texto](/ruta)`). La llevan
	 * «crear equipo infantil/cadete» y el formulario de solicitudes («He leído la política de privacidad»).
	 * No es un consentimiento y no se guarda en el registro.
	 */
	casilla?: Record<Idioma, string>;
	/** Nota de esa casilla en el documento, si la tiene (solo crear equipo infantil/cadete); no se pinta. */
	notaCasilla?: Record<Idioma, string>;
}

export interface TextosLegales {
	/** Identificador de la política vigente, el que se guarda en cada registro (`privacidad-v1`). */
	versionPrivacidad: string;
	/** Clave: identificador de versión en castellano, el que se guarda. */
	casillas: Record<string, Casilla>;
	capas: Record<string, Capa>;
	/** Valores de los huecos por evento (el `id` del YAML) e idioma; salen del YAML del evento. */
	datosEvento: Record<string, DatosEventoPorIdioma>;
}

const FORMATO_HUECO = /\{([^{}]*)\}/g;
const FORMATO_VERSION_PRIVACIDAD = /^privacidad-v\d+$/;
const SUFIJO_VALENCIANO = '-ca';
const IDIOMAS: readonly Idioma[] = ['ca', 'es'];
const CLAVES_HUECO: readonly (keyof DatosEvento)[] = ['evento', 'fechas', 'lugar'];

/**
 * Rellena los huecos de una plantilla con los datos del evento en el idioma pedido.
 * @throws Error si queda un hueco sin valor (nombre desconocido o dato vacío): es mejor no
 * mostrar ni guardar nada que guardar un texto con un hueco sin rellenar.
 */
export function renderizarTexto(plantilla: string, datosEvento: DatosEventoPorIdioma, idioma: Idioma): string {
	const datos = datosEvento[idioma];
	// Una sola pasada sobre la plantilla: un valor que lleve llaves no se vuelve a interpretar.
	return plantilla.replace(FORMATO_HUECO, (hueco, nombre: string) => {
		const valor = CLAVES_HUECO.includes(nombre as keyof DatosEvento) ? datos?.[nombre as keyof DatosEvento] : undefined;
		if (typeof valor !== 'string' || valor.trim() === '') {
			throw new Error(
				`El texto legal tiene el hueco ${hueco} y no hay un valor para «${nombre}» en «${idioma}». Los huecos permitidos son {evento}, {fechas} y {lugar}, y los datos del evento no pueden estar vacíos.`,
			);
		}
		return valor;
	});
}

/**
 * Convierte en enlace Markdown (`[texto](href)`) la primera aparición literal del texto del enlace.
 * @throws Error si el texto del enlace no aparece en el texto de la casilla.
 */
export function conEnlace(texto: string, enlace: EnlaceCasilla): string {
	const posicion = texto.indexOf(enlace.texto);
	if (posicion === -1) {
		throw new Error(`El texto del enlace «${enlace.texto}» no aparece en el texto de la casilla.`);
	}
	return `${texto.slice(0, posicion)}[${enlace.texto}](${enlace.href})${texto.slice(posicion + enlace.texto.length)}`;
}

/**
 * Una casilla en un idioma, con los huecos rellenos.
 * - `texto`: el literal que se **guarda** (sin enlace) y cuyo SHA-256 se calcula.
 * - `textoMostrado`: el mismo texto con el enlace de la política, para pintarlo con `CasillaLegal`.
 * - `idTexto`: el identificador de versión del idioma, que se guarda con el texto.
 */
export function renderizarCasilla(
	casilla: Casilla,
	datosEvento: DatosEventoPorIdioma,
	idioma: Idioma,
): { idTexto: string; texto: string; textoMostrado: string } {
	const { idTexto, plantilla, enlace } = casilla[idioma];
	const texto = renderizarTexto(plantilla, datosEvento, idioma);
	return { idTexto, texto, textoMostrado: enlace ? conEnlace(texto, enlace) : texto };
}

const AYUDA_REGENERAR = 'Ejecuta «npm run generar:legal» para volver a generarlo.';

function fallo(ruta: string, problema: string): never {
	throw new Error(`textos-legales.generated.json no es válido en «${ruta}»: ${problema}. ${AYUDA_REGENERAR}`);
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function textoNoVacio(valor: unknown, ruta: string): string {
	if (typeof valor !== 'string' || valor.trim() === '') {
		fallo(ruta, 'falta el texto');
	}
	return valor;
}

function booleano(valor: unknown, ruta: string): boolean {
	if (typeof valor !== 'boolean') {
		fallo(ruta, 'tiene que ser true o false');
	}
	return valor;
}

const RUTA_PROPIA = /^\/(?!\/)\S*$/;

function leerEnlace(valor: unknown, ruta: string, plantilla: string): EnlaceCasilla {
	if (!esObjeto(valor)) {
		fallo(ruta, 'el enlace tiene que llevar texto y ruta');
	}
	const texto = textoNoVacio(valor.texto, `${ruta}.texto`);
	if (!plantilla.includes(texto)) {
		fallo(`${ruta}.texto`, `«${texto}» no aparece literalmente en el texto de la casilla`);
	}
	if (typeof valor.href !== 'string' || !RUTA_PROPIA.test(valor.href)) {
		fallo(`${ruta}.href`, 'el enlace tiene que ir a una ruta de la propia web («/privacitat»)');
	}
	return { texto, href: valor.href };
}

function textoDeCasilla(valor: unknown, ruta: string, idEsperado: string): TextoCasilla {
	if (!esObjeto(valor)) {
		fallo(ruta, 'falta el idioma');
	}
	const idTexto = textoNoVacio(valor.idTexto, `${ruta}.idTexto`);
	if (idTexto !== idEsperado) {
		fallo(`${ruta}.idTexto`, `tiene que ser «${idEsperado}»`);
	}
	const plantilla = textoNoVacio(valor.plantilla, `${ruta}.plantilla`);
	if (valor.nota !== null && (typeof valor.nota !== 'string' || valor.nota.trim() === '')) {
		fallo(`${ruta}.nota`, 'tiene que ser un texto o null');
	}
	const casilla: TextoCasilla = {
		idTexto,
		plantilla,
		borrador: booleano(valor.borrador, `${ruta}.borrador`),
		nota: valor.nota,
	};
	if (valor.enlace !== undefined) {
		casilla.enlace = leerEnlace(valor.enlace, `${ruta}.enlace`, plantilla);
	}
	return casilla;
}

function leerCasilla(clave: string, valor: unknown): Casilla {
	const ruta = `casillas.${clave}`;
	if (!esObjeto(valor)) {
		fallo(ruta, 'falta la casilla');
	}
	const { formulario, obligatoria } = valor;
	if (formulario !== 'tutor' && formulario !== 'adulto') {
		fallo(`${ruta}.formulario`, 'tiene que ser «tutor» o «adulto»');
	}
	if (typeof obligatoria !== 'boolean' && obligatoria !== 'si-salud') {
		fallo(`${ruta}.obligatoria`, 'tiene que ser true, false o «si-salud»');
	}
	return {
		codigo: textoNoVacio(valor.codigo, `${ruta}.codigo`),
		formulario,
		obligatoria,
		ca: textoDeCasilla(valor.ca, `${ruta}.ca`, `${clave}${SUFIJO_VALENCIANO}`),
		es: textoDeCasilla(valor.es, `${ruta}.es`, clave),
	};
}

function leerCapa(clave: string, valor: unknown): Capa {
	const ruta = `capas.${clave}`;
	if (!esObjeto(valor)) {
		fallo(ruta, 'falta el recuadro');
	}
	const idiomas = {} as Capa;
	for (const idioma of IDIOMAS) {
		const texto = valor[idioma];
		if (!esObjeto(texto)) {
			fallo(`${ruta}.${idioma}`, 'falta el idioma');
		}
		idiomas[idioma] = {
			plantilla: textoNoVacio(texto.plantilla, `${ruta}.${idioma}.plantilla`),
			borrador: booleano(texto.borrador, `${ruta}.${idioma}.borrador`),
		};
	}
	if (valor.casilla !== undefined) {
		const casilla = valor.casilla;
		if (!esObjeto(casilla)) {
			fallo(`${ruta}.casilla`, 'tiene que llevar el texto en los dos idiomas');
		}
		idiomas.casilla = {
			ca: textoNoVacio(casilla.ca, `${ruta}.casilla.ca`),
			es: textoNoVacio(casilla.es, `${ruta}.casilla.es`),
		};
		// La nota es opcional: la lleva la casilla de crear equipo infantil/cadete, no la de solicitudes (spec 003).
		const nota = valor.notaCasilla;
		if (nota !== undefined) {
			if (!esObjeto(nota)) {
				fallo(`${ruta}.notaCasilla`, 'la nota de la casilla tiene que llevar el texto en los dos idiomas');
			}
			idiomas.notaCasilla = {
				ca: textoNoVacio(nota.ca, `${ruta}.notaCasilla.ca`),
				es: textoNoVacio(nota.es, `${ruta}.notaCasilla.es`),
			};
		}
	}
	return idiomas;
}

function leerDatosEvento(valor: unknown): Record<string, DatosEventoPorIdioma> {
	if (!esObjeto(valor) || Object.keys(valor).length === 0) {
		fallo('datosEvento', 'no hay datos de ningún evento');
	}
	const datos: Record<string, DatosEventoPorIdioma> = {};
	for (const [evento, porIdioma] of Object.entries(valor)) {
		if (!esObjeto(porIdioma)) {
			fallo(`datosEvento.${evento}`, 'faltan los idiomas');
		}
		const ruta = `datosEvento.${evento}`;
		const leer = (idioma: Idioma): DatosEvento => {
			const huecos = porIdioma[idioma];
			if (!esObjeto(huecos)) {
				fallo(`${ruta}.${idioma}`, 'falta el idioma');
			}
			return {
				evento: textoNoVacio(huecos.evento, `${ruta}.${idioma}.evento`),
				fechas: textoNoVacio(huecos.fechas, `${ruta}.${idioma}.fechas`),
				lugar: textoNoVacio(huecos.lugar, `${ruta}.${idioma}.lugar`),
			};
		};
		datos[evento] = { ca: leer('ca'), es: leer('es') };
	}
	return datos;
}

/**
 * Valida el JSON generado y lo devuelve tipado. Acepta el objeto ya leído o el texto del archivo.
 * @throws Error con la ruta del campo defectuoso y cómo regenerar el archivo.
 */
export function leerTextosLegales(entrada: unknown): TextosLegales {
	let json = entrada;
	if (typeof entrada === 'string') {
		try {
			json = JSON.parse(entrada);
		} catch {
			throw new Error(`textos-legales.generated.json no es un JSON válido. ${AYUDA_REGENERAR}`);
		}
	}
	if (!esObjeto(json)) {
		throw new Error(`textos-legales.generated.json está vacío o no es un objeto. ${AYUDA_REGENERAR}`);
	}

	const version = json.versionPrivacidad;
	if (typeof version !== 'string' || !FORMATO_VERSION_PRIVACIDAD.test(version)) {
		fallo('versionPrivacidad', 'tiene que tener la forma «privacidad-v1»');
	}
	if (!esObjeto(json.casillas) || Object.keys(json.casillas).length === 0) {
		fallo('casillas', 'no hay ninguna casilla');
	}
	if (!esObjeto(json.capas)) {
		fallo('capas', 'faltan los recuadros informativos');
	}

	const casillas: Record<string, Casilla> = {};
	for (const [clave, valor] of Object.entries(json.casillas)) {
		casillas[clave] = leerCasilla(clave, valor);
	}
	const capas: Record<string, Capa> = {};
	for (const [clave, valor] of Object.entries(json.capas)) {
		capas[clave] = leerCapa(clave, valor);
	}
	return { versionPrivacidad: version, casillas, capas, datosEvento: leerDatosEvento(json.datosEvento) };
}
