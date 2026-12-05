/**
 * Tests de la tarea de reintento de correos de la función programada (T070). El reparto de qué se
 * reintenta está en `correo/reintentos.test.ts`; aquí, la configuración, el registro y que nunca lance.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { proveedorMemoria } from './correo/memoria.ts';
import type { RegistroTecnico } from './http.ts';
import { repositorioEnMemoria } from './repositorio-memoria.ts';
import { ENDPOINT_RECORDATORIOS, ENDPOINT_REINTENTOS, encolarRecordatorios, reintentarCorreosPendientes } from './tareas-programadas.ts';
import type { TextosLegales } from './textos-legales.ts';

const ENTORNO = {
	SUPABASE_URL: 'https://base.example',
	SUPABASE_SERVICE_ROLE_KEY: 'clave-de-prueba',
	IP_HASH_PEPPER: 'pimienta-ip',
	CODIGO_HASH_PEPPER: 'pimienta-codigo',
	CORREO_PROVEEDOR: 'memoria',
	CORREO_REMITENTE: 'inscripciones@montca.example',
	CORREO_RESPONDER_A: 'contacto@montca.example',
	CONTEXT: 'dev',
};

const TEXTOS = {
	versionPrivacidad: 'privacidad-v1',
	casillas: {},
	capas: {},
	datosEvento: {
		'torneig-nadal-2026': {
			ca: { evento: 'Torneig de Nadal', fechas: 'f', lugar: 'l' },
			es: { evento: 'Torneo de Navidad', fechas: 'f', lugar: 'l' },
		},
	},
} as unknown as TextosLegales;

const FILA = {
	id: '00000000-0000-0000-0000-0000000000a1',
	tipo: 'C1',
	intentos: 0,
	equipo: {
		nombre: 'Los Rayos',
		categoria: 'juvenil-senior',
		codigo: '048213',
		token_invitacion: 'Hk3AbCdEfGhIjKlMnOpQrS',
		token_gestion: 'Zx9YwVuTsRqPoNmLkJiHgF',
		idioma: 'es',
		contacto_correo: 'capitan@ejemplo.test',
	},
};

function montar(entorno: Record<string, string | undefined> = ENTORNO, reclamar: Parameters<typeof repositorioEnMemoria>[0]['reclamar_correos'] = { ok: true, correos: [FILA] }) {
	const { repositorio, llamadas } = repositorioEnMemoria({ reclamar_correos: reclamar, marcar_correo: { ok: true } });
	const proveedor = proveedorMemoria();
	const registros: RegistroTecnico[] = [];
	const ejecutar = () =>
		reintentarCorreosPendientes(entorno, {
			textosLegales: () => TEXTOS,
			torneo: 'torneig-nadal-2026',
			origen: 'https://montca.example',
			repositorio,
			proveedor,
			registrar: (linea) => registros.push(linea),
		});
	return { ejecutar, llamadas, proveedor, registros };
}

describe('reintentarCorreosPendientes · IBAN de la configuración (T142, FR-060)', () => {
	const tiposPedidos = (llamadas: ReturnType<typeof montar>['llamadas']) =>
		llamadas.find((llamada) => llamada.nombre === 'reclamar_correos')?.parametros.p_tipos;

	it('conIban_pideTambienLosCorreosDePago', async () => {
		const { ejecutar, llamadas } = montar({ ...ENTORNO, IBAN_ASOCIACION: 'ES00 PRUEBA NO REAL 0000' });
		await ejecutar();
		assert.deepEqual(tiposPedidos(llamadas), ['C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8']);
	});

	it('sinIban_losDejaPendientesYSigueConLosDemas', async () => {
		const { ejecutar, llamadas, registros } = montar();
		const resumen = await ejecutar();
		assert.deepEqual(tiposPedidos(llamadas), ['C1', 'C3', 'C6', 'C7', 'C8']);
		assert.equal(resumen?.enviados, 1);
		assert.equal(registros[0].error, null);
	});
});

describe('reintentarCorreosPendientes', () => {
	it('reclamaEnviaYMarca_yRegistraSoloEndpointErrorYDuracion', async () => {
		const { ejecutar, proveedor, registros, llamadas } = montar();
		const resumen = await ejecutar();

		assert.equal(resumen?.enviados, 1);
		assert.equal(proveedor.enviados.length, 1);
		assert.equal(llamadas.filter((llamada) => llamada.nombre === 'marcar_correo').length, 1);
		assert.equal(registros.length, 1);
		assert.deepEqual(Object.keys(registros[0]).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.equal(registros[0].endpoint, ENDPOINT_REINTENTOS);
		assert.equal(registros[0].error, null);
		const texto = JSON.stringify(registros);
		for (const dato of ['capitan@ejemplo.test', 'Los Rayos', '048213', 'Hk3AbCdEfGhIjKlMnOpQrS']) {
			assert.ok(!texto.includes(dato), 'el registro no lleva datos personales');
		}
	});

	it('sinConfiguracion_noHaceNadaYRegistraNoDisponibleSinLosValores', async () => {
		const { ejecutar, proveedor, registros, llamadas } = montar({ ...ENTORNO, SUPABASE_SERVICE_ROLE_KEY: '', CORREO_PROVEEDOR: 'brevo', CORREO_API_KEY: '' });
		const resumen = await ejecutar();

		assert.equal(resumen, null);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadas.length, 0);
		assert.equal(registros[0].error, 'no_disponible');
		assert.ok(!JSON.stringify(registros).includes('clave-de-prueba'));
	});

	it('conMemoriaEnProduccion_seNiegaComoLasFunctionsPublicas', async () => {
		const { ejecutar, proveedor, registros } = montar({ ...ENTORNO, CONTEXT: 'production' });
		assert.equal(await ejecutar(), null);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(registros[0].error, 'no_disponible');
	});

	it('siLaBaseNoResponde_registraElCodigoYNoLanza', async () => {
		const { ejecutar, registros } = montar(ENTORNO, { ok: false, error: 'no_disponible' });
		const resumen = await ejecutar();
		assert.equal(resumen?.fallo, 'no_disponible');
		assert.equal(registros[0].error, 'no_disponible');
	});

	it('siAlgoLanzaUnaExcepcion_registraErrorInternoYNoLanza', async () => {
		const { ejecutar, registros } = montar(ENTORNO, () => {
			throw new Error('Se cayó con capitan@ejemplo.test');
		});
		assert.equal(await ejecutar(), null);
		assert.equal(registros[0].error, 'error_interno');
		assert.ok(!JSON.stringify(registros).includes('capitan@ejemplo.test'), 'el texto de la excepción no se registra');
	});

	it('siElJsonLegalNoTieneElEvento_registraErrorInternoYNoLanza', async () => {
		const { repositorio } = repositorioEnMemoria({ reclamar_correos: { ok: true, correos: [] }, marcar_correo: { ok: true } });
		const registros: RegistroTecnico[] = [];
		const resumen = await reintentarCorreosPendientes(ENTORNO, {
			textosLegales: () => TEXTOS,
			torneo: 'otro-torneo',
			origen: 'https://montca.example',
			repositorio,
			proveedor: proveedorMemoria(),
			registrar: (linea) => registros.push(linea),
		});
		assert.equal(resumen, null);
		assert.equal(registros[0].error, 'error_interno');
	});
});

describe('encolarRecordatorios (T129, FR-049)', () => {
	function preparar(respuesta: Parameters<typeof repositorioEnMemoria>[0]['encolar_recordatorios'], entorno: Record<string, string> = ENTORNO) {
		const { repositorio, llamadas } = repositorioEnMemoria({ encolar_recordatorios: respuesta });
		const registros: RegistroTecnico[] = [];
		const ejecutar = () => encolarRecordatorios(entorno, { repositorio, registrar: (linea) => registros.push(linea) });
		return { ejecutar, llamadas, registros };
	}

	it('llamaALaRpcYRegistraSoloEndpointErrorYDuracion', async () => {
		const { ejecutar, llamadas, registros } = preparar({ ok: true, encolados: 2 });
		await ejecutar();
		assert.deepEqual(llamadas, [{ nombre: 'encolar_recordatorios', parametros: {} }]);
		assert.deepEqual(Object.keys(registros[0]).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.equal(registros[0].endpoint, ENDPOINT_RECORDATORIOS);
		assert.equal(registros[0].error, null);
	});

	it('siLaBaseFalla_registraElCodigoYNoLanza', async () => {
		const { ejecutar, registros } = preparar({ ok: false, error: 'no_disponible' });
		await ejecutar();
		assert.equal(registros[0].error, 'no_disponible');
	});

	it('sinConfiguracionONoEsperado_noLanza', async () => {
		const sin = preparar({ ok: true }, { ...ENTORNO, SUPABASE_URL: '' });
		await sin.ejecutar();
		assert.deepEqual(sin.llamadas, []);
		assert.equal(sin.registros[0].error, 'no_disponible');
		const rota = preparar(() => {
			throw new Error('Se cayó con tutora@example.test');
		});
		await rota.ejecutar();
		assert.equal(rota.registros[0].error, 'error_interno');
	});
});
