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

/**
 * `crear-equip/` colgando de la dirección de inscripción del evento (US18, diseno.md pieza 9).
 * `null` sin dirección o si es de fuera de la web: allí no existe esa página y no sale el botón.
 */
export function urlCrearEquipo(evento: EventoParaInscripcion, lang: 'ca' | 'es' = 'ca'): string | null {
	const destino = destinoInscripcion(evento, lang);
	if (destino === null || !destino.startsWith('/') || destino.startsWith('//')) {
		return null;
	}
	return `${destino.replace(/\/+$/, '')}/crear-equip/`;
}
