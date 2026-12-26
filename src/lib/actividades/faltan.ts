/** La frase que dice qué datos confirma Montca al preguntar (spec 004, FR-009). */
import { t } from '../../components/actividades/textos-actividades.ts';
import type { Idioma } from '../../components/textos-navegacion.ts';

export interface DatosQuePuedenFaltar {
	precio?: unknown;
	duracion?: unknown;
	puntoEncuentro?: unknown;
}

const CAMPOS = [
	{ campo: 'precio', clave: 'elPreu' },
	{ campo: 'duracion', clave: 'laDuracio' },
	{ campo: 'puntoEncuentro', clave: 'elPunt' },
] as const;

/** Nombra solo lo que falta. `null` si no falta nada. */
export function fraseFaltan(lang: Idioma, datos: DatosQuePuedenFaltar): string | null {
	const faltan = CAMPOS.filter(({ campo }) => datos[campo] === undefined).map(({ clave }) => t(lang, clave));
	if (faltan.length === 0) {
		return null;
	}
	const lista = new Intl.ListFormat(lang, { type: 'conjunction' }).format(faltan);
	return `${t(lang, 'preguntaIConfirmem')} ${lista}.`;
}
