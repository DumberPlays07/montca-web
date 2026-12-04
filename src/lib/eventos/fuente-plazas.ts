/**
 * Frontera entre la interfaz de la página del evento y los datos de las plazas (C-04, HU-19).
 * Contrato en `specs/001-eventos-torneo/contracts/fuente-plazas.md`.
 *
 * La interfaz solo conoce `FuentePlazas`. Qué implementación se usa lo decide la variable
 * `PUBLIC_FUENTE_PLAZAS`, que vale `ninguna` por defecto:
 *
 * - `ninguna`: producción antes de que exista la consulta pública. No hay fuente y el bloque
 *   de plazas no sale.
 * - `prueba`: recuentos inventados que la página incrusta al construirse (solo local y vistas previas).
 * - `supabase`: la consulta pública `plazas_por_categoria` (ver `fuente-supabase.ts`).
 *
 * Este archivo lo carga el navegador, así que no importa `datos-prueba.ts`: los datos de prueba
 * solo existen en el servidor, al construir.
 */
import { fuenteSupabase } from './fuente-supabase.ts';

/** Equipos que ocupan plaza en una categoría. Es todo lo que la parte pública sabe de los equipos. */
export interface PlazasCategoria {
	categoria: string;
	equiposActuales: number;
}

/** Estado global de las inscripciones según la base (US18, FR-080). */
export interface EstadoRemoto {
	/** Incluye el cierre y la reapertura a mano de un webmaster (HU-16). */
	inscripcionesAbiertas: boolean;
	/** Instante ISO con diferencia horaria: el cierre efectivo (HU-16 crit. 3). */
	cierreEfectivo: string;
}

export type ResultadoPlazas =
	| { tipo: 'sin-fuente' }
	| { tipo: 'ok'; plazas: PlazasCategoria[]; estado: EstadoRemoto }
	| { tipo: 'error' };

export interface FuentePlazas {
	/** Equipos que ocupan plaza por categoría y estado de las inscripciones. Nunca lanza: los fallos vuelven como `{ tipo: 'error' }`. */
	obtenerPlazas(evento: string): Promise<ResultadoPlazas>;
}

export type NombreFuente = 'ninguna' | 'prueba' | 'supabase';

/** Variables de entorno que miran estas funciones. `CONTEXT` solo existe al construir en Netlify. */
export interface EntornoFuente {
	PUBLIC_FUENTE_PLAZAS?: string;
	PUBLIC_SUPABASE_URL?: string;
	PUBLIC_SUPABASE_ANON_KEY?: string;
	/** Spec 002: `real` (por defecto) o `prueba`, el cliente de inscripciones con respuestas de ejemplo. */
	PUBLIC_INSCRIPCIONES_MODO?: string;
	/** Spec 002: proveedor de correo de las Functions (`brevo`, `memoria` o `consola`). */
	CORREO_PROVEEDOR?: string;
	CONTEXT?: string;
}

/** Lo único que necesita `fuenteIncrustada` de la página (el `document` del navegador lo cumple). */
export interface PaginaConPlazas {
	querySelector(selector: string): { textContent: string | null } | null;
}

const FUENTES: NombreFuente[] = ['ninguna', 'prueba', 'supabase'];

/** Valor de `CONTEXT` con el que Netlify construye la web publicada. */
const CONTEXTO_PRODUCCION = 'production';

const MODOS_INSCRIPCIONES = ['real', 'prueba'];
/** Proveedores de correo que no envían nada de verdad (contracts/correos.md). */
const PROVEEDORES_CORREO_SOLO_DESARROLLO = ['memoria', 'consola'];

export const fuenteNinguna: FuentePlazas = {
	async obtenerPlazas() {
		return { tipo: 'sin-fuente' };
	},
};

/**
 * Lee `{ plazas, estado }` de `<script type="application/json" data-plazas-publicas="<evento>">`,
 * que la página deja al construirse solo con la fuente `prueba`.
 */
export function fuenteIncrustada(pagina: PaginaConPlazas): FuentePlazas {
	return {
		async obtenerPlazas(evento) {
			const etiqueta = pagina.querySelector(`script[data-plazas-publicas="${evento}"]`);
			if (etiqueta === null) {
				return { tipo: 'sin-fuente' };
			}
			try {
				const datos: unknown = JSON.parse(etiqueta.textContent ?? '');
				const { plazas, estado } = (datos ?? {}) as Record<string, unknown>;
				if (!Array.isArray(plazas) || !plazas.every(esPlazasCategoria) || !esEstadoRemoto(estado)) {
					return { tipo: 'error' };
				}
				return { tipo: 'ok', plazas, estado };
			} catch {
				// Un JSON roto no debe romper la página: se avisa con una línea (FR-028).
				return { tipo: 'error' };
			}
		},
	};
}

/** Verdadero si `dato` tiene la forma de `PlazasCategoria`, con un recuento entero y no negativo. */
function esPlazasCategoria(dato: unknown): dato is PlazasCategoria {
	if (typeof dato !== 'object' || dato === null) {
		return false;
	}
	const plazas = dato as Record<string, unknown>;
	return (
		typeof plazas.categoria === 'string' &&
		typeof plazas.equiposActuales === 'number' &&
		Number.isInteger(plazas.equiposActuales) &&
		plazas.equiposActuales >= 0
	);
}

/** Fecha y hora ISO con diferencia horaria: sin ella, el instante dependería del reloj de cada visitante. */
const INSTANTE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Verdadero si `dato` es un `EstadoRemoto` con un cierre que se puede interpretar. */
export function esEstadoRemoto(dato: unknown): dato is EstadoRemoto {
	if (typeof dato !== 'object' || dato === null) {
		return false;
	}
	const { inscripcionesAbiertas, cierreEfectivo } = dato as Record<string, unknown>;
	return (
		typeof inscripcionesAbiertas === 'boolean' &&
		typeof cierreEfectivo === 'string' &&
		INSTANTE_ISO.test(cierreEfectivo) &&
		!Number.isNaN(Date.parse(cierreEfectivo))
	);
}

/**
 * Fuente que pide el entorno. Sin variable, `ninguna`.
 * @throws Error si el valor no es una fuente conocida: un fallo al escribirlo no debe pasar en silencio.
 */
export function nombreDeFuente(entorno: EntornoFuente): NombreFuente {
	const valor = (entorno.PUBLIC_FUENTE_PLAZAS ?? '').trim();
	if (valor === '') {
		return 'ninguna';
	}
	if (!FUENTES.includes(valor as NombreFuente)) {
		throw new Error(
			`PUBLIC_FUENTE_PLAZAS vale "${valor}" y solo puede ser ${FUENTES.join(', ')}. ` +
				'Sin definirla vale "ninguna".',
		);
	}
	return valor as NombreFuente;
}

/**
 * Comprueba el entorno al construir la web y devuelve la fuente elegida.
 * @throws Error con `prueba` en producción (los datos de prueba nunca se publican, FR-035) o
 *   con `supabase` sin URL o sin clave pública. También, en producción, con un proveedor de correo
 *   de pruebas o el cliente de inscripciones en modo `prueba` (spec 002); un modo desconocido falla en
 *   cualquier entorno.
 */
export function validarEntornoFuente(entorno: EntornoFuente): NombreFuente {
	const nombre = nombreDeFuente(entorno);
	if (nombre === 'prueba' && entorno.CONTEXT === CONTEXTO_PRODUCCION) {
		throw new Error(
			'PUBLIC_FUENTE_PLAZAS=prueba no se puede usar al construir la web de producción ' +
				`(CONTEXT=${CONTEXTO_PRODUCCION}): los datos de prueba nunca se publican. ` +
				'Quita la variable en Netlify o ponla en "ninguna".',
		);
	}
	validarEntornoInscripciones(entorno);
	if (nombre === 'supabase') {
		for (const variable of ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY'] as const) {
			if ((entorno[variable] ?? '').trim() === '') {
				throw new Error(`PUBLIC_FUENTE_PLAZAS=supabase necesita ${variable}. Se configura en Netlify, no en el repositorio.`);
			}
		}
	}
	return nombre;
}

/**
 * Lo que de la spec 002 (inscripciones) no puede llegar a producción: el correo `memoria` o `consola`
 * (no envían nada) y el cliente en modo `prueba` (respuestas inventadas).
 */
function validarEntornoInscripciones(entorno: EntornoFuente): void {
	const modo = (entorno.PUBLIC_INSCRIPCIONES_MODO ?? '').trim();
	if (modo !== '' && !MODOS_INSCRIPCIONES.includes(modo)) {
		throw new Error(
			`PUBLIC_INSCRIPCIONES_MODO vale "${modo}" y solo puede ser ${MODOS_INSCRIPCIONES.join(', ')}. ` +
				'Sin definirla vale "real".',
		);
	}
	if (entorno.CONTEXT !== CONTEXTO_PRODUCCION) {
		return;
	}
	if (modo === 'prueba') {
		throw new Error(
			'PUBLIC_INSCRIPCIONES_MODO=prueba no se puede usar al construir la web de producción ' +
				`(CONTEXT=${CONTEXTO_PRODUCCION}): las respuestas de ejemplo nunca se publican. ` +
				'Quita la variable en Netlify o ponla en "real".',
		);
	}
	const proveedor = (entorno.CORREO_PROVEEDOR ?? '').trim();
	if (PROVEEDORES_CORREO_SOLO_DESARROLLO.includes(proveedor)) {
		throw new Error(
			`CORREO_PROVEEDOR=${proveedor} no se puede usar al construir la web de producción ` +
				`(CONTEXT=${CONTEXTO_PRODUCCION}): no envía ningún correo. Pon "brevo" en Netlify.`,
		);
	}
}

/** La implementación de `FuentePlazas` que pide el entorno. Con una fuente desconocida, lanza (ver `nombreDeFuente`). */
export function elegirFuente(entorno: EntornoFuente, pagina: PaginaConPlazas): FuentePlazas {
	switch (nombreDeFuente(entorno)) {
		case 'prueba':
			return fuenteIncrustada(pagina);
		case 'supabase':
			return fuenteSupabase({
				url: entorno.PUBLIC_SUPABASE_URL ?? '',
				clavePublica: entorno.PUBLIC_SUPABASE_ANON_KEY ?? '',
			});
		default:
			return fuenteNinguna;
	}
}
