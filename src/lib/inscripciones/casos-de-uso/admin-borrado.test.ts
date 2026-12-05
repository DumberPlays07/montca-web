/**
 * `POST /api/admin/borrado` (T182, US19, FR-081 a FR-084; contracts/api-admin.md). Las fechas, la confirmación y lo
 * que se borra los prueba pgTAP 24 en la base; aquí, a qué RPC llama cada tipo, la forma de la petición y los errores.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Configuracion } from '../configuracion.ts';
import type { NombreRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { accionBorrado } from './admin-borrado.ts';

const WEBMASTER = '00000000-0000-0000-0000-00000000aa01';
const CONFIGURACION: Configuracion = {
	supabaseUrl: 'https://x.supabase.co',
	claveServicio: 'clave-servicio',
	iban: null,
	correo: null,
	clavePublica: 'clave-publica',
};
const NOMBRE = "Torneig Multiesportiu d'Hivern";
const HECHO: Partial<Record<NombreRpc, ResultadoRpc>> = {
	admin_borrar_datos_inscripcion: { ok: true },
	admin_borrar_registros_autorizacion: { ok: true },
};

async function ejecutar(cuerpo: Record<string, unknown>, respuestas = HECHO) {
	const { repositorio, llamadas } = repositorioEnMemoria(respuestas);
	const respuesta = await accionBorrado({ cuerpo, webmasterId: WEBMASTER, configuracion: CONFIGURACION }, { repositorio });
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, unknown>, llamadas };
}

describe('borrado por plazos · la llamada', () => {
	for (const [tipo, rpc] of [
		['inscripciones', 'admin_borrar_datos_inscripcion'],
		['registros', 'admin_borrar_registros_autorizacion'],
	] as const) {
		it(`${tipo}_llamaASuRpcConElWebmasterDeLaSesion`, async () => {
			const { estado, datos, llamadas } = await ejecutar({ tipo, confirmacion: NOMBRE, webmasterId: 'otro', torneo: 'otro' });
			assert.deepEqual([estado, datos], [200, { ok: true }]);
			assert.deepEqual(llamadas, [
				{ nombre: rpc, parametros: { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL, p_confirmacion: NOMBRE } },
			]);
		});
	}

	it('laConfirmacionViajaTalCual_sinRecortar', async () => {
		const { llamadas } = await ejecutar({ tipo: 'inscripciones', confirmacion: ` ${NOMBRE} ` });
		assert.equal(llamadas[0].parametros.p_confirmacion, ` ${NOMBRE} `);
	});

	it('unTipoDesconocidoOUnaConfirmacionQueNoEsTexto_noLlamanALaBase', async () => {
		for (const [cuerpo, campo] of [
			[{ confirmacion: NOMBRE }, 'tipo'],
			[{ tipo: 'todo', confirmacion: NOMBRE }, 'tipo'],
			[{ tipo: 'inscripciones' }, 'confirmacion'],
			[{ tipo: 'registros', confirmacion: 7 }, 'confirmacion'],
		] as const) {
			const { estado, datos, llamadas } = await ejecutar(cuerpo, {});
			assert.deepEqual([estado, datos.error, datos.campos], [400, 'datos_no_validos', { [campo]: 'formato' }]);
			assert.equal(llamadas.length, 0);
		}
	});
});

describe('borrado por plazos · los errores', () => {
	const conError = (error: ResultadoRpc, tipo = 'registros') =>
		ejecutar({ tipo, confirmacion: NOMBRE }, {
			admin_borrar_datos_inscripcion: error,
			admin_borrar_registros_autorizacion: error,
		});

	it('plazoNoCumplido_da409ConDisponibleDesde', async () => {
		const { estado, datos } = await conError({ ok: false, error: 'plazo_no_cumplido', disponible_desde: '2028-01-02T23:00:00+00:00' });
		assert.deepEqual([estado, datos], [409, { ok: false, error: 'plazo_no_cumplido', disponibleDesde: '2028-01-02T23:00:00+00:00' }]);
	});

	it('losDemasErroresDeNegocio_dan409', async () => {
		for (const error of ['confirmacion_incorrecta', 'inscripciones_sin_borrar']) {
			const { estado, datos } = await conError({ ok: false, error });
			assert.deepEqual([estado, datos], [409, { ok: false, error }]);
		}
	});

	it('noAutorizadoDa403_yUnErrorInesperado503', async () => {
		assert.equal((await conError({ ok: false, error: 'no_autorizado' })).estado, 403);
		assert.equal((await conError({ ok: false, error: 'no_disponible' }, 'inscripciones')).estado, 503);
	});
});
