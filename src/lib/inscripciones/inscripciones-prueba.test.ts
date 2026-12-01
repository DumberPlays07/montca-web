/**
 * Tests del modo `prueba` del cliente (T041): respuestas de ejemplo con la forma de
 * `contracts/api-publica.md` para que Pablo construya los formularios sin la base.
 *
 * La forma de las respuestas es la que ya esperan `FormularioCrearEquipo`, `ConfirmacionEquipo`,
 * `BloqueCompartir`, `PaginaUnirse` y `EntrarConCodigo` (leída de sus comentarios); lo comprueba
 * `describe('lo que esperan los componentes de Pablo')`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerFragmento } from '../../scripts/inscripciones-cliente.ts';
import { TOKENS_PRUEBA, crearSimulador } from '../../scripts/inscripciones-prueba.ts';

const ORIGEN = 'https://ejemplo.test';

function simulador() {
	return crearSimulador({ retardoMs: 0, origen: ORIGEN, ahora: () => new Date('2026-12-01T10:00:00.000Z') });
}

const CASILLAS_ADULTO = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };

function equipoJuvenil(cambios: Record<string, unknown> = {}) {
	return {
		idioma: 'ca',
		claveEnvio: '11111111-1111-4111-8111-111111111111',
		categoria: 'juvenil-senior',
		equipo: { nombre: 'Los Rayos' },
		capitan: { nombre: 'Marta García', fechaNacimiento: '2000-05-17', correo: 'marta@ejemplo.test', telefono: '600000000' },
		casillas: CASILLAS_ADULTO,
		...cambios,
	};
}

function equipoInfantil(cambios: Record<string, unknown> = {}) {
	return {
		idioma: 'es',
		claveEnvio: '22222222-2222-4222-8222-222222222222',
		categoria: 'infantil-cadet',
		fechaNacimientoCapitan: '2012-03-04',
		equipo: { nombre: 'Els Cadets' },
		contacto: { correo: 'tutor@ejemplo.test', telefono: '600000001' },
		privacidadLeida: true,
		...cambios,
	};
}

describe('TOKENS_PRUEBA', () => {
	it('todos son tokens válidos para el lector del fragmento (22 caracteres base64url)', () => {
		for (const [nombre, token] of Object.entries(TOKENS_PRUEBA)) {
			assert.equal(token.length, 22, nombre);
			assert.deepEqual(leerFragmento(`#t=${token}`), { t: token }, nombre);
		}
	});
});

describe('POST /api/equipos', () => {
	it('un capitán juvenil/sénior recibe lo que enseña ConfirmacionEquipo', async () => {
		const respuesta = await simulador()('/api/equipos', equipoJuvenil());

		assert.equal(respuesta.ok, true);
		assert.deepEqual(respuesta.equipo, { nombre: 'Los Rayos', categoria: 'juvenil-senior' });
		assert.equal(respuesta.enlaceInvitacion, `${ORIGEN}/inscripcio/equip/#t=${TOKENS_PRUEBA.juvenil}`);
		assert.equal(respuesta.enlaceGestion, `${ORIGEN}/inscripcio/gestio/#g=${TOKENS_PRUEBA.gestion}`);
		assert.match(String(respuesta.codigo), /^\d{6}$/);
		assert.equal(respuesta.reutilizado, false);
		assert.equal('avisoCorreo' in respuesta, false);
	});

	it('los enlaces llevan el prefijo /es/ cuando la petición es en castellano', async () => {
		const respuesta = await simulador()('/api/equipos', equipoInfantil());
		assert.equal(respuesta.ok, true);
		assert.equal(respuesta.enlaceInvitacion, `${ORIGEN}/es/inscripcio/equip/#t=${TOKENS_PRUEBA.infantil}`);
		assert.equal(respuesta.enlaceGestion, `${ORIGEN}/es/inscripcio/gestio/#g=${TOKENS_PRUEBA.gestion}`);
		assert.deepEqual(respuesta.equipo, { nombre: 'Els Cadets', categoria: 'infantil-cadet' });
	});

	it('el código es de seis cifras con ceros a la izquierda, como lo reparte BloqueCompartir en dos grupos', async () => {
		const { codigo } = await simulador()('/api/equipos', equipoJuvenil());
		assert.equal(codigo, '048213');
	});

	it('el enlace de invitación que da se puede leer con leerFragmento y abre la página de unirse en prueba', async () => {
		const sim = simulador();
		const { enlaceInvitacion } = await sim('/api/equipos', equipoJuvenil());
		const fragmento = new URL(String(enlaceInvitacion)).hash;
		const { t } = leerFragmento(fragmento);
		assert.ok(t);
		const acceso = await sim('/api/acceso', { token: t });
		assert.equal(acceso.ok, true);
		assert.equal(acceso.formulario, 'adulto');
	});

	it('el mismo claveEnvio devuelve lo mismo con reutilizado (doble clic, FR-018)', async () => {
		const sim = simulador();
		const primera = await sim('/api/equipos', equipoJuvenil());
		const segunda = await sim('/api/equipos', equipoJuvenil());
		assert.equal(primera.reutilizado, false);
		assert.equal(segunda.reutilizado, true);
		assert.equal(segunda.codigo, primera.codigo);
	});

	it('un nombre con «avís de correu» da avisoCorreo: true (FR-024)', async () => {
		const respuesta = await simulador()('/api/equipos', equipoJuvenil({ equipo: { nombre: 'Sense correo' } }));
		assert.equal(respuesta.ok, true);
		assert.equal(respuesta.avisoCorreo, true);
	});

	const TRUCOS: Array<[string, string, Record<string, unknown>]> = [
		['repetido', 'nombre_repetido', {}],
		['repetit', 'nombre_repetido', {}],
		['ofensivo', 'nombre_ofensivo', {}],
		['cerradas', 'inscripciones_cerradas', {}],
		['tancades', 'inscripciones_cerradas', {}],
		['completa', 'categoria_completa', {}],
		['limite', 'limite_intentos', { reintentarEnSegundos: 480 }],
		['caido', 'no_disponible', {}],
	];
	for (const [palabra, error, extras] of TRUCOS) {
		it(`un nombre de equipo con «${palabra}» devuelve ${error}`, async () => {
			const respuesta = await simulador()('/api/equipos', equipoJuvenil({ equipo: { nombre: `Equipo ${palabra}` } }));
			assert.deepEqual(respuesta, { ok: false, error, ...extras });
		});
	}

	it('un capitán nacido en 2015 o después no tiene categoría', async () => {
		const respuesta = await simulador()('/api/equipos', equipoJuvenil({ capitan: { ...equipoJuvenil().capitan, fechaNacimiento: '2015-01-01' } }));
		assert.deepEqual(respuesta, { ok: false, error: 'sin_categoria' });
	});

	it('una categoría que no cuadra con el año de nacimiento da fuera_de_categoria con la correcta', async () => {
		const respuesta = await simulador()(
			'/api/equipos',
			equipoJuvenil({ capitan: { ...equipoJuvenil().capitan, fechaNacimiento: '2012-05-17' } }),
		);
		assert.deepEqual(respuesta, { ok: false, error: 'fuera_de_categoria', categoriaCorrecta: 'infantil-cadet' });
	});

	it('el año límite y los de al lado: 2010 es juvenil/sénior, 2011 y 2014 infantil/cadete, 2015 sin categoría', async () => {
		const sim = simulador();
		const con = (fecha: string) =>
			sim('/api/equipos', equipoJuvenil({ claveEnvio: crypto.randomUUID(), capitan: { ...equipoJuvenil().capitan, fechaNacimiento: fecha } }));
		assert.equal((await con('2010-12-31')).ok, true);
		assert.equal((await con('2011-01-01')).error, 'fuera_de_categoria');
		assert.equal((await con('2014-12-31')).error, 'fuera_de_categoria');
		assert.equal((await con('2015-01-01')).error, 'sin_categoria');
	});

	it('falta una casilla obligatoria: 400 con campos', async () => {
		const respuesta = await simulador()('/api/equipos', equipoJuvenil({ casillas: { ...CASILLAS_ADULTO, aptitud: false } }));
		assert.deepEqual(respuesta, { ok: false, error: 'casilla_obligatoria', campos: { aptitud: 'casilla_obligatoria' } });
	});

	it('el capitán infantil/cadete sin marcar la política leída: casilla_obligatoria en privacidadLeida', async () => {
		const respuesta = await simulador()('/api/equipos', equipoInfantil({ privacidadLeida: false }));
		assert.deepEqual(respuesta, { ok: false, error: 'casilla_obligatoria', campos: { privacidadLeida: 'casilla_obligatoria' } });
	});

	it('un cuerpo que no es un objeto o sin categoría no revienta: cuerpo_no_valido', async () => {
		const sim = simulador();
		assert.equal((await sim('/api/equipos', {})).error, 'cuerpo_no_valido');
		assert.equal((await sim('/api/equipos', { categoria: 'otra' })).error, 'cuerpo_no_valido');
	});
});

describe('POST /api/acceso', () => {
	it('con un código válido da el equipo, el formulario y el token de invitación (FR-028)', async () => {
		const respuesta = await simulador()('/api/acceso', { codigo: '123 456' });
		assert.deepEqual(respuesta, {
			ok: true,
			equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
			formulario: 'adulto',
			admite: true,
			token: TOKENS_PRUEBA.juvenil,
		});
	});

	it('el código 654321 es un equipo infantil/cadete: formulario de tutor', async () => {
		const respuesta = await simulador()('/api/acceso', { codigo: '654321' });
		assert.equal(respuesta.formulario, 'tutor');
		assert.equal(respuesta.token, TOKENS_PRUEBA.infantil);
		assert.deepEqual(respuesta.equipo, { nombre: 'Els Cadets', categoria: 'infantil-cadet' });
	});

	it('con un token, no devuelve ningún token', async () => {
		const respuesta = await simulador()('/api/acceso', { token: TOKENS_PRUEBA.juvenil });
		assert.equal(respuesta.ok, true);
		assert.equal('token' in respuesta, false);
		assert.equal('codigo' in respuesta, false, 'el código del equipo no se devuelve nunca');
	});

	it('con un tokenReanudacion, siempre el formulario del tutor', async () => {
		const respuesta = await simulador()('/api/acceso', { tokenReanudacion: TOKENS_PRUEBA.reanudacion });
		assert.equal(respuesta.ok, true);
		assert.equal(respuesta.formulario, 'tutor');
	});

	const CASOS_DE_CODIGO: Array<[string, Record<string, unknown>]> = [
		['000000', { ok: false, error: 'codigo_no_valido' }],
		['111111', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }],
		['abc', { ok: false, error: 'codigo_no_valido' }],
		['12345', { ok: false, error: 'codigo_no_valido' }],
	];
	for (const [codigo, esperado] of CASOS_DE_CODIGO) {
		it(`el código «${codigo}» da ${String(esperado.error)}`, async () => {
			assert.deepEqual(await simulador()('/api/acceso', { codigo }), esperado);
		});
	}

	it('el código 222222 es un equipo completo y el 333333 uno con las inscripciones cerradas, sin dar acceso (FR-026)', async () => {
		const completo = await simulador()('/api/acceso', { codigo: '222222' });
		assert.equal(completo.ok, true);
		assert.equal(completo.admite, false);
		assert.equal(completo.motivo, 'equipo_completo');
		assert.equal('formulario' in completo, false);

		const cerradas = await simulador()('/api/acceso', { codigo: '333333' });
		assert.equal(cerradas.admite, false);
		assert.equal(cerradas.motivo, 'inscripciones_cerradas');
	});

	it('los tokens de prueba del enlace roto, del equipo completo y de las inscripciones cerradas', async () => {
		const sim = simulador();
		assert.deepEqual(await sim('/api/acceso', { token: TOKENS_PRUEBA.invalido }), { ok: false, error: 'enlace_no_valido' });
		assert.equal((await sim('/api/acceso', { token: TOKENS_PRUEBA.completo })).motivo, 'equipo_completo');
		assert.equal((await sim('/api/acceso', { token: TOKENS_PRUEBA.cerradas })).motivo, 'inscripciones_cerradas');
		assert.deepEqual(await sim('/api/acceso', { tokenReanudacion: TOKENS_PRUEBA.invalido }), { ok: false, error: 'enlace_no_valido' });
	});

	it('sin código ni token, es una petición mal hecha', async () => {
		assert.equal((await simulador()('/api/acceso', {})).error, 'cuerpo_no_valido');
	});
});

describe('POST /api/jugadores/adulto', () => {
	function jugador(cambios: Record<string, unknown> = {}) {
		return {
			idioma: 'es',
			claveEnvio: '33333333-3333-4333-8333-333333333333',
			token: TOKENS_PRUEBA.juvenil,
			jugador: { nombre: 'Luis Pérez', fechaNacimiento: '1998-02-03', correo: 'luis@ejemplo.test', telefono: '600000002' },
			casillas: CASILLAS_ADULTO,
			...cambios,
		};
	}

	it('inscribe y deja al jugador pendiente de pago', async () => {
		assert.deepEqual(await simulador()('/api/jugadores/adulto', jugador()), {
			ok: true,
			jugador: { estado: 'inscrito_pendiente_pago' },
			equipo: { nombre: 'Los Rayos' },
		});
	});

	it('un código en la petición no vale: solo el token (FR-028)', async () => {
		const respuesta = await simulador()('/api/jugadores/adulto', jugador({ codigo: '123456' }));
		assert.equal(respuesta.ok, false);
		assert.equal(respuesta.error, 'cuerpo_no_valido');
	});

	it('el token roto, el del equipo completo y el de las inscripciones cerradas dan su error', async () => {
		const sim = simulador();
		assert.equal((await sim('/api/jugadores/adulto', jugador({ token: TOKENS_PRUEBA.invalido }))).error, 'enlace_no_valido');
		assert.equal((await sim('/api/jugadores/adulto', jugador({ token: TOKENS_PRUEBA.completo }))).error, 'equipo_completo');
		assert.equal((await sim('/api/jugadores/adulto', jugador({ token: TOKENS_PRUEBA.cerradas }))).error, 'inscripciones_cerradas');
	});

	it('falta una casilla obligatoria', async () => {
		const respuesta = await simulador()('/api/jugadores/adulto', jugador({ casillas: { ...CASILLAS_ADULTO, normas: false } }));
		assert.deepEqual(respuesta, { ok: false, error: 'casilla_obligatoria', campos: { normas: 'casilla_obligatoria' } });
	});
});

describe('POST /api/inscripciones/menor', () => {
	function menor(cambios: Record<string, unknown> = {}) {
		return {
			idioma: 'ca',
			claveEnvio: '44444444-4444-4444-8444-444444444444',
			token: TOKENS_PRUEBA.infantil,
			tutor: { nombre: 'Ana Ruiz', dni: '12345678Z', fechaNacimiento: '1980-01-01', correo: 'ana@ejemplo.test', telefono: '600000003', relacion: 'madre' },
			menor: { nombre: 'Pau Ruiz', fechaNacimiento: '2012-06-01' },
			casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false },
			...cambios,
		};
	}

	it('da el token de reanudación y las caducidades del código (30 min) y de la inscripción (48 h)', async () => {
		const respuesta = await simulador()('/api/inscripciones/menor', menor());
		assert.deepEqual(respuesta, {
			ok: true,
			tokenReanudacion: TOKENS_PRUEBA.reanudacion,
			caduca: { codigoEn: '2026-12-01T10:30:00.000Z', inscripcionEn: '2026-12-03T10:00:00.000Z' },
			reutilizado: false,
			sustituida: false,
		});
	});

	it('datos de salud sin la casilla A4: salud_sin_consentimiento', async () => {
		const respuesta = await simulador()('/api/inscripciones/menor', menor({ salud: { alergias: 'Frutos secos' } }));
		assert.deepEqual(respuesta, { ok: false, error: 'salud_sin_consentimiento' });
	});

	it('datos de salud con A4 marcada se aceptan; salud vacía no cuenta como datos', async () => {
		const sim = simulador();
		const conA4 = await sim('/api/inscripciones/menor', menor({ salud: { alergias: 'x' }, casillas: { a1: true, a2: true, a3: true, a4: true, a5: true, a6: false, a7: false } }));
		assert.equal(conA4.ok, true);
		const vacia = await sim('/api/inscripciones/menor', menor({ claveEnvio: crypto.randomUUID(), salud: { alergias: '  ' } }));
		assert.equal(vacia.ok, true);
	});

	it('falta una casilla obligatoria (A1, A2, A3 y A5)', async () => {
		for (const casilla of ['a1', 'a2', 'a3', 'a5']) {
			const respuesta = await simulador()(
				'/api/inscripciones/menor',
				menor({ casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false, [casilla]: false } }),
			);
			assert.deepEqual(respuesta, { ok: false, error: 'casilla_obligatoria', campos: { [casilla]: 'casilla_obligatoria' } }, casilla);
		}
	});

	it('el mismo claveEnvio devuelve reutilizado; un menor distinto con el mismo nombre sustituye (FR-103)', async () => {
		const sim = simulador();
		await sim('/api/inscripciones/menor', menor());
		assert.equal((await sim('/api/inscripciones/menor', menor())).reutilizado, true);
		const sustituta = await sim('/api/inscripciones/menor', menor({ claveEnvio: crypto.randomUUID() }));
		assert.equal(sustituta.sustituida, true);
	});

	it('acepta el token de reanudación y rechaza un código', async () => {
		const sim = simulador();
		assert.equal((await sim('/api/inscripciones/menor', menor({ token: undefined, tokenReanudacion: TOKENS_PRUEBA.reanudacion }))).ok, true);
		assert.equal((await sim('/api/inscripciones/menor', menor({ codigo: '123456' }))).error, 'cuerpo_no_valido');
	});
});

describe('endpoints que todavía no tienen respuesta de ejemplo', () => {
	it('dicen no_implementado, como el servidor, en vez de inventar una respuesta', async () => {
		const sim = simulador();
		for (const ruta of [
			'/api/inscripciones/menor/verificar',
			'/api/inscripciones/menor/reenviar',
			'/api/inscripciones/menor/estado',
			'/api/gestion/panel',
			'/api/gestion/recuperar',
		]) {
			assert.deepEqual(await sim(ruta, {}), { ok: false, error: 'no_implementado' }, ruta);
		}
	});

	it('una ruta que no existe es no_encontrado', async () => {
		assert.deepEqual(await simulador()('/api/inventada', {}), { ok: false, error: 'no_encontrado' });
	});
});

describe('lo que esperan los componentes de Pablo', () => {
	it('ConfirmacionEquipo y BloqueCompartir: equipo.nombre, equipo.categoria, enlaceInvitacion, codigo, enlaceGestion y avisoCorreo', async () => {
		const sim = simulador();
		const ok = await sim('/api/equipos', equipoJuvenil());
		for (const clave of ['equipo', 'enlaceInvitacion', 'codigo', 'enlaceGestion', 'reutilizado']) {
			assert.ok(clave in ok, `falta ${clave}`);
		}
		// El enlace de gestión es para abrir, nunca el de invitación (BloqueCompartir no lo recibe).
		assert.notEqual(ok.enlaceGestion, ok.enlaceInvitacion);
		assert.ok(!String(ok.enlaceInvitacion).includes('gestio'));
	});

	it('el nombre de la categoría de la respuesta es el id que FormularioCrearEquipo pone en data-categoria', async () => {
		const sim = simulador();
		assert.equal((await sim('/api/equipos', equipoJuvenil())).equipo?.categoria, 'juvenil-senior');
		assert.equal((await sim('/api/equipos', equipoInfantil())).equipo?.categoria, 'infantil-cadet');
	});

	it('PaginaUnirse: equipo.nombre y formulario «adulto» o «tutor»', async () => {
		const sim = simulador();
		for (const [codigo, formulario] of [['123456', 'adulto'], ['654321', 'tutor']] as const) {
			const respuesta = await sim('/api/acceso', { codigo });
			assert.ok(respuesta.equipo?.nombre);
			assert.equal(respuesta.formulario, formulario);
		}
	});

	it('el simulador no guarda nada en el navegador: no toca ningún objeto global', async () => {
		const antes = Object.keys(globalThis).sort().join();
		await simulador()('/api/equipos', equipoJuvenil());
		assert.equal(Object.keys(globalThis).sort().join(), antes);
	});
});
