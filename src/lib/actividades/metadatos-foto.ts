/**
 * Si una foto lleva metadatos dentro (spec 004, FR-025).
 *
 * Las versiones que genera Astro salen limpias, pero también copia el archivo original a `dist/`, donde se puede
 * descargar. Una foto de móvil suele llevar la ubicación, así que solo se admiten fotos ya limpias.
 */
const MARCAS = ['Exif\0\0', 'EXIF', 'eXIf', 'http://ns.adobe.com/xap/1.0/'] as const; // JPEG, WebP, PNG y XMP

export function llevaMetadatos(foto: Uint8Array): boolean {
	const bytes = Buffer.from(foto);
	return MARCAS.some((marca) => bytes.includes(marca, 0, 'latin1'));
}
