/**
 * Lectura de los campos y de las casillas de una petición, común a los casos de uso que inscriben
 * (`crear-equipo`, `inscribir-adulto` e `inscribir-menor`).
 *
 * SOLO DE SERVIDOR: usa `node:crypto`. Cada lector devuelve el valor limpio o `null` y, en ese caso, anota en
 * `campos[ruta]` un código (nunca el valor recibido: puede ser un dato personal).
 */
import { createHash } from 'node:crypto';
import { limpiarNombre, normalizarCorreo } from './normalizar.ts';
import { renderizarCasilla, type Casilla, type TextosLegales } from './textos-legales.ts';
import { esCorreoValido, esTelefonoValido } from './validaciones.ts';

export type IdiomaPeticion = 'ca' | 'es';
export type Campos = Record<string, string>;

export const IDIOMAS: readonly IdiomaPeticion[] = ['ca', 'es'];
export const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Los tokens son de 22 caracteres en base64url (research R4); el margen deja pasar los de las pruebas. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const ZONA_HORARIA = 'Europe/Madrid';

export function esObjeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function texto(valor: unknown): string | undefined {
	return typeof valor === 'string' ? valor : undefined;
}

export function cadena(valor: unknown): string {
	return typeof valor === 'string' ? valor : '';
}

/** `AAAA-MM-DD` de hoy en Madrid. */
export function hoyEnMadrid(ahora: Date): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/** El token limpio de espacios, o `null` si no es un texto con la forma de un token. */
export function leerToken(valor: unknown): string | null {
	const token = texto(valor)?.trim();
	return token !== undefined && FORMATO_TOKEN.test(token) ? token : null;
}

export function leerNombre(valor: unknown, ruta: string, campos: Campos): string | null {
	const resultado = limpiarNombre(texto(valor) ?? '');
	if (resultado.ok) {
		return resultado.valor;
	}
	campos[ruta] = resultado.motivo === 'vacio' ? 'obligatorio' : resultado.motivo === 'demasiado_largo' ? 'demasiado_largo' : 'formato';
	return null;
}

/** El correo normalizado. */
export function leerCorreo(valor: unknown, ruta: string, campos: Campos): string | null {
	const correo = (texto(valor) ?? '').trim();
	if (correo === '') {
		campos[ruta] = 'obligatorio';
		return null;
	}
	if (!esCorreoValido(correo)) {
		campos[ruta] = 'formato';
		return null;
	}
	return normalizarCorreo(correo);
}

export function leerTelefono(valor: unknown, ruta: string, campos: Campos): string | null {
	const telefono = (texto(valor) ?? '').trim();
	if (telefono === '') {
		campos[ruta] = 'obligatorio';
		return null;
	}
	if (!esTelefonoValido(telefono)) {
		campos[ruta] = 'formato';
		return null;
	}
	return telefono;
}

/**
 * Contacto de emergencia, opcional (`contactoEmergencia?: { nombre, telefono }`, api-publica.md): si trae algo, hacen
 * falta las dos partes. `ruta` es la del objeto (`jugador.contactoEmergencia`); el error va en la parte que falta.
 */
export function leerContactoEmergencia(valor: unknown, ruta: string, campos: Campos): { nombre: string | null; telefono: string | null } {
	const contacto = esObjeto(valor) ? valor : {};
	if (cadena(contacto.nombre).trim() === '' && cadena(contacto.telefono).trim() === '') {
		return { nombre: null, telefono: null };
	}
	return {
		nombre: leerNombre(contacto.nombre, `${ruta}.nombre`, campos),
		telefono: leerTelefono(contacto.telefono, `${ruta}.telefono`, campos),
	};
}

export interface CasillaGuardada {
	codigo: string;
	id_texto: string;
	idioma: IdiomaPeticion;
	texto: string;
	sha256: string;
	obligatoria: boolean;
	aceptada: boolean;
}

export interface OpcionesCasillas {
	formulario: Casilla['formulario'];
	/** En orden: nombre de la casilla en la petición → `codigo` en el JSON legal y en la base. */
	casillas: readonly { campo: string; codigo: string }[];
	/** Las `si-salud` (A4) solo son obligatorias si se rellena algún dato de salud. */
	haySalud?: boolean;
	textosLegales: TextosLegales;
	torneo: string;
}

/**
 * Todas las casillas del formulario, marcadas o no, con el texto del idioma de la petición y su hash: lo que se
 * guarda es lo que se mostró (textos-legales.md). Cada obligatoria sin marcar queda anotada en `campos`; quien
 * llama decide qué error es.
 */
export function leerCasillas(valor: unknown, idioma: IdiomaPeticion, campos: Campos, opciones: OpcionesCasillas): CasillaGuardada[] {
	const enviadas = esObjeto(valor) ? valor : {};
	const datosEvento = opciones.textosLegales.datosEvento[opciones.torneo];
	if (datosEvento === undefined) {
		throw new Error(`El JSON legal no tiene datos del evento «${opciones.torneo}».`);
	}
	return opciones.casillas.map(({ campo, codigo }) => {
		const casilla = Object.values(opciones.textosLegales.casillas).find(
			(candidata) => candidata.codigo === codigo && candidata.formulario === opciones.formulario,
		);
		if (casilla === undefined) {
			throw new Error(`El JSON legal no tiene la casilla «${codigo}» del formulario «${opciones.formulario}». Ejecute «npm run generar:legal».`);
		}
		const obligatoria = casilla.obligatoria === true || (casilla.obligatoria === 'si-salud' && opciones.haySalud === true);
		const aceptada = enviadas[campo] === true;
		if (obligatoria && !aceptada) {
			campos[`casillas.${campo}`] = 'obligatoria';
		}
		const { idTexto, texto: textoGuardado } = renderizarCasilla(casilla, datosEvento, idioma);
		return {
			codigo,
			id_texto: idTexto,
			idioma,
			texto: textoGuardado,
			sha256: createHash('sha256').update(textoGuardado, 'utf8').digest('hex'),
			obligatoria,
			aceptada,
		};
	});
}

/** Las cinco casillas de un adulto (capitán o jugador juvenil/sénior), en el orden del formulario. */
export const CASILLAS_ADULTO = [
	{ campo: 'normas', codigo: 'normas' },
	{ campo: 'aptitud', codigo: 'aptitud' },
	{ campo: 'proteccionDatos', codigo: 'proteccion_datos' },
	{ campo: 'imagen', codigo: 'imagen' },
	{ campo: 'infoActividades', codigo: 'info_actividades' },
] as const;
