/**
 * «Enviar un codi nou» (`POST /api/inscripciones/menor/reenviar`, T124, US11, FR-047, FR-048, FR-107).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { hashearCodigoVerificacion } from '../codigos.ts';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { leerTextosLegales } from '../textos-legales.ts';
import { reenviar, type DependenciasReenviar } from './reenviar.ts';

const TEXTOS = leerTextosLegales(
	readFileSync(new URL('../../../content/legal/textos-legales.generated.json', import.meta.url), 'utf8'),
);

const REANUDACION = 'TokenReanudacion000001';
const CODIGO = '048213';
const PEPPERS = { CODIGO_HASH_PEPPER: 'pepper-codigo-de-prueba' };

const RPC_OK: ResultadoRpc = {
	ok: true,
	caduca_codigo: '2026-12-02T10:30:00+00:00',
	equipo: { nombre: 'Els Xicotets' },
	destinatario: { correo: 'tutora@example.test' },
	correos: [{ id: 'c2-id', tipo: 'C2' }],
};

function montar(
	respuesta: ResultadoRpc = RPC_OK,
	opciones: { proveedor?: ReturnType<typeof proveedorMemoria>; limite?: ResultadoRpc } = {},
) {
	const { repositorio, llamadas } = repositorioEnMemoria({
		renovar_codigo: respuesta,
		marcar_correo: { ok: true },
		registrar_intento: opciones.limite ?? { ok: true, permitido: true, intentos: 1, reintentar_en: 3600 },
	});
	const proveedor = opciones.proveedor ?? proveedorMemoria();
	const dependencias: DependenciasReenviar = {
		repositorio,
		proveedor,
		textosLegales: TEXTOS,
		torneo: 'torneig-nadal-2026',
		origen: 'https://montca.example',
		responderA: 'contacto@montca.example',
		generarCodigo: () => CODIGO,
		hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, PEPPERS),
	};
	return { dependencias, llamadas, proveedor };
}

const PETICION = { tokenReanudacion: REANUDACION, idioma: 'ca' };
const ejecutar = (montaje: ReturnType<typeof montar>, cuerpo: Record<string, unknown> = PETICION) =>
	reenviar({ cuerpo, ipHash: 'hmac-de-la-ip' }, montaje.dependencias);
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;
const nombres = (llamadas: LlamadaRegistrada[]) => llamadas.map((llamada) => llamada.nombre);

describe('reenviar el código', () => {
	it('mandaSoloElHmacDelCodigoNuevoYDevuelveSoloLaCaducidad', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), { ok: true, caduca: { codigoEn: '2026-12-02T10:30:00+00:00' } });
		assert.deepEqual(montaje.llamadas[0], {
			nombre: 'registrar_intento',
			parametros: { p_ip_hash: 'hmac-de-la-ip', p_accion: 'reenviar_codigo', p_contar: true },
		});
		assert.deepEqual(montaje.llamadas[1], {
			nombre: 'renovar_codigo',
			parametros: { p_token_reanudacion: REANUDACION, p_codigo_hash: hashearCodigoVerificacion(CODIGO, PEPPERS) },
		});
	});

	it('enviaC2AlTutorEnElIdiomaDeLaPeticionConElCodigoNuevoYElEnlace', async () => {
		const montaje = montar();
		await ejecutar(montaje);
		const [c2] = montaje.proveedor.enviados;
		assert.equal(c2.para, 'tutora@example.test');
		assert.match(c2.asunto, /Codi de verificació/);
		assert.ok(c2.texto.includes('048 213'), c2.texto);
		assert.ok(c2.texto.includes(`https://montca.example/inscripcio/verificar/#v=${REANUDACION}`), c2.texto);
	});

	it('siC2NoSale_avisaYNoSeReintenta', async () => {
		const proveedor = proveedorMemoria();
		proveedor.preparar({ ok: false, codigo: 'proveedor_caido', reintentable: true });
		const montaje = montar(RPC_OK, { proveedor });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		assert.equal(montaje.llamadas.at(-1)!.parametros.p_reintentable, false);
	});

	it('demasiadoPronto_429ConLosSegundos', async () => {
		const montaje = montar({ ok: false, error: 'reenvio_demasiado_pronto', reintentar_en: 40 });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'reenvio_demasiado_pronto', reintentarEnSegundos: 40 });
		assert.equal(montaje.proveedor.enviados.length, 0);
	});

	for (const [error, estado] of [['inscripcion_bloqueada', 409], ['inscripcion_caducada', 410], ['enlace_no_valido', 409]] as const) {
		it(`rpcDice_${error}: ${estado} y sin correo`, async () => {
			const montaje = montar({ ok: false, error });
			const respuesta = await ejecutar(montaje);
			assert.equal(respuesta.status, estado);
			assert.deepEqual(await leer(respuesta), { ok: false, error });
			assert.equal(montaje.proveedor.enviados.length, 0);
		});
	}

	it('pasadoElLimitePorIp_429SinCambiarElCodigo', async () => {
		const montaje = montar(RPC_OK, { limite: { ok: true, permitido: false, intentos: 11, reintentar_en: 1200 } });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 1200 });
		assert.deepEqual(nombres(montaje.llamadas), ['registrar_intento']);
	});

	it('sinIdiomaOSinToken_400SinLlamarALaBase', async () => {
		const montaje = montar();
		assert.deepEqual((await leer(await ejecutar(montaje, { tokenReanudacion: REANUDACION }))).campos, { idioma: 'formato' });
		assert.deepEqual((await leer(await ejecutar(montaje, { idioma: 'ca' }))).campos, { tokenReanudacion: 'obligatorio' });
		assert.deepEqual(montaje.llamadas, []);
	});
});
