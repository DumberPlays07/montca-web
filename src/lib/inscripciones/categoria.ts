/**
 * Categoría de un jugador o de un equipo a partir del año de nacimiento (FR-001, RN-01 a RN-04).
 *
 * Se decide por el **año**, no por la edad exacta. Los límites por defecto son los del torneo de
 * Navidad de 2026; el contenido del evento (`anioNacimientoDesde/Hasta` del YAML, constitución III)
 * los puede sustituir con `limites`, para que una edición nueva no obligue a tocar este archivo.
 */
import { parsearFecha } from './validaciones.ts';

export type Categoria = 'juvenil-senior' | 'infantil-cadet';
export type CategoriaOSinCategoria = Categoria | 'sin-categoria';

export interface LimitesCategoria {
	/** Primer año de nacimiento de infantil/cadete. */
	infantilDesde: number;
	/** Último año de nacimiento de infantil/cadete. Después no hay categoría. */
	infantilHasta: number;
}

/** Infantil/cadete: 2011 a 2014. Juvenil/sénior: 2010 y antes. 2015 en adelante no puede inscribirse. */
export const LIMITES_POR_DEFECTO: LimitesCategoria = { infantilDesde: 2011, infantilHasta: 2014 };

/** Devuelve `null` si `anio` no es un número entero. */
export function categoriaPorAnio(
	anio: number,
	limites: LimitesCategoria = LIMITES_POR_DEFECTO,
): CategoriaOSinCategoria | null {
	if (!Number.isInteger(anio)) {
		return null;
	}
	if (anio < limites.infantilDesde) {
		return 'juvenil-senior';
	}
	return anio <= limites.infantilHasta ? 'infantil-cadet' : 'sin-categoria';
}

/** Categoría de una fecha `AAAA-MM-DD`. Devuelve `null` si la fecha no existe o tiene otro formato. */
export function categoriaPorFecha(
	fecha: string,
	limites: LimitesCategoria = LIMITES_POR_DEFECTO,
): CategoriaOSinCategoria | null {
	const partes = parsearFecha(fecha);
	return partes === null ? null : categoriaPorAnio(partes.anio, limites);
}
