import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { manejarApiPublica, RUTAS_PUBLICAS, type CasoDeUso } from './api-publica.ts';
import { exito } from './http.ts';

const ENTORNO = {
	SUPABASE_URL: 'https://ejemplo.supabase.co',
	SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
	IP_HASH_PEPPER: 'pepper-ip-falso',
	CODIGO_HASH_PEPPER: 'pepper-codigo-falso',
	IBAN_ASOCIACION: 'IBAN-DE-PRUEBA',
	CORREO_PROVEEDOR: 'memoria',
};
const IP = '203.0.113.7';

function peticion(ruta: string, cuerpo: string | null = '{}', metodo = 'POST'): Request {
	return new Request(`https://montca.example${ruta}`, {
		method: metodo,
		headers: { 'content-type': 'application/json' },
		body: metodo === 'GET' || metodo === 'HEAD' ? null : cuerpo,
	});
}

/** Ejecuta con un caso de uso falso y devuelve lo que vio. */
async function ejecutar(
	req: Request,
	opciones: { entorno?: Record<string, string | undefined>; ip?: string; casos?: Record<string, CasoDeUso> } = {},
) {
	const vistos: Parameters<CasoDeUso>[0][] = [];
	const caso: CasoDeUso = async (datos) => {
		vistos.push(datos);
		return exito({ recibido: true });
	};
	const casos = opciones.casos ?? Object.fromEntries(Object.keys(RUTAS_PUBLICAS).map((ruta) => [ruta, caso]));
	const original = console.log;
	const registro: string[] = [];
	console.log = (texto: string) => {
		registro.push(texto);
	};
	let respuesta: Response;
	try {
		respuesta = await manejarApiPublica(req, { ip: opciones.ip ?? IP }, { entorno: opciones.entorno ?? ENTORNO, casos });
	} finally {
		console.log = original;
	}
	return { respuesta, vistos, registro };
}

describe('manejarApiPublica · rutas', () => {
	it('conUnaRutaDesconocida_da404EnJson', async () => {
		for (const ruta of ['/api/no-existe', '/api/', '/api', '/api/equipos/otra']) {
			const { respuesta } = await ejecutar(peticion(ruta));
			assert.equal(respuesta.status, 404, ruta);
			assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_encontrado' });
		}
	});

	it('laRutaConBarraFinalSeTrataComoLaMisma', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/equipos/'));
		assert.equal(respuesta.status, 200);
		assert.equal(vistos[0].ruta, 'equipos');
	});

	it('conUnMetodoQueNoEsPost_da405ConAllow', async () => {
		for (const metodo of ['GET', 'PUT', 'DELETE', 'PATCH', 'HEAD']) {
			const { respuesta, vistos } = await ejecutar(peticion('/api/equipos', null, metodo));
			assert.equal(respuesta.status, 405, metodo);
			assert.equal(respuesta.headers.get('allow'), 'POST');
			assert.equal(vistos.length, 0);
		}
	});

	it('unaRutaDesconocidaGana_aUnMetodoIncorrecto', async () => {
		const { respuesta } = await ejecutar(peticion('/api/no-existe', null, 'GET'));
		assert.equal(respuesta.status, 404);
	});

	it('lasRutasSonLasDelContrato', () => {
		assert.deepEqual(Object.keys(RUTAS_PUBLICAS).sort(), [
			'acceso',
			'equipos',
			'gestion/panel',
			'gestion/recuperar',
			'inscripciones/menor',
			'inscripciones/menor/estado',
			'inscripciones/menor/reenviar',
			'inscripciones/menor/verificar',
			'jugadores/adulto',
		]);
	});

	it('lasRutasDeAdministracionNoSonDeEstaFuncion', async () => {
		const { respuesta } = await ejecutar(peticion('/api/admin/panel'));
		assert.equal(respuesta.status, 404);
	});
});

describe('manejarApiPublica · configuración', () => {
	it('sinConfiguracion_da503AntesDeLlamarAlCasoDeUso', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/acceso'), { entorno: {} });
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
		assert.equal(vistos.length, 0);
	});

	it('lasRespuestasNoNombranLoQueFalta', async () => {
		const { respuesta } = await ejecutar(peticion('/api/acceso'), { entorno: {} });
		const texto = JSON.stringify(await respuesta.json());
		assert.ok(!texto.includes('SUPABASE') && !texto.includes('PEPPER'));
	});

	it('sinIban_losCuatroEndpointsQueCompletanUnaInscripcionDan503', async () => {
		const { IBAN_ASOCIACION: _quitado, ...sinIban } = ENTORNO;
		for (const ruta of ['equipos', 'jugadores/adulto', 'inscripciones/menor', 'inscripciones/menor/verificar']) {
			const { respuesta, vistos } = await ejecutar(peticion(`/api/${ruta}`), { entorno: sinIban });
			assert.equal(respuesta.status, 503, ruta);
			assert.equal(vistos.length, 0, ruta);
		}
	});

	it('sinIban_losDemasEndpointsSiguenFuncionando', async () => {
		const { IBAN_ASOCIACION: _quitado, ...sinIban } = ENTORNO;
		for (const ruta of ['acceso', 'inscripciones/menor/reenviar', 'inscripciones/menor/estado', 'gestion/panel', 'gestion/recuperar']) {
			const { respuesta } = await ejecutar(peticion(`/api/${ruta}`), { entorno: sinIban });
			assert.equal(respuesta.status, 200, ruta);
		}
	});

	it('losEndpointsQueEnvianCorreo_necesitanElProveedor', async () => {
		const { CORREO_PROVEEDOR: _quitado, ...sinCorreo } = ENTORNO;
		const { respuesta } = await ejecutar(peticion('/api/gestion/recuperar'), { entorno: sinCorreo });
		assert.equal(respuesta.status, 503);
		const { respuesta: acceso } = await ejecutar(peticion('/api/acceso'), { entorno: sinCorreo });
		assert.equal(acceso.status, 200);
	});

	it('conUnaVistaPrevia_noHayClavesDeLaBase_y503', async () => {
		const { respuesta } = await ejecutar(peticion('/api/equipos'), { entorno: { CONTEXT: 'deploy-preview' } });
		assert.equal(respuesta.status, 503);
	});
});

describe('manejarApiPublica · cuerpo', () => {
	it('conJsonRoto_da400', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/acceso', '{roto'));
		assert.equal(respuesta.status, 400);
		assert.equal(vistos.length, 0);
	});

	it('conMasDe32KB_da400', async () => {
		const grande = JSON.stringify({ relleno: 'a'.repeat(33 * 1024) });
		const { respuesta } = await ejecutar(peticion('/api/acceso', grande));
		assert.equal(respuesta.status, 400);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'cuerpo_demasiado_grande' });
	});
});

describe('manejarApiPublica · reparto', () => {
	it('llamaAlCasoDeUsoDeLaRutaConElCuerpoYLaConfiguracion', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/acceso', '{"codigo":"123456"}'));
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await respuesta.json(), { ok: true, recibido: true });
		assert.equal(vistos.length, 1);
		assert.equal(vistos[0].ruta, 'acceso');
		assert.deepEqual(vistos[0].cuerpo, { codigo: '123456' });
		assert.equal(vistos[0].configuracion.supabaseUrl, 'https://ejemplo.supabase.co');
	});

	it('elCasoDeUsoPuedeDejarTrabajoParaDespuesDeResponder_siElEntornoLoPermite', async () => {
		const aplazadas: Promise<unknown>[] = [];
		const tarea = Promise.resolve();
		let sinPermiso: unknown;
		const caso: CasoDeUso = async ({ enSegundoPlano }) => {
			enSegundoPlano?.(tarea);
			sinPermiso = enSegundoPlano;
			return exito({});
		};
		const opciones = { entorno: ENTORNO, casos: { acceso: caso } };
		const original = console.log;
		console.log = () => {};
		try {
			await manejarApiPublica(peticion('/api/acceso'), { ip: IP, waitUntil: (promesa) => { aplazadas.push(promesa); } }, opciones);
			assert.deepEqual(aplazadas, [tarea]);
			await manejarApiPublica(peticion('/api/acceso'), { ip: IP }, opciones);
			assert.equal(sinPermiso, undefined);
		} finally {
			console.log = original;
		}
	});

	it('alCasoDeUsoSoloLeLlegaElHmacDeLaIp', async () => {
		const { vistos } = await ejecutar(peticion('/api/acceso'));
		assert.match(vistos[0].ipHash, /^[0-9a-f]{64}$/);
		assert.ok(!JSON.stringify(vistos[0]).includes(IP));
	});

	it('mismaIpDaMismoHmac_yOtraIpDaOtro', async () => {
		const a = await ejecutar(peticion('/api/acceso'));
		const b = await ejecutar(peticion('/api/acceso'));
		const c = await ejecutar(peticion('/api/acceso'), { ip: '198.51.100.9' });
		assert.equal(a.vistos[0].ipHash, b.vistos[0].ipHash);
		assert.notEqual(a.vistos[0].ipHash, c.vistos[0].ipHash);
	});

	it('sinIpDelEntorno_da503', async () => {
		const { respuesta, vistos } = await ejecutar(peticion('/api/acceso'), { ip: '' });
		assert.equal(respuesta.status, 503);
		assert.equal(vistos.length, 0);
	});

	it('conUnaRutaSinCasoDeUso_respondeQueNoEstaImplementada', async () => {
		const { respuesta } = await ejecutar(peticion('/api/acceso'), { casos: {} });
		assert.equal(respuesta.status, 501);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_implementado' });
	});

	it('siElCasoDeUsoLanza_da503Generico', async () => {
		const { respuesta } = await ejecutar(peticion('/api/acceso'), {
			casos: {
				acceso: async () => {
					throw new Error('fallo con marta@ejemplo.test');
				},
			},
		});
		assert.equal(respuesta.status, 503);
		assert.ok(!JSON.stringify(await respuesta.json()).includes('marta'));
	});

	it('elRegistroLlevaSoloEndpointErrorYDuracion', async () => {
		const { registro } = await ejecutar(peticion('/api/acceso', '{"codigo":"123456"}'));
		assert.equal(registro.length, 1);
		const linea = JSON.parse(registro[0]) as Record<string, unknown>;
		assert.deepEqual(Object.keys(linea).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.equal(linea.endpoint, 'acceso');
		assert.ok(!registro[0].includes('123456') && !registro[0].includes(IP));
	});

	it('conUnaRutaDesconocida_elRegistroNoCopiaLaRuta', async () => {
		const { registro } = await ejecutar(peticion('/api/secreto-abc123'));
		const linea = JSON.parse(registro[0]) as Record<string, unknown>;
		assert.equal(linea.endpoint, 'desconocido');
		assert.equal(linea.error, 'no_encontrado');
	});
});
