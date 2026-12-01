import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import apiAdmin, { config as configAdmin } from '../../../netlify/functions/api-admin.mts';
import apiPublica, { config as configPublica } from '../../../netlify/functions/api-publica.mts';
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
	it('declaraSuRutaBajoApiYDejaLaDeAdministracionALaOtra', () => {
		assert.equal(configPublica.path, '/api/*');
		assert.equal(configPublica.excludedPath, '/api/admin/*');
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

	it('conLaConfiguracionCompleta_unaRutaSinCasoDeUsoDa501', async () => {
		process.env.SUPABASE_URL = 'https://ejemplo.supabase.co';
		process.env.SUPABASE_SERVICE_ROLE_KEY = 'clave-falsa';
		process.env.IP_HASH_PEPPER = 'pepper-ip-falso';
		process.env.CODIGO_HASH_PEPPER = 'pepper-codigo-falso';
		const respuesta = await apiPublica(post('/api/acceso'), CONTEXTO);
		assert.equal(respuesta.status, 501);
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

describe('rutas que todavía responden no_implementado', () => {
	// ESTE TEST TIENE QUE QUEDAR VACÍO ANTES DE ABRIR LAS INSCRIPCIONES. Cada tarea que añade el caso
	// de uso de un endpoint lo quita de esta lista; mientras una ruta siga aquí, responde 501 y la
	// interfaz mostraría «servicio caído». Con la lista vacía, se puede borrar el 501 de `http.ts`.
	const PENDIENTES_DE_CASO_DE_USO = [
		'/api/equipos',
		'/api/acceso',
		'/api/jugadores/adulto',
		'/api/inscripciones/menor',
		'/api/inscripciones/menor/verificar',
		'/api/inscripciones/menor/reenviar',
		'/api/inscripciones/menor/estado',
		'/api/gestion/panel',
		'/api/gestion/recuperar',
		'/api/admin/sesion',
		'/api/admin/sesion/mfa/alta',
		'/api/admin/sesion/mfa',
		'/api/admin/panel',
		'/api/admin/jugador',
		'/api/admin/sin-imagen',
		'/api/admin/pago',
		'/api/admin/equipo/renombrar',
		'/api/admin/jugador/sacar',
		'/api/admin/equipo/borrar',
		'/api/admin/inscripciones',
		'/api/admin/correos',
		'/api/admin/borrado',
	];

	it('lasRutasDeLasFunctionsQueDan501SonLasDeLaLista', async () => {
		process.env.SUPABASE_URL = 'https://ejemplo.supabase.co';
		process.env.SUPABASE_SERVICE_ROLE_KEY = 'clave-falsa';
		process.env.IP_HASH_PEPPER = 'pepper-ip-falso';
		process.env.CODIGO_HASH_PEPPER = 'pepper-codigo-falso';
		process.env.IBAN_ASOCIACION = 'IBAN-DE-PRUEBA';
		process.env.CORREO_PROVEEDOR = 'memoria';
		const todas = [...Object.keys(RUTAS_PUBLICAS).map((ruta) => `/api/${ruta}`), ...Object.keys(RUTAS_ADMIN).map((ruta) => `/api/admin/${ruta}`)];
		const conNoImplementado: string[] = [];
		for (const ruta of todas) {
			const admin = ruta.startsWith('/api/admin/');
			const respuesta = await (admin ? apiAdmin : apiPublica)(post(ruta, admin ? { 'x-montca-panel': '1' } : {}), CONTEXTO);
			if (respuesta.status === 501) {
				conNoImplementado.push(ruta);
			}
		}
		assert.deepEqual(conNoImplementado.sort(), [...PENDIENTES_DE_CASO_DE_USO].sort());
	});
});
