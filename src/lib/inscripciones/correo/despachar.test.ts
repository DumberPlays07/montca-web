/**
 * Tests de `despachar` (T034, research R7, FR-024): intenta enviar una fila de la cola en la misma
 * petición, con un máximo de 3 s, y la marca. Con el repositorio y el proveedor falsos.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { TIEMPO_MAXIMO_ENVIO_MS, despachar } from './despachar.ts';
import { proveedorMemoria } from './memoria.ts';
import type { CorreoSaliente, ProveedorCorreo } from './proveedor.ts';

const ID = '00000000-0000-0000-0000-000000000001';
const CORREO: CorreoSaliente = {
	para: 'capitan@ejemplo.es',
	asunto: 'Su equipo está creado',
	texto: 'Texto',
	html: '<p>Texto</p>',
	responderA: 'contacto@montca.es',
};

function preparar() {
	const { repositorio, llamadas } = repositorioEnMemoria({
		marcar_correo: { ok: true, estado: 'enviado', intentos: 0 },
	});
	return { repositorio, llamadas, proveedor: proveedorMemoria() };
}

describe('despachar', () => {
	it('con el envío conseguido, envía el correo y lo marca ok', async () => {
		const { repositorio, llamadas, proveedor } = preparar();

		const resultado = await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: true, marcado: true });
		assert.deepEqual(proveedor.enviados, [CORREO]);
		assert.deepEqual(llamadas, [{ nombre: 'marcar_correo', parametros: { p_id: ID, p_resultado: 'ok' } }]);
	});

	it('con un fallo reintentable, lo marca como error reintentable con su código', async () => {
		const { repositorio, llamadas, proveedor } = preparar();
		proveedor.preparar({ ok: false, codigo: 'proveedor_5xx', reintentable: true });

		const resultado = await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'proveedor_5xx' });
		assert.deepEqual(llamadas[0]?.parametros, {
			p_id: ID,
			p_resultado: 'error',
			p_error: 'proveedor_5xx',
			p_reintentable: true,
		});
	});

	it('con un fallo no reintentable, lo marca como no reintentable', async () => {
		const { repositorio, llamadas, proveedor } = preparar();
		proveedor.preparar({ ok: false, codigo: 'direccion_rechazada', reintentable: false });

		await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.equal(llamadas[0]?.parametros.p_reintentable, false);
	});

	it('si el correo no admite reintento (C2), un fallo reintentable se marca como no reintentable', async () => {
		const { repositorio, llamadas, proveedor } = preparar();
		proveedor.preparar({ ok: false, codigo: 'proveedor_5xx', reintentable: true });

		await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO, reintentable: false });

		// El código de verificación en claro no se guarda: no se puede volver a construir.
		assert.equal(llamadas[0]?.parametros.p_reintentable, false);
	});

	it('el tiempo máximo por defecto es de 3 segundos', () => {
		assert.equal(TIEMPO_MAXIMO_ENVIO_MS, 3000);
	});

	it('si el proveedor no responde a tiempo, no espera: marca tiempo_agotado y sigue', async () => {
		const { repositorio, llamadas } = preparar();
		const lento: ProveedorCorreo = {
			enviar: () => new Promise((resolver) => setTimeout(() => resolver({ ok: true }), 500)),
		};

		const inicio = Date.now();
		const resultado = await despachar({
			repositorio,
			proveedor: lento,
			id: ID,
			construir: () => CORREO,
			tiempoMaximoMs: 20,
		});

		assert.ok(Date.now() - inicio < 400, 'no espera a que el proveedor termine');
		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'tiempo_agotado' });
		assert.deepEqual(llamadas[0]?.parametros, {
			p_id: ID,
			p_resultado: 'error',
			p_error: 'tiempo_agotado',
			p_reintentable: true,
		});
	});

	it('si construir el correo falla, no llama al proveedor y lo deja para el reintento', async () => {
		const { repositorio, llamadas, proveedor } = preparar();

		const resultado = await despachar({
			repositorio,
			proveedor,
			id: ID,
			construir: () => {
				throw new Error('Falta IBAN_ASOCIACION para marta@ejemplo.es');
			},
		});

		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'no_se_pudo_construir' });
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadas[0]?.parametros.p_reintentable, true);
		// El mensaje de la excepción puede llevar datos personales: no llega a la cola.
		assert.ok(!JSON.stringify(llamadas).includes('marta@ejemplo.es'));
	});

	it('si construir devuelve una promesa rechazada, se trata igual', async () => {
		const { repositorio, proveedor } = preparar();

		const resultado = await despachar({
			repositorio,
			proveedor,
			id: ID,
			construir: async () => {
				throw new Error('sin datos');
			},
		});

		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'no_se_pudo_construir' });
	});

	it('si el proveedor lanza (no debería), no lanza: marca proveedor_fallo', async () => {
		const { repositorio, llamadas } = preparar();
		const roto: ProveedorCorreo = {
			enviar: async () => {
				throw new Error('boom a@b.es');
			},
		};

		const resultado = await despachar({ repositorio, proveedor: roto, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'proveedor_fallo' });
		assert.ok(!JSON.stringify(llamadas).includes('a@b.es'));
	});

	it('un código del proveedor con forma de texto libre se sustituye por error_desconocido', async () => {
		const { repositorio, llamadas, proveedor } = preparar();
		proveedor.preparar({ ok: false, codigo: 'No se pudo enviar a marta@ejemplo.es', reintentable: true });

		const resultado = await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: false, marcado: true, codigo: 'error_desconocido' });
		assert.equal(llamadas[0]?.parametros.p_error, 'error_desconocido');
	});

	it('si no puede marcar la fila (base caída), no lanza y lo dice', async () => {
		const { repositorio, proveedor } = preparar();
		const { repositorio: caido } = repositorioEnMemoria({ marcar_correo: { ok: false, error: 'no_disponible' } });

		const resultado = await despachar({ repositorio: caido, proveedor, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: true, marcado: false });
		assert.equal(proveedor.enviados.length, 1);
		void repositorio;
	});

	it('si marcar_correo responde un error de negocio, tampoco lo da por marcado', async () => {
		const { proveedor } = preparar();
		const { repositorio } = repositorioEnMemoria({ marcar_correo: { ok: false, error: 'correo_no_encontrado' } });

		const resultado = await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.equal(resultado.marcado, false);
	});

	it('si el repositorio lanza al marcar, no lanza', async () => {
		const { proveedor } = preparar();
		const { repositorio } = repositorioEnMemoria({});

		const resultado = await despachar({ repositorio, proveedor, id: ID, construir: () => CORREO });

		assert.deepEqual(resultado, { enviado: true, marcado: false });
	});
});
