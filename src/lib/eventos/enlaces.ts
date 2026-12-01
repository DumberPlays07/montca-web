/**
 * Enlaces de la página de un evento: "Com arribar" e "Inscriure's" (C-04).
 */

export interface LugarEvento {
	nombre: string;
	direccion: string;
	localidad: string;
}

export interface EventoParaInscripcion {
	inscripcion: {
		url: string;
	};
}

const URL_BUSQUEDA_MAPS = 'https://www.google.com/maps/search/?api=1&query=';

/**
 * Enlace universal de Google Maps que busca el lugar (research R10). No carga nada de
 * Google en la página: solo se abre al pulsarlo.
 */
export function urlComArribar(lugar: LugarEvento): string {
	const partes = [lugar.nombre, lugar.direccion, lugar.localidad]
		.map((parte) => parte.trim())
		.filter((parte) => parte !== '');
	return URL_BUSQUEDA_MAPS + encodeURIComponent(partes.join(', '));
}

/**
 * A dónde lleva "Inscriure's": la dirección configurada del evento, la página de inscripción
 * de la web (C-05). Devuelve `null` si no hay dirección: entonces la página muestra el
 * contacto (FR-017, FR-019).
 *
 * El YAML guarda la ruta en valenciano (`/esdeveniments/…`). En castellano una ruta de la propia web
 * lleva el prefijo `/es`, como el resto de la web (spec 002, research R10); una dirección externa no se toca.
 */
export function destinoInscripcion(evento: EventoParaInscripcion, lang: 'ca' | 'es' = 'ca'): string | null {
	const url = evento.inscripcion.url.trim();
	if (url === '') {
		return null;
	}
	const esRutaPropia = url.startsWith('/') && !url.startsWith('//');
	const yaLlevaPrefijo = url === '/es' || url.startsWith('/es/');
	return lang === 'es' && esRutaPropia && !yaLlevaPrefijo ? `/es${url}` : url;
}
