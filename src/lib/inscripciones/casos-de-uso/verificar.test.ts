/**
 * «Introducir el código» (`POST /api/inscripciones/menor/verificar`): el caso de uso, su límite por IP, C5 y la ruta
 * (T124 y T142, US11, FR-044 a FR-046, FR-051, FR-107). El IBAN es inventado y a propósito falso.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { manejarApiPublica } from '../api-publica.ts';
import { hashearCodigoVerificacion, hashearIp } from '../codigos.ts';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { leerTextosLegales } from '../textos-legales.ts';
import { casoVerificar, verificar, type DependenciasVerificar } from './verificar.ts';

const TEXTOS = leerTextosLegales(
	readFileSync(new URL('../../../content/legal/textos-legales.generated.json', import.meta.url), 'utf8'),
);

const TORNEO = 'torneig-nadal-2026';
const REANUDACION = 'TokenReanudacion000001';
const CODIGO = '048213';
const IBAN = 'ES00 PRUEBA NO REAL 0000';
const PEPPERS = { CODIGO_HASH_PEPPER: 'pepper-codigo-de-prueba', IP_HASH_PEPPER: 'pepper-ip-de-prueba' };

const RPC_OK: ResultadoRpc = {
	ok: true,
	jugador: { estado: 'inscrito_pendiente_pago' },
	equipo: { nombre: 'Els Xicotets' },
	importe_centimos: 1000,
	destinatario: { correo: 'tutora@example.test', idioma: 'es', menor: 'Menor de Prueba' },
	correos: [{ id: 'c5-id', tipo: 'C5' }],
};

interface Montaje {
	dependencias: DependenciasVerificar;
	llamadas: LlamadaRegistrada[];
	proveedor: ReturnType<typeof proveedorMemoria>;
}

function montar(
	respuesta: ResultadoRpc = RPC_OK,
	opciones: { proveedor?: ReturnType<typeof proveedorMemoria>; limite?: ResultadoRpc } = {},
): Montaje {
	const { repositorio, llamadas } = repositorioEnMemoria({
		verificar_inscripcion: respuesta,
		marcar_correo: { ok: true },
		registrar_intento: opciones.limite ?? { ok: true, permitido: true, intentos: 1, reintentar_en: 600 },
	});
	const proveedor = opciones.proveedor ?? proveedorMemoria();
	return {
		llamadas,
		proveedor,
		dependencias: {
			repositorio,
			proveedor,
			textosLegales: TEXTOS,
			torneo: TORNEO,
			origen: 'https://montca.example',
			responderA: 'contacto@montca.example',
			iban: IBAN,
			hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, PEPPERS),
		},
	};
}

const PETICION = { tokenReanudacion: REANUDACION, codigo: CODIGO };
const ejecutar = (montaje: Montaje, cuerpo: Record<string, unknown> = PETICION) =>
	verificar({ cuerpo, ipHash: 'hmac-de-la-ip' }, montaje.dependencias);
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;
const nombres = (llamadas: LlamadaRegistrada[]) => llamadas.map((llamada) => llamada.nombre);

describe('verificar · el código bueno (FR-044)', () => {
	it('mandaSoloElHmacYDevuelveSoloLoDelContrato', async () => {
		const montaje = montar({ ...RPC_OK, token_invitacion: 'secreto', codigo: '999999' });
		const respuesta = await ejecutar(montaje, { tokenReanudacion: ` ${REANUDACION} `, codigo: ' 048 213 ' });
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), {
			ok: true,
			jugador: { estado: 'inscrito_pendiente_pago' },
			equipo: { nombre: 'Els Xicotets' },
		});
		const rpc = montaje.llamadas.find((llamada) => llamada.nombre === 'verificar_inscripcion')!;
		assert.deepEqual(rpc.parametros, { p_token_reanudacion: REANUDACION, p_codigo_hash: hashearCodigoVerificacion(CODIGO, PEPPERS) });
		assert.ok(!JSON.stringify(montaje.llamadas).includes(CODIGO), 'el código en claro no sale hacia la base');
	});

	it('cuentaElIntentoPorIpAntesDeMirarElCodigo', async () => {
		const montaje = montar();
		await ejecutar(montaje);
		assert.deepEqual(montaje.llamadas[0], {
			nombre: 'registrar_intento',
			parametros: { p_ip_hash: 'hmac-de-la-ip', p_accion: 'verificar_codigo', p_contar: true },
		});
		assert.equal(nombres(montaje.llamadas)[1], 'verificar_inscripcion');
	});

	it('enviaC5AlTutorConElConceptoDelMenorYLoMarca', async () => {
		const montaje = montar();
		await ejecutar(montaje);
		assert.equal(montaje.proveedor.enviados.length, 1);
		const [c5] = montaje.proveedor.enviados;
		assert.equal(c5.para, 'tutora@example.test');
		assert.equal(c5.responderA, 'contacto@montca.example');
		assert.ok(c5.texto.includes('Els Xicotets - Menor de Prueba'), c5.texto);
		assert.ok(c5.texto.includes(IBAN));
		assert.deepEqual(montaje.llamadas.at(-1), { nombre: 'marcar_correo', parametros: { p_id: 'c5-id', p_resultado: 'ok' } });
	});

	it('siC5NoSale_sigueInscritoYAvisa_yQuedaParaElReintento', async () => {
		const proveedor = proveedorMemoria();
		proveedor.preparar({ ok: false, codigo: 'proveedor_caido', reintentable: true });
		const montaje = montar(RPC_OK, { proveedor });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		const marcado = montaje.llamadas.at(-1)!;
		assert.equal(marcado.parametros.p_resultado, 'error');
		assert.equal(marcado.parametros.p_reintentable, true);
	});

	it('conUnaRespuestaSinForma_503', async () => {
		const respuesta = await ejecutar(montar({ ok: true, equipo: { nombre: 'Els Xicotets' } }));
		assert.equal(respuesta.status, 503);
	});
});

describe('verificar · errores (contracts/api-publica.md)', () => {
	const ERRORES: [string, number][] = [
		['codigo_anulado', 409],
		['codigo_caducado', 409],
		['inscripcion_bloqueada', 409],
		['inscripcion_caducada', 410],
		['equipo_completo', 409],
		['jugador_duplicado', 409],
		['enlace_no_valido', 409],
	];
	for (const [error, estado] of ERRORES) {
		it(`rpcDice_${error}: ${estado} y sin correo`, async () => {
			const montaje = montar({ ok: false, error });
			const respuesta = await ejecutar(montaje);
			assert.equal(respuesta.status, estado);
			assert.deepEqual(await leer(respuesta), { ok: false, error });
			assert.equal(montaje.proveedor.enviados.length, 0);
		});
	}

	it('codigoIncorrecto_409ConLosIntentosQueQuedan', async () => {
		const respuesta = await ejecutar(montar({ ok: false, error: 'codigo_incorrecto', intentos_restantes: 3 }));
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'codigo_incorrecto', intentosRestantes: 3 });
	});

	it('unErrorQueNoEsDeNegocio_503', async () => {
		const respuesta = await ejecutar(montar({ ok: false, error: 'algo_raro' }));
		assert.equal(respuesta.status, 503);
	});

	it('pasadoElLimitePorIp_429SinProbarElCodigo', async () => {
		const montaje = montar(RPC_OK, { limite: { ok: true, permitido: false, intentos: 21, reintentar_en: 312 } });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 312 });
		assert.deepEqual(nombres(montaje.llamadas), ['registrar_intento']);
	});

	it('siElContadorFalla_503SinProbarElCodigo', async () => {
		const montaje = montar(RPC_OK, { limite: { ok: false, error: 'no_disponible' } });
		assert.equal((await ejecutar(montaje)).status, 503);
		assert.deepEqual(nombres(montaje.llamadas), ['registrar_intento']);
	});
});

describe('verificar · entrada', () => {
	for (const [nombre, cuerpo, campos] of [
		['sinCodigo', { tokenReanudacion: REANUDACION }, { codigo: 'obligatorio' }],
		['codigoCorto', { tokenReanudacion: REANUDACION, codigo: '12345' }, { codigo: 'formato' }],
		['codigoNumero', { tokenReanudacion: REANUDACION, codigo: 48213 }, { codigo: 'formato' }],
		['sinToken', { codigo: CODIGO }, { tokenReanudacion: 'obligatorio' }],
	] as const) {
		it(`${nombre}: 400 sin gastar intentos ni llamar a la base`, async () => {
			const montaje = montar();
			const respuesta = await ejecutar(montaje, cuerpo);
			assert.equal(respuesta.status, 400);
			assert.deepEqual((await leer(respuesta)).campos, campos);
			assert.deepEqual(montaje.llamadas, []);
		});
	}

	it('tokenMalFormado_enlaceNoValido', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje, { tokenReanudacion: 'no vale', codigo: CODIGO });
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'enlace_no_valido' });
		assert.deepEqual(montaje.llamadas, []);
	});
});

describe('POST /api/inscripciones/menor/verificar · la ruta', () => {
	const ENTORNO = {
		...PEPPERS,
		SUPABASE_URL: 'http://base.local',
		SUPABASE_SERVICE_ROLE_KEY: 'clave-de-prueba',
		CORREO_PROVEEDOR: 'memoria',
		CORREO_REMITENTE: 'Montca <no-responder@montca.example>',
		CORREO_RESPONDER_A: 'contacto@montca.example',
		IBAN_ASOCIACION: IBAN,
	};
	const fetchOriginal = globalThis.fetch;
	const logOriginal = console.log;
	afterEach(() => {
		globalThis.fetch = fetchOriginal;
		console.log = logOriginal;
	});

	async function pedir(entorno: Record<string, string>) {
		const urls: string[] = [];
		const registro: string[] = [];
		globalThis.fetch = (async (url: unknown) => {
			urls.push(String(url));
			const cuerpo = String(url).endsWith('/registrar_intento')
				? { ok: true, permitido: true, intentos: 1, reintentar_en: 600 }
				: { ok: false, error: 'codigo_incorrecto', intentos_restantes: 4 };
			return new Response(JSON.stringify(cuerpo), { status: 200 });
		}) as typeof fetch;
		console.log = (linea: string) => void registro.push(linea);
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/inscripciones/menor/verificar', { method: 'POST', body: JSON.stringify(PETICION) }),
			{ ip: '203.0.113.7' },
			{
				entorno,
				casos: {
					'inscripciones/menor/verificar': casoVerificar({
						textosLegales: TEXTOS,
						torneo: TORNEO,
						origen: 'https://montca.example',
						entorno,
					}),
				},
			},
		);
		return { respuesta, urls, registro };
	}

	it('sinIban_503AntesDeLlamarALaBase', async () => {
		const { respuesta, urls } = await pedir({ ...ENTORNO, IBAN_ASOCIACION: '' });
		assert.equal(respuesta.status, 503);
		assert.deepEqual(urls, []);
	});

	it('laIpYElCodigoSoloViajanComoHmac_yElRegistroNoLosLleva', async () => {
		const { respuesta, urls, registro } = await pedir(ENTORNO);
		assert.equal(respuesta.status, 409);
		assert.equal(urls.length, 2);
		const texto = registro.join('\n');
		for (const secreto of [CODIGO, REANUDACION, '203.0.113.7', hashearIp('203.0.113.7', PEPPERS)]) {
			assert.ok(!texto.includes(secreto), texto);
		}
		assert.match(texto, /codigo_incorrecto/);
	});
});
