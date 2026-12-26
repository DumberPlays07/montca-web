/**
 * `POST /api/solicitud` (spec 003, contracts/api-solicitud.md, FR-020 a FR-028, US1, US5 y US6).
 *
 * El Apps Script es un `fetch` falso: se comprueba qué se le manda y qué responde la Function a cada
 * respuesta suya, sin red.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { manejarSolicitud, type OpcionesSolicitud, type RegistroSolicitud } from './api-solicitud.ts';

const URL_SCRIPT = 'https://script.example.test/macros/s/ID/exec';
const ENTORNO = {
	SOLICITUDES_APPS_SCRIPT_URL: URL_SCRIPT,
	SOLICITUDES_SECRETO: 'secreto-de-prueba',
	IP_HASH_PEPPER: 'pimienta-de-prueba-con-longitud-suficiente',
};
const IP = '203.0.113.7';

const VALIDA = {
	tipo: 'escola',
	nombre: 'Joan Soler',
	correo: 'joan@example.test',
	telefono: '600 11 22 33',
	entidad: 'CEIP El Castell',
	personas: '25',
	edades: '10 i 11 anys',
	fecha: 'finals de maig',
	actividad: 'dia-de-campament',
	mensaje: 'Volem fer una eixida.',
	privacidad: 'si',
	idioma: 'ca',
};

interface Llamada {
	url: string;
	cuerpo: Record<string, unknown>;
	signal: AbortSignal | null | undefined;
}

function scriptFalso(respuesta: () => Promise<Response> | Response) {
	const llamadas: Llamada[] = [];
	const fetchFalso = (async (url: string | URL | Request, init?: RequestInit) => {
		llamadas.push({ url: String(url), cuerpo: JSON.parse(String(init?.body)), signal: init?.signal });
		return respuesta();
	}) as typeof fetch;
	return { llamadas, fetchFalso };
}

const respuestaJson = (cuerpo: unknown, estado = 200) =>
	new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });

function opciones(extra: Partial<OpcionesSolicitud> = {}): OpcionesSolicitud & { registros: RegistroSolicitud[] } {
	const registros: RegistroSolicitud[] = [];
	return {
		entorno: ENTORNO,
		versionPrivacidad: 'privacidad-v1',
		fetch: scriptFalso(() => respuestaJson({ ok: true, fila: 2, avisoNoEnviado: '' })).fetchFalso,
		registrar: (linea) => registros.push(linea),
		registros,
		...extra,
	};
}

function peticionJson(cuerpo: unknown, metodo = 'POST'): Request {
	return new Request('https://montca.example/api/solicitud', {
		method: metodo,
		headers: { 'content-type': 'application/json' },
		body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo),
	});
}

function peticionFormulario(cuerpo: Record<string, string>): Request {
	return new Request('https://montca.example/api/solicitud', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(cuerpo).toString(),
	});
}

describe('método y cuerpo', () => {
	it('solo acepta POST', async () => {
		const respuesta = await manejarSolicitud(peticionJson(null, 'GET'), { ip: IP }, opciones());
		assert.equal(respuesta.status, 405);
		assert.equal(respuesta.headers.get('allow'), 'POST');
	});

	it('un cuerpo de más de 32 KB se rechaza sin llamar al script', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		const respuesta = await manejarSolicitud(peticionJson({ ...VALIDA, mensaje: 'a'.repeat(40 * 1024) }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(respuesta.status, 400);
		assert.equal((await respuesta.json()).error, 'cuerpo_no_valido');
		assert.equal(llamadas.length, 0);
	});

	it('un JSON roto se rechaza', async () => {
		const peticion = new Request('https://montca.example/api/solicitud', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{roto' });
		const respuesta = await manejarSolicitud(peticion, { ip: IP }, opciones());
		assert.equal(respuesta.status, 400);
	});
});

describe('éxito (US1)', () => {
	it('con JSON responde 200 { ok: true } sin caché', async () => {
		const respuesta = await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones());
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await respuesta.json(), { ok: true });
		assert.equal(respuesta.headers.get('cache-control'), 'no-store');
	});

	it('con un formulario normal redirige al agradecimiento en el idioma de la solicitud', async () => {
		const ca = await manejarSolicitud(peticionFormulario(VALIDA), { ip: IP }, opciones());
		assert.equal(ca.status, 303);
		assert.equal(ca.headers.get('location'), '/contacte/gracies/');
		const es = await manejarSolicitud(peticionFormulario({ ...VALIDA, idioma: 'es' }), { ip: IP }, opciones());
		assert.equal(es.headers.get('location'), '/es/contacte/gracias/');
		assert.equal(es.headers.get('cache-control'), 'no-store');
	});

	it('manda al script el secreto, el hash de la IP y la solicitud limpia, nunca la IP', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true, fila: 2, avisoNoEnviado: '' }));
		await manejarSolicitud(peticionJson({ ...VALIDA, nombre: '  Joan Soler ' }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(llamadas.length, 1);
		const [{ url, cuerpo }] = llamadas;
		assert.equal(url, URL_SCRIPT);
		assert.equal(cuerpo.secreto, 'secreto-de-prueba');
		assert.match(String(cuerpo.ipHash), /^[0-9a-f]{64}$/);
		assert.ok(!JSON.stringify(cuerpo).includes(IP), 'la IP en claro no sale de la Function');
		assert.deepEqual(cuerpo.solicitud, {
			tipo: 'escola',
			tipoNombre: 'Escola o AMPA',
			nombre: 'Joan Soler',
			correo: 'joan@example.test',
			telefono: '600 11 22 33',
			entidad: 'CEIP El Castell',
			personas: 25,
			edades: '10 i 11 anys',
			fecha: 'finals de maig',
			actividad: 'dia-de-campament',
			actividadNombre: 'Dia de Campament',
			mensaje: 'Volem fer una eixida.',
			idioma: 'ca',
			versionPrivacidad: 'privacidad-v1',
		});
	});

	it('la misma IP da siempre el mismo hash, y otra IP otro', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones({ fetch: fetchFalso }));
		await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones({ fetch: fetchFalso }));
		await manejarSolicitud(peticionJson(VALIDA), { ip: '198.51.100.1' }, opciones({ fetch: fetchFalso }));
		assert.equal(llamadas[0].cuerpo.ipHash, llamadas[1].cuerpo.ipHash);
		assert.notEqual(llamadas[0].cuerpo.ipHash, llamadas[2].cuerpo.ipHash);
	});

	it('pone un tiempo máximo a la llamada al script', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.ok(llamadas[0].signal instanceof AbortSignal);
	});

	it('el éxito con aviso no enviado sigue siendo éxito (la fila está guardada, D13)', async () => {
		const respuesta = await manejarSolicitud(
			peticionJson(VALIDA),
			{ ip: IP },
			opciones({ fetch: scriptFalso(() => respuestaJson({ ok: true, fila: 9, avisoNoEnviado: 'avís i resposta' })).fetchFalso }),
		);
		assert.equal(respuesta.status, 200);
	});
});

describe('datos no válidos (US5)', () => {
	it('con JSON responde 400 con el código de cada campo y no llama al script', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		const respuesta = await manejarSolicitud(peticionJson({ ...VALIDA, nombre: '', correo: 'x' }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(respuesta.status, 400);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'datos_no_validos', campos: { nombre: 'obligatorio', correo: 'formato' } });
		assert.equal(llamadas.length, 0);
	});

	it('con un formulario normal redirige a la página de error en su idioma', async () => {
		const ca = await manejarSolicitud(peticionFormulario({ ...VALIDA, mensaje: '' }), { ip: IP }, opciones());
		assert.equal(ca.status, 303);
		assert.equal(ca.headers.get('location'), '/contacte/error/');
		const es = await manejarSolicitud(peticionFormulario({ ...VALIDA, mensaje: '', idioma: 'es' }), { ip: IP }, opciones());
		assert.equal(es.headers.get('location'), '/es/contacte/error/');
	});

	it('sin idioma válido, la página de error es la valenciana', async () => {
		const respuesta = await manejarSolicitud(peticionFormulario({ ...VALIDA, idioma: 'en' }), { ip: IP }, opciones());
		assert.equal(respuesta.headers.get('location'), '/contacte/error/');
	});

	it('sin JavaScript, la casilla sin marcar no llega en el formulario y es un error', async () => {
		const { privacidad: _sinCasilla, ...sinCasilla } = VALIDA;
		const respuesta = await manejarSolicitud(peticionFormulario(sinCasilla), { ip: IP }, opciones());
		assert.equal(respuesta.headers.get('location'), '/contacte/error/');
	});
});

describe('el script falla o no está configurado (US5, FR-025, FR-028)', () => {
	const casos: Array<[string, () => Promise<Response> | Response, number, string]> = [
		['lanza (caído)', () => Promise.reject(new TypeError('fetch failed')), 503, 'no_disponible'],
		['agota el tiempo', () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')), 503, 'no_disponible'],
		['devuelve HTML de error de Google', () => new Response('<html>Error</html>', { status: 200, headers: { 'content-type': 'text/html' } }), 503, 'no_disponible'],
		['devuelve un estado distinto de 200', () => respuestaJson({ ok: true }, 500), 503, 'no_disponible'],
		['rechaza el secreto', () => respuestaJson({ ok: false, error: 'no_autorizado' }), 503, 'no_disponible'],
		['no puede guardar la fila', () => respuestaJson({ ok: false, error: 'no_guardada' }), 503, 'no_disponible'],
		['no está de acuerdo con los datos', () => respuestaJson({ ok: false, error: 'datos_no_validos', campos: {} }), 503, 'no_disponible'],
		['dice que se ha superado el límite', () => respuestaJson({ ok: false, error: 'limite_intentos' }), 429, 'limite_intentos'],
	];

	for (const [nombre, respuesta, estado, error] of casos) {
		it(`si el script ${nombre}: ${estado} ${error}, sin reintentar`, async () => {
			const { llamadas, fetchFalso } = scriptFalso(respuesta);
			const resultado = await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones({ fetch: fetchFalso }));
			assert.equal(resultado.status, estado);
			assert.equal((await resultado.json()).error, error);
			assert.equal(llamadas.length, 1, 'una sola llamada: reintentar duplicaría la fila');
		});
	}

	it('con un formulario normal, cualquier fallo del script lleva a la página de error', async () => {
		const respuesta = await manejarSolicitud(
			peticionFormulario({ ...VALIDA, idioma: 'es' }),
			{ ip: IP },
			opciones({ fetch: scriptFalso(() => respuestaJson({ ok: false, error: 'limite_intentos' })).fetchFalso }),
		);
		assert.equal(respuesta.status, 303);
		assert.equal(respuesta.headers.get('location'), '/es/contacte/error/');
	});

	for (const variable of Object.keys(ENTORNO)) {
		it(`sin ${variable}: no disponible y no llama al script`, async () => {
			const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
			const entorno = { ...ENTORNO, [variable]: ' ' };
			const respuesta = await manejarSolicitud(peticionJson(VALIDA), { ip: IP }, opciones({ entorno, fetch: fetchFalso }));
			assert.equal(respuesta.status, 503);
			assert.equal(llamadas.length, 0);
		});
	}

	it('sin IP: no disponible', async () => {
		const respuesta = await manejarSolicitud(peticionJson(VALIDA), { ip: '' }, opciones());
		assert.equal(respuesta.status, 503);
	});
});

describe('antispam (US6, D8)', () => {
	it('con el campo trampa relleno responde éxito sin llamar al script', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		const json = await manejarSolicitud(peticionJson({ ...VALIDA, sitio_web: 'https://spam.example' }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(json.status, 200);
		const formulario = await manejarSolicitud(peticionFormulario({ ...VALIDA, sitio_web: 'x' }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(formulario.headers.get('location'), '/contacte/gracies/');
		assert.equal(llamadas.length, 0);
	});

	it('el campo trampa relleno gana aunque el resto esté mal: no da pistas', async () => {
		const respuesta = await manejarSolicitud(peticionJson({ sitio_web: 'x' }), { ip: IP }, opciones());
		assert.equal(respuesta.status, 200);
	});

	it('enviado en menos de 3 s (con JavaScript): éxito sin llamar al script', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		for (const ms of [0, 1500, 2999, '2999']) {
			const respuesta = await manejarSolicitud(peticionJson({ ...VALIDA, ms }), { ip: IP }, opciones({ fetch: fetchFalso }));
			assert.equal(respuesta.status, 200, String(ms));
		}
		assert.equal(llamadas.length, 0);
	});

	it('con 3 s o más, o sin tiempo (sin JavaScript), se sigue', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		await manejarSolicitud(peticionJson({ ...VALIDA, ms: 3000 }), { ip: IP }, opciones({ fetch: fetchFalso }));
		await manejarSolicitud(peticionFormulario(VALIDA), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(llamadas.length, 2);
	});

	it('un tiempo que no es un número se ignora (no es de nuestro script)', async () => {
		const { llamadas, fetchFalso } = scriptFalso(() => respuestaJson({ ok: true }));
		await manejarSolicitud(peticionJson({ ...VALIDA, ms: 'rapidísimo' }), { ip: IP }, opciones({ fetch: fetchFalso }));
		assert.equal(llamadas.length, 1);
	});
});

describe('registro (FR-027)', () => {
	it('una línea por petición con el resultado y la duración, sin datos personales ni secretos', async () => {
		const casos = [
			{ peticion: peticionJson(VALIDA), resultado: 'ok' },
			{ peticion: peticionJson({ ...VALIDA, sitio_web: 'x' }), resultado: 'antispam' },
			{ peticion: peticionJson({ ...VALIDA, correo: 'x' }), resultado: 'datos_no_validos' },
		];
		for (const { peticion, resultado } of casos) {
			const opts = opciones();
			await manejarSolicitud(peticion, { ip: IP }, opts);
			assert.equal(opts.registros.length, 1);
			assert.equal(opts.registros[0].endpoint, 'solicitud');
			assert.equal(opts.registros[0].resultado, resultado);
			assert.equal(typeof opts.registros[0].duracionMs, 'number');
			const linea = JSON.stringify(opts.registros[0]);
			for (const dato of ['Joan', 'joan@example.test', IP, URL_SCRIPT, 'secreto-de-prueba', 'CEIP']) {
				assert.ok(!linea.includes(dato), `el registro lleva ${dato}`);
			}
		}
	});
});
