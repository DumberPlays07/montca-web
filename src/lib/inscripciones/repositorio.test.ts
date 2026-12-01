import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NOMBRES_RPC, repositorioSupabase } from './repositorio.ts';
import { repositorioEnMemoria } from './repositorio-memoria.ts';

interface Llamada {
	direccion: string;
	init: RequestInit | undefined;
}

/** Un `fetch` falso que guarda la petición y responde lo que se le diga. */
function peticionFalsa(respuesta: { estado?: number; cuerpo?: unknown; texto?: string; falla?: boolean }) {
	const llamadas: Llamada[] = [];
	const peticion = (async (direccion: string | URL | Request, init?: RequestInit) => {
		llamadas.push({ direccion: String(direccion), init });
		if (respuesta.falla) {
			throw new Error('sin red');
		}
		const estado = respuesta.estado ?? 200;
		const texto = respuesta.texto ?? JSON.stringify('cuerpo' in respuesta ? respuesta.cuerpo : { ok: true });
		return new Response(texto, { status: estado });
	}) as typeof fetch;
	return { peticion, llamadas };
}

function repositorio(respuesta: Parameters<typeof peticionFalsa>[0], url = 'https://ejemplo.supabase.co') {
	const { peticion, llamadas } = peticionFalsa(respuesta);
	return {
		repositorio: repositorioSupabase({ url, claveServicio: 'clave-de-servicio-falsa', peticion }),
		llamadas,
	};
}

describe('repositorioSupabase', () => {
	it('tieneUnaOperacionPorCadaRpcDelContrato', () => {
		const { repositorio: r } = repositorio({});
		for (const nombre of NOMBRES_RPC) {
			assert.equal(typeof r[nombre], 'function', nombre);
		}
		assert.ok(NOMBRES_RPC.includes('crear_equipo'));
		assert.ok(NOMBRES_RPC.includes('verificar_inscripcion'));
		assert.ok(NOMBRES_RPC.includes('admin_marcar_pago'));
		assert.ok(NOMBRES_RPC.includes('reclamar_correos'));
	});

	it('llamaALaRpcConPostYLaClaveDelServidor', async () => {
		const { repositorio: r, llamadas } = repositorio({ cuerpo: { ok: true, equipo: 'x' } }, 'https://ejemplo.supabase.co/');
		const resultado = await r.crear_equipo({ p_nombre: 'Los Rayos' });
		assert.deepEqual(resultado, { ok: true, equipo: 'x' });
		assert.equal(llamadas.length, 1);
		assert.equal(llamadas[0].direccion, 'https://ejemplo.supabase.co/rest/v1/rpc/crear_equipo');
		assert.equal(llamadas[0].init?.method, 'POST');
		const cabeceras = llamadas[0].init?.headers as Record<string, string>;
		assert.equal(cabeceras.apikey, 'clave-de-servicio-falsa');
		assert.equal(cabeceras.Authorization, 'Bearer clave-de-servicio-falsa');
		assert.equal(cabeceras['Content-Type'], 'application/json');
		assert.deepEqual(JSON.parse(String(llamadas[0].init?.body)), { p_nombre: 'Los Rayos' });
	});

	it('conUnErrorDeNegocioDeLaRpc_ladevuelveTalCual', async () => {
		const { repositorio: r } = repositorio({ cuerpo: { ok: false, error: 'nombre_repetido' } });
		assert.deepEqual(await r.crear_equipo({}), { ok: false, error: 'nombre_repetido' });
	});

	it('sinParametros_mandaUnObjetoVacio', async () => {
		const { repositorio: r, llamadas } = repositorio({});
		await r.encolar_recordatorios();
		assert.equal(llamadas[0].init?.body, '{}');
	});

	it('sinRed_devuelveNoDisponibleYNoLanza', async () => {
		const { repositorio: r } = repositorio({ falla: true });
		assert.deepEqual(await r.crear_equipo({}), { ok: false, error: 'no_disponible' });
	});

	it('conHttpDeError_devuelveNoDisponible', async () => {
		for (const estado of [400, 401, 404, 500, 503]) {
			const { repositorio: r } = repositorio({ estado, cuerpo: { message: 'detalle interno', hint: null } });
			assert.deepEqual(await r.crear_equipo({}), { ok: false, error: 'no_disponible' }, String(estado));
		}
	});

	it('conRespuestaQueNoEsJsonOSinForma_devuelveNoDisponible', async () => {
		for (const respuesta of [{ texto: '<html>' }, { cuerpo: [] }, { cuerpo: null }, { cuerpo: { ok: 'si' } }, { cuerpo: { ok: false } }]) {
			const { repositorio: r } = repositorio(respuesta);
			assert.deepEqual(await r.crear_equipo({}), { ok: false, error: 'no_disponible' }, JSON.stringify(respuesta));
		}
	});

	it('elResultadoDeFalloNuncaLlevaLaClaveNiElDetalle', async () => {
		const { repositorio: r } = repositorio({ estado: 500, cuerpo: { message: 'clave-de-servicio-falsa' } });
		const resultado = await r.crear_equipo({});
		assert.ok(!JSON.stringify(resultado).includes('clave-de-servicio-falsa'));
	});

	it('limitaElTiempoDeLaPeticion', async () => {
		const { repositorio: r, llamadas } = repositorio({});
		await r.crear_equipo({});
		assert.ok(llamadas[0].init?.signal instanceof AbortSignal);
	});
});

describe('repositorioEnMemoria', () => {
	it('devuelveLoPreparadoYGuardaLasLlamadas', async () => {
		const memoria = repositorioEnMemoria({
			crear_equipo: (parametros) => ({ ok: true, recibido: parametros }),
		});
		const resultado = await memoria.repositorio.crear_equipo({ p_nombre: 'Los Rayos' });
		assert.deepEqual(resultado, { ok: true, recibido: { p_nombre: 'Los Rayos' } });
		assert.deepEqual(memoria.llamadas, [{ nombre: 'crear_equipo', parametros: { p_nombre: 'Los Rayos' } }]);
	});

	it('conUnaRpcSinPreparar_avisaEnVezDeInventarUnaRespuesta', async () => {
		const memoria = repositorioEnMemoria({});
		await assert.rejects(() => memoria.repositorio.panel_capitan({}), /panel_capitan/);
	});

	it('tieneLasMismasOperacionesQueElReal', () => {
		const memoria = repositorioEnMemoria({});
		for (const nombre of NOMBRES_RPC) {
			assert.equal(typeof memoria.repositorio[nombre], 'function', nombre);
		}
	});
});
