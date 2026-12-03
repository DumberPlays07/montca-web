/**
 * Cliente de las RPC de Postgres (research R1, contracts/rpc-base-de-datos.md).
 *
 * SOLO DE SERVIDOR: usa la clave `service_role`, que no puede llegar al navegador. Es la única
 * frontera entre las Functions y la base: cada operación llama a `POST {SUPABASE_URL}/rest/v1/rpc/<nombre>`
 * y es una transacción en la base.
 *
 * Misma forma que `src/lib/eventos/fuente-supabase.ts`: `fetch` con tiempo máximo y sin lanzar. Un
 * fallo de transporte (sin red, tiempo agotado, HTTP de error, respuesta sin forma) vuelve como
 * `{ ok: false, error: 'no_disponible' }` y no se escribe nada en ningún registro: el detalle podría
 * llevar datos personales o la clave (FR-091).
 *
 * Los nombres de los parámetros de cada RPC (`p_...`) los fija la migración de esa RPC; hasta
 * entonces el tipo de los parámetros es abierto y cada caso de uso los documenta.
 */

import { limitarTiempo } from '../tiempo-maximo.ts';

/** Las RPC que llaman las Functions (las purgas las ejecuta `pg_cron`, no la web). */
export const NOMBRES_RPC = [
	// Públicas
	'crear_equipo',
	'registrar_intento',
	'resolver_acceso',
	'estado_verificacion',
	'inscribir_jugador_adulto',
	'inscribir_menor',
	'verificar_inscripcion',
	'renovar_codigo',
	'panel_capitan',
	'recuperar_gestion',
	// De administración
	'admin_es_webmaster',
	'admin_panel',
	'admin_sin_imagen',
	'admin_detalle_jugador',
	'admin_marcar_pago',
	'admin_renombrar_equipo',
	'admin_sacar_jugador',
	'admin_borrar_equipo',
	'admin_cambiar_inscripciones',
	'admin_borrar_datos_inscripcion',
	'admin_borrar_registros_autorizacion',
	'admin_correos_fallidos',
	// De tareas programadas
	'encolar_recordatorios',
	'reclamar_correos',
	'marcar_correo',
	'avisos_borrado_vencidos',
	'marcar_aviso_borrado',
] as const;

export type NombreRpc = (typeof NOMBRES_RPC)[number];

export type ParametrosRpc = Readonly<Record<string, unknown>>;

/** `{ ok: true, ... }` o `{ ok: false, error }`, como devuelven todas las RPC (contrato, «Convenciones»). */
export type ResultadoRpc = { ok: true; [clave: string]: unknown } | { ok: false; error: string; [clave: string]: unknown };

/** Una operación por RPC. */
export type Repositorio = {
	readonly [nombre in NombreRpc]: (parametros?: ParametrosRpc) => Promise<ResultadoRpc>;
};

export interface ConfiguracionRepositorio {
	/** `SUPABASE_URL`. */
	url: string;
	/** `SUPABASE_SERVICE_ROLE_KEY`. */
	claveServicio: string;
	/** Solo para las pruebas: por defecto, el `fetch` del entorno. */
	peticion?: typeof fetch;
}

/** Tiempo máximo de una RPC: las Functions tienen un límite de pocos segundos. */
const TIEMPO_MAXIMO_MS = 8_000;

const NO_DISPONIBLE: ResultadoRpc = { ok: false, error: 'no_disponible' };

export function repositorioSupabase(configuracion: ConfiguracionRepositorio): Repositorio {
	const base = configuracion.url.trim().replace(/\/+$/, '');

	async function llamar(nombre: NombreRpc, parametros: ParametrosRpc): Promise<ResultadoRpc> {
		const peticion = configuracion.peticion ?? fetch;
		const tiempo = limitarTiempo(TIEMPO_MAXIMO_MS);
		try {
			const respuesta = await peticion(`${base}/rest/v1/rpc/${nombre}`, {
				method: 'POST',
				headers: {
					apikey: configuracion.claveServicio,
					Authorization: `Bearer ${configuracion.claveServicio}`,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(parametros),
				signal: tiempo.signal,
			});
			if (!respuesta.ok) {
				return NO_DISPONIBLE;
			}
			return aResultado(await respuesta.json());
		} catch {
			// Sin red, tiempo agotado o JSON roto: el repositorio no lanza (como `fuente-supabase.ts`).
			return NO_DISPONIBLE;
		} finally {
			tiempo.cancelar();
		}
	}

	const operaciones = {} as Record<NombreRpc, Repositorio[NombreRpc]>;
	for (const nombre of NOMBRES_RPC) {
		operaciones[nombre] = (parametros = {}) => llamar(nombre, parametros);
	}
	return operaciones;
}

/** El cuerpo como `ResultadoRpc`, o «no disponible» si no tiene la forma del contrato. */
function aResultado(cuerpo: unknown): ResultadoRpc {
	if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
		return NO_DISPONIBLE;
	}
	const { ok, error } = cuerpo as Record<string, unknown>;
	if (ok === true) {
		return cuerpo as ResultadoRpc;
	}
	if (ok === false && typeof error === 'string' && error !== '') {
		return cuerpo as ResultadoRpc;
	}
	return NO_DISPONIBLE;
}
