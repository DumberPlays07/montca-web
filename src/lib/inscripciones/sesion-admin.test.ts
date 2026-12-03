/**
 * La sesión del webmaster (T145, US14, contracts/api-admin.md «Sesión», research R9, FR-109).
 *
 * Supabase Auth se sustituye por un cliente falso (`authFalso`) y la base por el repositorio en memoria. El cliente
 * real (`clienteAuth`) se prueba aparte con un `fetch` falso, contra las respuestas que da la pila local.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { manejarApiAdmin } from './api-admin.ts';
import { exito } from './http.ts';
import type { ResultadoRpc } from './repositorio.ts';
import { repositorioEnMemoria } from './repositorio-memoria.ts';
import {
	altaMfa,
	cerrarSesion,
	clienteAuth,
	COOKIE_ACCESO,
	COOKIE_REFRESCO,
	cookiesBorradas,
	cookiesDeSesion,
	exigirSesion,
	iniciarSesion,
	leerCookies,
	verificarMfa,
	type ClienteAuth,
	type FactorAuth,
} from './sesion-admin.ts';

const WEBMASTER = '00000000-0000-0000-0000-00000000aa01';
const IP_HASH = 'hmac-de-la-ip';

/** Un token con la forma de un JWT: lo único que mira el código es `aal`, y solo después de que Auth lo valide. */
function token(aal: 'aal1' | 'aal2', marca: string): string {
	const parte = (objeto: object) => Buffer.from(JSON.stringify(objeto)).toString('base64url');
	return `${parte({ alg: 'none' })}.${parte({ sub: WEBMASTER, aal, marca })}.firma`;
}

const ACCESO_1 = token('aal1', 'uno');
const ACCESO_2 = token('aal2', 'dos');
const VERIFICADO: FactorAuth = { id: 'factor-bueno', tipo: 'totp', estado: 'verified' };
const SIN_VERIFICAR: FactorAuth = { id: 'factor-a-medias', tipo: 'totp', estado: 'unverified' };

interface OpcionesAuth {
	contrasena?: 'ok' | 'rechazado' | 'no_disponible';
	/** Los tokens de acceso que Auth da por buenos (los demás, caducados). */
	validos?: string[];
	factores?: FactorAuth[];
	renovar?: 'ok' | 'rechazado';
	codigo?: 'ok' | 'rechazado';
}

function authFalso(opciones: OpcionesAuth = {}) {
	const llamadas: string[] = [];
	const validos = new Set(opciones.validos ?? [ACCESO_1, ACCESO_2]);
	const auth: ClienteAuth = {
		async accederConContrasena(correo, contrasena) {
			llamadas.push(`contrasena ${correo} ${contrasena.length}`);
			const resultado = opciones.contrasena ?? 'ok';
			return resultado === 'ok' ? { ok: true, datos: { acceso: ACCESO_1, refresco: 'refresco-1' } } : { ok: false, motivo: resultado };
		},
		async renovar(refresco) {
			llamadas.push(`renovar ${refresco}`);
			if ((opciones.renovar ?? 'ok') === 'rechazado') {
				return { ok: false, motivo: 'rechazado' };
			}
			validos.add(ACCESO_2);
			return { ok: true, datos: { acceso: ACCESO_2, refresco: 'refresco-renovado' } };
		},
		async usuario(acceso) {
			llamadas.push('usuario');
			if (!validos.has(acceso)) {
				return { ok: false, motivo: 'rechazado' };
			}
			const aal = acceso === ACCESO_2 ? 'aal2' : 'aal1';
			return { ok: true, datos: { id: WEBMASTER, aal, factores: opciones.factores ?? [] } };
		},
		async altaTotp() {
			llamadas.push('alta');
			return { ok: true, datos: { factorId: 'factor-nuevo', uri: 'otpauth://totp/Montca:webmaster?secret=SECRETO&issuer=Montca' } };
		},
		async borrarFactor(_acceso, factorId) {
			llamadas.push(`borrar ${factorId}`);
			return { ok: true, datos: null };
		},
		async verificarTotp(_acceso, factorId, codigo) {
			llamadas.push(`verificar ${factorId} ${codigo}`);
			return (opciones.codigo ?? 'ok') === 'ok'
				? { ok: true, datos: { acceso: ACCESO_2, refresco: 'refresco-2' } }
				: { ok: false, motivo: 'rechazado' };
		},
		async salir() {
			llamadas.push('salir');
		},
	};
	return { auth, llamadas };
}

const PERMITIDO: ResultadoRpc = { ok: true, permitido: true, intentos: 1, reintentar_en: 600 };
const SEXTO: ResultadoRpc = { ok: true, permitido: false, intentos: 6, reintentar_en: 480 };

function base(opciones: { webmaster?: boolean; limite?: ResultadoRpc } = {}) {
	return repositorioEnMemoria({
		admin_es_webmaster: opciones.webmaster === false ? { ok: false, error: 'no_autorizado' } : { ok: true },
		registrar_intento: opciones.limite ?? PERMITIDO,
	});
}

const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;
const cookiesDe = (respuesta: Response) => respuesta.headers.getSetCookie();
const conSesion = (acceso: string, refresco = 'refresco-1') => ({ [COOKIE_ACCESO]: acceso, [COOKIE_REFRESCO]: refresco });

describe('cookies de la sesión', () => {
	it('HttpOnly, Secure, SameSite=Strict y Path=/api/admin, sin Domain', () => {
		const cookies = cookiesDeSesion({ acceso: 'a', refresco: 'r' });
		assert.equal(cookies.length, 2);
		for (const cookie of cookies) {
			const partes = cookie.split(';').map((parte) => parte.trim());
			for (const atributo of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/admin']) {
				assert.ok(partes.includes(atributo), `${cookie} lleva ${atributo}`);
			}
			assert.ok(!/domain=/i.test(cookie));
		}
		assert.ok(cookies[0].startsWith(`${COOKIE_ACCESO}=a;`));
		assert.ok(cookies[1].startsWith(`${COOKIE_REFRESCO}=r;`));
	});

	it('borrarlas: vacías, con los mismos atributos y Max-Age=0', () => {
		for (const cookie of cookiesBorradas()) {
			assert.match(cookie, /^montca_admin_\w+=; /);
			assert.match(cookie, /Max-Age=0/);
			assert.match(cookie, /Path=\/api\/admin/);
		}
	});

	it('leerCookies separa la cabecera y no se confunde con espacios ni con signos = en el valor', () => {
		assert.deepEqual(leerCookies(`otra=1;  ${COOKIE_ACCESO}=a.b=c ; ${COOKIE_REFRESCO}=r`), {
			otra: '1',
			[COOKIE_ACCESO]: 'a.b=c',
			[COOKIE_REFRESCO]: 'r',
		});
		assert.deepEqual(leerCookies(null), {});
	});
});

describe('POST /api/admin/sesion · contraseña', () => {
	it('con la contraseña buena: sesión de primer paso en cookies y «alta» si aún no hay factor', async () => {
		const { auth } = authFalso();
		const montaje = base();
		const respuesta = await iniciarSesion({ cuerpo: { correo: ' Webmaster@Local.test ', contrasena: 'secreta' }, ipHash: IP_HASH }, { auth, repositorio: montaje.repositorio });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), { ok: true, mfa: 'alta' });
		assert.deepEqual(cookiesDe(respuesta), cookiesDeSesion({ acceso: ACCESO_1, refresco: 'refresco-1' }));
	});

	it('con un factor verificado, «verificar»; uno a medias no cuenta', async () => {
		for (const [factores, mfa] of [[[VERIFICADO], 'verificar'], [[SIN_VERIFICAR], 'alta']] as const) {
			const { auth } = authFalso({ factores: [...factores] });
			const respuesta = await iniciarSesion({ cuerpo: { correo: 'w@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
			assert.equal((await leer(respuesta)).mfa, mfa);
		}
	});

	it('la respuesta no lleva tokens: van solo en las cookies', async () => {
		const { auth } = authFalso();
		const respuesta = await iniciarSesion({ cuerpo: { correo: 'w@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
		const cuerpo = JSON.stringify(await leer(respuesta));
		assert.ok(!cuerpo.includes(ACCESO_1) && !cuerpo.includes('refresco'));
	});

	const fallos: [string, OpcionesAuth, Record<string, unknown>, boolean?][] = [
		['contraseña mala o usuario que no existe', { contrasena: 'rechazado' }, { correo: 'w@local.test', contrasena: 'mala' }],
		['sin contraseña', {}, { correo: 'w@local.test' }],
		['sin correo', {}, { contrasena: 'x' }],
		['con tipos que no son texto', {}, { correo: ['w@local.test'], contrasena: 1234 }],
		['usuario de Auth que no está en la tabla webmaster', {}, { correo: 'otro@local.test', contrasena: 'x' }, false],
	];
	for (const [caso, opciones, cuerpo, esWebmaster] of fallos) {
		it(`${caso}: 401 «credenciales», el mensaje único, y sin cookies`, async () => {
			const { auth } = authFalso(opciones);
			const montaje = base({ webmaster: esWebmaster });
			const respuesta = await iniciarSesion({ cuerpo, ipHash: IP_HASH }, { auth, repositorio: montaje.repositorio });
			assert.equal(respuesta.status, 401);
			assert.deepEqual(await leer(respuesta), { ok: false, error: 'credenciales' });
			assert.deepEqual(cookiesDe(respuesta), []);
		});
	}

	it('a quien no está en la tabla se le cierra la sesión que acaba de abrir en Auth', async () => {
		const { auth, llamadas } = authFalso();
		await iniciarSesion({ cuerpo: { correo: 'otro@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth, repositorio: base({ webmaster: false }).repositorio });
		assert.equal(llamadas.at(-1), 'salir');
	});

	it('Auth caído: 503, no «credenciales»', async () => {
		const { auth } = authFalso({ contrasena: 'no_disponible' });
		const respuesta = await iniciarSesion({ cuerpo: { correo: 'w@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 503);
	});

	it('cuenta el intento con la acción sesion_admin antes de preguntar a Auth; el 6.º en 10 min es 429 sin preguntar', async () => {
		const permitido = base();
		const { auth: auth1 } = authFalso();
		await iniciarSesion({ cuerpo: { correo: 'w@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth: auth1, repositorio: permitido.repositorio });
		assert.deepEqual(permitido.llamadas[0], { nombre: 'registrar_intento', parametros: { p_ip_hash: IP_HASH, p_accion: 'sesion_admin', p_contar: true } });

		const { auth, llamadas } = authFalso();
		const respuesta = await iniciarSesion({ cuerpo: { correo: 'w@local.test', contrasena: 'x' }, ipHash: IP_HASH }, { auth, repositorio: base({ limite: SEXTO }).repositorio });
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 });
		assert.deepEqual(llamadas, []);
	});

	it('el intento cuenta aunque el cuerpo esté vacío', async () => {
		const montaje = base();
		const { auth } = authFalso();
		await iniciarSesion({ cuerpo: {}, ipHash: IP_HASH }, { auth, repositorio: montaje.repositorio });
		assert.equal(montaje.llamadas[0].nombre, 'registrar_intento');
	});
});

describe('POST /api/admin/sesion/mfa/alta · alta del factor TOTP', () => {
	it('con sesión de primer paso y sin factor: borra los factores a medias y devuelve el id y la uri', async () => {
		const { auth, llamadas } = authFalso({ factores: [SIN_VERIFICAR] });
		const respuesta = await altaMfa({ cookies: conSesion(ACCESO_1) }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), {
			ok: true,
			factorId: 'factor-nuevo',
			uri: 'otpauth://totp/Montca:webmaster?secret=SECRETO&issuer=Montca',
		});
		assert.deepEqual(llamadas, ['usuario', 'borrar factor-a-medias', 'alta']);
	});

	it('con QR, la respuesta lo lleva y no se guarda en ninguna caché', async () => {
		const { auth } = authFalso();
		const uri = 'otpauth://totp/x?secret=S';
		const qr = 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E';
		auth.altaTotp = async () => ({ ok: true, datos: { factorId: 'f', uri, qr } });
		const respuesta = await altaMfa({ cookies: conSesion(ACCESO_1) }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.headers.get('cache-control'), 'no-store');
		assert.deepEqual(await leer(respuesta), { ok: true, factorId: 'f', uri, qr });
	});

	it('con un factor ya verificado no deja dar de alta otro: 409 mfa_ya_activa', async () => {
		const { auth, llamadas } = authFalso({ factores: [VERIFICADO] });
		const respuesta = await altaMfa({ cookies: conSesion(ACCESO_1) }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'mfa_ya_activa' });
		assert.ok(!llamadas.includes('alta'));
	});

	it('sin sesión, 401; fuera de la tabla, 403', async () => {
		const { auth } = authFalso();
		assert.equal((await altaMfa({ cookies: {} }, { auth, repositorio: base().repositorio })).status, 401);
		assert.equal((await altaMfa({ cookies: conSesion(ACCESO_1) }, { auth, repositorio: base({ webmaster: false }).repositorio })).status, 403);
	});
});

describe('POST /api/admin/sesion/mfa · código TOTP', () => {
	it('con el código bueno la sesión pasa a dos pasos y se renuevan las cookies', async () => {
		const { auth, llamadas } = authFalso({ factores: [VERIFICADO] });
		const respuesta = await verificarMfa({ cuerpo: { codigo: '123 456' }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), { ok: true });
		assert.deepEqual(cookiesDe(respuesta), cookiesDeSesion({ acceso: ACCESO_2, refresco: 'refresco-2' }));
		assert.ok(llamadas.includes('verificar factor-bueno 123456'));
	});

	it('la primera vez verifica el factor recién dado de alta', async () => {
		const { auth, llamadas } = authFalso({ factores: [SIN_VERIFICAR] });
		await verificarMfa({ cuerpo: { codigo: '123456' }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
		assert.ok(llamadas.includes('verificar factor-a-medias 123456'));
	});

	for (const [caso, codigo] of [['código malo', '000000'], ['letras', 'abcdef'], ['5 cifras', '12345'], ['sin código', undefined]] as const) {
		it(`${caso}: 401 codigo_mfa sin cookies nuevas`, async () => {
			const { auth } = authFalso({ factores: [VERIFICADO], codigo: 'rechazado' });
			const respuesta = await verificarMfa({ cuerpo: { codigo }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
			assert.equal(respuesta.status, 401);
			assert.deepEqual(await leer(respuesta), { ok: false, error: 'codigo_mfa' });
			assert.deepEqual(cookiesDe(respuesta), []);
		});
	}

	it('sin ningún factor: 409 mfa_sin_alta', async () => {
		const { auth } = authFalso({ factores: [] });
		const respuesta = await verificarMfa({ cuerpo: { codigo: '123456' }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'mfa_sin_alta' });
	});

	it('el 6.º intento en 10 min es 429 sin mirar el código ni la sesión', async () => {
		const { auth, llamadas } = authFalso({ factores: [VERIFICADO] });
		const montaje = base({ limite: SEXTO });
		const respuesta = await verificarMfa({ cuerpo: { codigo: '123456' }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: montaje.repositorio });
		assert.equal(respuesta.status, 429);
		assert.deepEqual(montaje.llamadas.map((llamada) => llamada.nombre), ['registrar_intento']);
		assert.deepEqual(llamadas, []);
	});

	it('cuenta con la misma acción que la contraseña', async () => {
		const montaje = base();
		const { auth } = authFalso({ factores: [VERIFICADO] });
		await verificarMfa({ cuerpo: { codigo: '123456' }, cookies: conSesion(ACCESO_1), ipHash: IP_HASH }, { auth, repositorio: montaje.repositorio });
		assert.equal(montaje.llamadas[0].parametros.p_accion, 'sesion_admin');
	});
});

describe('el resto de rutas · exigirSesion', () => {
	it('sesión de dos pasos de un webmaster: pasa con su id, que sale de la sesión', async () => {
		const { auth } = authFalso();
		const resultado = await exigirSesion({ cookies: conSesion(ACCESO_2) }, { auth, repositorio: base().repositorio });
		assert.ok(resultado.ok);
		assert.equal(resultado.webmasterId, WEBMASTER);
		assert.deepEqual(resultado.cookies, []);
	});

	it('comprueba la tabla webmaster con el id de la sesión', async () => {
		const { auth } = authFalso();
		const montaje = base();
		await exigirSesion({ cookies: conSesion(ACCESO_2) }, { auth, repositorio: montaje.repositorio });
		assert.deepEqual(montaje.llamadas, [{ nombre: 'admin_es_webmaster', parametros: { p_webmaster: WEBMASTER } }]);
	});

	it('sin sesión: 401 sin_sesion', async () => {
		const { auth } = authFalso();
		const resultado = await exigirSesion({ cookies: {} }, { auth, repositorio: base().repositorio });
		assert.ok(!resultado.ok);
		assert.equal(resultado.respuesta.status, 401);
		assert.deepEqual(await leer(resultado.respuesta), { ok: false, error: 'sin_sesion' });
	});

	it('sin el segundo paso (aal1): 403 mfa_requerida', async () => {
		const { auth } = authFalso({ factores: [VERIFICADO] });
		const resultado = await exigirSesion({ cookies: conSesion(ACCESO_1) }, { auth, repositorio: base().repositorio });
		assert.ok(!resultado.ok);
		assert.equal(resultado.respuesta.status, 403);
		assert.deepEqual(await leer(resultado.respuesta), { ok: false, error: 'mfa_requerida' });
	});

	it('con dos pasos pero fuera de la tabla: 403 no_autorizado', async () => {
		const { auth } = authFalso();
		const resultado = await exigirSesion({ cookies: conSesion(ACCESO_2) }, { auth, repositorio: base({ webmaster: false }).repositorio });
		assert.ok(!resultado.ok);
		assert.equal(resultado.respuesta.status, 403);
		assert.deepEqual(await leer(resultado.respuesta), { ok: false, error: 'no_autorizado' });
	});

	it('token caducado: lo renueva con el de refresco y devuelve las cookies nuevas', async () => {
		const { auth, llamadas } = authFalso({ validos: [] });
		const resultado = await exigirSesion({ cookies: conSesion(token('aal2', 'caducado'), 'refresco-viejo') }, { auth, repositorio: base().repositorio });
		assert.ok(resultado.ok);
		assert.deepEqual(resultado.cookies, cookiesDeSesion({ acceso: ACCESO_2, refresco: 'refresco-renovado' }));
		assert.deepEqual(llamadas, ['usuario', 'renovar refresco-viejo', 'usuario']);
	});

	it('solo con el de refresco también renueva', async () => {
		const { auth } = authFalso();
		const resultado = await exigirSesion({ cookies: { [COOKIE_REFRESCO]: 'refresco-1' } }, { auth, repositorio: base().repositorio });
		assert.ok(resultado.ok);
	});

	it('si el de refresco tampoco vale: 401 y borra las cookies', async () => {
		const { auth } = authFalso({ validos: [], renovar: 'rechazado' });
		const resultado = await exigirSesion({ cookies: conSesion('caducado', 'refresco-viejo') }, { auth, repositorio: base().repositorio });
		assert.ok(!resultado.ok);
		assert.equal(resultado.respuesta.status, 401);
		assert.deepEqual(resultado.respuesta.headers.getSetCookie(), cookiesBorradas());
	});

	it('el panel, sin la cabecera X-Montca-Panel: 400 antes de mirar la sesión', async () => {
		let llamado = false;
		const respuesta = await manejarApiAdmin(
			new Request('https://montca.example/api/admin/panel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }),
			{ ip: '203.0.113.7' },
			{
				entorno: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', IP_HASH_PEPPER: 'p', CODIGO_HASH_PEPPER: 'c' },
				casos: { panel: async () => ((llamado = true), exito()) },
			},
		);
		assert.equal(respuesta.status, 400);
		assert.equal(llamado, false);
	});
});

describe('DELETE /api/admin/sesion', () => {
	it('borra las cookies y cierra la sesión en Auth', async () => {
		const { auth, llamadas } = authFalso();
		const respuesta = await cerrarSesion({ cookies: conSesion(ACCESO_2) }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(respuesta.headers.getSetCookie(), cookiesBorradas());
		assert.deepEqual(llamadas, ['salir']);
	});

	it('sin sesión también responde bien y borra las cookies', async () => {
		const { auth, llamadas } = authFalso();
		const respuesta = await cerrarSesion({ cookies: {} }, { auth, repositorio: base().repositorio });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(respuesta.headers.getSetCookie(), cookiesBorradas());
		assert.deepEqual(llamadas, []);
	});
});

describe('clienteAuth · las llamadas a Supabase Auth', () => {
	/** Un `fetch` que responde lo preparado para cada ruta y guarda lo que se le pide. */
	function fetchFalso(respuestas: Record<string, [number, unknown]>) {
		const pedidas: { url: string; metodo: string; cabeceras: Headers; cuerpo: any }[] = [];
		const peticion = (async (url: string, init: RequestInit = {}) => {
			const ruta = `${init.method ?? 'GET'} ${new URL(url).pathname}${new URL(url).search}`;
			pedidas.push({ url, metodo: init.method ?? 'GET', cabeceras: new Headers(init.headers), cuerpo: init.body ? JSON.parse(String(init.body)) : null });
			const [estado, cuerpo] = respuestas[ruta] ?? [404, {}];
			return new Response(JSON.stringify(cuerpo), { status: estado });
		}) as typeof fetch;
		return { peticion, pedidas };
	}
	const TOKENS = { access_token: ACCESO_1, refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, user: { id: WEBMASTER } };

	it('contraseña: POST /auth/v1/token?grant_type=password con la clave pública, sin Authorization', async () => {
		const { peticion, pedidas } = fetchFalso({ 'POST /auth/v1/token?grant_type=password': [200, TOKENS] });
		const auth = clienteAuth({ url: 'https://x.supabase.co/', clavePublica: 'clave-publica', peticion });
		assert.deepEqual(await auth.accederConContrasena('w@local.test', 'secreta'), { ok: true, datos: { acceso: ACCESO_1, refresco: 'r1' } });
		assert.equal(pedidas[0].url, 'https://x.supabase.co/auth/v1/token?grant_type=password');
		assert.equal(pedidas[0].cabeceras.get('apikey'), 'clave-publica');
		assert.equal(pedidas[0].cabeceras.get('authorization'), null);
		assert.deepEqual(pedidas[0].cuerpo, { email: 'w@local.test', password: 'secreta' });
	});

	it('400 invalid_credentials es «rechazado»; 500 o sin red, «no_disponible»', async () => {
		const rechazo = fetchFalso({ 'POST /auth/v1/token?grant_type=password': [400, { error_code: 'invalid_credentials' }] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: rechazo.peticion }).accederConContrasena('a', 'b'), { ok: false, motivo: 'rechazado' });
		const caido = fetchFalso({ 'POST /auth/v1/token?grant_type=password': [500, {}] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: caido.peticion }).accederConContrasena('a', 'b'), { ok: false, motivo: 'no_disponible' });
		const sinRed = (async () => {
			throw new TypeError('fetch failed');
		}) as typeof fetch;
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: sinRed }).accederConContrasena('a', 'b'), { ok: false, motivo: 'no_disponible' });
	});

	it('usuario: GET /auth/v1/user con el token; el nivel sale del token y los factores, de la respuesta', async () => {
		const { peticion, pedidas } = fetchFalso({
			'GET /auth/v1/user': [200, { id: WEBMASTER, factors: [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: '' }] }],
		});
		const resultado = await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion }).usuario(ACCESO_2);
		assert.deepEqual(resultado, { ok: true, datos: { id: WEBMASTER, aal: 'aal2', factores: [{ id: 'f1', tipo: 'totp', estado: 'verified' }] } });
		assert.equal(pedidas[0].cabeceras.get('authorization'), `Bearer ${ACCESO_2}`);
	});

	it('usuario sin factores: Auth no manda la clave `factors`', async () => {
		const { peticion } = fetchFalso({ 'GET /auth/v1/user': [200, { id: WEBMASTER }] });
		const resultado = await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion }).usuario(ACCESO_1);
		assert.deepEqual(resultado, { ok: true, datos: { id: WEBMASTER, aal: 'aal1', factores: [] } });
	});

	it('un token que Auth rechaza (403 bad_jwt) es «rechazado»; uno sin aal, también', async () => {
		const malo = fetchFalso({ 'GET /auth/v1/user': [403, { error_code: 'bad_jwt' }] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: malo.peticion }).usuario('x'), { ok: false, motivo: 'rechazado' });
		const sinAal = fetchFalso({ 'GET /auth/v1/user': [200, { id: WEBMASTER }] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: sinAal.peticion }).usuario('a.e30.c'), { ok: false, motivo: 'rechazado' });
	});

	it('alta: POST /auth/v1/factors con factor_type totp; devuelve el id y la uri', async () => {
		const { peticion, pedidas } = fetchFalso({
			'POST /auth/v1/factors': [200, { id: 'f9', type: 'totp', totp: { qr_code: '<svg/>', secret: 'S', uri: 'otpauth://totp/x?secret=S' } }],
		});
		const resultado = await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion }).altaTotp(ACCESO_1);
		assert.deepEqual(resultado, { ok: true, datos: { factorId: 'f9', uri: 'otpauth://totp/x?secret=S', qr: 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E' } });
		assert.equal(pedidas[0].cuerpo.factor_type, 'totp');
	});

	const URI = 'otpauth://totp/x?secret=S';
	const altaCon = async (qrCode: unknown) => {
		const { peticion } = fetchFalso({ 'POST /auth/v1/factors': [200, { id: 'f9', type: 'totp', totp: { qr_code: qrCode, secret: 'S', uri: URI } }] });
		return clienteAuth({ url: 'https://x', clavePublica: 'k', peticion }).altaTotp(ACCESO_1);
	};
	const comoDataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	const SIN_QR = { ok: true, datos: { factorId: 'f9', uri: URI } };

	it('alta: un SVG en crudo (empieza por <?xml o <svg, con o sin espacios) se envuelve en un data URI', async () => {
		for (const svg of ['<?xml version="1.0"?>\n<svg width="219"><path fill="#000"/></svg>', '  \n<svg/>']) {
			assert.deepEqual(await altaCon(svg), { ok: true, datos: { factorId: 'f9', uri: URI, qr: comoDataUri(svg.trim()) } });
		}
	});

	it('alta: un data URI de SVG ya hecho se pasa tal cual', async () => {
		const qr = 'data:image/svg+xml;utf-8,<svg/>';
		assert.deepEqual(await altaCon(qr), { ok: true, datos: { factorId: 'f9', uri: URI, qr } });
	});

	it('alta: lo que no es un SVG, o pasa de 1 MB, se omite y queda la uri', async () => {
		for (const otro of ['https://x/qr.png', 'data:image/png;base64,AAAA', 'data:text/html,<svg/>', '<html></html>', '', 7, undefined, `<svg>${'a'.repeat(1024 * 1024)}</svg>`]) {
			assert.deepEqual(await altaCon(otro), SIN_QR);
		}
	});

	it('verificar: desafío y verificación del factor; 422 mfa_verification_failed es «rechazado»', async () => {
		const desafio: [number, unknown] = [200, { id: 'reto-1', type: 'totp', expires_at: 1 }];
		const bueno = fetchFalso({ 'POST /auth/v1/factors/f1/challenge': desafio, 'POST /auth/v1/factors/f1/verify': [200, { ...TOKENS, access_token: ACCESO_2, refresh_token: 'r2' }] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: bueno.peticion }).verificarTotp(ACCESO_1, 'f1', '123456'), {
			ok: true,
			datos: { acceso: ACCESO_2, refresco: 'r2' },
		});
		assert.deepEqual(bueno.pedidas[1].cuerpo, { challenge_id: 'reto-1', code: '123456' });
		const malo = fetchFalso({ 'POST /auth/v1/factors/f1/challenge': desafio, 'POST /auth/v1/factors/f1/verify': [422, { error_code: 'mfa_verification_failed' }] });
		assert.deepEqual(await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion: malo.peticion }).verificarTotp(ACCESO_1, 'f1', '000000'), { ok: false, motivo: 'rechazado' });
	});

	it('el id del factor va codificado en la ruta', async () => {
		const { peticion, pedidas } = fetchFalso({});
		await clienteAuth({ url: 'https://x', clavePublica: 'k', peticion }).borrarFactor(ACCESO_1, '../user');
		assert.ok(pedidas[0].url.endsWith('/auth/v1/factors/..%2Fuser'));
	});
});
