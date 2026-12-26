/**
 * Reglas de un archivo de `src/content/actividades/` (spec 004, data-model §1).
 *
 * Está fuera de `content.config.ts` para poder probarlo y para que lo use también el generador del catálogo del
 * formulario, que no tiene acceso a `astro:content`. Por eso recibe el validador de imagen: Astro pasa el suyo, que
 * comprueba que la foto existe, y el generador uno que solo mira que haya una ruta.
 *
 * Un campo que no esté en el esquema es un error: así una errata (`duracio`) no se queda sin publicar en silencio.
 */
import { z } from 'astro/zod';

export const CATEGORIAS = ['activitats', 'rutes', 'sports', 'repte', 'camp', 'aventura'] as const;
export type Categoria = (typeof CATEGORIAS)[number];

const textoEn = (idioma: string) => z.string({ error: `falta el texto en ${idioma}` }).trim().min(1, `falta el texto en ${idioma}`);

/** Texto visible: obligatorio en valenciano y en castellano (constitución II). */
const texto = z.strictObject({ ca: textoEn('valenciano'), es: textoEn('castellano') });

const precio = z.strictObject({
	importeCentimos: z.int().positive(),
	por: z.enum(['persona', 'grup']),
});

export function esquemaActividad<Imagen extends z.ZodType>(imagen: Imagen) {
	return z
		.strictObject({
			categoria: z.enum(CATEGORIAS),
			estado: z.enum(['publicada', 'proximament']),
			orden: z.int().positive(),
			nombre: texto,
			/** Para la lista. */
			frase: texto,
			/** Para la página y Escoles i AMPA. */
			descripcion: texto,
			/** A quién va, con la edad si Montca la ha dado. */
			publico: texto,
			grupo: texto.optional(),
			recorrido: z.array(z.strictObject({ nombre: texto, texto: texto })).min(1).optional(),
			temas: z.array(z.strictObject({ nombre: texto, frase: texto.optional(), publico: texto.optional() })).min(1).optional(),
			duracion: texto.optional(),
			precio: precio.optional(),
			incluye: z.array(texto).min(1).optional(),
			llevar: z.array(texto).min(1).optional(),
			lugar: texto.optional(),
			puntoEncuentro: z
				.strictObject({
					nombre: z.string().trim().min(1),
					direccion: z.string().trim(),
					localidad: z.string().trim().min(1),
				})
				.optional(),
			// Solo fotos aprobadas por Montca (A-31).
			fotos: z.array(z.strictObject({ archivo: imagen, alt: texto })).min(1).optional(),
			relacionadas: z.array(z.string()).default([]),
		})
		.superRefine((actividad, ctx) => {
			// El catálogo no da tamaño de grupo para el Repte: se hace por libre.
			if (actividad.grupo === undefined && actividad.categoria !== 'repte') {
				ctx.addIssue({ code: 'custom', path: ['grupo'], message: 'falta el tamaño del grupo' });
			}
			if (actividad.temas === undefined && actividad.categoria === 'rutes') {
				ctx.addIssue({ code: 'custom', path: ['temas'], message: 'faltan los temas de las rutas' });
			}
		});
}

/** Los datos de una actividad ya comprobados. En las páginas, `Imagen` es la imagen de Astro. */
export type DatosActividad<Imagen = string> = Omit<z.output<ReturnType<typeof esquemaActividad<z.ZodString>>>, 'fotos'> & {
	fotos?: { archivo: Imagen; alt: { ca: string; es: string } }[];
};
