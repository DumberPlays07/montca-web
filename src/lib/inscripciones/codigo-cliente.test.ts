/**
 * La parte de `inscripciones-cliente.ts` que decide qué pasa al escribir el código de equipo (T092, US6, diseno.md
 * S3, FR-027 y FR-028): qué se manda a `/api/acceso`, adónde se navega con lo que devuelve y qué se dice en cada
 * error. Sin DOM: lo que toca la página se prueba en E2E y a mano.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerCodigoEscrito, limpiarEntradaConCodigo, resultadoDeEntrarConCodigo, urlDeUnirse, type RespuestaApi } from '../../scripts/inscripciones-cliente.ts';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';

describe('leerCodigoEscrito · lo que escribe la persona', () => {
	it('«123 456» vale y llega sin espacio', () => {
		assert.deepEqual(leerCodigoEscrito('123 456'), { ok: true, codigo: '123456' });
		assert.deepEqual(leerCodigoEscrito('  123456  '), { ok: true, codigo: '123456' });
		assert.deepEqual(leerCodigoEscrito('123\u00a0456'), { ok: true, codigo: '123456' });
	});

	it('«004217» conserva los ceros: es texto, no un número', () => {
		assert.deepEqual(leerCodigoEscrito('004217'), { ok: true, codigo: '004217' });
		assert.deepEqual(leerCodigoEscrito('004 217'), { ok: true, codigo: '004217' });
	});

	it('menos o más de 6 cifras, o letras o símbolos: no vale y no se pregunta al servidor', () => {
		for (const escrito of ['', '   ', '1', '12345', '1234567', '12345a', 'abcdef', '12-456', '12.456', '１２３４５６']) {
			assert.deepEqual(leerCodigoEscrito(escrito), { ok: false }, JSON.stringify(escrito));
		}
	});
});

describe('urlDeUnirse · adónde se va con el token canjeado', () => {
	it('va a /inscripcio/equip/#t=<token>, con /es/ en castellano', () => {
		assert.equal(urlDeUnirse('ca', TOKEN), `/inscripcio/equip/#t=${TOKEN}`);
		assert.equal(urlDeUnirse('es', TOKEN), `/es/inscripcio/equip/#t=${TOKEN}`);
	});

	it('un token que no tiene forma de token no se pone en la dirección', () => {
		for (const token of ['', 'corto', '123456', `${TOKEN}extra`, '<script>alert(1)</script>']) {
			assert.equal(urlDeUnirse('ca', token), null, token);
		}
	});

	it('el código de equipo nunca va en la dirección: solo el token', () => {
		const url = urlDeUnirse('ca', TOKEN) ?? '';
		assert.equal(/codigo|[?&]c=|\d{6}/i.test(url), false);
	});
});

describe('resultadoDeEntrarConCodigo · qué hace la pantalla con la respuesta', () => {
	it('con el token canjeado, navega a la página de unirse', () => {
		const respuesta: RespuestaApi = { ok: true, equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' }, formulario: 'adulto', admite: true, token: TOKEN };
		assert.deepEqual(resultadoDeEntrarConCodigo('ca', respuesta), { tipo: 'navegar', url: `/inscripcio/equip/#t=${TOKEN}` });
	});

	it('también cuando el equipo está completo o cerrado: la página de unirse enseña el motivo', () => {
		const respuesta: RespuestaApi = { ok: true, equipo: { nombre: 'X', categoria: 'infantil-cadet' }, formulario: 'tutor', admite: false, motivo: 'equipo_completo', token: TOKEN };
		assert.deepEqual(resultadoDeEntrarConCodigo('es', respuesta), { tipo: 'navegar', url: `/es/inscripcio/equip/#t=${TOKEN}` });
	});

	it('un código que no existe: «Codi no vàlid» / «Código no válido», en el campo', () => {
		assert.deepEqual(resultadoDeEntrarConCodigo('ca', { ok: false, error: 'codigo_no_valido' }), { tipo: 'campo', texto: 'Codi no vàlid' });
		assert.deepEqual(resultadoDeEntrarConCodigo('es', { ok: false, error: 'codigo_no_valido' }), { tipo: 'campo', texto: 'Código no válido' });
	});

	it('el límite de intentos: el aviso con la espera y los segundos para reactivar el botón', () => {
		assert.deepEqual(resultadoDeEntrarConCodigo('ca', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }), {
			tipo: 'limite',
			texto: "Massa intents seguits. Torne-ho a provar d'ací a 8 minuts.",
			segundos: 480,
		});
		const corto = resultadoDeEntrarConCodigo('es', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 40 });
		assert.equal(corto.tipo, 'limite');
		assert.match(corto.tipo === 'limite' ? corto.texto : '', /40 segundos/);
	});

	it('el aviso del límite no dice si algún código existe', () => {
		const resultado = resultadoDeEntrarConCodigo('ca', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 60 });
		assert.doesNotMatch(resultado.tipo === 'limite' ? resultado.texto : '', /existeix|vàlid/i);
	});

	it('sin la espera de la base, el botón se reactiva a los 60 segundos y no se promete menos', () => {
		const resultado = resultadoDeEntrarConCodigo('ca', { ok: false, error: 'limite_intentos' });
		assert.equal(resultado.tipo === 'limite' ? resultado.segundos : 0, 60);
	});

	it('servicio caído u otro error: un aviso, sin perder lo escrito', () => {
		for (const error of ['no_disponible', 'no_implementado', 'cuerpo_no_valido', 'algo_raro']) {
			const resultado = resultadoDeEntrarConCodigo('ca', { ok: false, error });
			assert.equal(resultado.tipo, 'aviso', error);
		}
	});

	it('una respuesta ok sin un token con forma de token es un aviso, no una navegación a ninguna parte', () => {
		for (const token of [undefined, '', 'corto', 12345]) {
			const respuesta: RespuestaApi = { ok: true, admite: true, token };
			assert.equal(resultadoDeEntrarConCodigo('ca', respuesta).tipo, 'aviso', String(token));
		}
	});
});

describe('limpiarEntradaConCodigo · al cambiar el #t= sin recargar', () => {
	/** Un elemento mínimo con lo que usan `pintarErrorCampo` y la limpieza: sin DOM real. */
	function elemento(extra: Record<string, unknown> = {}) {
		const atributos = new Map<string, string>();
		return {
			hidden: false,
			disabled: false,
			value: '',
			textContent: '',
			id: '',
			setAttribute: (nombre: string, valor: string) => void atributos.set(nombre, valor),
			removeAttribute: (nombre: string) => void atributos.delete(nombre),
			getAttribute: (nombre: string) => atributos.get(nombre) ?? null,
			replaceChildren(...hijos: string[]) {
				this.textContent = hijos.join('');
			},
			...extra,
		};
	}

	function formularioConEstadoViejo() {
		const campo = elemento({ id: 'unirse-codigo-codigo', value: '000000' });
		campo.setAttribute('aria-invalid', 'true');
		const textoError = elemento({ textContent: 'Codi no vàlid' });
		const error = elemento({ hidden: false, querySelector: () => textoError });
		const boton = elemento({ disabled: true });
		boton.setAttribute('aria-busy', 'true');
		const textoAviso = elemento({ textContent: 'Massa intents seguits. Torne-ho a provar d\'ací a 10 minuts.' });
		const aviso = elemento({ hidden: false, querySelector: () => textoAviso });
		const hijos: Record<string, unknown> = {
			'input[name="codigo"]': campo,
			'[data-boton-enviar]': boton,
			'[data-aviso-limite]': aviso,
			'#unirse-codigo-codigo': campo,
			'#unirse-codigo-codigo-error': error,
		};
		return { formulario: { querySelector: (selector: string) => hijos[selector] ?? null }, campo, error, textoError, boton, aviso, textoAviso };
	}

	it('quita el aviso del límite, reactiva el botón, borra el error del campo y lo que estaba escrito', () => {
		const { formulario, campo, error, textoError, boton, aviso, textoAviso } = formularioConEstadoViejo();
		limpiarEntradaConCodigo(formulario as never);
		assert.equal(aviso.hidden, true);
		assert.equal(textoAviso.textContent, '');
		assert.equal(boton.disabled, false);
		assert.equal(boton.getAttribute('aria-busy'), null);
		assert.equal(error.hidden, true);
		assert.equal(textoError.textContent, '');
		assert.equal(campo.getAttribute('aria-invalid'), null);
		assert.equal(campo.value, '', 'el código de antes no se queda en el campo');
	});

	it('un formulario sin alguna de las piezas no falla', () => {
		assert.doesNotThrow(() => limpiarEntradaConCodigo({ querySelector: () => null } as never));
	});
});
