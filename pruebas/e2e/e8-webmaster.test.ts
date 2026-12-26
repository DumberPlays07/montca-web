/**
 * E8 (T156, plan §4, US14): el webmaster entra y marca el pago, contra la pila local (base y Supabase Auth), llamando
 * al handler real de `netlify/functions/api-admin.mts` con una `Request`. Sin navegador.
 *
 * Comprueba la sesión (401 sin ella, el mismo `credenciales` para la contraseña mala y para quien no está en la tabla
 * `webmaster`), el segundo paso obligatorio (403 `mfa_requerida` hasta verificar el código TOTP), el límite de 5
 * intentos en 10 minutos (FR-109), que el pago queda en `pago_historial` y no en `registro_administracion`, que C6
 * (menor) y C7 (adulto) salen una sola vez aunque se marque, desmarque y vuelva a marcar (T159 y T162, FR-061 a
 * FR-063, FR-071), que un menor sin verificar no se marca (FR-066) y que la lista sin permiso de imagen
 * solo da nombre y equipo (FR-108).
 *
 * El webmaster es el de `supabase/seed.sql`: correo y contraseña de prueba que solo existen en la base local. El código
 * TOTP se calcula aquí (RFC 6238) con la clave que devuelve el alta, como haría la aplicación de autenticación.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiAdmin } from '../../src/lib/inscripciones/api-admin.ts';
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoMarcarPago } from '../../src/lib/inscripciones/casos-de-uso/admin-pago.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import type { CorreoSaliente } from '../../src/lib/inscripciones/correo/proveedor.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, proveedorMemoria, reiniciarBase } from '../utilidades.ts';
import { claveDeUri, codigoTotp, Navegador, WEBMASTER } from './panel.ts';

/** Usuario de Auth que no está en la tabla `webmaster`: se crea en `before`, también solo en local. */
const SIN_PERMISO = { id: '00000000-0000-0000-0000-00000000bb01', correo: 'sin-permiso@local.test', contrasena: 'sin-permiso-local-1234' };
const SIN_OPCIONALES = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
const CON_IMAGEN = { ...SIN_OPCIONALES, imagen: true };
const EQUIPO_ADULTOS = 'Los Rayos E8';
const EQUIPO_MENORES = 'Els Menuts E8';

let variablesGuardadas: Record<string, string | undefined> = {};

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

/** El alta va por el caso de uso con un proveedor en memoria, para leer el código de C2. */
async function inscribirMenor(token: string, nombre: string, correo: string, ip: string): Promise<{ token: string; c2: CorreoSaliente }> {
	const proveedor = proveedorMemoria();
	const caso = casoInscribirMenor({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.test',
		proveedor,
	});
	const cuerpo = {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token,
		menor: { nombre, fechaNacimiento: '2013-04-05' },
		tutor: { nombre: 'Tutora Inventada E8', dni: '12345678Z', fechaNacimiento: '1985-04-02', correo, telefono: '600999888', relacion: 'madre' },
		// A4 sin marcar (no hay salud) y A6 marcada: Laia no sale en la lista sin permiso de imagen.
		casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: true, a7: false },
	};
	const respuesta = await manejarApiPublica(crearPeticion('/api/inscripciones/menor', cuerpo), { ip }, {
		entorno: process.env,
		casos: { 'inscripciones/menor': caso },
	});
	const datos = (await respuesta.json()) as Record<string, any>;
	assert.equal(respuesta.status, 200, JSON.stringify(datos));
	return { token: datos.tokenReanudacion, c2: proveedor.enviados[0] };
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
	// Dos menores: Pau se queda en `pendiente_verificacion` (su tutor no escribe el código) y Laia se verifica.
	const invitacion = tokenDe(menores.enlaceInvitacion);
	await inscribirMenor(invitacion, 'Pau Menor E8', 'tutora.e8@example.test', '203.0.113.183');
	const laia = await inscribirMenor(invitacion, 'Laia Menor E8', 'tutora.laia.e8@example.test', '203.0.113.184');
	const codigo = /\b(\d{3}) (\d{3})\b/.exec(laia.c2.texto);
	assert.ok(codigo, 'C2 lleva el código');
	await publica('/api/inscripciones/menor/verificar', { tokenReanudacion: laia.token, codigo: codigo[1] + codigo[2] }, '203.0.113.185');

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
		// El QR de la pila real: confirma que Auth sigue mandando un SVG que la Function sabe envolver.
		assert.match(alta.datos.qr, /^data:image\/svg\+xml;charset=utf-8,/);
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
	/** Mientras corre `accion`, el pago usa un proveedor de correo que se puede leer. Devuelve lo enviado. */
	async function enviadosAlMarcar(accion: () => Promise<void>): Promise<CorreoSaliente[]> {
		const proveedor = proveedorMemoria();
		const pago = casoMarcarPago({ textosLegales: leerTextosLegales(textosLegalesGenerados), torneo: TORNEO_ACTUAL, origen: 'https://montca.test', proveedor });
		const real = webmaster.manejador;
		webmaster.manejador = (peticion, contexto) => manejarApiAdmin(peticion, { ip: contexto.ip }, { entorno: process.env, casos: { pago } });
		try {
			await accion();
		} finally {
			webmaster.manejador = real;
		}
		return proveedor.enviados;
	}

	/** Marca, desmarca y vuelve a marcar. */
	async function marcarDosVeces(jugadorId: string): Promise<void> {
		const marcar = await webmaster.pedir('pago', { jugadorId, pagado: true });
		assert.equal(marcar.estado, 200, JSON.stringify(marcar.datos));
		assert.deepEqual(marcar.datos, { ok: true, jugador: { id: jugadorId, estado: 'pagado', pagado: true, confirmacionEnviada: true } });
		const desmarcar = await webmaster.pedir('pago', { jugadorId, pagado: false });
		assert.equal(desmarcar.datos.jugador.estado, 'inscrito_pendiente_pago');
		assert.equal(desmarcar.datos.jugador.confirmacionEnviada, true);
		assert.equal((await webmaster.pedir('pago', { jugadorId, pagado: true })).datos.jugador.estado, 'pagado');
	}

	function colaDe(jugadorId: string): string {
		return ejecutarSql(`select string_agg(tipo || ':' || estado, ',') from inscripciones.correo_pendiente where jugador_id = :'id' and tipo in ('C6', 'C7')`, {
			id: jugadorId,
		});
	}

	it('el pago queda en pago_historial y no en registro_administracion; C7 sale una sola vez', async () => {
		const jugadorId = idJugador('Bea Jugadora E8');
		const registrosAntes = cuenta('select count(*) from inscripciones.registro_administracion');

		const enviados = await enviadosAlMarcar(() => marcarDosVeces(jugadorId));

		assert.equal(enviados.length, 1, 'un solo C7');
		assert.equal(enviados[0].para, 'bea.e8@example.test');
		assert.equal(enviados[0].asunto, 'Inscripción confirmada');
		for (const dato of [EQUIPO_ADULTOS, 'Juvenil/Sénior', 'Poliesportiu Municipal de Cocentaina', '27 de diciembre']) {
			assert.ok(enviados[0].texto.includes(dato), dato);
		}
		// Los títulos cortos de lo aceptado; Bea no marcó ninguna opcional.
		for (const titulo of ['Normas y condiciones', 'Declaración de aptitud', 'Protección de datos']) {
			assert.ok(enviados[0].texto.includes(`Aceptada: ${titulo}
`), titulo);
		}
		assert.doesNotMatch(enviados[0].texto, /Derechos de imagen|Información sobre futuras actividades/);
		assert.equal(colaDe(jugadorId), 'C7:enviado');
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

	it('al tutor de un menor verificado le llega un solo C6, con lo que autorizó', async () => {
		const jugadorId = idJugador('Laia Menor E8');
		const enviados = await enviadosAlMarcar(() => marcarDosVeces(jugadorId));

		assert.equal(enviados.length, 1, 'un solo C6');
		const [c6] = enviados;
		assert.equal(c6.para, 'tutora.laia.e8@example.test');
		assert.equal(c6.asunto, 'Inscripción confirmada');
		for (const dato of ['Laia Menor E8', EQUIPO_MENORES, '5 de abril de 2013', textosLegalesGenerados.versionPrivacidad, 'tutora.laia.e8@example.test']) {
			assert.ok(c6.texto.includes(dato), dato);
		}
		// Las siete casillas, con el texto que se guardó y su palabra: A4 y A7 sin marcar.
		const guardadas = JSON.parse(
			ejecutarSql(`select casillas::text from inscripciones.registro_autorizacion where jugador_id = :'id'`, { id: jugadorId }),
		) as { texto: string; aceptada: boolean }[];
		assert.equal(guardadas.length, 7);
		for (const casilla of guardadas) {
			// El correo es texto: de un enlace («[palabras](ruta)», A2) quedan las palabras.
			const palabras = casilla.texto.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
			assert.ok(c6.texto.includes(`${casilla.aceptada ? 'Aceptada' : 'No aceptada'}: ${palabras}`), casilla.texto);
		}
		assert.ok(!c6.texto.includes('12345678Z'), 'sin el DNI del tutor');
		assert.ok(!c6.texto.includes(']('), 'sin sintaxis de enlace');
		assert.equal(colaDe(jugadorId), 'C6:enviado');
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
