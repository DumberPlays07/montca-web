/**
 * Colecciones de contenido de la web.
 *
 * `eventos` (C-04): un archivo YAML por evento en `src/content/eventos/`. El nombre del
 * archivo es su `id` y forma la ruta (`/esdeveniments/<id>/`). Los campos y sus reglas
 * están en `specs/001-eventos-torneo/data-model.md` §1. Si un evento no cumple el esquema
 * (falta un idioma, una fecha sin diferencia horaria…), el build falla.
 */
import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { ejemplosQueNoCuadran } from './lib/eventos/menus';

/** Texto visible: obligatorio en valenciano y en castellano (constitución II). */
const texto = z.object({
	ca: z.string().trim().min(1, 'falta el texto en valenciano'),
	es: z.string().trim().min(1, 'falta el texto en castellano'),
});

/** Día de una jornada, sin hora: `AAAA-MM-DD`. */
const fechaDia = z.iso.date();

/**
 * Instante con la diferencia horaria escrita (`2026-11-25T00:00:00+01:00`), para que el
 * estado se calcule igual en cualquier navegador (research R6). Sin ella, falla.
 */
const instante = z.iso.datetime({ offset: true, local: false });

const categoria = z
	.object({
		id: z.string().regex(/^[a-z0-9-]+$/, 'el id de la categoría va en minúsculas y con guiones'),
		nombre: texto,
		nacidos: texto,
		// Años de nacimiento como números (spec 002: la semilla de la base los lee de aquí).
		// Sin `Desde` no hay año mínimo; sin `Hasta`, no hay máximo.
		anioNacimientoDesde: z.int().optional(),
		anioNacimientoHasta: z.int().optional(),
		maxEquipos: z.int().positive(),
		minJugadores: z.int().positive(),
		maxJugadores: z.int().positive(),
	})
	.refine((cat) => cat.minJugadores <= cat.maxJugadores, {
		message: 'minJugadores no puede ser mayor que maxJugadores',
	})
	.refine(
		(cat) =>
			cat.anioNacimientoDesde === undefined ||
			cat.anioNacimientoHasta === undefined ||
			cat.anioNacimientoDesde <= cat.anioNacimientoHasta,
		{ message: 'anioNacimientoDesde no puede ser mayor que anioNacimientoHasta' },
	);

/** Menús que se reservan por WhatsApp durante el evento. Precios en céntimos, como `importeCentimos`. */
const menus = z
	.object({
		esmorzarCentimos: z.int().positive(),
		dinarCentimos: z.int().positive(),
		incluyeDinar: texto,
		ejemplos: z
			.array(
				z.object({
					texto: texto,
					dias: z.int().positive(),
					servicios: z
						.array(z.enum(['esmorzar', 'dinar']))
						.min(1)
						.refine((lista) => new Set(lista).size === lista.length, 'hay un servicio repetido'),
					totalCentimos: z.int().positive(),
				}),
			)
			.min(1),
	})
	.superRefine((datos, ctx) => {
		for (const { indice, esperadoCentimos } of ejemplosQueNoCuadran(datos)) {
			ctx.addIssue({
				code: 'custom',
				path: ['ejemplos', indice, 'totalCentimos'],
				message: `el total no cuadra con los precios: tiene que ser ${esperadoCentimos}`,
			});
		}
	});

const eventos = defineCollection({
	loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/eventos' }),
	schema: ({ image }) =>
		z
			.object({
				nombre: texto,
				marca: z.string().trim().min(1),
				resumen: texto,
				jornadas: z
					.array(
						z.object({
							fecha: fechaDia,
							nombre: texto,
							// Hora de inicio en Madrid. Opcional: sin ella la cuenta atrás de la portada cuenta hasta las 00:00.
							hora: z
								.string()
								.regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'la hora va como HH:MM, por ejemplo "10:30"')
								.optional(),
						}),
					)
					.min(1),
				lugar: z.object({
					nombre: z.string().trim().min(1),
					direccion: z.string().trim(),
					localidad: z.string().trim().min(1),
				}),
				deportes: texto,
				precio: z.object({
					texto: texto,
					confirmado: z.boolean(),
					// En céntimos, entero (1000 = 10 €): la spec 002 cobra con esta cifra.
					importeCentimos: z.int().nonnegative().optional(),
				}),
				inscripcion: z.object({
					apertura: instante,
					// Cierre automático: el que lleva la semilla a la base.
					cierre: instante,
					// Cierre efectivo de la vista pública cuando se publicó, si el webmaster lo cambió (FR-080). Lo usa
					// lo que se calcula al construir; en el navegador manda el de la vista. La semilla no lo lee.
					cierreEfectivo: instante.optional(),
					cerradaAMano: z.boolean().default(false),
					// Vacía, una dirección completa o una ruta de la propia web (`/…`): el portal de inscripción es una ruta.
					url: z.union([z.literal(''), z.url(), z.string().regex(/^\/(?!\/)\S*$/)]).default(''),
				}),
				categorias: z.array(categoria).min(1),
				menus: menus.optional(),
				normas: z.array(texto).optional(),
				// Ruta de la página con la normativa completa, en valenciano.
				rutaNormas: z.string().regex(/^\/(?!\/)\S*$/).optional(),
				preguntas: z.array(z.object({ pregunta: texto, respuesta: texto })).optional(),
				imagenCompartir: image().optional(),
			})
			.superRefine((evento, ctx) => {
				const { inscripcion, precio, jornadas } = evento;
				if (Date.parse(inscripcion.cierre) <= Date.parse(inscripcion.apertura)) {
					ctx.addIssue({
						code: 'custom',
						path: ['inscripcion', 'cierre'],
						message: 'el cierre tiene que ser posterior a la apertura',
					});
				}
				if (inscripcion.cierreEfectivo !== undefined && Date.parse(inscripcion.cierreEfectivo) <= Date.parse(inscripcion.apertura)) {
					ctx.addIssue({
						code: 'custom',
						path: ['inscripcion', 'cierreEfectivo'],
						message: 'el cierre efectivo tiene que ser posterior a la apertura',
					});
				}
				if (precio.importeCentimos !== undefined && !precio.confirmado) {
					ctx.addIssue({
						code: 'custom',
						path: ['precio', 'importeCentimos'],
						message: 'el importe solo se pone con confirmado: true (constitución III)',
					});
				}
				// Las fechas AAAA-MM-DD se ordenan bien como texto.
				const ordenadas = jornadas.every((j, i) => i === 0 || jornadas[i - 1].fecha < j.fecha);
				if (!ordenadas) {
					ctx.addIssue({
						code: 'custom',
						path: ['jornadas'],
						message: 'las jornadas van ordenadas por fecha y sin repetir',
					});
				}
				const ids = evento.categorias.map((cat) => cat.id);
				if (new Set(ids).size !== ids.length) {
					ctx.addIssue({ code: 'custom', path: ['categorias'], message: 'hay ids de categoría repetidos' });
				}
			}),
});

/**
 * PROTOTIPO C-01: una actividad del catálogo por archivo, como los eventos. Solo lo que hace falta para verlo: el
 * esquema definitivo sale de la spec 004 (fotos con texto alternativo, precio, duración, punto de encuentro…).
 */
const actividades = defineCollection({
	loader: glob({ pattern: '*.{yaml,yml}', base: './src/content/actividades' }),
	schema: z.object({
		categoria: z.enum(['activitats', 'rutes', 'sports', 'repte', 'camp', 'aventura']),
		estado: z.enum(['publicada', 'proximament']),
		orden: z.int().positive(),
		nombre: texto,
		frase: texto,
		publico: texto,
		grupo: texto.optional(),
		recorrido: z.array(z.object({ nombre: texto, texto: texto })).optional(),
		temas: z.array(texto).optional(),
		relacionadas: z.array(reference('actividades')).default([]),
	}),
});

export const collections = { eventos, actividades };
