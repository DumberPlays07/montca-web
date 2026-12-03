import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { manejarApiAdmin, RUTAS_ADMIN, type CasoDeUsoAdmin } from './api-admin.ts';
import { exito } from './http.ts';

const ENTORNO = {
	SUPABASE_URL: 'https://ejemplo.supabase.co',
	SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
	IP_HASH_PEPPER: 'pepper-ip-falso',
	CODIGO_HASH_PEPPER: 'pepper-codigo-falso',
	CORREO_PROVEEDOR: 'memoria',
	PUBLIC_SUPABASE_ANON_KEY: 'clave-publica-falsa',
};

function peticion(
	ruta: string,
	opciones: { metodo?: string; cuerpo?: string; cabeceras?: Record<string, string> } = {},
): Request {
	const metodo = opciones.metodo ?? 'POST';
	return new Request(`https://montca.example${ruta}`, {
		method: metodo,
		headers: { 'content-type': 'application/json', 'x-montca-panel': '1', ...opciones.cabeceras },
		body: metodo === 'GET' || metodo === 'DELETE' ? null : (opciones.cuerpo ?? '{}'),
	});
}

async function ejecutar(
	req: Request,
	opciones: { entorno?: Record<string, string | undefined>; casos?: Record<string, CasoDeUsoAdmin> } = {},
) {
	const vistos: Parameters<CasoDeUsoAdmin>[0][] = [];
	const caso: CasoDeUsoAdmin = async (datos) => {
		vistos.push(datos);
		return exito({});
	};
	const casos = opciones.casos ?? Object.fromEntries(Object.keys(RUTAS_ADMIN).map((ruta) => [ruta, caso]));
	const original = console.log;
	console.log = () => {};
	try {
		const respuesta = await manejarApiAdmin(req, { ip: '203.0.113.7' }, { entorno: opciones.entorno ?? ENTORNO, casos });
		return { respuesta, vistos };
	} finally {
		console.log = original;
	}
}

describe('manejarApiAdmin', () => {
	it('lasRutasSonLasDelContrato', () => {
		assert.deepEqual(Object.keys(RUTAS_ADMIN).sort(), [
			'borrado',
			'correos',
			'equipo/borrar',
			'equipo/renombrar',
			'inscripciones',
			'jugador',
			'jugador/sacar',
			'pago',
			'panel',
			'sesion',
			'sesion/mfa',
			'sesion/mfa/alta',
			'sin-imagen',
		]);
	});

	it('conUnaRutaDesconocida_da404EnJson', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/nada'));
		assert.equal(respuesta.status, 404);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_encontrado' });
	});

	it('conMetodoQueNoEsPost_da405', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/admin/panel', { metodo: 'GET' }));
		assert.equal(respuesta.status, 405);
		assert.equal(vistos.length, 0);
	});

	it('soloLaSesionAdmiteDelete', async () => {
		const sesion = await ejecutar(peticion('/api/admin/sesion', { metodo: 'DELETE' }));
		assert.equal(sesion.respuesta.status, 200);
		const otra = await ejecutar(peticion('/api/admin/panel', { metodo: 'DELETE' }));
		assert.equal(otra.respuesta.status, 405);
	});

	it('sinLaCabeceraDelPanel_da400', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/admin/panel', { cabeceras: { 'x-montca-panel': '' } }));
		assert.equal(respuesta.status, 400);
		assert.equal(vistos.length, 0);
	});

	it('conLaCabeceraDelPanelDistintaDe1_da400', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/panel', { cabeceras: { 'x-montca-panel': '0' } }));
		assert.equal(respuesta.status, 400);
	});

	it('sinContentTypeJson_da400', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/panel', { cabeceras: { 'content-type': 'text/plain' } }));
		assert.equal(respuesta.status, 400);
	});

	it('conJsonRoto_da400', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/panel', { cuerpo: '{roto' }));
		assert.equal(respuesta.status, 400);
	});

	it('sinConfiguracion_da503AntesDeLlamarAlCasoDeUso', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/admin/panel'), { entorno: {} });
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
		assert.equal(vistos.length, 0);
	});

	it('losEndpointsQueEnvianCorreo_necesitanElProveedor', async () => {
		const { CORREO_PROVEEDOR: _quitado, ...sinCorreo } = ENTORNO;
		const pago = await ejecutar(peticion('/api/admin/pago'), { entorno: sinCorreo });
		assert.equal(pago.respuesta.status, 503);
		const panel = await ejecutar(peticion('/api/admin/panel'), { entorno: sinCorreo });
		assert.equal(panel.respuesta.status, 200);
	});

	it('llamaAlCasoDeUsoConElCuerpoYElHmacDeLaIp', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/admin/pago', { cuerpo: '{"pagado":true}' }));
		assert.equal(respuesta.status, 200);
		assert.equal(vistos[0].ruta, 'pago');
		assert.deepEqual(vistos[0].cuerpo, { pagado: true });
		assert.match(vistos[0].ipHash, /^[0-9a-f]{64}$/);
		assert.ok(!JSON.stringify(vistos[0]).includes('203.0.113.7'));
	});

	it('todasLasRutas_exigenLaClavePublicaDeSupabaseAuth', async () => {
		const { PUBLIC_SUPABASE_ANON_KEY: _quitada, ...sinClave } = ENTORNO;
		for (const ruta of Object.keys(RUTAS_ADMIN)) {
			const { respuesta, vistos } = await ejecutar(peticion(`/api/admin/${ruta}`), { entorno: sinClave });
			assert.equal(respuesta.status, 503, ruta);
			assert.equal(vistos.length, 0);
		}
		const { vistos } = await ejecutar(peticion('/api/admin/panel'));
		assert.equal(vistos[0].configuracion.clavePublica, 'clave-publica-falsa');
	});

	it('pasaAlCasoDeUsoLasCookiesYElMetodo', async () => {
		const { vistos } = await ejecutar(
			peticion('/api/admin/sesion', { metodo: 'DELETE', cabeceras: { cookie: 'montca_admin_acceso=a; otra=b' } }),
		);
		assert.equal(vistos[0].metodo, 'DELETE');
		assert.deepEqual(vistos[0].cookies, { montca_admin_acceso: 'a', otra: 'b' });
		const sinCookies = await ejecutar(peticion('/api/admin/panel'));
		assert.equal(sinCookies.vistos[0].metodo, 'POST');
		assert.deepEqual(sinCookies.vistos[0].cookies, {});
	});

	it('conDelete_elCuerpoVaVacio', async () => {
		const { vistos } = await ejecutar(peticion('/api/admin/sesion', { metodo: 'DELETE' }));
		assert.deepEqual(vistos[0].cuerpo, {});
	});

	it('sinCasoDeUso_respondeQueNoEstaImplementada', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/panel'), { casos: {} });
		assert.equal(respuesta.status, 501);
	});
});
