/**
 * Imagen por defecto para compartir la web en redes y mensajería (B-12): el logo completo de
 * Montca Actiu sobre fondo blanco, en 1200 × 630. La genera scripts/logo/generar_piezas.py.
 * Una página con una imagen propia (un evento) la pasa en `image` y sustituye a esta.
 */
import logo from '../assets/logo/imagen-compartir.png';
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import type { TextoAlternativo } from './imagenes';
import { textoEnLosDosIdiomas } from './textos-navegacion';

export const IMAGEN_COMPARTIR_POR_DEFECTO: { src: ImageMetadata; alt: TextoAlternativo } = {
	src: logo,
	alt: textoEnLosDosIdiomas('altLogoCompartir'),
};

// Proporción que recomiendan las redes para compartir (1200 × 630 ≈ 1,91:1).
const ANCHO_COMPARTIR = 1200;
const PROPORCION_COMPARTIR = 1200 / 630;

/**
 * La imagen para compartir de una página, recortada y con su URL completa (las redes no admiten
 * rutas relativas). La usan `og:image` (BaseLayout) y los datos estructurados de un evento.
 */
export async function imagenParaCompartir(image: ImageMetadata, base: URL) {
	// No se amplía: con una imagen de menos de 1200 px de ancho se usa su ancho
	// y se recorta a la misma proporción (por ejemplo, 1024 × 538).
	const ancho = Math.min(ANCHO_COMPARTIR, image.width, Math.floor(image.height * PROPORCION_COMPARTIR));
	const alto = Math.round(ancho / PROPORCION_COMPARTIR);
	const generada = await getImage({ src: image, width: ancho, height: alto, fit: 'cover', format: 'jpg' });
	return { url: new URL(generada.src, base).href, ancho, alto };
}
