import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { proveedorBrevo } from './brevo.ts';
import { crearProveedorCorreo, type CorreoSaliente } from './proveedor.ts';

const CORREO: CorreoSaliente = {
	para: 'marta@ejemplo.test',
	asunto: 'Equipo creado: Los Rayos',
	texto: 'Texto plano',
	html: '<p>Hola</p>',
	responderA: 'contacto@ejemplo.test',
};

interface Llamada {
	direccion: string;
	init: RequestInit | undefined;
}

/** Un `fetch` falso: nunca sale a la red ni usa una clave real. */
function peticionFalsa(respuesta: { estado?: number; cuerpo?: unknown; texto?: string; falla?: boolean }) {
	const llamadas: Llamada[] = [];
	const peticion = (async (direccion: string | URL | Request, init?: RequestInit) => {
		llamadas.push({ direccion: String(direccion), init });
		if (respuesta.falla) {
			throw new Error('sin red marta@ejemplo.test');
		}
		const texto = respuesta.texto ?? JSON.stringify(respuesta.cuerpo ?? { messageId: '<1@relay>' });
		return new Response(texto, { status: respuesta.estado ?? 201 });
	}) as typeof fetch;
	return { peticion, llamadas };
}

function proveedor(respuesta: Parameters<typeof peticionFalsa>[0]) {
	const { peticion, llamadas } = peticionFalsa(respuesta);
	return {
		proveedor: proveedorBrevo({
			apiKey: 'clave-de-correo-falsa',
			remitente: 'inscripciones@ejemplo.test',
			peticion,
		}),
		llamadas,
	};
}

describe('proveedorBrevo', () => {
	it('enviaAlPuntoDeAccesoTransaccionalConLaCabeceraApiKey', async () => {
		const { proveedor: p, llamadas } = proveedor({});
		assert.deepEqual(await p.enviar(CORREO), { ok: true });
		assert.equal(llamadas.length, 1);
		assert.equal(llamadas[0].direccion, 'https://api.brevo.com/v3/smtp/email');
		assert.equal(llamadas[0].init?.method, 'POST');
		const cabeceras = llamadas[0].init?.headers as Record<string, string>;
		assert.equal(cabeceras['api-key'], 'clave-de-correo-falsa');
		assert.equal(cabeceras['content-type'], 'application/json');
		assert.equal(cabeceras.accept, 'application/json');
	});

	it('elCuerpoLlevaRemitenteDestinoAsuntoHtmlTextoYRespuesta', async () => {
		const { proveedor: p, llamadas } = proveedor({});
		await p.enviar(CORREO);
		assert.deepEqual(JSON.parse(String(llamadas[0].init?.body)), {
			sender: { email: 'inscripciones@ejemplo.test' },
			to: [{ email: 'marta@ejemplo.test' }],
			subject: 'Equipo creado: Los Rayos',
			htmlContent: '<p>Hola</p>',
			textContent: 'Texto plano',
			replyTo: { email: 'contacto@ejemplo.test' },
		});
	});

	it('noIntentaDesactivarElSeguimiento', async () => {
		const { proveedor: p, llamadas } = proveedor({});
		await p.enviar(CORREO);
		const cuerpo = String(llamadas[0].init?.body);
		assert.ok(!/track|pixel|consent/i.test(cuerpo));
	});

	it('conRespuesta202_tambienEsExito', async () => {
		const { proveedor: p } = proveedor({ estado: 202, cuerpo: {} });
		assert.deepEqual(await p.enviar(CORREO), { ok: true });
	});

	it('sinRedOTiempoAgotado_esReintentableYNoLanza', async () => {
		const { proveedor: p } = proveedor({ falla: true });
		assert.deepEqual(await p.enviar(CORREO), { ok: false, codigo: 'red', reintentable: true });
	});

	it('con5xxOLimiteDeVelocidad_esReintentable', async () => {
		for (const estado of [429, 500, 502, 503]) {
			const { proveedor: p } = proveedor({ estado, texto: 'caído' });
			assert.deepEqual(await p.enviar(CORREO), { ok: false, codigo: `http_${estado}`, reintentable: true }, String(estado));
		}
	});

	it('sinCreditosOLimiteDiario_esReintentable', async () => {
		for (const code of ['not_enough_credits', 'Insufficient credits']) {
			const { proveedor: p } = proveedor({ estado: 400, cuerpo: { code, message: 'sin créditos' } });
			const resultado = await p.enviar(CORREO);
			assert.equal(resultado.ok, false);
			if (!resultado.ok) {
				assert.equal(resultado.reintentable, true, code);
			}
		}
	});

	it('con402SinCodigoConocido_esReintentable', async () => {
		// Brevo documenta el 402 como «la cuenta necesita activación o más créditos» (developers.brevo.com/docs/how-it-works).
		for (const caso of [{ texto: 'Payment Required' }, { cuerpo: { code: 'permission_denied', message: 'sin cupo' } }]) {
			const { proveedor: p } = proveedor({ estado: 402, ...caso });
			const resultado = await p.enviar(CORREO);
			assert.equal(resultado.ok, false);
			if (!resultado.ok) {
				assert.equal(resultado.reintentable, true, JSON.stringify(caso));
			}
		}
	});

	it('conParametroInvalido_noEsReintentableYLlevaElCodigoDelProveedor', async () => {
		const { proveedor: p } = proveedor({ estado: 400, cuerpo: { code: 'invalid_parameter', message: 'marta@ejemplo.test no es válido' } });
		assert.deepEqual(await p.enviar(CORREO), { ok: false, codigo: 'invalid_parameter', reintentable: false });
	});

	it('conClaveRechazada_noEsReintentable', async () => {
		for (const estado of [401, 403]) {
			const { proveedor: p } = proveedor({ estado, cuerpo: { code: 'unauthorized', message: 'Authentication failed' } });
			assert.deepEqual(await p.enviar(CORREO), { ok: false, codigo: 'unauthorized', reintentable: false }, String(estado));
		}
	});

	it('conCuerpoDeErrorSinForma_usaElHttpComoCodigo', async () => {
		const { proveedor: p } = proveedor({ estado: 400, texto: '<html>' });
		assert.deepEqual(await p.enviar(CORREO), { ok: false, codigo: 'http_400', reintentable: false });
	});

	it('elResultadoNuncaLlevaDestinatarioMensajeNiClave', async () => {
		const casos = [
			{ falla: true },
			{ estado: 400, cuerpo: { code: 'invalid_parameter', message: 'marta@ejemplo.test' } },
			{ estado: 500, texto: 'clave-de-correo-falsa marta@ejemplo.test' },
		];
		for (const caso of casos) {
			const { proveedor: p } = proveedor(caso);
			const texto = JSON.stringify(await p.enviar(CORREO));
			assert.ok(!texto.includes('marta'), texto);
			assert.ok(!texto.includes('clave-de-correo-falsa'), texto);
		}
	});

	it('limitaElTiempoDeLaPeticion', async () => {
		const { proveedor: p, llamadas } = proveedor({});
		await p.enviar(CORREO);
		assert.ok(llamadas[0].init?.signal instanceof AbortSignal);
	});
});

describe('crearProveedorCorreo con brevo', () => {
	it('conBrevo_usaElProveedorDeBrevoConLaConfiguracion', async () => {
		const { peticion, llamadas } = peticionFalsa({});
		const creado = crearProveedorCorreo(
			{ proveedor: 'brevo', apiKey: 'clave-de-correo-falsa', remitente: 'inscripciones@ejemplo.test', responderA: 'contacto@ejemplo.test' },
			{ peticion },
		);
		assert.deepEqual(await creado.enviar(CORREO), { ok: true });
		assert.equal(llamadas.length, 1);
	});
});
