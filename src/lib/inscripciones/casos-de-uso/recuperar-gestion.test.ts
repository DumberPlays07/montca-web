/**
 * Recuperar el enlace de gestión (`POST /api/gestion/recuperar`, T187, US20 crit. 8, FR-075): la respuesta es
 * siempre la misma, coincidan o no el código y el correo, y C8 sale solo al correo guardado.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import textosLegalesGenerados from '../../../content/legal/textos-legales.generated.json' with { type: 'json' };
import { proveedorMemoria } from '../correo/memoria.ts';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { leerTextosLegales } from '../textos-legales.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { recuperarGestion, type DependenciasRecuperarGestion } from './recuperar-gestion.ts';

const SIN_COINCIDENCIA: ResultadoRpc = { ok: true, correos: [] };
const COINCIDE: ResultadoRpc = {
	ok: true,
	correos: [{ id: 'fila-c8', tipo: 'C8' }],
	equipo: { nombre: 'Los Rayos', idioma: 'es', token_gestion: 'TokenGestion0000000001', contacto_correo: 'capitan@example.test' },
};
const CUERPO = { codigo: '004 217', correo: ' Capitan@Example.TEST ', idioma: 'ca' };

function montar(respuesta: ResultadoRpc, limite: ResultadoRpc = { ok: true, permitido: true, intentos: 1, reintentar_en: 600 }) {
	const base = repositorioEnMemoria({ recuperar_gestion: respuesta, registrar_intento: limite, marcar_correo: { ok: true } });
	const proveedor = proveedorMemoria();
	const dependencias: DependenciasRecuperarGestion = {
		repositorio: base.repositorio,
		proveedor,
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.example',
		responderA: 'contacto@montca.example',
	};
	return { ...base, proveedor, dependencias };
}

const ejecutar = (montaje: ReturnType<typeof montar>, cuerpo: Record<string, unknown> = CUERPO) =>
	recuperarGestion({ cuerpo, ipHash: 'hmac-de-la-ip' }, montaje.dependencias);
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;

describe('recuperar el enlace de gestión', () => {
	it('coincidanONo_200_soloOk', async () => {
		for (const rpc of [SIN_COINCIDENCIA, COINCIDE]) {
			const respuesta = await ejecutar(montar(rpc));
			assert.equal(respuesta.status, 200);
			assert.deepEqual(await leer(respuesta), { ok: true });
		}
	});

	it('cuentaElLimiteYMandaElCodigoSinEspaciosYElCorreoNormalizado', async () => {
		const montaje = montar(SIN_COINCIDENCIA);
		await ejecutar(montaje);
		assert.deepEqual(montaje.llamadas, [
			{ nombre: 'registrar_intento', parametros: { p_ip_hash: 'hmac-de-la-ip', p_accion: 'recuperar_gestion', p_contar: true } },
			{ nombre: 'recuperar_gestion', parametros: { p_codigo: '004217', p_correo: 'capitan@example.test' } },
		]);
		assert.equal(montaje.proveedor.enviados.length, 0);
	});

	it('siCoinciden_saleC8SoloAlCorreoGuardado_enElIdiomaDelEquipo_yMarcaLaFila', async () => {
		const montaje = montar(COINCIDE);
		await ejecutar(montaje);
		assert.equal(montaje.proveedor.enviados.length, 1);
		const [correo] = montaje.proveedor.enviados;
		assert.equal(correo.para, 'capitan@example.test');
		assert.equal(correo.asunto, 'Enlace del panel del equipo');
		assert.ok(correo.texto.includes('https://montca.example/es/inscripcio/gestio/#g=TokenGestion0000000001'));
		assert.deepEqual(montaje.llamadas.at(-1), { nombre: 'marcar_correo', parametros: { p_id: 'fila-c8', p_resultado: 'ok' } });
	});

	it('conEnSegundoPlano_laRespuestaNoEsperaAlEnvio', async () => {
		const montaje = montar(COINCIDE);
		let terminar: () => void = () => {};
		const espera = new Promise<void>((resolver) => { terminar = resolver; });
		const enviar = montaje.proveedor.enviar.bind(montaje.proveedor);
		montaje.dependencias.proveedor = { enviar: async (correo) => { await espera; return enviar(correo); } };
		const pendientes: Promise<unknown>[] = [];
		montaje.dependencias.enSegundoPlano = (promesa) => { pendientes.push(promesa); };
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.equal(montaje.proveedor.enviados.length, 0, 'se ha respondido antes de enviar');
		assert.equal(pendientes.length, 1);
		terminar();
		await Promise.all(pendientes);
		assert.equal(montaje.proveedor.enviados.length, 1);
	});

	it('pasadoElLimite_429SinBuscarNiEnviar', async () => {
		const montaje = montar(COINCIDE, { ok: true, permitido: false, reintentar_en: 420 });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 420 });
		assert.equal(montaje.llamadas.length, 1);
		assert.equal(montaje.proveedor.enviados.length, 0);
	});

	it('datosMalFormados_400ConCampos_sinGastarIntentos', async () => {
		const montaje = montar(COINCIDE);
		assert.deepEqual((await leer(await ejecutar(montaje, { idioma: 'ca' }))).campos, { codigo: 'obligatorio', correo: 'obligatorio' });
		const respuesta = await ejecutar(montaje, { codigo: '12', correo: 'sin-arroba', idioma: 'ca' });
		assert.equal(respuesta.status, 400);
		assert.deepEqual((await leer(respuesta)).campos, { codigo: 'formato', correo: 'formato' });
		assert.deepEqual((await leer(await ejecutar(montaje, { ...CUERPO, idioma: 'en' }))).campos, { idioma: 'formato' });
		assert.deepEqual(montaje.llamadas, []);
	});

	it('baseCaida_503', async () => {
		assert.equal((await ejecutar(montar({ ok: false, error: 'base_caida' }))).status, 503);
	});
});
