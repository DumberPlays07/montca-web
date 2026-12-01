/**
 * Caso de uso «entrar con enlace o código» (`POST /api/acceso`, contracts/api-publica.md, FR-025 a FR-028)
 * con un repositorio falso. Esta parte es la del **token** (T079, US5); la del código (T088, US6) va debajo.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { acceso } from './acceso.ts';

const IP_HASH = 'hash-de-la-ip';
const TOKEN = 'TokenInvitacion000001';

const RPC_ADULTO: ResultadoRpc = {
	ok: true,
	equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
	formulario: 'adulto',
	admite: true,
};
const RPC_TUTOR: ResultadoRpc = {
	ok: true,
	equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' },
	formulario: 'tutor',
	admite: true,
};

interface Ejecucion {
	estado: number;
	datos: Record<string, any>;
	llamadas: LlamadaRegistrada[];
}

async function ejecutar(cuerpo: Record<string, unknown>, resolver: ResultadoRpc): Promise<Ejecucion> {
	const { repositorio, llamadas } = repositorioEnMemoria({ resolver_acceso: resolver });
	const respuesta = await acceso({ cuerpo, ipHash: IP_HASH }, { repositorio });
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, llamadas };
}

describe('acceso · token del enlace (US5)', () => {
	it('un token de juvenil/sénior devuelve el equipo y el formulario de adulto', async () => {
		const { estado, datos, llamadas } = await ejecutar({ token: TOKEN }, RPC_ADULTO);
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
			formulario: 'adulto',
			admite: true,
		});
		assert.deepEqual(llamadas, [{ nombre: 'resolver_acceso', parametros: { p_token: TOKEN } }]);
	});

	it('un token de infantil/cadete devuelve el formulario del tutor', async () => {
		const { datos } = await ejecutar({ token: TOKEN }, RPC_TUTOR);
		assert.equal(datos.formulario, 'tutor');
		assert.equal(datos.equipo.nombre, 'Els Xicotets');
	});

	it('con el token no se gasta el límite de intentos ni se llama a registrar_intento (FR-028)', async () => {
		const { llamadas } = await ejecutar({ token: TOKEN }, RPC_ADULTO);
		assert.equal(llamadas.some((llamada) => llamada.nombre === 'registrar_intento'), false);
	});

	it('el token se limpia de espacios antes de buscarlo', async () => {
		const { llamadas } = await ejecutar({ token: `  ${TOKEN} ` }, RPC_ADULTO);
		assert.deepEqual(llamadas[0].parametros, { p_token: TOKEN });
	});

	it('con las inscripciones cerradas o el equipo completo lleva el motivo y no da acceso (FR-026)', async () => {
		for (const motivo of ['inscripciones_cerradas', 'equipo_completo']) {
			const { estado, datos } = await ejecutar({ token: TOKEN }, { ...RPC_ADULTO, admite: false, motivo });
			assert.equal(estado, 200);
			assert.equal(datos.admite, false);
			assert.equal(datos.motivo, motivo);
			assert.equal(datos.equipo.nombre, 'Los Rayos', 'la persona ve de qué equipo se trata');
		}
	});

	it('sin motivo cuando admite: la respuesta no inventa un motivo', async () => {
		const { datos } = await ejecutar({ token: TOKEN }, RPC_ADULTO);
		assert.equal('motivo' in datos, false);
	});

	it('con token no devuelve ningún token ni el código, aunque la base los mandase', async () => {
		const { datos } = await ejecutar(
			{ token: TOKEN },
			{ ...RPC_ADULTO, token_invitacion: 'otro-token', token_gestion: 'gestion', codigo: '048213' },
		);
		assert.equal('token' in datos, false);
		const texto = JSON.stringify(datos);
		for (const prohibido of ['otro-token', 'gestion', '048213', 'token_invitacion', 'token_gestion', 'codigo']) {
			assert.equal(texto.includes(prohibido), false, `la respuesta no debe llevar «${prohibido}»`);
		}
	});

	it('un token que la base no conoce: 409 enlace_no_valido', async () => {
		const { estado, datos } = await ejecutar({ token: TOKEN }, { ok: false, error: 'enlace_no_valido' });
		assert.equal(estado, 409);
		assert.deepEqual(datos, { ok: false, error: 'enlace_no_valido' });
	});

	it('una base que no responde: 503 no_disponible', async () => {
		const { estado, datos } = await ejecutar({ token: TOKEN }, { ok: false, error: 'no_disponible' });
		assert.equal(estado, 503);
		assert.deepEqual(datos, { ok: false, error: 'no_disponible' });
	});

	it('un error desconocido de la base se cuenta como servicio caído, sin su texto', async () => {
		const { estado, datos } = await ejecutar({ token: TOKEN }, { ok: false, error: 'algo_interno_de_postgres' });
		assert.equal(estado, 503);
		assert.deepEqual(datos, { ok: false, error: 'no_disponible' });
	});

	it('una respuesta de la base sin la forma del contrato: 503, no una excepción', async () => {
		const { estado, datos } = await ejecutar({ token: TOKEN }, { ok: true, equipo: 'no es un objeto' });
		assert.equal(estado, 503);
		assert.equal(datos.error, 'no_disponible');
	});

	for (const [descripcion, token] of [
		['vacío', ''],
		['solo espacios', '   '],
		['un número', 123456],
		['un objeto', { $ne: null }],
		['con símbolos', "' or 1=1 --"],
		['demasiado largo', 'a'.repeat(65)],
	] as const) {
		it(`un token ${descripcion}: enlace_no_valido sin llamar a la base`, async () => {
			const { estado, datos, llamadas } = await ejecutar({ token }, RPC_ADULTO);
			assert.equal(estado, 409);
			assert.equal(datos.error, 'enlace_no_valido');
			assert.deepEqual(llamadas, []);
		});
	}

	it('sin token, código ni token de reanudación: 400 con el campo que falta', async () => {
		const { estado, datos, llamadas } = await ejecutar({}, RPC_ADULTO);
		assert.equal(estado, 400);
		assert.equal(datos.error, 'datos_no_validos');
		assert.deepEqual(datos.campos, { token: 'obligatorio' });
		assert.deepEqual(llamadas, []);
	});

	it('dos entradas a la vez (token y código): 400, no se elige una por el usuario', async () => {
		const { estado, datos, llamadas } = await ejecutar({ token: TOKEN, codigo: '123456' }, RPC_ADULTO);
		assert.equal(estado, 400);
		assert.equal(datos.error, 'datos_no_validos');
		assert.deepEqual(llamadas, []);
	});

	it('el token de reanudación se pasa a la base tal cual y no lleva límite por IP (api-publica.md)', async () => {
		const { estado, datos, llamadas } = await ejecutar({ tokenReanudacion: TOKEN }, { ok: false, error: 'enlace_no_valido' });
		assert.equal(estado, 409);
		assert.equal(datos.error, 'enlace_no_valido');
		assert.deepEqual(llamadas, [{ nombre: 'resolver_acceso', parametros: { p_token_reanudacion: TOKEN } }]);
	});
});

describe('acceso · código de equipo (US6, FR-027 y FR-028)', () => {
	const CODIGO = '123456';
	const TOKEN_CANJEADO = 'TokenCanjeado0000001';
	const PERMITIDO: ResultadoRpc = { ok: true, permitido: true, intentos: 1, reintentar_en: 600 };
	const CANJE: ResultadoRpc = { ...RPC_ADULTO, token_invitacion: TOKEN_CANJEADO };

	async function conCodigo(
		cuerpo: Record<string, unknown>,
		respuestas: { intento?: ResultadoRpc; resolver?: ResultadoRpc } = {},
		ipHash: string = IP_HASH,
	): Promise<Ejecucion> {
		const { repositorio, llamadas } = repositorioEnMemoria({
			registrar_intento: respuestas.intento ?? PERMITIDO,
			resolver_acceso: respuestas.resolver ?? CANJE,
		});
		const respuesta = await acceso({ cuerpo, ipHash }, { repositorio });
		return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, llamadas };
	}

	it('un código válido devuelve el equipo, el formulario y el token de invitación (el canje)', async () => {
		const { estado, datos } = await conCodigo({ codigo: CODIGO });
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
			formulario: 'adulto',
			admite: true,
			token: TOKEN_CANJEADO,
		});
	});

	it('registrar_intento va ANTES de resolver el código, con la acción codigo_equipo y contando', async () => {
		const { llamadas } = await conCodigo({ codigo: CODIGO });
		assert.deepEqual(llamadas, [
			{ nombre: 'registrar_intento', parametros: { p_ip_hash: IP_HASH, p_accion: 'codigo_equipo', p_contar: true } },
			{ nombre: 'resolver_acceso', parametros: { p_codigo: CODIGO } },
		]);
	});

	it('«123 456» vale: los espacios se quitan y el código llega a la base como texto', async () => {
		for (const escrito of ['123 456', ' 123456 ', '1 2 3 4 5 6', '123\u00a0456']) {
			const { estado, llamadas } = await conCodigo({ codigo: escrito });
			assert.equal(estado, 200, JSON.stringify(escrito));
			assert.deepEqual(llamadas[1].parametros, { p_codigo: CODIGO }, JSON.stringify(escrito));
		}
	});

	it('«004217» conserva sus ceros: se compara como texto, no como número', async () => {
		const { llamadas } = await conCodigo({ codigo: '004 217' });
		assert.deepEqual(llamadas[1].parametros, { p_codigo: '004217' });
		assert.equal(typeof llamadas[1].parametros.p_codigo, 'string');
	});

	for (const [descripcion, codigo] of [
		['con menos de 6 cifras', '12345'],
		['con más de 6 cifras', '1234567'],
		['con letras', '12345a'],
		['con símbolos', '12-456'],
		['vacío', ''],
		['un número, no un texto', 4217],
		['un objeto', { $ne: '' }],
	] as const) {
		it(`un código ${descripcion}: error de campo y no se gasta ningún intento`, async () => {
			const { estado, datos, llamadas } = await conCodigo({ codigo });
			assert.equal(estado, 400);
			assert.equal(datos.error, 'datos_no_validos');
			assert.deepEqual(datos.campos, { codigo: 'formato' });
			assert.deepEqual(llamadas, [], 'ni registrar_intento ni la base');
		});
	}

	it('un código que no existe: 409 codigo_no_valido, y el intento ya está contado', async () => {
		const { estado, datos, llamadas } = await conCodigo({ codigo: '999999' }, { resolver: { ok: false, error: 'codigo_no_valido' } });
		assert.equal(estado, 409);
		assert.deepEqual(datos, { ok: false, error: 'codigo_no_valido' });
		assert.deepEqual(llamadas.map((llamada) => llamada.nombre), ['registrar_intento', 'resolver_acceso']);
	});

	it('el 11.º intento: 429 limite_intentos con reintentarEnSegundos, sin resolver el código (FR-028)', async () => {
		const { estado, datos, llamadas } = await conCodigo(
			{ codigo: CODIGO },
			{ intento: { ok: true, permitido: false, intentos: 11, reintentar_en: 480 } },
		);
		assert.equal(estado, 429);
		assert.deepEqual(datos, { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 });
		assert.deepEqual(llamadas.map((llamada) => llamada.nombre), ['registrar_intento'], 'frenado antes de mirar el código');
	});

	it('el límite no dice si algún código existe: el frenado es el mismo con un código válido y con uno inventado', async () => {
		const frenado = { ok: true, permitido: false, intentos: 11, reintentar_en: 480 } as const;
		const valido = await conCodigo({ codigo: CODIGO }, { intento: frenado });
		const inventado = await conCodigo({ codigo: '000000' }, { intento: frenado });
		assert.deepEqual(valido.datos, inventado.datos);
		assert.equal(valido.estado, inventado.estado);
	});

	it('sin el tiempo de espera de la base, el aviso lleva uno por defecto', async () => {
		const { datos } = await conCodigo({ codigo: CODIGO }, { intento: { ok: true, permitido: false, intentos: 11 } });
		assert.equal(datos.error, 'limite_intentos');
		assert.equal(Number.isFinite(datos.reintentarEnSegundos), true);
	});

	it('si registrar_intento falla: 503, y el código no se resuelve sin límite', async () => {
		const { estado, datos, llamadas } = await conCodigo({ codigo: CODIGO }, { intento: { ok: false, error: 'no_disponible' } });
		assert.equal(estado, 503);
		assert.equal(datos.error, 'no_disponible');
		assert.deepEqual(llamadas.map((llamada) => llamada.nombre), ['registrar_intento']);
	});

	it('sin IP (hash vacío): 503 y no se llama a la base: no se cuenta «sin IP»', async () => {
		const { estado, llamadas } = await conCodigo({ codigo: CODIGO }, {}, '  ');
		assert.equal(estado, 503);
		assert.deepEqual(llamadas, []);
	});

	it('la IP en claro no llega al repositorio: solo el hash', async () => {
		const { llamadas } = await conCodigo({ codigo: CODIGO });
		const texto = JSON.stringify(llamadas);
		assert.equal(texto.includes(IP_HASH), true);
		assert.equal(/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(texto), false, 'ninguna dirección IP');
	});

	it('cerradas o completo con código: lleva el motivo y también el token, para ir a la misma página (FR-027)', async () => {
		for (const motivo of ['inscripciones_cerradas', 'equipo_completo']) {
			const { estado, datos } = await conCodigo({ codigo: CODIGO }, { resolver: { ...CANJE, admite: false, motivo } });
			assert.equal(estado, 200);
			assert.equal(datos.admite, false);
			assert.equal(datos.motivo, motivo);
			assert.equal(datos.token, TOKEN_CANJEADO);
		}
	});

	it('nunca devuelve el código ni el token de gestión, aunque la base los mandase', async () => {
		const { datos } = await conCodigo({ codigo: CODIGO }, { resolver: { ...CANJE, codigo: CODIGO, token_gestion: 'gestion-secreto' } });
		const texto = JSON.stringify(datos);
		assert.equal(texto.includes('gestion-secreto'), false);
		assert.equal(texto.includes(`"${CODIGO}"`), false);
		assert.equal('codigo' in datos, false);
	});

	it('una respuesta de la base sin token_invitacion con un código: 503, no una pantalla sin salida', async () => {
		const { estado, datos } = await conCodigo({ codigo: CODIGO }, { resolver: RPC_ADULTO });
		assert.equal(estado, 503);
		assert.equal(datos.error, 'no_disponible');
	});

	it('un token_invitacion con forma rara no se devuelve: 503', async () => {
		const { estado } = await conCodigo({ codigo: CODIGO }, { resolver: { ...RPC_ADULTO, token_invitacion: '<script>' } });
		assert.equal(estado, 503);
	});
});
