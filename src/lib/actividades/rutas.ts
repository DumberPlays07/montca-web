/** A dónde lleva cada actividad (spec 004, data-model §2). */
import { type Idioma, ruta } from '../../components/textos-navegacion.ts';
import type { Categoria } from './esquema.ts';

export interface ActividadConRuta {
	id: string;
	data: { categoria: Categoria; estado: 'publicada' | 'proximament' };
}

/** `true` si la actividad tiene página en `/activitats/<id>/`. Lo usan esas páginas y el sitemap. */
export function tienePaginaEnActivitats({ data }: ActividadConRuta): boolean {
	return data.estado === 'publicada' && data.categoria === 'activitats';
}

/** La página de la actividad, o `null` si está en «Pròximament» o su categoría no tiene página. */
export function rutaActividad(lang: Idioma, actividad: ActividadConRuta): string | null {
	if (actividad.data.estado === 'proximament') {
		return null;
	}
	switch (actividad.data.categoria) {
		case 'activitats':
			return `${ruta(lang, 'actividades')}${actividad.id}/`;
		case 'rutes':
			return ruta(lang, 'rutas');
		case 'sports':
			return ruta(lang, 'eventos'); // P-3: Montca Sports no tiene página propia
		case 'repte':
			return ruta(lang, 'repte');
		default:
			return null;
	}
}
