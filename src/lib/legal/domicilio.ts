/**
 * El domicilio del aviso legal. Es una casa particular y el repositorio es público, así que no se
 * escribe aquí: llega en el build por la variable de Netlify `AVISO_LEGAL_DOMICILIO`
 * (docs/decisiones.md, 04/12/2026).
 */
import type { Idioma } from '../../components/textos-navegacion.ts';

const RELLENO: Record<Idioma, string> = {
	ca: '[domicili pendent: variable AVISO_LEGAL_DOMICILIO]',
	es: '[domicilio pendiente: variable AVISO_LEGAL_DOMICILIO]',
};

/**
 * @returns el domicilio, o un relleno visible fuera de producción si la variable no está.
 * @throws Error en producción si la variable no está: el aviso legal no puede salir sin domicilio.
 */
export function domicilioAvisoLegal(entorno: Record<string, string | undefined>, lang: Idioma): string {
	const domicilio = entorno.AVISO_LEGAL_DOMICILIO?.trim();
	if (domicilio) {
		return domicilio;
	}
	if (entorno.CONTEXT === 'production') {
		throw new Error('Falta AVISO_LEGAL_DOMICILIO: créala en Netlify (contexto Production, sin marcarla como secreta).');
	}
	return RELLENO[lang];
}
