import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerConfiguracion } from './configuracion.ts';

const BASE = {
	SUPABASE_URL: 'https://ejemplo.supabase.co/',
	SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
	IP_HASH_PEPPER: 'pepper-ip-falso',
	CODIGO_HASH_PEPPER: 'pepper-codigo-falso',
};
const CORREO = {
	CORREO_PROVEEDOR: 'brevo',
	CORREO_API_KEY: 'clave-correo-falsa',
	CORREO_REMITENTE: 'inscripciones@ejemplo.test',
	CORREO_RESPONDER_A: 'contacto@ejemplo.test',
};
// Valor que no es un IBAN real: el test del repositorio no debe encontrar uno.
const IBAN = { IBAN_ASOCIACION: 'IBAN-DE-PRUEBA' };

describe('leerConfiguracion', () => {
	it('conLoImprescindible_devuelveLaConfiguracionSinBarraFinalEnLaUrl', () => {
		const resultado = leerConfiguracion(BASE);
		assert.equal(resultado.ok, true);
		if (resultado.ok) {
			assert.equal(resultado.configuracion.supabaseUrl, 'https://ejemplo.supabase.co');
			assert.equal(resultado.configuracion.claveServicio, 'clave-falsa');
		}
	});

	it('conAuth_exigeLaClavePublicaYLaDevuelve', () => {
		assert.deepEqual(leerConfiguracion(BASE, { auth: true }), { ok: false, faltan: ['PUBLIC_SUPABASE_ANON_KEY'] });
		const resultado = leerConfiguracion({ ...BASE, PUBLIC_SUPABASE_ANON_KEY: ' clave-publica ' }, { auth: true });
		assert.ok(resultado.ok);
		assert.equal(resultado.configuracion.clavePublica, 'clave-publica');
		const sinPedirla = leerConfiguracion({ ...BASE, PUBLIC_SUPABASE_ANON_KEY: 'clave-publica' });
		assert.ok(sinPedirla.ok);
		assert.equal(sinPedirla.configuracion.clavePublica, null);
	});

	it('sinNada_listaLosNombresQueFaltan', () => {
		const resultado = leerConfiguracion({});
		assert.deepEqual(resultado, {
			ok: false,
			faltan: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'IP_HASH_PEPPER', 'CODIGO_HASH_PEPPER'],
		});
	});

	it('conValorVacioOSoloEspacios_loTrataComoQueFalta', () => {
		const resultado = leerConfiguracion({ ...BASE, IP_HASH_PEPPER: '   ', CODIGO_HASH_PEPPER: '' });
		assert.deepEqual(resultado, { ok: false, faltan: ['IP_HASH_PEPPER', 'CODIGO_HASH_PEPPER'] });
	});

	it('elMensajeDeFalloNuncaLlevaValores', () => {
		const resultado = leerConfiguracion({ ...BASE, IP_HASH_PEPPER: '' });
		assert.ok(!JSON.stringify(resultado).includes('clave-falsa'));
	});

	it('alExigirIban_sinIbanFalta', () => {
		assert.deepEqual(leerConfiguracion(BASE, { iban: true }), { ok: false, faltan: ['IBAN_ASOCIACION'] });
		const resultado = leerConfiguracion({ ...BASE, ...IBAN }, { iban: true });
		assert.equal(resultado.ok, true);
		if (resultado.ok) {
			assert.equal(resultado.configuracion.iban, 'IBAN-DE-PRUEBA');
		}
	});

	it('sinExigirIban_noLoPide', () => {
		const resultado = leerConfiguracion(BASE);
		assert.equal(resultado.ok, true);
		if (resultado.ok) {
			assert.equal(resultado.configuracion.iban, null);
		}
	});

	it('alExigirCorreo_conBrevoPideClaveRemitenteYRespuesta', () => {
		assert.deepEqual(leerConfiguracion(BASE, { correo: true }), { ok: false, faltan: ['CORREO_PROVEEDOR'] });
		const incompleto = leerConfiguracion({ ...BASE, CORREO_PROVEEDOR: 'brevo' }, { correo: true });
		assert.deepEqual(incompleto, {
			ok: false,
			faltan: ['CORREO_API_KEY', 'CORREO_REMITENTE', 'CORREO_RESPONDER_A'],
		});
		const completo = leerConfiguracion({ ...BASE, ...CORREO }, { correo: true });
		assert.equal(completo.ok, true);
		if (completo.ok) {
			assert.equal(completo.configuracion.correo?.proveedor, 'brevo');
			assert.equal(completo.configuracion.correo?.remitente, 'inscripciones@ejemplo.test');
		}
	});

	it('conMemoriaOConsola_noPideClaveDeCorreo', () => {
		for (const proveedor of ['memoria', 'consola']) {
			const resultado = leerConfiguracion({ ...BASE, CORREO_PROVEEDOR: proveedor }, { correo: true });
			assert.equal(resultado.ok, true, proveedor);
		}
	});

	it('conProveedorDesconocido_faltaElProveedor', () => {
		const resultado = leerConfiguracion({ ...BASE, CORREO_PROVEEDOR: 'otro' }, { correo: true });
		assert.deepEqual(resultado, { ok: false, faltan: ['CORREO_PROVEEDOR'] });
	});

	it('enProduccion_memoriaYConsolaNoSeAceptan', () => {
		for (const proveedor of ['memoria', 'consola']) {
			const resultado = leerConfiguracion(
				{ ...BASE, CORREO_PROVEEDOR: proveedor, CONTEXT: 'production' },
				{ correo: true },
			);
			assert.deepEqual(resultado, { ok: false, faltan: ['CORREO_PROVEEDOR'] }, proveedor);
		}
	});

	it('enUnaVistaPrevia_noHayConfiguracionDeBase', () => {
		// Las deploy previews no reciben claves de la base (research R11): las Functions dicen «no disponible».
		assert.equal(leerConfiguracion({ CONTEXT: 'deploy-preview' }).ok, false);
	});
});
