/**
 * Valores de los huecos `{evento}`, `{fechas}` y `{lugar}` de los textos legales a partir del YAML
 * del evento (T018, contracts/textos-legales.md). Lógica pura: recibe el YAML ya leído.
 *
 * Los valores salen de los datos del evento, no se escriben a mano. Su forma es la que fija
 * `docs/legal/consentimientos.md` («Valores de los huecos»): «Torneo de Navidad de Montca Sports»,
 * «los días 27 de diciembre de 2026 y 3 de enero de 2027», «el Poliesportiu Municipal de Cocentaina».
 */
import type { Idioma } from '../../components/textos-navegacion.ts';
import type { DatosEventoPorIdioma } from './textos-legales.ts';

const MESES: Record<Idioma, readonly string[]> = {
	ca: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
	es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
const PREFIJO_UNA_FECHA: Record<Idioma, string> = { ca: 'el dia', es: 'el día' };
const PREFIJO_VARIAS_FECHAS: Record<Idioma, string> = { ca: 'els dies', es: 'los días' };
const CONJUNCION: Record<Idioma, string> = { ca: 'i', es: 'y' };
const FORMATO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

function fallo(ruta: string, problema: string): never {
	throw new Error(`El YAML del evento no es válido en «${ruta}»: ${problema}.`);
}

/** «27 de desembre de 2026» a partir de `2026-12-27`. Falla con fechas que no existen (30 de febrero). */
function diaEnPalabras(fecha: string, idioma: Idioma): string {
	const partes = FORMATO_DIA.exec(fecha);
	if (!partes) {
		throw new Error(`La fecha «${fecha}» no tiene la forma AAAA-MM-DD.`);
	}
	const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
	const comprobada = new Date(Date.UTC(anio, mes - 1, dia));
	if (comprobada.getUTCFullYear() !== anio || comprobada.getUTCMonth() !== mes - 1 || comprobada.getUTCDate() !== dia) {
		throw new Error(`La fecha «${fecha}» no existe.`);
	}
	return `${dia} de ${MESES[idioma][mes - 1]} de ${anio}`;
}

/** «los días 27 de diciembre de 2026 y 3 de enero de 2027». */
export function formatearFechas(fechas: readonly string[], idioma: Idioma): string {
	if (fechas.length === 0) {
		throw new Error('El evento necesita al menos una jornada para escribir las fechas.');
	}
	const dias = fechas.map((fecha) => diaEnPalabras(fecha, idioma));
	if (dias.length === 1) {
		return `${PREFIJO_UNA_FECHA[idioma]} ${dias[0]}`;
	}
	const ultimo = dias[dias.length - 1];
	return `${PREFIJO_VARIAS_FECHAS[idioma]} ${dias.slice(0, -1).join(', ')} ${CONJUNCION[idioma]} ${ultimo}`;
}

function objeto(valor: unknown, ruta: string): Record<string, unknown> {
	if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
		fallo(ruta, 'falta el bloque');
	}
	return valor as Record<string, unknown>;
}

function texto(valor: unknown, ruta: string): string {
	if (typeof valor !== 'string' || valor.trim() === '') {
		fallo(ruta, 'falta el texto');
	}
	return valor.trim();
}

/**
 * Valores de los huecos en los dos idiomas.
 * @throws Error con la ruta del campo si falta algo en el YAML.
 */
export function datosEventoDeYaml(evento: unknown): DatosEventoPorIdioma {
	if (typeof evento !== 'object' || evento === null || Array.isArray(evento)) {
		throw new Error('El YAML del evento está vacío o no es un bloque de datos.');
	}
	const datos = evento as Record<string, unknown>;
	const nombre = objeto(datos.nombre, 'nombre');
	const marca = texto(datos.marca, 'marca');
	const lugar = `el ${texto(objeto(datos.lugar, 'lugar').nombre, 'lugar.nombre')}`;
	if (!Array.isArray(datos.jornadas) || datos.jornadas.length === 0) {
		fallo('jornadas', 'tiene que haber al menos una jornada');
	}
	const fechas = datos.jornadas.map((jornada, i) => texto(objeto(jornada, `jornadas[${i}]`).fecha, `jornadas[${i}].fecha`));

	const porIdioma = (idioma: Idioma) => ({
		evento: `${texto(nombre[idioma], `nombre.${idioma}`)} de ${marca}`,
		fechas: formatearFechas(fechas, idioma),
		lugar,
	});
	return { ca: porIdioma('ca'), es: porIdioma('es') };
}
