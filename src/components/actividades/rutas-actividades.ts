/** PROTOTIPO C-01: a dónde lleva la tarjeta de cada actividad. `null` si todavía no se puede pulsar. */
import type { CollectionEntry } from 'astro:content';
import { type Idioma, ruta } from '../textos-navegacion';

export function rutaActividad(lang: Idioma, { id, data }: CollectionEntry<'actividades'>): string | null {
	if (data.estado === 'proximament') {
		return null;
	}
	switch (data.categoria) {
		case 'activitats':
			return `${ruta(lang, 'actividades')}${id}/`;
		case 'rutes':
			return ruta(lang, 'rutas');
		case 'sports':
			return ruta(lang, 'eventos'); // P-3: sin página propia
		case 'repte':
			return ruta(lang, 'repte');
		default:
			return null;
	}
}
