/**
 * El estado del enlace de verificación (`POST /api/inscripciones/menor/estado`, T124, US11, FR-104, FR-107).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { estadoVerificacion } from './estado-verificacion.ts';

const REANUDACION = 'TokenReanudacion000001';
const EQUIPO = { nombre: 'Els Xicotets', categoria: 'infantil-cadet' };

function montar(respuesta: ResultadoRpc, limite: ResultadoRpc = { ok: true, permitido: true, intentos: 1, reintentar_en: 600 }) {
	return repositorioEnMemoria({ estado_verificacion: respuesta, registrar_intento: limite });
}

const ejecutar = (montaje: ReturnType<typeof montar>, cuerpo: Record<string, unknown> = { tokenReanudacion: REANUDACION }) =>
	estadoVerificacion({ cuerpo, ipHash: 'hmac-de-la-ip' }, { repositorio: montaje.repositorio });
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;

describe('estado del enlace de verificación', () => {
	for (const estado of ['pendiente', 'bloqueado', 'caducado', 'sustituido', 'verificado']) {
		it(`${estado}: solo el estado y el nombre y la categoría del equipo`, async () => {
			const montaje = montar({ ok: true, estado, equipo: { ...EQUIPO, codigo: '999999' }, correo: 'x@example.test' });
			const respuesta = await ejecutar(montaje);
			assert.equal(respuesta.status, 200);
			assert.deepEqual(await leer(respuesta), { ok: true, estado, equipo: EQUIPO });
		});
	}

	it('cuentaElLimiteConSuPropiaAccionAntesDeConsultar', async () => {
		const montaje = montar({ ok: true, estado: 'pendiente', equipo: EQUIPO });
		await ejecutar(montaje);
		assert.deepEqual(montaje.llamadas, [
			{ nombre: 'registrar_intento', parametros: { p_ip_hash: 'hmac-de-la-ip', p_accion: 'estado_verificacion', p_contar: true } },
			{ nombre: 'estado_verificacion', parametros: { p_token_reanudacion: REANUDACION } },
		]);
	});

	it('pasadoElLimite_429SinConsultar', async () => {
		const montaje = montar({ ok: true, estado: 'pendiente', equipo: EQUIPO }, { ok: true, permitido: false, reintentar_en: 300 });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 300 });
		assert.equal(montaje.llamadas.length, 1);
	});

	it('enlaceDesconocido_409', async () => {
		const respuesta = await ejecutar(montar({ ok: false, error: 'enlace_no_valido' }));
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'enlace_no_valido' });
	});

	it('unEstadoQueNoEsDelContrato_503', async () => {
		assert.equal((await ejecutar(montar({ ok: true, estado: 'otro', equipo: EQUIPO }))).status, 503);
	});

	it('sinToken_400_yMalFormado_enlaceNoValido_sinLlamarALaBase', async () => {
		const montaje = montar({ ok: true, estado: 'pendiente', equipo: EQUIPO });
		assert.deepEqual((await leer(await ejecutar(montaje, {}))).campos, { tokenReanudacion: 'obligatorio' });
		assert.equal((await leer(await ejecutar(montaje, { tokenReanudacion: 'no vale' }))).error, 'enlace_no_valido');
		assert.deepEqual(montaje.llamadas, []);
	});
});
