/**
 * E8 (T156, plan §4, US14): el webmaster entra y marca el pago, contra la pila local (base y Supabase Auth), llamando
 * al handler real de `netlify/functions/api-admin.mts` con una `Request`. Sin navegador.
 *
 * Comprueba la sesión (401 sin ella, el mismo `credenciales` para la contraseña mala y para quien no está en la tabla
 * `webmaster`), el segundo paso obligatorio (403 `mfa_requerida` hasta verificar el código TOTP), el límite de 5
 * intentos en 10 minutos (FR-109), que el pago queda en `pago_historial` y no en `registro_administracion` con C7 una
 * sola vez (FR-063, FR-071), que un menor sin verificar no se marca (FR-066) y que la lista sin permiso de imagen
 * solo da nombre y equipo (FR-108).
 *
 * El webmaster es el de `supabase/seed.sql`: correo y contraseña de prueba que solo existen en la base local. El código
 * TOTP se calcula aquí (RFC 6238) con la clave que devuelve el alta, como haría la aplicación de autenticación.
 */
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiAdmin from '../../netlify/functions/api-admin.mts';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, proveedorMemoria, reiniciarBase } from '../utilidades.ts';

/** Las del seed: solo existen en la base local. */
const WEBMASTER = { correo: 'webmaster@local.test', contrasena: 'webmaster-local-1234' };
/** Usuario de Auth que no está en la tabla `webmaster`: se crea en `before`, también solo en local. */
const SIN_PERMISO = { id: '00000000-0000-0000-0000-00000000bb01', correo: 'sin-permiso@local.test', contrasena: 'sin-permiso-local-1234' };
const SIN_OPCIONALES = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
const CON_IMAGEN = { ...SIN_OPCIONALES, imagen: true };
const EQUIPO_ADULTOS = 'Los Rayos E8';
const EQUIPO_MENORES = 'Els Menuts E8';

let variablesGuardadas: Record<string, string | undefined> = {};

// ---------------------------------------------------------------------------------------------
// Sesión: las cookies que guardaría el navegador
// ---------------------------------------------------------------------------------------------

interface Respuesta {
	estado: number;
	datos: Record<string, any>;
	setCookie: string[];
}

class Navegador {
	readonly cookies = new Map<string, string>();
	readonly ip: string;

	constructor(ip: string) {
		this.ip = ip;
	}

	async pedir(ruta: string, cuerpo: object = {}, metodo = 'POST'): Promise<Respuesta> {
		const cookie = [...this.cookies].map(([nombre, valor]) => `${nombre}=${valor}`).join('; ');
		const peticion = crearPeticion(`/api/admin/${ruta}`, cuerpo, {
			metodo,
			cabeceras: { 'x-montca-panel': '1', ...(cookie === '' ? {} : { cookie }) },
		});
		const respuesta = await apiAdmin(peticion, { ip: this.ip } as Context);
		const setCookie = respuesta.headers.getSetCookie();
		for (const linea of setCookie) {
			const [par, ...atributos] = linea.split(';').map((parte) => parte.trim());
			const [nombre, valor] = par.split('=');
			if (atributos.includes('Max-Age=0')) {
				this.cookies.delete(nombre);
			} else {
				this.cookies.set(nombre, valor);
			}
		}
		return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, setCookie };
	}

	entrar(correo: string, contrasena: string): Promise<Respuesta> {
		return this.pedir('sesion', { correo, contrasena });
	}
}

/** RFC 6238 con los valores de Supabase Auth: SHA-1, 6 cifras, pasos de 30 s. */
function codigoTotp(claveBase32: string, ahora = Date.now()): string {
	const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	let bits = '';
	for (const letra of claveBase32.replace(/=+$/, '').toUpperCase()) {
		bits += ALFABETO.indexOf(letra).toString(2).padStart(5, '0');
	}
	const clave = Buffer.from((bits.match(/.{8}/g) ?? []).map((octeto) => parseInt(octeto, 2)));
	const contador = Buffer.alloc(8);
	contador.writeBigUInt64BE(BigInt(Math.floor(ahora / 30_000)));
	const resumen = createHmac('sha1', clave).update(contador).digest();
	const desplazamiento = resumen[19] & 0x0f;
	return String((resumen.readUInt32BE(desplazamiento) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function claveDeUri(uri: string): string {
	const clave = new URL(uri).searchParams.get('secret');
	assert.ok(clave, 'la uri lleva la clave');
	return clave;
}

// ---------------------------------------------------------------------------------------------
// Datos de partida
// ---------------------------------------------------------------------------------------------

async function publica(ruta: string, cuerpo: object, ip: string): Promise<Record<string, any>> {
	const respuesta = await apiPublica(crearPeticion(ruta, cuerpo), { ip } as Context);
	const datos = (await respuesta.json()) as Record<string, any>;
	assert.equal(respuesta.status, 200, JSON.stringify(datos));
	return datos;
}

function tokenDe(enlace: string): string {
	const token = /#t=([\w-]{22})$/.exec(enlace)?.[1];
	assert.ok(token, enlace);
	return token;
}

async function prepararDatos(): Promise<void> {
	const equipo = await publica(
		'/api/equipos',
		{
			idioma: 'es',
			claveEnvio: randomUUID(),
			categoria: 'juvenil-senior',
			equipo: { nombre: EQUIPO_ADULTOS },
			capitan: { nombre: 'Ana Capitana E8', fechaNacimiento: '1995-05-17', correo: 'ana.e8@example.test', telefono: '600123456' },
			casillas: SIN_OPCIONALES,
		},
		'203.0.113.180',
	);
	const token = tokenDe(equipo.enlaceInvitacion);
	for (const [nombre, correo, casillas] of [
		['Bea Jugadora E8', 'bea.e8@example.test', SIN_OPCIONALES],
		['Carla Jugadora E8', 'carla.e8@example.test', CON_IMAGEN],
	] as const) {
		await publica(
			'/api/jugadores/adulto',
			{ idioma: 'es', claveEnvio: randomUUID(), token, jugador: { nombre, fechaNacimiento: '2000-02-02', correo, telefono: '600222333' }, casillas },
			'203.0.113.181',
		);
	}

	const menores = await publica(
		'/api/equipos',
		{
			idioma: 'ca',
			claveEnvio: randomUUID(),
			categoria: 'infantil-cadet',
			fechaNacimientoCapitan: '2012-03-14',
			equipo: { nombre: EQUIPO_MENORES },
			contacto: { correo: 'contacte.e8@example.test', telefono: '600111222' },
			privacidadLeida: true,
		},
		'203.0.113.182',
	);
	// El menor queda en `pendiente_verificacion`: el tutor no escribe el código.
	const caso = casoInscribirMenor({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.test',
		proveedor: proveedorMemoria(),
	});
	const cuerpo = {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token: tokenDe(menores.enlaceInvitacion),
		menor: { nombre: 'Pau Menor E8', fechaNacimiento: '2013-04-05' },
		tutor: { nombre: 'Tutora Inventada E8', dni: '12345678Z', fechaNacimiento: '1985-04-02', correo: 'tutora.e8@example.test', telefono: '600999888', relacion: 'madre' },
		casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false },
	};
	const respuesta = await manejarApiPublica(crearPeticion('/api/inscripciones/menor', cuerpo), { ip: '203.0.113.183' }, {
		entorno: process.env,
		casos: { 'inscripciones/menor': caso },
	});
	assert.equal(respuesta.status, 200);

	// Un usuario de Auth que no es webmaster, con la misma forma que el del seed.
	ejecutarSql(
		`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
		   raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
		   email_change_token_new, email_change)
		 values ('00000000-0000-0000-0000-000000000000', :'id', 'authenticated', 'authenticated', :'correo',
		   extensions.crypt(:'contrasena', extensions.gen_salt('bf')), now(),
		   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
		 insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
		 values (:'id', :'id', :'id', 'email', jsonb_build_object('sub', :'id', 'email', :'correo', 'email_verified', true), now(), now(), now());`,
		SIN_PERMISO,
	);
}

function idJugador(nombre: string): string {
	return ejecutarSql(`select id from inscripciones.jugador where nombre_completo = :'nombre'`, { nombre });
}

function cuenta(sql: string, variables: Record<string, string> = {}): number {
	return Number(ejecutarSql(sql, variables));
}

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
	await prepararDatos();
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

// ---------------------------------------------------------------------------------------------
// Pruebas
// ---------------------------------------------------------------------------------------------

/** La sesión de dos pasos del webmaster, que usan las pruebas de las acciones. */
let webmaster: Navegador;
let claveTotp = '';

describe('E8 · el webmaster entra con dos pasos (US14, FR-109)', () => {
	it('sin sesión, el panel da 401 sin_sesion', async () => {
		const { estado, datos } = await new Navegador('203.0.113.190').pedir('panel');
		assert.deepEqual([estado, datos.error], [401, 'sin_sesion']);
	});

	it('la contraseña mala y el usuario que no es webmaster reciben el mismo 401 credenciales, sin cookies', async () => {
		const navegador = new Navegador('203.0.113.191');
		const mala = await navegador.entrar(WEBMASTER.correo, 'contrasena-equivocada');
		const ajeno = await navegador.entrar(SIN_PERMISO.correo, SIN_PERMISO.contrasena);
		for (const respuesta of [mala, ajeno]) {
			assert.equal(respuesta.estado, 401);
			assert.deepEqual(respuesta.datos, { ok: false, error: 'credenciales' });
		}
		assert.equal(navegador.cookies.size, 0);
	});

	it('el primer acceso pide el alta; sin el código el panel da 403 mfa_requerida; con él, se abre', async () => {
		webmaster = new Navegador('203.0.113.192');
		const acceso = await webmaster.entrar(WEBMASTER.correo, WEBMASTER.contrasena);
		assert.equal(acceso.estado, 200, JSON.stringify(acceso.datos));
		assert.deepEqual(acceso.datos, { ok: true, mfa: 'alta' });
		assert.equal(acceso.setCookie.length, 2);
		for (const cookie of acceso.setCookie) {
			assert.match(cookie, /; Path=\/api\/admin; HttpOnly; Secure; SameSite=Strict$/);
		}

		const sinSegundoPaso = await webmaster.pedir('panel');
		assert.deepEqual([sinSegundoPaso.estado, sinSegundoPaso.datos.error], [403, 'mfa_requerida']);

		const alta = await webmaster.pedir('sesion/mfa/alta');
		assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
		assert.match(alta.datos.uri, /^otpauth:\/\/totp\//);
		claveTotp = claveDeUri(alta.datos.uri);

		const codigoMalo = codigoTotp(claveTotp) === '000000' ? '111111' : '000000';
		const fallo = await webmaster.pedir('sesion/mfa', { codigo: codigoMalo });
		assert.deepEqual([fallo.estado, fallo.datos.error], [401, 'codigo_mfa']);
		assert.equal((await webmaster.pedir('panel')).estado, 403, 'el código malo no abre nada');

		const bueno = await webmaster.pedir('sesion/mfa', { codigo: codigoTotp(claveTotp) });
		assert.equal(bueno.estado, 200, JSON.stringify(bueno.datos));
		const panel = await webmaster.pedir('panel');
		assert.equal(panel.estado, 200, JSON.stringify(panel.datos));
		assert.equal(panel.datos.torneo.ibanConfigurado, true);
	});

	it('con el factor ya activo, el siguiente acceso pide verificar y no deja otro alta', async () => {
		const otro = new Navegador('203.0.113.193');
		const acceso = await otro.entrar(WEBMASTER.correo, WEBMASTER.contrasena);
		assert.deepEqual(acceso.datos, { ok: true, mfa: 'verificar' });
		const alta = await otro.pedir('sesion/mfa/alta');
		assert.deepEqual([alta.estado, alta.datos.error], [409, 'mfa_ya_activa']);
	});

	it('el 6.º intento de acceso en 10 minutos da 429, aunque la contraseña sea buena', async () => {
		const navegador = new Navegador('203.0.113.194');
		for (let intento = 1; intento <= 5; intento += 1) {
			assert.equal((await navegador.entrar(WEBMASTER.correo, `mala-${intento}`)).estado, 401);
		}
		const sexto = await navegador.entrar(WEBMASTER.correo, WEBMASTER.contrasena);
		assert.equal(sexto.estado, 429);
		assert.equal(sexto.datos.error, 'limite_intentos');
		assert.ok(sexto.datos.reintentarEnSegundos > 0);
		assert.equal(navegador.cookies.size, 0);
	});
});

describe('E8 · acciones del webmaster', () => {
	it('el pago queda en pago_historial y no en registro_administracion; C7 sale una sola vez', async () => {
		const jugadorId = idJugador('Bea Jugadora E8');
		const registrosAntes = cuenta('select count(*) from inscripciones.registro_administracion');

		const marcar = await webmaster.pedir('pago', { jugadorId, pagado: true });
		assert.equal(marcar.estado, 200, JSON.stringify(marcar.datos));
		assert.deepEqual(marcar.datos, { ok: true, jugador: { id: jugadorId, estado: 'pagado', pagado: true, confirmacionEnviada: true } });

		const desmarcar = await webmaster.pedir('pago', { jugadorId, pagado: false });
		assert.equal(desmarcar.datos.jugador.estado, 'inscrito_pendiente_pago');
		assert.equal(desmarcar.datos.jugador.confirmacionEnviada, true);
		assert.equal((await webmaster.pedir('pago', { jugadorId, pagado: true })).datos.jugador.estado, 'pagado');

		assert.equal(cuenta(`select count(*) from inscripciones.correo_pendiente where jugador_id = :'id' and tipo = 'C7'`, { id: jugadorId }), 1);
		assert.equal(
			ejecutarSql(
				`select string_agg(pagado::text || ':' || (webmaster_id = '00000000-0000-0000-0000-00000000aa01')::text, ',' order by en)
				   from inscripciones.pago_historial where jugador_id = :'id'`,
				{ id: jugadorId },
			),
			'true:true,false:true,true:true',
		);
		assert.equal(cuenta('select count(*) from inscripciones.registro_administracion'), registrosAntes, 'el pago no va al registro de administración');
	});

	it('un menor sin verificar no se marca: 409 jugador_no_verificado y no cambia nada', async () => {
		const jugadorId = idJugador('Pau Menor E8');
		const { estado, datos } = await webmaster.pedir('pago', { jugadorId, pagado: true });
		assert.deepEqual([estado, datos.error], [409, 'jugador_no_verificado']);
		assert.equal(ejecutarSql(`select estado from inscripciones.jugador where id = :'id'`, { id: jugadorId }), 'pendiente_verificacion');
		assert.equal(cuenta(`select count(*) from inscripciones.pago_historial where jugador_id = :'id'`, { id: jugadorId }), 0);
	});

	it('la lista sin permiso de imagen solo da nombre y equipo de quien no lo dio', async () => {
		const { estado, datos } = await webmaster.pedir('sin-imagen');
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.deepEqual(
			[...datos.jugadores].sort((a, b) => a.nombre.localeCompare(b.nombre)),
			[
				{ nombre: 'Ana Capitana E8', equipo: EQUIPO_ADULTOS },
				{ nombre: 'Bea Jugadora E8', equipo: EQUIPO_ADULTOS },
			],
		);
	});

	it('sin el segundo paso no se ve la lista ni se marca nada', async () => {
		const primerPaso = new Navegador('203.0.113.195');
		assert.equal((await primerPaso.entrar(WEBMASTER.correo, WEBMASTER.contrasena)).estado, 200);
		for (const [ruta, cuerpo] of [['sin-imagen', {}], ['pago', { jugadorId: idJugador('Carla Jugadora E8'), pagado: true }]] as const) {
			const { estado, datos } = await primerPaso.pedir(ruta, cuerpo);
			assert.deepEqual([estado, datos.error], [403, 'mfa_requerida'], ruta);
		}
		assert.equal(ejecutarSql(`select estado from inscripciones.jugador where nombre_completo = 'Carla Jugadora E8'`), 'inscrito_pendiente_pago');
	});

	it('al salir se borran las cookies y la sesión ya no sirve', async () => {
		const cookiesDeAntes = new Map(webmaster.cookies);
		const salida = await webmaster.pedir('sesion', {}, 'DELETE');
		assert.equal(salida.estado, 200);
		assert.equal(webmaster.cookies.size, 0);
		assert.ok(salida.setCookie.every((cookie) => cookie.includes('Max-Age=0')));

		// Con las cookies viejas, el token de refresco ya está revocado en Supabase Auth.
		const copia = new Navegador('203.0.113.196');
		for (const [nombre, valor] of cookiesDeAntes) {
			copia.cookies.set(nombre, valor);
		}
		const { estado, datos } = await copia.pedir('panel');
		assert.deepEqual([estado, datos.error], [401, 'sin_sesion']);
	});
});
