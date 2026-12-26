/**
 * Reglas de los campos del formulario de solicitudes (spec 003, data-model §3, FR-006, FR-021).
 *
 * Las usan el script del navegador (errores en línea) y la Function (la que manda). El Apps Script
 * tiene una copia de las reglas de forma en `apps-script/solicitudes/Logica.js`; las dos implementaciones
 * pasan la misma tabla de casos (`apps-script/solicitudes/casos-validacion.json`, research R7).
 *
 * Lógica pura: lo puede importar el navegador.
 */
import type { Idioma } from '../../components/textos-navegacion.ts';
import { ACTIVIDAD_POR_DEFECTO, LIMITES, camposDelTipo, esActividad, esTipo, type IdActividad, type IdTipo } from './catalogo.ts';

export type CodigoError = 'obligatorio' | 'formato' | 'demasiado_largo' | 'fuera_de_rango' | 'no_valido';

/** Los campos que se validan, en el orden del formulario (el resumen de errores los lista así). */
export const CAMPOS_FORMULARIO = [
	'tipo',
	'nombre',
	'correo',
	'telefono',
	'entidad',
	'personas',
	'edades',
	'fecha',
	'actividad',
	'mensaje',
	'privacidad',
	'idioma',
] as const;

export type CampoFormulario = (typeof CAMPOS_FORMULARIO)[number];

export interface DatosSolicitud {
	tipo: IdTipo;
	nombre: string;
	correo: string;
	/** Vacío si no lo dio. */
	telefono: string;
	/** Vacío si el tipo no lo pide. */
	entidad: string;
	/** `null` si el tipo no lo pide. */
	personas: number | null;
	edades: string;
	fecha: string;
	actividad: IdActividad;
	mensaje: string;
	idioma: Idioma;
}

export type ResultadoValidacion =
	| { ok: true; datos: DatosSolicitud }
	| { ok: false; campos: Partial<Record<CampoFormulario, CodigoError>> };

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORMATO_ENTERO = /^\d+$/;
const VALORES_MARCADA = new Set(['si', 'on', 'true']);

/** Texto recortado; lo que no es texto cuenta como vacío. */
function texto(valor: unknown): string {
	return typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim() : '';
}

/** Longitud en caracteres (una letra con tilde cuenta uno), no en unidades de UTF-16. */
function largo(valor: string): number {
	return [...valor].length;
}

function marcada(valor: unknown): boolean {
	return valor === true || (typeof valor === 'string' && VALORES_MARCADA.has(valor.trim().toLowerCase()));
}

/**
 * Valida la entrada (lo que llega del formulario o del JSON del navegador) y devuelve los datos limpios,
 * solo con los campos que tocan al tipo, o el código de error de cada campo mal.
 */
export function validarSolicitud(entrada: Record<string, unknown>): ResultadoValidacion {
	const campos: Partial<Record<CampoFormulario, CodigoError>> = {};

	const tipoTexto = texto(entrada.tipo);
	if (tipoTexto === '') {
		campos.tipo = 'obligatorio';
	} else if (!esTipo(tipoTexto)) {
		campos.tipo = 'no_valido';
	}
	// Sin un tipo válido no se piden los campos extra: el error ya está en «tipo».
	const tipo: IdTipo = esTipo(tipoTexto) ? tipoTexto : 'particular';
	const extra = new Set(camposDelTipo(tipo));

	const nombre = texto(entrada.nombre);
	comprobarTexto(campos, 'nombre', nombre, LIMITES.nombre, true);

	const correo = texto(entrada.correo);
	if (correo === '') {
		campos.correo = 'obligatorio';
	} else if (largo(correo) > LIMITES.correo) {
		campos.correo = 'demasiado_largo';
	} else if (!FORMATO_CORREO.test(correo)) {
		campos.correo = 'formato';
	}

	const telefono = texto(entrada.telefono);
	if (telefono !== '' && !telefonoValido(telefono)) {
		campos.telefono = 'formato';
	}

	const entidad = extra.has('entidad') ? texto(entrada.entidad) : '';
	if (extra.has('entidad')) {
		comprobarTexto(campos, 'entidad', entidad, LIMITES.entidad, true);
	}

	let personas: number | null = null;
	if (extra.has('personas')) {
		const personasTexto = texto(entrada.personas);
		if (personasTexto === '') {
			campos.personas = 'obligatorio';
		} else if (!FORMATO_ENTERO.test(personasTexto)) {
			campos.personas = 'formato';
		} else {
			personas = Number(personasTexto);
			if (personas < LIMITES.personasMinimo || personas > LIMITES.personasMaximo) {
				campos.personas = 'fuera_de_rango';
			}
		}
	}

	const edades = extra.has('edades') ? texto(entrada.edades) : '';
	if (extra.has('edades')) {
		comprobarTexto(campos, 'edades', edades, LIMITES.edades, false);
	}

	const fecha = extra.has('fecha') ? texto(entrada.fecha) : '';
	if (extra.has('fecha')) {
		comprobarTexto(campos, 'fecha', fecha, LIMITES.fecha, true);
	}

	const actividadTexto = texto(entrada.actividad);
	let actividad: IdActividad = ACTIVIDAD_POR_DEFECTO;
	if (actividadTexto !== '') {
		if (esActividad(actividadTexto)) {
			actividad = actividadTexto;
		} else {
			campos.actividad = 'no_valido';
		}
	}

	const mensaje = texto(entrada.mensaje);
	comprobarTexto(campos, 'mensaje', mensaje, LIMITES.mensaje, true);

	if (!marcada(entrada.privacidad)) {
		campos.privacidad = 'obligatorio';
	}

	const idiomaTexto = texto(entrada.idioma);
	if (idiomaTexto !== 'ca' && idiomaTexto !== 'es') {
		campos.idioma = 'no_valido';
	}

	if (Object.keys(campos).length > 0) {
		return { ok: false, campos };
	}
	return {
		ok: true,
		datos: { tipo, nombre, correo, telefono, entidad, personas, edades, fecha, actividad, mensaje, idioma: idiomaTexto as Idioma },
	};
}

function comprobarTexto(
	campos: Partial<Record<CampoFormulario, CodigoError>>,
	campo: CampoFormulario,
	valor: string,
	maximo: number,
	obligatorio: boolean,
): void {
	if (valor === '') {
		if (obligatorio) {
			campos[campo] = 'obligatorio';
		}
		return;
	}
	if (largo(valor) > maximo) {
		campos[campo] = 'demasiado_largo';
	}
}

/** 9 a 15 cifras, con espacios entre ellas y un «+» delante opcional. */
function telefonoValido(telefono: string): boolean {
	const sinEspacios = telefono.replace(/\s/g, '');
	const cifras = sinEspacios.startsWith('+') ? sinEspacios.slice(1) : sinEspacios;
	return FORMATO_ENTERO.test(cifras) && cifras.length >= LIMITES.telefonoMinimoCifras && cifras.length <= LIMITES.telefonoMaximoCifras;
}
