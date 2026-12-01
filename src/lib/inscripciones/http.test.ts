import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	LIMITE_CUERPO_BYTES,
	conRegistro,
	datosMalFormados,
	errorDeNegocio,
	exito,
	leerCuerpoJson,
	metodoNoPermitido,
	noDisponible,
	noEncontrada,
	type RegistroTecnico,
} from './http.ts';

function peticion(cuerpo: string, cabeceras: Record<string, string> = {}): Request {
	return new Request('https://ejemplo.test/api/equipos', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...cabeceras },
		body: cuerpo,
	});
}

describe('respuestas', () => {
	it('exito_devuelve200ConOkTrueYSinCache', async () => {
		const respuesta = exito({ equipo: 'Los Rayos' });
		assert.equal(respuesta.status, 200);
		assert.match(respuesta.headers.get('content-type') ?? '', /^application\/json/);
		assert.equal(respuesta.headers.get('cache-control'), 'no-store');
		assert.deepEqual(await respuesta.json(), { ok: true, equipo: 'Los Rayos' });
	});

	it('errorDeNegocio_usaElHttpDelContrato', () => {
		const casos: [string, number][] = [
			['inscripciones_cerradas', 409],
			['nombre_repetido', 409],
			['codigo_no_valido', 409],
			['inscripcion_caducada', 410],
			['limite_intentos', 429],
			['reenvio_demasiado_pronto', 429],
			['salud_sin_consentimiento', 400],
			['casilla_obligatoria', 400],
			['no_disponible', 503],
		];
		for (const [error, estado] of casos) {
			assert.equal(errorDeNegocio(error).status, estado, error);
		}
	});

	it('errorDeNegocio_llevaElCodigoYLosExtras', async () => {
		const respuesta = errorDeNegocio('limite_intentos', { reintentarEnSegundos: 120 });
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 120 });
		assert.equal(respuesta.headers.get('cache-control'), 'no-store');
	});

	it('errorDeNegocio_extrasNoPuedenPisarOkNiError', async () => {
		const respuesta = errorDeNegocio('codigo_incorrecto', { ok: true, error: 'otro', intentosRestantes: 3 });
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'codigo_incorrecto', intentosRestantes: 3 });
	});

	it('datosMalFormados_da400ConCampos', async () => {
		const respuesta = datosMalFormados({ correo: 'correo_no_valido' });
		assert.equal(respuesta.status, 400);
		assert.deepEqual(await respuesta.json(), {
			ok: false,
			error: 'datos_no_validos',
			campos: { correo: 'correo_no_valido' },
		});
	});

	it('noDisponible_da503SinDetalles', async () => {
		const respuesta = noDisponible();
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
	});

	it('noEncontrada_da404EnJson', async () => {
		const respuesta = noEncontrada();
		assert.equal(respuesta.status, 404);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_encontrado' });
	});

	it('metodoNoPermitido_da405ConAllowPost', async () => {
		const respuesta = metodoNoPermitido();
		assert.equal(respuesta.status, 405);
		assert.equal(respuesta.headers.get('allow'), 'POST');
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'metodo_no_permitido' });
	});
});

describe('leerCuerpoJson', () => {
	it('conUnObjetoJson_loDevuelve', async () => {
		const resultado = await leerCuerpoJson(peticion('{"idioma":"ca"}'));
		assert.deepEqual(resultado, { ok: true, cuerpo: { idioma: 'ca' } });
	});

	it('conJsonRoto_da400', async () => {
		const resultado = await leerCuerpoJson(peticion('{roto'));
		assert.equal(resultado.ok, false);
		if (!resultado.ok) {
			assert.equal(resultado.respuesta.status, 400);
		}
	});

	it('conCuerpoVacio_da400', async () => {
		const resultado = await leerCuerpoJson(peticion(''));
		assert.equal(resultado.ok, false);
	});

	it('conUnJsonQueNoEsObjeto_da400', async () => {
		for (const texto of ['[]', 'null', '"texto"', '5']) {
			const resultado = await leerCuerpoJson(peticion(texto));
			assert.equal(resultado.ok, false, texto);
		}
	});

	it('conMasDe32KB_loRechaza', async () => {
		const grande = JSON.stringify({ relleno: 'a'.repeat(LIMITE_CUERPO_BYTES) });
		const resultado = await leerCuerpoJson(peticion(grande));
		assert.equal(resultado.ok, false);
		if (!resultado.ok) {
			assert.equal(resultado.respuesta.status, 400);
			assert.deepEqual(await resultado.respuesta.json(), { ok: false, error: 'cuerpo_demasiado_grande' });
		}
	});

	it('conExactamenteElLimite_loAcepta', async () => {
		const marco = JSON.stringify({ r: '' });
		const justo = JSON.stringify({ r: 'a'.repeat(LIMITE_CUERPO_BYTES - marco.length) });
		assert.equal(new TextEncoder().encode(justo).length, LIMITE_CUERPO_BYTES);
		const resultado = await leerCuerpoJson(peticion(justo));
		assert.equal(resultado.ok, true);
	});

	it('conContentLengthMayorQueElLimite_rechazaSinLeer', async () => {
		const resultado = await leerCuerpoJson(peticion('{}', { 'content-length': String(LIMITE_CUERPO_BYTES + 1) }));
		assert.equal(resultado.ok, false);
	});

	it('exigirJson_sinContentTypeJson_da400', async () => {
		const resultado = await leerCuerpoJson(peticion('{}', { 'content-type': 'text/plain' }), { exigirJson: true });
		assert.equal(resultado.ok, false);
		const conJson = await leerCuerpoJson(peticion('{}', { 'content-type': 'application/json; charset=utf-8' }), {
			exigirJson: true,
		});
		assert.equal(conJson.ok, true);
	});
});

describe('conRegistro', () => {
	function registroFalso() {
		const lineas: RegistroTecnico[] = [];
		return { lineas, registrar: (linea: RegistroTecnico) => lineas.push(linea) };
	}

	it('registraSoloEndpointCodigoDeErrorYDuracion', async () => {
		const { lineas, registrar } = registroFalso();
		await conRegistro('equipos', async () => errorDeNegocio('nombre_repetido'), registrar);
		assert.equal(lineas.length, 1);
		assert.deepEqual(Object.keys(lineas[0]).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.equal(lineas[0].endpoint, 'equipos');
		assert.equal(lineas[0].error, 'nombre_repetido');
		assert.ok(Number.isFinite(lineas[0].duracionMs) && lineas[0].duracionMs >= 0);
	});

	it('conExito_registraErrorNulo', async () => {
		const { lineas, registrar } = registroFalso();
		await conRegistro('acceso', async () => exito({}), registrar);
		assert.equal(lineas[0].error, null);
	});

	it('siElManejadorLanza_da503GenericoYNoFiltraElMensaje', async () => {
		const { lineas, registrar } = registroFalso();
		const respuesta = await conRegistro(
			'equipos',
			async () => {
				throw new Error('fallo con marta@ejemplo.test y 12345678Z');
			},
			registrar,
		);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'no_disponible' });
		assert.equal(lineas[0].error, 'error_interno');
		assert.ok(!JSON.stringify(lineas).includes('marta'));
	});

	it('elRegistroPorDefectoEscribeUnaLineaJsonSinDatosPersonales', async () => {
		const original = console.log;
		const escritas: string[] = [];
		console.log = (texto: string) => {
			escritas.push(texto);
		};
		try {
			await conRegistro('estado', async () => exito({ equipo: { nombre: 'Los Rayos' } }));
		} finally {
			console.log = original;
		}
		assert.equal(escritas.length, 1);
		const linea = JSON.parse(escritas[0]) as Record<string, unknown>;
		assert.deepEqual(Object.keys(linea).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.ok(!escritas[0].includes('Los Rayos'));
	});
});
