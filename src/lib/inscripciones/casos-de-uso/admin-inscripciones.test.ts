/**
 * `POST /api/admin/inscripciones` (T163, US17, FR-060, FR-070; contracts/api-admin.md). La regla de las fechas la
 * prueba pgTAP 22 en la base; aquí, el IBAN antes de abrir, la forma de la petición y los nombres de la respuesta.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Configuracion } from '../configuracion.ts';
import type { NombreRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { accionCambiarInscripciones } from './admin-inscripciones.ts';

const WEBMASTER = '00000000-0000-0000-0000-00000000aa01';
const CONFIGURACION: Configuracion = {
	supabaseUrl: 'https://x.supabase.co',
	claveServicio: 'clave-servicio',
	iban: 'IBAN-DE-PRUEBA',
	correo: null,
	clavePublica: 'clave-publica',
};
const SIN_IBAN: Configuracion = { ...CONFIGURACION, iban: null };
const CIERRE = '2026-12-27T23:59:00+01:00';

const RESPUESTA_RPC: ResultadoRpc = {
	ok: true,
	torneo: { inscripciones_abiertas: true, cierre_efectivo: '2026-12-27T22:59:00+00:00', cerrada_a_mano: false },
};

async function ejecutar(
	cuerpo: Record<string, unknown>,
	configuracion = CONFIGURACION,
	respuestas: Partial<Record<NombreRpc, ResultadoRpc>> = { admin_cambiar_inscripciones: RESPUESTA_RPC },
) {
	const { repositorio, llamadas } = repositorioEnMemoria(respuestas);
	const respuesta = await accionCambiarInscripciones({ cuerpo, webmasterId: WEBMASTER, configuracion }, { repositorio });
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, llamadas };
}

describe('abrir y cerrar · sin IBAN (FR-060)', () => {
	it('abrir_da409IbanNoConfigurado_sinLlamarALaBase', async () => {
		for (const cuerpo of [{ accion: 'abrir' }, { accion: 'abrir', cierreEfectivo: CIERRE }]) {
			const { estado, datos, llamadas } = await ejecutar(cuerpo, SIN_IBAN, {});
			assert.deepEqual([estado, datos], [409, { ok: false, error: 'iban_no_configurado' }]);
			assert.equal(llamadas.length, 0);
		}
	});

	it('cerrar_funciona', async () => {
		const { estado, llamadas } = await ejecutar({ accion: 'cerrar' }, SIN_IBAN);
		assert.equal(estado, 200);
		assert.deepEqual(llamadas.map((llamada) => llamada.parametros.p_accion), ['cerrar']);
	});
});

describe('abrir y cerrar · la llamada y la respuesta', () => {
	it('abrir_pasaElWebmasterDeLaSesionYElTorneo_yDevuelveElEstadoConLosNombresDelContrato', async () => {
		const { estado, datos, llamadas } = await ejecutar({ accion: 'abrir', webmasterId: 'otro', torneo: 'otro' });
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			torneo: { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-27T22:59:00+00:00', cerradaAMano: false },
		});
		assert.deepEqual(llamadas, [
			{
				nombre: 'admin_cambiar_inscripciones',
				parametros: { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL, p_accion: 'abrir', p_cierre_efectivo: null },
			},
		]);
	});

	it('abrirConFecha_laPasaTalCual', async () => {
		for (const cierreEfectivo of [CIERRE, '2026-12-27T22:59:00Z', '2026-12-27T22:59:00.000Z', '2027-02-28T10:00+01:00']) {
			const { estado, llamadas } = await ejecutar({ accion: 'abrir', cierreEfectivo });
			assert.equal(estado, 200, cierreEfectivo);
			assert.equal(llamadas[0].parametros.p_cierre_efectivo, cierreEfectivo);
		}
	});

	it('cerrar_noMandaNingunaFecha_aunqueVengaUna', async () => {
		const { llamadas } = await ejecutar({ accion: 'cerrar', cierreEfectivo: CIERRE });
		assert.equal(llamadas[0].parametros.p_cierre_efectivo, null);
	});

	it('unaAccionQueNoExiste_da400SinLlamar', async () => {
		for (const accion of [undefined, null, '', 'otra', 'ABRIR', ['abrir']]) {
			const { estado, datos, llamadas } = await ejecutar({ accion });
			assert.deepEqual([estado, datos.error, datos.campos], [400, 'datos_no_validos', { accion: 'formato' }], String(accion));
			assert.equal(llamadas.length, 0);
		}
	});

	it('unaFechaSinZonaOQueNoExiste_da400SinLlamar', async () => {
		// Sin zona, la base la entendería en UTC: una o dos horas de más. Y `Date` convierte el 30/02 en el 2 de marzo.
		const malas = [
			'', '   ', 'mañana', 1798411140000, ['2026-12-27T23:59:00+01:00'],
			'2026-12-27', '2026-12-27T23:59:00', '2026-12-27 23:59:00+01:00', '27/12/2026 23:59',
			'2027-02-30T10:00:00+01:00', '2027-02-29T10:00:00Z', '2027-13-01T10:00:00Z', '2027-00-10T10:00:00Z',
			'2027-01-01T24:00:00Z', '2027-01-01T10:60:00Z', '2027-01-01T10:00:00+24:00',
		];
		for (const cierreEfectivo of malas) {
			const { estado, datos, llamadas } = await ejecutar({ accion: 'abrir', cierreEfectivo });
			assert.deepEqual([estado, datos.error, datos.campos], [400, 'datos_no_validos', { cierreEfectivo: 'formato' }], String(cierreEfectivo));
			assert.equal(llamadas.length, 0);
		}
	});

	it('abrirSinFecha_conNull_valeComoSiNoViniera', async () => {
		const { estado, llamadas } = await ejecutar({ accion: 'abrir', cierreEfectivo: null });
		assert.equal(estado, 200);
		assert.equal(llamadas[0].parametros.p_cierre_efectivo, null);
	});

	it('losErroresDeLaBaseSalenConSuCodigo', async () => {
		for (const [error, estado] of [['cierre_en_el_pasado', 409], ['no_autorizado', 403], ['no_encontrado', 404], ['otra_cosa', 503]] as const) {
			const respuesta = await ejecutar({ accion: 'abrir' }, CONFIGURACION, { admin_cambiar_inscripciones: { ok: false, error } });
			assert.equal(respuesta.estado, estado, error);
			assert.equal(respuesta.datos.error, estado === 503 ? 'no_disponible' : error);
		}
	});
});
