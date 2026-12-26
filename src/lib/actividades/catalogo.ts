/**
 * Reglas entre actividades y lista para el formulario (spec 004, FR-005 y FR-007).
 *
 * El esquema de Astro mira los archivos de uno en uno: no ve dos con el mismo orden ni una relacionada que no existe.
 * Lo comprueba aquí `scripts/actividades/generar-catalogo.ts`, que corre antes de las pruebas y del build.
 */
import { z } from 'astro/zod';
import { type DatosActividad, esquemaActividad } from './esquema.ts';
import { rutaActividad } from './rutas.ts';

export interface ArchivoActividad {
	/** Nombre del archivo, con su extensión. */
	archivo: string;
	/** El YAML ya leído, sin comprobar. */
	contenido: unknown;
}

export interface Actividad {
	id: string;
	data: DatosActividad;
}

/** Una opción de la lista de actividades del formulario. */
export interface OpcionFormulario {
	id: string;
	nombre: { ca: string; es: string };
}

const FORMATO_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CATEGORIAS_CON_PAGINA_PROPIA: readonly string[] = ['activitats', 'rutes'];
const esquema = esquemaActividad(z.string().trim().min(1));

function problemasDelEsquema(archivo: string, error: z.ZodError): string[] {
	return error.issues.map((problema) => `${archivo} · ${problema.path.join('.') || 'archivo'}: ${problema.message}`);
}

function problemasEntreActividades(actividades: { archivo: string; actividad: Actividad }[]): string[] {
	const problemas: string[] = [];
	const archivoPorId = new Map<string, string>();
	const archivoPorOrden = new Map<number, string>();
	const ids = new Set(actividades.map(({ actividad }) => actividad.id));

	for (const { archivo, actividad } of actividades) {
		const { id, data } = actividad;
		if (!FORMATO_ID.test(id)) {
			problemas.push(`${archivo} · nombre del archivo: va en minúsculas, con cifras y guiones`);
		}
		if (archivoPorId.has(id)) {
			problemas.push(`${archivo} · nombre del archivo: el identificador «${id}» ya lo usa ${archivoPorId.get(id)}`);
		}
		if (archivoPorOrden.has(data.orden)) {
			problemas.push(`${archivo} · orden: el ${data.orden} ya lo usa ${archivoPorOrden.get(data.orden)}`);
		}
		archivoPorId.set(id, archivo);
		archivoPorOrden.set(data.orden, archivo);

		for (const relacionada of data.relacionadas) {
			if (relacionada === id) {
				problemas.push(`${archivo} · relacionadas: no puede estar ella misma`);
			} else if (!ids.has(relacionada)) {
				problemas.push(`${archivo} · relacionadas: no existe «${relacionada}»`);
			}
		}
		if (data.estado === 'publicada') {
			if (CATEGORIAS_CON_PAGINA_PROPIA.includes(data.categoria) && data.relacionadas.length === 0) {
				problemas.push(`${archivo} · relacionadas: su página necesita al menos una`);
			}
			if (rutaActividad('ca', actividad) === null) {
				problemas.push(`${archivo} · categoria: «${data.categoria}» no tiene página; déjala en «proximament» o dale una en src/lib/actividades/rutas.ts`);
			}
		}
	}
	return problemas;
}

/**
 * Comprueba todos los archivos y devuelve las actividades en el orden de la web.
 * @throws Error con todos los problemas, uno por línea, con su archivo y su campo.
 */
export function comprobarActividades(archivos: readonly ArchivoActividad[]): Actividad[] {
	if (archivos.length === 0) {
		throw new Error('No hay ninguna actividad en src/content/actividades/.');
	}
	const problemas: string[] = [];
	const validas: { archivo: string; actividad: Actividad }[] = [];
	for (const { archivo, contenido } of archivos) {
		const resultado = esquema.safeParse(contenido);
		if (resultado.success) {
			validas.push({ archivo, actividad: { id: archivo.replace(/\.ya?ml$/, ''), data: resultado.data } });
		} else {
			problemas.push(...problemasDelEsquema(archivo, resultado.error));
		}
	}
	// Con un archivo mal, «no existe esa relacionada» sería un falso problema: antes se arregla el archivo.
	if (problemas.length === 0) {
		problemas.push(...problemasEntreActividades(validas));
	}
	if (problemas.length > 0) {
		throw new Error(problemas.join('\n'));
	}
	return validas.map(({ actividad }) => actividad).sort((a, b) => a.data.orden - b.data.orden);
}

/** Las actividades que se pueden pedir en el formulario: las publicadas. «No ho sé / altra» la añade el formulario. */
export function opcionesFormulario(actividades: readonly Actividad[]): OpcionFormulario[] {
	return actividades.filter(({ data }) => data.estado === 'publicada').map(({ id, data }) => ({ id, nombre: data.nombre }));
}
