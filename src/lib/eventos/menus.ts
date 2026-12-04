/**
 * Menús que se pueden reservar durante un evento (campo opcional `menus` de su YAML). Precios en céntimos.
 * Lo usan el esquema de `src/content.config.ts`, que no deja construir la web con un total que no cuadre,
 * y `MenusTorneo.astro`.
 */
export type Servicio = 'esmorzar' | 'dinar';

type Texto = { ca: string; es: string };

export interface EjemploMenu {
	/** «Un dia (esmorzar + dinar)», sin el precio. */
	texto: Texto;
	dias: number;
	servicios: Servicio[];
	totalCentimos: number;
}

export interface Menus {
	esmorzarCentimos: number;
	dinarCentimos: number;
	incluyeDinar: Texto;
	ejemplos: EjemploMenu[];
}

const CENTIMOS_POR_EURO = 100;

/** Los ejemplos cuyo total no es días × precio de sus servicios, con el total que les toca. */
export function ejemplosQueNoCuadran(menus: Menus): { indice: number; esperadoCentimos: number }[] {
	const precios: Record<Servicio, number> = { esmorzar: menus.esmorzarCentimos, dinar: menus.dinarCentimos };
	return menus.ejemplos.flatMap((ejemplo, indice) => {
		const esperadoCentimos = ejemplo.dias * ejemplo.servicios.reduce((suma, servicio) => suma + precios[servicio], 0);
		return esperadoCentimos === ejemplo.totalCentimos ? [] : [{ indice, esperadoCentimos }];
	});
}

/** «6 €» o «6,50 €», con un espacio que no se parte entre la cifra y el símbolo. */
export function precioEnEuros(centimos: number): string {
	const euros = centimos / CENTIMOS_POR_EURO;
	return `${Number.isInteger(euros) ? euros : euros.toFixed(2).replace('.', ',')} €`;
}
