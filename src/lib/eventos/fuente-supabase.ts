/**
 * Fuente de plazas de Supabase (C-04, HU-19): lee la consulta pública `plazas_por_categoria`,
 * que devuelve por categoría y evento el recuento y, repetidos en cada fila, el estado global de las
 * inscripciones y su cierre efectivo (`specs/001-eventos-torneo/contracts/vista-publica.md`).
 *
 * La vista la crea la spec 002. Con `PUBLIC_FUENTE_PLAZAS=ninguna`, esta fuente no se usa.
 */
import { type EstadoRemoto, type FuentePlazas, type PlazasCategoria, esEstadoRemoto } from './fuente-plazas.ts';
import { limitarTiempo } from '../tiempo-maximo.ts';

export interface ConfiguracionSupabase {
	url: string;
	clavePublica: string;
	/** Solo para las pruebas: por defecto, el `fetch` del entorno. */
	peticion?: typeof fetch;
}

/** Nombre previsto de la vista pública (la crea la spec de inscripciones). */
const CONSULTA_PLAZAS = 'plazas_por_categoria';

/** Tiempo máximo de la petición: pasado, la página muestra el aviso en vez de esperar (FR-028). */
const TIEMPO_MAXIMO_MS = 8_000;

export function fuenteSupabase(configuracion: ConfiguracionSupabase): FuentePlazas {
	return {
		async obtenerPlazas(evento) {
			const peticion = configuracion.peticion ?? fetch;
			const base = configuracion.url.trim().replace(/\/+$/, '');
			const direccion = `${base}/rest/v1/${CONSULTA_PLAZAS}?evento=eq.${encodeURIComponent(evento)}&select=categoria,equipos_actuales,inscripciones_abiertas,cierre_efectivo`;
			const tiempo = limitarTiempo(TIEMPO_MAXIMO_MS);
			try {
				const respuesta = await peticion(direccion, {
					headers: {
						apikey: configuracion.clavePublica,
						Authorization: `Bearer ${configuracion.clavePublica}`,
					},
					signal: tiempo.signal,
				});
				if (!respuesta.ok) {
					return { tipo: 'error' };
				}
				const filas: unknown = await respuesta.json();
				const plazas = aPlazas(filas);
				const estado = plazas === null ? null : aEstado(filas as Record<string, unknown>[]);
				return plazas === null || estado === null ? { tipo: 'error' } : { tipo: 'ok', plazas, estado };
			} catch {
				// Sin red, tiempo agotado o JSON roto: el contrato dice que la fuente no lanza (FR-028).
				return { tipo: 'error' };
			} finally {
				tiempo.cancelar();
			}
		},
	};
}

/** Las filas de la consulta como `PlazasCategoria[]`, o `null` si alguna no tiene la forma esperada. */
function aPlazas(filas: unknown): PlazasCategoria[] | null {
	if (!Array.isArray(filas)) {
		return null;
	}
	const plazas: PlazasCategoria[] = [];
	for (const fila of filas) {
		if (typeof fila !== 'object' || fila === null) {
			return null;
		}
		const { categoria, equipos_actuales: equiposActuales } = fila as Record<string, unknown>;
		if (typeof categoria !== 'string' || !Number.isInteger(equiposActuales) || (equiposActuales as number) < 0) {
			return null;
		}
		plazas.push({ categoria, equiposActuales: equiposActuales as number });
	}
	return plazas;
}

/**
 * El estado global, que la consulta repite en cada fila. `null` si no hay filas, si alguna fila no lo trae
 * bien o si no coinciden: la página enseña el aviso en vez de inventar un estado.
 */
function aEstado(filas: Record<string, unknown>[]): EstadoRemoto | null {
	if (filas.length === 0) {
		return null;
	}
	const { inscripciones_abiertas: inscripcionesAbiertas, cierre_efectivo: cierreEfectivo } = filas[0];
	const iguales = filas.every(
		(fila) => fila.inscripciones_abiertas === inscripcionesAbiertas && fila.cierre_efectivo === cierreEfectivo,
	);
	const estado = { inscripcionesAbiertas, cierreEfectivo };
	return iguales && esEstadoRemoto(estado) ? estado : null;
}
