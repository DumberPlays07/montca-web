/**
 * Lectura de las filas de la cola tal como las devuelve la base (`reclamar_correos`, `admin_marcar_pago`): el JSON
 * llega sin tipos y a un correo no puede faltarle nada. Los mensajes de error nombran el campo, nunca su valor.
 */
import type { IdiomaCorreo } from './plantillas.ts';

export type Fila = Record<string, unknown>;

const IDIOMAS: readonly IdiomaCorreo[] = ['ca', 'es'];

export function esFila(valor: unknown): valor is Fila {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Un texto que tiene que estar: si falta, el correo no se construye (y se marca con error). */
export function texto(valor: unknown, campo: string): string {
	if (typeof valor !== 'string' || valor.trim() === '') {
		throw new Error(`La fila no tiene «${campo}».`);
	}
	return valor;
}

export function idiomaDe(valor: unknown): IdiomaCorreo {
	const idioma = IDIOMAS.find((candidato) => candidato === valor);
	if (idioma === undefined) {
		throw new Error('La fila tiene un idioma que no existe.');
	}
	return idioma;
}
