/**
 * Caso de uso «entrar con enlace» (`POST /api/acceso`, T081, US5, contracts/api-publica.md, FR-025 y FR-026).
 *
 * SOLO DE SERVIDOR. Recibe UNA de estas entradas y la resuelve con la RPC `resolver_acceso`:
 *   - `token`: el token de invitación del enlace. No lleva límite por IP: es de 128 bits (research R4).
 *   - `tokenReanudacion`: el enlace de verificación del tutor (FR-104). Tampoco lleva límite. La rama de la base
 *     llega con US11 (T127); hasta entonces la RPC contesta `enlace_no_valido`.
 *
 * Con estas dos entradas la respuesta nunca lleva un token ni el código del equipo: la interfaz ya tiene el suyo.
 * La respuesta es una lista blanca (`equipo`, `formulario`, `admite`, `motivo`): lo demás que devolviera la base
 * no sale de aquí. Un token mal formado no llega a la base: es un enlace no válido.
 * La Function no devuelve texto para la persona, solo códigos (api-publica.md, «Reglas comunes»).
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible, noImplementado } from '../http.ts';
import { repositorioSupabase, type Repositorio, type ResultadoRpc } from '../repositorio.ts';

export interface DependenciasAcceso {
	repositorio: Repositorio;
}

export interface EntradaAcceso {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

/** Los tokens son de 22 caracteres en base64url (research R4); el margen deja pasar los de las pruebas. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;

const MOTIVOS_DE_NO_ADMITIR = new Set(['inscripciones_cerradas', 'equipo_completo']);
const FORMULARIOS = new Set(['adulto', 'tutor']);

function esObjeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** El token limpio de espacios, o `null` si no es un texto con la forma de un token. */
function leerToken(valor: unknown): string | null {
	if (typeof valor !== 'string') {
		return null;
	}
	const token = valor.trim();
	return FORMATO_TOKEN.test(token) ? token : null;
}

type Entrada =
	| { tipo: 'token'; valor: string | null }
	| { tipo: 'tokenReanudacion'; valor: string | null }
	| { tipo: 'codigo'; valor: unknown };

/** Qué entrada trae la petición: exactamente una (api-publica.md), o la respuesta de error que toca. */
function leerEntrada(cuerpo: Record<string, unknown>): { ok: true; entrada: Entrada } | { ok: false; respuesta: Response } {
	const presentes = (['token', 'codigo', 'tokenReanudacion'] as const).filter((nombre) => cuerpo[nombre] !== undefined);
	if (presentes.length === 0) {
		return { ok: false, respuesta: datosMalFormados({ token: 'obligatorio' }) };
	}
	if (presentes.length > 1) {
		// Con dos entradas no se sabe cuál manda: no se elige por la persona.
		return { ok: false, respuesta: datosMalFormados(Object.fromEntries(presentes.map((nombre) => [nombre, 'formato']))) };
	}
	const [nombre] = presentes;
	if (nombre === 'codigo') {
		return { ok: true, entrada: { tipo: 'codigo', valor: cuerpo.codigo } };
	}
	return { ok: true, entrada: { tipo: nombre, valor: leerToken(cuerpo[nombre]) } };
}

/** La respuesta de la RPC como la ve la interfaz, o `null` si no tiene la forma del contrato. */
function aRespuesta(rpc: Extract<ResultadoRpc, { ok: true }>): Record<string, unknown> | null {
	const { equipo, formulario, admite, motivo } = rpc;
	if (!esObjeto(equipo) || typeof equipo.nombre !== 'string' || typeof equipo.categoria !== 'string') {
		return null;
	}
	if (typeof formulario !== 'string' || !FORMULARIOS.has(formulario) || typeof admite !== 'boolean') {
		return null;
	}
	if (admite) {
		return { equipo: { nombre: equipo.nombre, categoria: equipo.categoria }, formulario, admite };
	}
	if (typeof motivo !== 'string' || !MOTIVOS_DE_NO_ADMITIR.has(motivo)) {
		return null;
	}
	return { equipo: { nombre: equipo.nombre, categoria: equipo.categoria }, formulario, admite, motivo };
}

/** Errores de la RPC que tienen texto en la interfaz. Cualquier otro es «servicio caído» (api-publica.md). */
const ERRORES_DE_NEGOCIO = new Set(['enlace_no_valido', 'codigo_no_valido']);

/** `POST /api/acceso`: ver la cabecera del archivo. */
export async function acceso(entrada: EntradaAcceso, dependencias: DependenciasAcceso): Promise<Response> {
	const lectura = leerEntrada(entrada.cuerpo);
	if (!lectura.ok) {
		return lectura.respuesta;
	}
	const { entrada: peticion } = lectura;
	if (peticion.tipo === 'codigo') {
		// La entrada por código llega con US6 (T089).
		return noImplementado();
	}
	if (peticion.valor === null) {
		return errorDeNegocio('enlace_no_valido');
	}

	const rpc = await dependencias.repositorio.resolver_acceso(
		peticion.tipo === 'token' ? { p_token: peticion.valor } : { p_token_reanudacion: peticion.valor },
	);
	if (!rpc.ok) {
		return ERRORES_DE_NEGOCIO.has(rpc.error) ? errorDeNegocio(rpc.error) : noDisponible();
	}
	const respuesta = aRespuesta(rpc);
	return respuesta === null ? noDisponible() : exito(respuesta);
}

/** El caso de uso listo para `manejarApiPublica`: monta el repositorio con la configuración de la petición. */
export function casoAcceso(): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		return acceso(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{ repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }) },
		);
	};
}
