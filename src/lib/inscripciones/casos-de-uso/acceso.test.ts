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
