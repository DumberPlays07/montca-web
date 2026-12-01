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

export interface TextoCasilla {
	/** Identificador de versión del idioma: `aptitud-adulto-v1` (es) o `aptitud-adulto-v1-ca` (ca). */
	idTexto: string;
	plantilla: string;
	/** El documento de origen lo marca `BORRADOR`: no puede salir a producción (FR-098). */
	borrador: boolean;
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
}

export interface TextosLegales {
	/** Identificador de la política vigente, el que se guarda en cada registro (`privacidad-v1`). */
	versionPrivacidad: string;
	/** Clave: identificador de versión en castellano, el que se guarda. */
	casillas: Record<string, Casilla>;
	capas: Record<string, Capa>;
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

/** Texto exacto de una casilla en un idioma, ya con los huecos rellenos, y el identificador que se guarda. */
export function renderizarCasilla(
	casilla: Casilla,
	datosEvento: DatosEventoPorIdioma,
	idioma: Idioma,
): { idTexto: string; texto: string } {
	const { idTexto, plantilla } = casilla[idioma];
	return { idTexto, texto: renderizarTexto(plantilla, datosEvento, idioma) };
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

function textoDeCasilla(valor: unknown, ruta: string, idEsperado: string): TextoCasilla {
	if (!esObjeto(valor)) {
		fallo(ruta, 'falta el idioma');
	}
	const idTexto = textoNoVacio(valor.idTexto, `${ruta}.idTexto`);
	if (idTexto !== idEsperado) {
		fallo(`${ruta}.idTexto`, `tiene que ser «${idEsperado}»`);
	}
	return {
		idTexto,
		plantilla: textoNoVacio(valor.plantilla, `${ruta}.plantilla`),
		borrador: booleano(valor.borrador, `${ruta}.borrador`),
	};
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
	return idiomas;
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
	return { versionPrivacidad: version, casillas, capas };
}
