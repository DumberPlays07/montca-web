/**
 * Frases que nombran el cierre de las inscripciones (FR-080): la página las deja con su texto del build y,
 * en `data-plantilla-cierre`, con un hueco `{fecha}` ("23/12") o `{fechaCompleta}` ("23/12/2026"). Cuando
 * llega la vista pública, se rellenan con su cierre efectivo, igual que la línea de estado, para que una
 * reapertura no deje dos fechas distintas en la misma página. La usan `eventos-cliente.ts` (página del
 * evento, tarjetas y franja) e `inscripciones-cliente.ts` (página de crear equipo).
 */
import { rellenar } from '../components/textos-eventos.ts';
import { diaMes, diaMesAnio } from '../lib/eventos/fechas.ts';

/** Lo mínimo del DOM que hace falta; así se puede probar con `dom-falso.ts`. */
interface RaizConFrases {
	querySelectorAll(selector: string): ArrayLike<{ getAttribute(nombre: string): string | null; textContent: string | null }>;
}

export function pintarFrasesDeCierre(raiz: RaizConFrases, cierreEfectivo: string): void {
	const huecos = { fecha: diaMes(cierreEfectivo), fechaCompleta: diaMesAnio(cierreEfectivo) };
	Array.from(raiz.querySelectorAll('[data-plantilla-cierre]')).forEach((frase) => {
		frase.textContent = rellenar(frase.getAttribute('data-plantilla-cierre') ?? '', huecos);
	});
}
