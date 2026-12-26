/** Precio orientativo de una actividad (spec 004, FR-010). */
import { t } from '../../components/actividades/textos-actividades.ts';
import type { Idioma } from '../../components/textos-navegacion.ts';

const CENTIMOS_POR_EURO = 100;
const LOCALES: Record<Idioma, string> = { ca: 'ca-ES', es: 'es-ES' };

export interface PrecioOrientativo {
	importeCentimos: number;
	por: 'persona' | 'grup';
}

/** «12,50 € per persona, orientatiu». Los céntimos solo salen si los hay. */
export function textoPrecio(lang: Idioma, { importeCentimos, por }: PrecioOrientativo): string {
	const importe = new Intl.NumberFormat(LOCALES[lang], {
		style: 'currency',
		currency: 'EUR',
		minimumFractionDigits: importeCentimos % CENTIMOS_POR_EURO === 0 ? 0 : 2,
	}).format(importeCentimos / CENTIMOS_POR_EURO);
	return `${importe} ${t(lang, por === 'persona' ? 'perPersona' : 'perGrup')}, ${t(lang, 'orientatiu')}`;
}
