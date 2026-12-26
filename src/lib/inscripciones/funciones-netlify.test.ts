import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import apiAdmin, { casos as casosAdmin, config as configAdmin } from '../../../netlify/functions/api-admin.mts';
import apiPublica, { casos as casosPublicos, config as configPublica } from '../../../netlify/functions/api-publica.mts';
import solicitud, { config as configSolicitud } from '../../../netlify/functions/solicitud.mts';
import tareasProgramadas, { config as configTareas } from '../../../netlify/functions/tareas-programadas.mts';
import { RUTAS_ADMIN } from './api-admin.ts';
import { RUTAS_PUBLICAS } from './api-publica.ts';
import type { Context } from './netlify-tipos.ts';

/** Solo lo que usan las Functions; el resto del `Context` no hace falta en la prueba. */
const CONTEXTO = { ip: '203.0.113.7' } as Context;

const VARIABLES = [
	'SUPABASE_URL',
	'SUPABASE_SERVICE_ROLE_KEY',
	'IP_HASH_PEPPER',
	'CODIGO_HASH_PEPPER',
	'IBAN_ASOCIACION',
	'CORREO_PROVEEDOR',
	'CORREO_API_KEY',
	'CORREO_REMITENTE',
	'CORREO_RESPONDER_A',
	'CONTEXT',
	'PUBLIC_SUPABASE_ANON_KEY',
	'SOLICITUDES_APPS_SCRIPT_URL',
	'SOLICITUDES_SECRETO',
];
let guardadas: Record<string, string | undefined> = {};
let consolaOriginal: typeof console.log;

beforeEach(() => {
	guardadas = Object.fromEntries(VARIABLES.map((nombre) => [nombre, process.env[nombre]]));
	for (const nombre of VARIABLES) {
		delete process.env[nombre];
	}
	consolaOriginal = console.log;
	console.log = () => {};
});

afterEach(() => {
	console.log = consolaOriginal;
	for (const nombre of VARIABLES) {
		if (guardadas[nombre] === undefined) {
			delete process.env[nombre];
		} else {
			process.env[nombre] = guardadas[nombre];
		}
	}
});

function post(ruta: string, cabeceras: Record<string, string> = {}): Request {
	return new Request(`https://montca.example${ruta}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...cabeceras },
		body: '{}',
	});
}

describe('api-publica.mts', () => {
	// La de solicitudes (spec 003) también se excluye: si no, `/api/*` la recibiría con un 404.
	it('declaraSuRutaBajoApiYDejaLasDeAdministracionYSolicitudesALasOtras', () => {
		assert.equal(configPublica.path, '/api/*');
		assert.deepEqual(configPublica.excludedPath, ['/api/admin/*', '/api/solicitud']);
	});

	it('conUnaRutaDesconocida_da404EnJson', async () => {
		const respuesta = await apiPublica(post('/api/nada'), CONTEXTO);
		assert.equal(respuesta.status, 404);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_encontrado' });
	});

	it('conGet_da405', async () => {
		const respuesta = await apiPublica(new Request('https://montca.example/api/equipos'), CONTEXTO);
		assert.equal(respuesta.status, 405);
	});

	it('sinVariablesDeEntorno_da503', async () => {
		const respuesta = await apiPublica(post('/api/acceso'), CONTEXTO);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
	});

	it('conLaConfiguracionCompleta_elPanelDelCapitanTieneSuCasoDeUso', async () => {
		process.env.SUPABASE_URL = 'https://ejemplo.supabase.co';
		process.env.SUPABASE_SERVICE_ROLE_KEY = 'clave-falsa';
		process.env.IP_HASH_PEPPER = 'pepper-ip-falso';
		process.env.CODIGO_HASH_PEPPER = 'pepper-codigo-falso';
		const respuesta = await apiPublica(post('/api/gestion/panel'), CONTEXTO);
		assert.equal(respuesta.status, 400);
	});
});

describe('api-admin.mts', () => {
	it('declaraSuRutaBajoApiAdmin', () => {
		assert.equal(configAdmin.path, '/api/admin/*');
	});

	it('sinLaCabeceraDelPanel_da400', async () => {
		const respuesta = await apiAdmin(post('/api/admin/panel'), CONTEXTO);
		assert.equal(respuesta.status, 400);
	});

	it('conLaCabeceraPeroSinConfiguracion_da503', async () => {
		const respuesta = await apiAdmin(post('/api/admin/panel', { 'x-montca-panel': '1' }), CONTEXTO);
		assert.equal(respuesta.status, 503);
	});
});

describe('tareas-programadas.mts', () => {
	it('seProgramaCadaDiezMinutosYNoTieneRuta', () => {
		assert.equal(configTareas.schedule, '*/10 * * * *');
		assert.equal(configTareas.path, undefined);
	});

	it('sinTareasTodavia_terminaSinLanzarNiLlamarALaRed', async () => {
		const peticion = new Request('https://montca.example/', {
			method: 'POST',
			body: JSON.stringify({ next_run: '2026-12-01T10:10:00Z' }),
		});
		await assert.doesNotReject(async () => {
			await tareasProgramadas(peticion);
		});
	});
});

describe('cada ruta tiene su caso de uso', () => {
	it('en la API pública y en la del panel, sin rutas de más ni de menos', () => {
		assert.deepEqual(Object.keys(casosPublicos).sort(), Object.keys(RUTAS_PUBLICAS).sort());
		assert.deepEqual(Object.keys(casosAdmin).sort(), Object.keys(RUTAS_ADMIN).sort());
	});
});

describe('solicitud.mts', () => {
	it('declaraSuRuta_laQueExcluyeApiPublica', () => {
		assert.equal(configSolicitud.path, '/api/solicitud');
		assert.ok((configPublica.excludedPath as string[]).includes(configSolicitud.path as string));
	});

	it('sinVariables_daNoDisponibleSinLlamarANadie', async () => {
		const peticion = new Request('https://montca.example/api/solicitud', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				tipo: 'particular',
				nombre: 'Maria',
				correo: 'maria@example.test',
				mensaje: 'Hola',
				privacidad: 'si',
				idioma: 'ca',
			}),
		});
		const respuesta = await solicitud(peticion, CONTEXTO);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
	});

	it('conOtroMetodo_da405', async () => {
		const respuesta = await solicitud(new Request('https://montca.example/api/solicitud'), CONTEXTO);
		assert.equal(respuesta.status, 405);
	});
});
