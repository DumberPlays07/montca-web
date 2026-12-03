/**
 * Lectura de la configuración de las Functions desde variables de entorno (research R11).
 *
 * SOLO DE SERVIDOR. Separada de `http.ts` para que cada endpoint diga qué necesita (`iban`,
 * `correo`) y las Functions respondan `503 no_disponible` si falta algo imprescindible.
 *
 * El resultado de fallo lleva solo los NOMBRES de lo que falta, nunca un valor: así se puede
 * registrar o devolver sin filtrar secretos (FR-091).
 */
import type { Entorno } from './codigos.ts';

export type NombreProveedorCorreo = 'brevo' | 'memoria' | 'consola';

export interface ConfiguracionCorreo {
	proveedor: NombreProveedorCorreo;
	apiKey: string;
	remitente: string;
	responderA: string;
}

export interface Configuracion {
	/** Sin barra final. */
	supabaseUrl: string;
	claveServicio: string;
	/** `null` si el endpoint no lo exigió. */
	iban: string | null;
	/** `null` si el endpoint no exigió correo. */
	correo: ConfiguracionCorreo | null;
	/** Clave pública del proyecto (`PUBLIC_SUPABASE_ANON_KEY`), para Supabase Auth. `null` si el endpoint no la exigió. */
	clavePublica: string | null;
}

export interface Requisitos {
	/** Endpoints que crean o completan una inscripción: sin IBAN no hay C4 ni C5 (FR-060). */
	iban?: boolean;
	correo?: boolean;
	/** El panel de webmaster: la sesión pasa por Supabase Auth, que pide la clave pública (research R9). */
	auth?: boolean;
}

export type ResultadoConfiguracion =
	| { ok: true; configuracion: Configuracion }
	| { ok: false; faltan: string[] };

const PROVEEDORES: readonly NombreProveedorCorreo[] = ['brevo', 'memoria', 'consola'];
/** Los proveedores de pruebas no pueden estar en producción (contracts/correos.md). */
const PROVEEDORES_SOLO_DESARROLLO: readonly NombreProveedorCorreo[] = ['memoria', 'consola'];

function valor(entorno: Entorno, nombre: string): string {
	return (entorno[nombre] ?? '').trim();
}

/** Lee y valida la configuración; `faltan` va en el orden en que se comprueba. */
export function leerConfiguracion(entorno: Entorno, requisitos: Requisitos = {}): ResultadoConfiguracion {
	const faltan: string[] = [];
	for (const nombre of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'IP_HASH_PEPPER', 'CODIGO_HASH_PEPPER']) {
		if (valor(entorno, nombre) === '') {
			faltan.push(nombre);
		}
	}

	const iban = valor(entorno, 'IBAN_ASOCIACION');
	if (requisitos.iban && iban === '') {
		faltan.push('IBAN_ASOCIACION');
	}

	const clavePublica = valor(entorno, 'PUBLIC_SUPABASE_ANON_KEY');
	if (requisitos.auth && clavePublica === '') {
		faltan.push('PUBLIC_SUPABASE_ANON_KEY');
	}

	let correo: ConfiguracionCorreo | null = null;
	if (requisitos.correo) {
		correo = leerCorreo(entorno, faltan);
	}

	if (faltan.length > 0) {
		return { ok: false, faltan };
	}
	return {
		ok: true,
		configuracion: {
			supabaseUrl: valor(entorno, 'SUPABASE_URL').replace(/\/+$/, ''),
			claveServicio: valor(entorno, 'SUPABASE_SERVICE_ROLE_KEY'),
			iban: iban === '' ? null : iban,
			correo,
			clavePublica: requisitos.auth ? clavePublica : null,
		},
	};
}

function leerCorreo(entorno: Entorno, faltan: string[]): ConfiguracionCorreo | null {
	const proveedor = valor(entorno, 'CORREO_PROVEEDOR') as NombreProveedorCorreo;
	const esConocido = PROVEEDORES.includes(proveedor);
	const esProduccion = valor(entorno, 'CONTEXT') === 'production';
	if (!esConocido || (esProduccion && PROVEEDORES_SOLO_DESARROLLO.includes(proveedor))) {
		faltan.push('CORREO_PROVEEDOR');
		return null;
	}
	if (proveedor === 'brevo') {
		for (const nombre of ['CORREO_API_KEY', 'CORREO_REMITENTE', 'CORREO_RESPONDER_A']) {
			if (valor(entorno, nombre) === '') {
				faltan.push(nombre);
			}
		}
	}
	return {
		proveedor,
		apiKey: valor(entorno, 'CORREO_API_KEY'),
		remitente: valor(entorno, 'CORREO_REMITENTE'),
		responderA: valor(entorno, 'CORREO_RESPONDER_A'),
	};
}
