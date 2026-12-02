/**
 * Caso de uso «entrar con enlace o código» (`POST /api/acceso`, T081 y T089, US5 y US6, contracts/api-publica.md,
 * FR-025 a FR-028).
 *
 * SOLO DE SERVIDOR. Recibe UNA de estas entradas y la resuelve con la RPC `resolver_acceso`:
 *   - `token`: el token de invitación del enlace. No lleva límite por IP: es de 128 bits (research R4).
 *   - `codigo`: el código de equipo de 6 cifras, con o sin espacios («123 456»). **Es la única ruta que lo acepta**
 *     (FR-028): lo canjea por el token de invitación, que va en la respuesta como `token`. Antes de mirarlo se
 *     llama a `registrar_intento` (10 intentos cada 10 minutos por IP): pasado el límite, `limite_intentos` sin
 *     resolver nada, así que el frenado no dice si algún código existe. Un código mal formado (no son 6 cifras) es
 *     un error de campo y no gasta ningún intento. Se trata siempre como texto: «004217» conserva sus ceros.
 *   - `tokenReanudacion`: el enlace de verificación del tutor (FR-104). Tampoco lleva límite. En la base
 *     solo entra mientras la inscripción está pendiente y dentro de las 48 horas, siempre al formulario del tutor.
 *
 * Con las entradas por token la respuesta nunca lleva un token ni el código del equipo: la interfaz ya tiene el suyo.
 * Con el código lleva solo `token` (el de invitación). La respuesta es una lista blanca (`equipo`, `formulario`,
 * `admite`, `motivo` y, con código, `token`): lo demás que devolviera la base, como el código o el token de gestión,
 * no sale de aquí. Un token mal formado no llega a la base: es un enlace no válido.
 * La Function no devuelve texto para la persona, solo códigos (api-publica.md, «Reglas comunes»).
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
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

const ACCION_LIMITE = 'codigo_equipo';
/** Si la base no dice cuánto falta para la ventana siguiente: la ventana de este límite es de 10 minutos. */
const ESPERA_POR_DEFECTO_SEGUNDOS = 600;
/** Los espacios (también el sin salto, que aparece al pegar desde un móvil) no son parte del código. */
const ESPACIOS = /\s/g;
const FORMATO_CODIGO = /^[0-9]{6}$/;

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

/** El código sin espacios, o `null` si no son exactamente 6 cifras. Siempre texto: un número perdería los ceros. */
function leerCodigo(valor: unknown): string | null {
	if (typeof valor !== 'string') {
		return null;
	}
	const codigo = valor.replace(ESPACIOS, '');
	return FORMATO_CODIGO.test(codigo) ? codigo : null;
}

type Entrada =
	| { tipo: 'token'; valor: string | null }
	| { tipo: 'tokenReanudacion'; valor: string | null }
	| { tipo: 'codigo'; valor: string | null };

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
		return { ok: true, entrada: { tipo: 'codigo', valor: leerCodigo(cuerpo.codigo) } };
	}
	return { ok: true, entrada: { tipo: nombre, valor: leerToken(cuerpo[nombre]) } };
}

/**
 * La respuesta de la RPC como la ve la interfaz, o `null` si no tiene la forma del contrato. Con `conCanje`
 * (entrada por código) exige el token de invitación y lo devuelve como `token`; sin él, nunca lo devuelve.
 */
function aRespuesta(rpc: Extract<ResultadoRpc, { ok: true }>, conCanje: boolean): Record<string, unknown> | null {
	const { equipo, formulario, admite, motivo, token_invitacion: tokenInvitacion } = rpc;
	if (!esObjeto(equipo) || typeof equipo.nombre !== 'string' || typeof equipo.categoria !== 'string') {
		return null;
	}
	if (typeof formulario !== 'string' || !FORMULARIOS.has(formulario) || typeof admite !== 'boolean') {
		return null;
	}
	const base = { equipo: { nombre: equipo.nombre, categoria: equipo.categoria }, formulario, admite };
	let canje: { token: string } | Record<string, never> = {};
	if (conCanje) {
		const token = leerToken(tokenInvitacion);
		if (token === null) {
			return null;
		}
		canje = { token };
	}
	if (admite) {
		return { ...base, ...canje };
	}
	if (typeof motivo !== 'string' || !MOTIVOS_DE_NO_ADMITIR.has(motivo)) {
		return null;
	}
	return { ...base, motivo, ...canje };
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
		return resolverCodigo(peticion.valor, entrada.ipHash, dependencias);
	}
	if (peticion.valor === null) {
		return errorDeNegocio('enlace_no_valido');
	}

	const rpc = await dependencias.repositorio.resolver_acceso(
		peticion.tipo === 'token' ? { p_token: peticion.valor } : { p_token_reanudacion: peticion.valor },
	);
	return respuestaDeLaRpc(rpc, false);
}

function respuestaDeLaRpc(rpc: ResultadoRpc, conCanje: boolean): Response {
	if (!rpc.ok) {
		return ERRORES_DE_NEGOCIO.has(rpc.error) ? errorDeNegocio(rpc.error) : noDisponible();
	}
	const respuesta = aRespuesta(rpc, conCanje);
	return respuesta === null ? noDisponible() : exito(respuesta);
}

/**
 * La entrada por código: primero el límite (cuenta este intento), después el código. `registrar_intento` va antes
 * para que un código inexistente gaste intentos igual que uno válido y el frenado no distinga entre los dos.
 */
async function resolverCodigo(codigo: string | null, ipHash: string, dependencias: DependenciasAcceso): Promise<Response> {
	if (codigo === null) {
		return datosMalFormados({ codigo: 'formato' });
	}
	if (ipHash.trim() === '') {
		return noDisponible();
	}
	const limite = await dependencias.repositorio.registrar_intento({ p_ip_hash: ipHash, p_accion: ACCION_LIMITE, p_contar: true });
	if (!limite.ok) {
		return noDisponible();
	}
	if (limite.permitido === false) {
		const espera = Number(limite.reintentar_en);
		return errorDeNegocio('limite_intentos', {
			reintentarEnSegundos: Number.isFinite(espera) && espera > 0 ? espera : ESPERA_POR_DEFECTO_SEGUNDOS,
		});
	}
	return respuestaDeLaRpc(await dependencias.repositorio.resolver_acceso({ p_codigo: codigo }), true);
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
