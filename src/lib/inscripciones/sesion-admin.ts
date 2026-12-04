/**
 * Sesión del webmaster en el panel (T147 y T150, US14, contracts/api-admin.md «Sesión», research R9, FR-064, FR-109).
 *
 * SOLO DE SERVIDOR. El acceso pasa por la Function: la contraseña y el código TOTP llegan aquí y se mandan a Supabase
 * Auth con la clave pública; los tokens que devuelve Auth se guardan en dos cookies `HttpOnly; Secure;
 * SameSite=Strict; Path=/api/admin` y nunca van en el cuerpo de una respuesta. Cada petición del panel valida el
 * token con Auth, exige el segundo paso (`aal2`) y comprueba la tabla `webmaster` (RPC `admin_es_webmaster`).
 *
 * Supabase Auth, sin `supabase-js` (constitución VI): las rutas HTTP del servidor de Auth, según su especificación
 * OpenAPI (https://raw.githubusercontent.com/supabase/auth/master/openapi.yaml, leída el 03/12/2026) y las guías de
 * MFA (https://supabase.com/docs/guides/auth/auth-mfa/totp, https://supabase.com/docs/reference/javascript/auth-mfa-enroll
 * y https://supabase.com/docs/guides/auth/jwt-fields para el claim `aal`), comprobadas contra la pila local:
 *   POST   /auth/v1/token?grant_type=password       { email, password }  → access_token, refresh_token (aal1)
 *   POST   /auth/v1/token?grant_type=refresh_token  { refresh_token }    → tokens nuevos (mismo nivel)
 *   GET    /auth/v1/user                            Bearer               → id y `factors` (no viene si no hay)
 *   POST   /auth/v1/factors                         { factor_type: totp } → id, totp: { qr_code, secret, uri }
 *   DELETE /auth/v1/factors/{id}                    Bearer               → borra un factor (sin verificar, con aal1)
 *   POST   /auth/v1/factors/{id}/challenge          {}                   → id del desafío
 *   POST   /auth/v1/factors/{id}/verify             { challenge_id, code } → tokens nuevos con aal2
 *   POST   /auth/v1/logout                          Bearer               → revoca la sesión
 * Contraseña mala o usuario inexistente: `400 invalid_credentials`; código TOTP malo: `422 mfa_verification_failed`.
 *
 * Nada de lo que pasa por aquí (contraseña, código, tokens, secreto TOTP, cookies) se escribe en ningún registro ni
 * en ningún error: el registro técnico solo lleva el endpoint, el código de error y la duración (FR-091).
 */
import { errorDeNegocio, exito, noDisponible } from './http.ts';
import { cadena, texto } from './lectura-peticion.ts';
import { contarIntento } from './limite-intentos.ts';
import type { Repositorio } from './repositorio.ts';
import { limitarTiempo } from '../tiempo-maximo.ts';

// ---------------------------------------------------------------------------------------------
// Cookies
// ---------------------------------------------------------------------------------------------

export const COOKIE_ACCESO = 'montca_admin_acceso';
export const COOKIE_REFRESCO = 'montca_admin_refresco';
/**
 * Cookies de sesión del navegador (sin `Max-Age`): desaparecen al cerrarlo. Sin `Domain`, solo valen para el sitio
 * que las puso; con `Path=/api/admin`, solo viajan a la API del panel.
 */
const ATRIBUTOS = 'Path=/api/admin; HttpOnly; Secure; SameSite=Strict';

export interface Tokens {
	acceso: string;
	refresco: string;
}

export function cookiesDeSesion(tokens: Tokens): string[] {
	return [`${COOKIE_ACCESO}=${tokens.acceso}; ${ATRIBUTOS}`, `${COOKIE_REFRESCO}=${tokens.refresco}; ${ATRIBUTOS}`];
}

export function cookiesBorradas(): string[] {
	return [`${COOKIE_ACCESO}=; ${ATRIBUTOS}; Max-Age=0`, `${COOKIE_REFRESCO}=; ${ATRIBUTOS}; Max-Age=0`];
}

/** La cabecera `Cookie` como objeto. Un valor puede llevar `=` (los JWT no, pero no se supone). */
export function leerCookies(cabecera: string | null): Record<string, string> {
	const cookies: Record<string, string> = {};
	for (const trozo of (cabecera ?? '').split(';')) {
		const igual = trozo.indexOf('=');
		if (igual > 0) {
			cookies[trozo.slice(0, igual).trim()] = trozo.slice(igual + 1).trim();
		}
	}
	return cookies;
}

/** La misma respuesta con las cookies añadidas. */
export function conCookies(respuesta: Response, cookies: readonly string[]): Response {
	if (cookies.length === 0) {
		return respuesta;
	}
	const cabeceras = new Headers(respuesta.headers);
	for (const cookie of cookies) {
		cabeceras.append('set-cookie', cookie);
	}
	return new Response(respuesta.body, { status: respuesta.status, headers: cabeceras });
}

// ---------------------------------------------------------------------------------------------
// Cliente de Supabase Auth
// ---------------------------------------------------------------------------------------------

/** `rechazado`: Auth ha dicho que no (credenciales, token, código). `no_disponible`: no se ha podido preguntar. */
export type ResultadoAuth<T> = { ok: true; datos: T } | { ok: false; motivo: 'rechazado' | 'no_disponible' };

export interface FactorAuth {
	id: string;
	/** `totp`, `phone`, `webauthn`… */
	tipo: string;
	/** `verified` o `unverified`. */
	estado: string;
}

export interface UsuarioAuth {
	id: string;
	aal: 'aal1' | 'aal2';
	factores: FactorAuth[];
}

export interface ClienteAuth {
	accederConContrasena(correo: string, contrasena: string): Promise<ResultadoAuth<Tokens>>;
	renovar(refresco: string): Promise<ResultadoAuth<Tokens>>;
	/** Valida el token con Auth. */
	usuario(acceso: string): Promise<ResultadoAuth<UsuarioAuth>>;
	altaTotp(acceso: string): Promise<ResultadoAuth<{ factorId: string; uri: string; qr?: string }>>;
	borrarFactor(acceso: string, factorId: string): Promise<ResultadoAuth<null>>;
	/** Desafío y verificación: con el código bueno, tokens nuevos de dos pasos. */
	verificarTotp(acceso: string, factorId: string, codigo: string): Promise<ResultadoAuth<Tokens>>;
	/** Revoca la sesión en Auth. Si falla, no pasa nada: las cookies se borran igual. */
	salir(acceso: string): Promise<void>;
}

export interface ConfiguracionAuth {
	/** `SUPABASE_URL`. */
	url: string;
	/** La clave pública del proyecto (`PUBLIC_SUPABASE_ANON_KEY`): Auth la pide en todas las llamadas. */
	clavePublica: string;
	/** Solo para las pruebas. */
	peticion?: typeof fetch;
}

const TIEMPO_MAXIMO_MS = 8_000;
const NO_DISPONIBLE = { ok: false, motivo: 'no_disponible' } as const;
const RECHAZADO = { ok: false, motivo: 'rechazado' } as const;

/** El claim `aal` del token. Solo se lee después de que Auth haya validado el token: aquí no se comprueba la firma. */
function nivelDelToken(acceso: string): 'aal1' | 'aal2' | null {
	try {
		const carga = JSON.parse(Buffer.from(acceso.split('.')[1] ?? '', 'base64url').toString('utf8')) as { aal?: unknown };
		return carga.aal === 'aal1' || carga.aal === 'aal2' ? carga.aal : null;
	} catch {
		return null;
	}
}

function aTokens(cuerpo: unknown): ResultadoAuth<Tokens> {
	const datos = cuerpo as { access_token?: unknown; refresh_token?: unknown } | null;
	const acceso = texto(datos?.access_token);
	const refresco = texto(datos?.refresh_token);
	return acceso && refresco ? { ok: true, datos: { acceso, refresco } } : NO_DISPONIBLE;
}

/** Tope del SVG del QR que da Auth (el de la pila local ronda los 320 KB). */
const TAMANO_MAXIMO_QR = 1024 * 1024;

/**
 * El `qr_code` del alta como data URI de imagen SVG, o `undefined` si no es un SVG o es demasiado grande (queda la
 * clave para escribirla a mano). Auth manda el SVG en crudo; el prefijo lo pone supabase-js, que no se usa. El panel
 * solo lo pinta en un `<img>`, donde un SVG no ejecuta nada.
 */
function qrComoDataUri(valor: unknown): string | undefined {
	const qr = cadena(valor).trim();
	if (qr.length > TAMANO_MAXIMO_QR) {
		return undefined;
	}
	if (qr.startsWith('data:image/svg+xml')) {
		return qr;
	}
	return qr.startsWith('<?xml') || qr.startsWith('<svg') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}` : undefined;
}

export function clienteAuth(configuracion: ConfiguracionAuth): ClienteAuth {
	const base = `${configuracion.url.trim().replace(/\/+$/, '')}/auth/v1`;

	/** Un 4xx es una negativa de Auth; un 5xx, una red caída o un JSON roto, «no disponible». Nunca lanza. */
	async function llamar(metodo: string, ruta: string, opciones: { acceso?: string; cuerpo?: object } = {}): Promise<ResultadoAuth<unknown>> {
		const peticion = configuracion.peticion ?? fetch;
		const tiempo = limitarTiempo(TIEMPO_MAXIMO_MS);
		try {
			const cabeceras: Record<string, string> = { apikey: configuracion.clavePublica, 'content-type': 'application/json' };
			if (opciones.acceso !== undefined) {
				cabeceras.authorization = `Bearer ${opciones.acceso}`;
			}
			const respuesta = await peticion(`${base}${ruta}`, {
				method: metodo,
				headers: cabeceras,
				body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
				signal: tiempo.signal,
			});
			if (respuesta.status >= 400 && respuesta.status < 500) {
				return RECHAZADO;
			}
			if (!respuesta.ok) {
				return NO_DISPONIBLE;
			}
			const textoRespuesta = await respuesta.text();
			return { ok: true, datos: textoRespuesta === '' ? null : JSON.parse(textoRespuesta) };
		} catch {
			return NO_DISPONIBLE;
		} finally {
			tiempo.cancelar();
		}
	}

	const factor = (id: string) => `/factors/${encodeURIComponent(id)}`;

	return {
		async accederConContrasena(correo, contrasena) {
			const resultado = await llamar('POST', '/token?grant_type=password', { cuerpo: { email: correo, password: contrasena } });
			return resultado.ok ? aTokens(resultado.datos) : resultado;
		},
		async renovar(refresco) {
			const resultado = await llamar('POST', '/token?grant_type=refresh_token', { cuerpo: { refresh_token: refresco } });
			return resultado.ok ? aTokens(resultado.datos) : resultado;
		},
		async usuario(acceso) {
			const resultado = await llamar('GET', '/user', { acceso });
			if (!resultado.ok) {
				return resultado;
			}
			const datos = resultado.datos as { id?: unknown; factors?: unknown } | null;
			const id = texto(datos?.id);
			const aal = nivelDelToken(acceso);
			if (!id) {
				return NO_DISPONIBLE;
			}
			if (aal === null) {
				return RECHAZADO;
			}
			const factores = (Array.isArray(datos?.factors) ? datos.factors : []).map((f: Record<string, unknown>) => ({
				id: cadena(f?.id),
				tipo: cadena(f?.factor_type),
				estado: cadena(f?.status),
			}));
			return { ok: true, datos: { id, aal, factores } };
		},
		async altaTotp(acceso) {
			const resultado = await llamar('POST', '/factors', { acceso, cuerpo: { factor_type: 'totp' } });
			if (!resultado.ok) {
				return resultado;
			}
			const datos = resultado.datos as { id?: unknown; totp?: { uri?: unknown; qr_code?: unknown } } | null;
			const factorId = texto(datos?.id);
			const uri = texto(datos?.totp?.uri);
			if (!factorId || !uri?.startsWith('otpauth://')) {
				return NO_DISPONIBLE;
			}
			const qr = qrComoDataUri(datos?.totp?.qr_code);
			return { ok: true, datos: qr ? { factorId, uri, qr } : { factorId, uri } };
		},
		async borrarFactor(acceso, factorId) {
			const resultado = await llamar('DELETE', factor(factorId), { acceso });
			return resultado.ok ? { ok: true, datos: null } : resultado;
		},
		async verificarTotp(acceso, factorId, codigo) {
			const desafio = await llamar('POST', `${factor(factorId)}/challenge`, { acceso, cuerpo: {} });
			if (!desafio.ok) {
				return desafio;
			}
			const desafioId = texto((desafio.datos as { id?: unknown } | null)?.id);
			if (!desafioId) {
				return NO_DISPONIBLE;
			}
			const resultado = await llamar('POST', `${factor(factorId)}/verify`, { acceso, cuerpo: { challenge_id: desafioId, code: codigo } });
			return resultado.ok ? aTokens(resultado.datos) : resultado;
		},
		async salir(acceso) {
			await llamar('POST', '/logout', { acceso });
		},
	};
}

// ---------------------------------------------------------------------------------------------
// Casos de uso de la sesión
// ---------------------------------------------------------------------------------------------

export interface DependenciasSesion {
	auth: ClienteAuth;
	repositorio: Repositorio;
}

export interface EntradaSesion {
	cookies: Record<string, string>;
}

/** Límite de FR-109: 5 intentos cada 10 minutos por IP real, en la contraseña y en el código (data-model §7). */
const ACCION_LIMITE = 'sesion_admin';
const FORMATO_CODIGO_TOTP = /^[0-9]{6}$/;

const credenciales = () => errorDeNegocio('credenciales');

const esTotpVerificado = (factor: FactorAuth) => factor.tipo === 'totp' && factor.estado === 'verified';
const esTotpSinVerificar = (factor: FactorAuth) => factor.tipo === 'totp' && factor.estado !== 'verified';

export type ResultadoSesion =
	| { ok: true; webmasterId: string; usuario: UsuarioAuth; acceso: string; cookies: string[] }
	| { ok: false; respuesta: Response };

const sinSesion = (cookies: string[] = []) => ({ ok: false, respuesta: conCookies(errorDeNegocio('sin_sesion'), cookies) }) as const;

/**
 * Valida la sesión de las cookies: el token con Auth (o, si ya no vale, renovado con el de refresco), el segundo paso
 * si `exigirDosPasos` y la tabla `webmaster`. El id del webmaster sale de aquí, nunca del cuerpo de la petición.
 * `cookies` son las que hay que devolver si se ha renovado el token.
 */
export async function exigirSesion(
	entrada: EntradaSesion,
	dependencias: DependenciasSesion,
	opciones: { exigirDosPasos?: boolean } = {},
): Promise<ResultadoSesion> {
	const { auth, repositorio } = dependencias;
	let acceso = entrada.cookies[COOKIE_ACCESO] ?? '';
	const refresco = entrada.cookies[COOKIE_REFRESCO] ?? '';
	let cookies: string[] = [];

	let usuario = acceso === '' ? RECHAZADO : await auth.usuario(acceso);
	if (!usuario.ok && usuario.motivo === 'no_disponible') {
		return { ok: false, respuesta: noDisponible() };
	}
	if (!usuario.ok) {
		if (refresco === '') {
			return sinSesion(acceso === '' ? [] : cookiesBorradas());
		}
		const renovado = await auth.renovar(refresco);
		if (!renovado.ok) {
			return renovado.motivo === 'no_disponible' ? { ok: false, respuesta: noDisponible() } : sinSesion(cookiesBorradas());
		}
		acceso = renovado.datos.acceso;
		cookies = cookiesDeSesion(renovado.datos);
		usuario = await auth.usuario(acceso);
		if (!usuario.ok) {
			return usuario.motivo === 'no_disponible' ? { ok: false, respuesta: noDisponible() } : sinSesion(cookiesBorradas());
		}
	}

	if ((opciones.exigirDosPasos ?? true) && usuario.datos.aal !== 'aal2') {
		return { ok: false, respuesta: conCookies(errorDeNegocio('mfa_requerida'), cookies) };
	}
	const permiso = await repositorio.admin_es_webmaster({ p_webmaster: usuario.datos.id });
	if (!permiso.ok) {
		const respuesta = permiso.error === 'no_autorizado' ? errorDeNegocio('no_autorizado') : noDisponible();
		return { ok: false, respuesta: conCookies(respuesta, cookies) };
	}
	return { ok: true, webmasterId: usuario.datos.id, usuario: usuario.datos, acceso, cookies };
}

/**
 * `POST /api/admin/sesion { correo, contrasena }`. Cuenta el intento antes de nada. Cualquier fallo de acceso
 * (contraseña, usuario, cuerpo, fuera de la tabla) es el mismo `401 credenciales`. Deja la sesión de primer paso en
 * las cookies y dice si toca dar de alta el segundo factor o verificarlo.
 */
export async function iniciarSesion(
	entrada: { cuerpo: Record<string, unknown>; ipHash: string },
	dependencias: DependenciasSesion,
): Promise<Response> {
	const { auth, repositorio } = dependencias;
	const frenado = await contarIntento(repositorio, entrada.ipHash, ACCION_LIMITE);
	if (frenado !== null) {
		return frenado;
	}
	const correo = (texto(entrada.cuerpo.correo) ?? '').trim().toLowerCase();
	const contrasena = texto(entrada.cuerpo.contrasena) ?? '';
	if (correo === '' || contrasena === '') {
		return credenciales();
	}

	const acceso = await auth.accederConContrasena(correo, contrasena);
	if (!acceso.ok) {
		return acceso.motivo === 'rechazado' ? credenciales() : noDisponible();
	}
	const usuario = await auth.usuario(acceso.datos.acceso);
	if (!usuario.ok) {
		return noDisponible();
	}
	const permiso = await repositorio.admin_es_webmaster({ p_webmaster: usuario.datos.id });
	if (!permiso.ok) {
		if (permiso.error !== 'no_autorizado') {
			return noDisponible();
		}
		await auth.salir(acceso.datos.acceso);
		return credenciales();
	}

	const mfa = usuario.datos.factores.some(esTotpVerificado) ? 'verificar' : 'alta';
	return conCookies(exito({ mfa }), cookiesDeSesion(acceso.datos));
}

/**
 * `POST /api/admin/sesion/mfa/alta`. Con sesión (de primer paso o de dos) y sin factor TOTP verificado: borra los
 * que se quedaron a medias (Auth no deja dar de alta otro con el mismo nombre) y da de alta uno nuevo. Devuelve el
 * `otpauth://`, que lleva la clave para escribirla a mano, y si lo hay el QR como data URI. No se guarda nada fuera
 * de Supabase Auth.
 */
export async function altaMfa(entrada: EntradaSesion, dependencias: DependenciasSesion): Promise<Response> {
	const sesion = await exigirSesion(entrada, dependencias, { exigirDosPasos: false });
	if (!sesion.ok) {
		return sesion.respuesta;
	}
	if (sesion.usuario.factores.some(esTotpVerificado)) {
		return conCookies(errorDeNegocio('mfa_ya_activa'), sesion.cookies);
	}
	for (const factor of sesion.usuario.factores.filter(esTotpSinVerificar)) {
		const borrado = await dependencias.auth.borrarFactor(sesion.acceso, factor.id);
		if (!borrado.ok) {
			return conCookies(noDisponible(), sesion.cookies);
		}
	}
	const alta = await dependencias.auth.altaTotp(sesion.acceso);
	if (!alta.ok) {
		return conCookies(noDisponible(), sesion.cookies);
	}
	// `datos` solo trae factorId, uri y qr (ver `altaTotp`); la respuesta va con `no-store` (http.ts).
	return conCookies(exito(alta.datos), sesion.cookies);
}

/**
 * `POST /api/admin/sesion/mfa { codigo }`. Cuenta el intento antes de nada. Verifica el factor TOTP (el verificado o,
 * la primera vez, el recién dado de alta) y, con el código bueno, deja en las cookies la sesión de dos pasos.
 */
export async function verificarMfa(
	entrada: EntradaSesion & { cuerpo: Record<string, unknown>; ipHash: string },
	dependencias: DependenciasSesion,
): Promise<Response> {
	const frenado = await contarIntento(dependencias.repositorio, entrada.ipHash, ACCION_LIMITE);
	if (frenado !== null) {
		return frenado;
	}
	const sesion = await exigirSesion(entrada, dependencias, { exigirDosPasos: false });
	if (!sesion.ok) {
		return sesion.respuesta;
	}
	const codigo = (texto(entrada.cuerpo.codigo) ?? '').replace(/\s/g, '');
	if (!FORMATO_CODIGO_TOTP.test(codigo)) {
		return conCookies(errorDeNegocio('codigo_mfa'), sesion.cookies);
	}
	const factor = sesion.usuario.factores.find(esTotpVerificado) ?? sesion.usuario.factores.findLast(esTotpSinVerificar);
	if (factor === undefined) {
		return conCookies(errorDeNegocio('mfa_sin_alta'), sesion.cookies);
	}
	const verificado = await dependencias.auth.verificarTotp(sesion.acceso, factor.id, codigo);
	if (!verificado.ok) {
		const respuesta = verificado.motivo === 'rechazado' ? errorDeNegocio('codigo_mfa') : noDisponible();
		return conCookies(respuesta, sesion.cookies);
	}
	return conCookies(exito(), cookiesDeSesion(verificado.datos));
}

/** `DELETE /api/admin/sesion`: revoca la sesión en Auth si la hay y borra las cookies, siempre. */
export async function cerrarSesion(entrada: EntradaSesion, dependencias: DependenciasSesion): Promise<Response> {
	const acceso = entrada.cookies[COOKIE_ACCESO] ?? '';
	if (acceso !== '') {
		await dependencias.auth.salir(acceso);
	}
	return conCookies(exito(), cookiesBorradas());
}
