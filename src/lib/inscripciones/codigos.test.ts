import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
	generarCodigoVerificacion,
	hashearCodigoVerificacion,
	hashearIp,
	normalizarCodigoEquipo,
} from './codigos.ts';

const ENTORNO = {
	CODIGO_HASH_PEPPER: 'pepper-de-codigos-solo-para-tests',
	IP_HASH_PEPPER: 'pepper-de-ips-solo-para-tests',
};

describe('normalizarCodigoEquipo', () => {
	it('quita los espacios: «123 456» es «123456»', () => {
		assert.equal(normalizarCodigoEquipo('123 456'), '123456');
		assert.equal(normalizarCodigoEquipo('  12 34 56  '), '123456');
	});

	it('conserva los ceros de delante: «004217» sigue siendo texto', () => {
		assert.equal(normalizarCodigoEquipo('004217'), '004217');
		assert.equal(normalizarCodigoEquipo('000000'), '000000');
	});

	it('no son 6 cifras: devuelve null', () => {
		for (const entrada of ['', '   ', '12345', '1234567', 'abcdef', '12a456', '12-34-56', '12.3456', '١٢٣٤٥٦']) {
			assert.equal(normalizarCodigoEquipo(entrada), null, `«${entrada}»`);
		}
	});

	it('un número o cualquier otra cosa que no sea texto devuelve null (4217 ya perdió sus ceros)', () => {
		for (const entrada of [4217, 123456, null, undefined, {}, ['123456']]) {
			assert.equal(normalizarCodigoEquipo(entrada), null);
		}
	});
});

describe('generarCodigoVerificacion', () => {
	it('rellena con ceros hasta 6 cifras', () => {
		assert.equal(generarCodigoVerificacion(() => 0), '000000');
		assert.equal(generarCodigoVerificacion(() => 4217), '004217');
		assert.equal(generarCodigoVerificacion(() => 999_999), '999999');
	});

	it('pide a la fuente aleatoria un entero entre 0 y 999999, sin módulo', () => {
		const llamadas: Array<[number, number]> = [];
		generarCodigoVerificacion((minimo, maximo) => {
			llamadas.push([minimo, maximo]);
			return 0;
		});
		// `randomInt(min, max)` excluye `max`: 1.000.000 da del 000000 al 999999.
		assert.deepEqual(llamadas, [[0, 1_000_000]]);
	});

	it('con la fuente real siempre da 6 cifras', () => {
		for (let i = 0; i < 200; i++) {
			assert.match(generarCodigoVerificacion(), /^\d{6}$/);
		}
	});

	it('una muestra fija reparte las cifras de delante sin sesgo (histograma)', () => {
		const MUESTRA = 20_000;
		const cubos = new Array<number>(10).fill(0);
		for (let i = 0; i < MUESTRA; i++) {
			cubos[Number(generarCodigoVerificacion()[0])]++;
		}
		const esperado = MUESTRA / cubos.length;
		// Unas seis desviaciones típicas (σ ≈ 42): una muestra buena no sale de aquí en la práctica.
		for (const cuenta of cubos) {
			assert.ok(Math.abs(cuenta - esperado) < 250, `cubo con ${cuenta}, esperado ${esperado}`);
		}
	});
});

describe('hashearCodigoVerificacion', () => {
	it('es el HMAC-SHA-256 en hexadecimal del código con CODIGO_HASH_PEPPER', () => {
		const esperado = createHmac('sha256', ENTORNO.CODIGO_HASH_PEPPER).update('004217').digest('hex');
		assert.equal(hashearCodigoVerificacion('004217', ENTORNO), esperado);
		assert.match(esperado, /^[0-9a-f]{64}$/);
	});

	it('es determinista: el mismo código da siempre el mismo hash', () => {
		assert.equal(hashearCodigoVerificacion('123456', ENTORNO), hashearCodigoVerificacion('123456', ENTORNO));
	});

	it('otro código u otro secreto dan otro hash', () => {
		const base = hashearCodigoVerificacion('123456', ENTORNO);
		assert.notEqual(hashearCodigoVerificacion('123457', ENTORNO), base);
		assert.notEqual(hashearCodigoVerificacion('123456', { ...ENTORNO, CODIGO_HASH_PEPPER: 'otro-secreto' }), base);
	});

	it('el hash no contiene el código', () => {
		assert.ok(!hashearCodigoVerificacion('123456', ENTORNO).includes('123456'));
	});

	it('sin CODIGO_HASH_PEPPER (o vacío) lanza un error que dice qué variable falta', () => {
		assert.throws(() => hashearCodigoVerificacion('123456', {}), /CODIGO_HASH_PEPPER/);
		assert.throws(() => hashearCodigoVerificacion('123456', { CODIGO_HASH_PEPPER: '  ' }), /CODIGO_HASH_PEPPER/);
	});

	it('no usa el secreto de las IP: con solo IP_HASH_PEPPER falla', () => {
		assert.throws(() => hashearCodigoVerificacion('123456', { IP_HASH_PEPPER: ENTORNO.IP_HASH_PEPPER }), /CODIGO_HASH_PEPPER/);
	});

	it('un código que no son 6 cifras lanza un error que no repite la entrada', () => {
		for (const entrada of ['12345', 'abcdef', '', '1234567']) {
			assert.throws(
				() => hashearCodigoVerificacion(entrada, ENTORNO),
				(error: unknown) => error instanceof Error && (entrada === '' || !error.message.includes(entrada)),
			);
		}
	});
});

describe('hashearIp', () => {
	it('es el HMAC-SHA-256 en hexadecimal de la IP con IP_HASH_PEPPER', () => {
		const esperado = createHmac('sha256', ENTORNO.IP_HASH_PEPPER).update('203.0.113.7').digest('hex');
		assert.equal(hashearIp('203.0.113.7', ENTORNO), esperado);
	});

	it('es determinista y distingue IPs', () => {
		assert.equal(hashearIp('203.0.113.7', ENTORNO), hashearIp('203.0.113.7', ENTORNO));
		assert.notEqual(hashearIp('203.0.113.7', ENTORNO), hashearIp('203.0.113.8', ENTORNO));
	});

	it('acepta IPv6', () => {
		assert.match(hashearIp('2001:db8::1', ENTORNO), /^[0-9a-f]{64}$/);
	});

	it('el hash de una IP no coincide con el de un código aunque el texto fuera igual (otro secreto)', () => {
		const mismoTexto = '123456';
		assert.notEqual(hashearIp(mismoTexto, ENTORNO), hashearCodigoVerificacion(mismoTexto, ENTORNO));
	});

	it('sin IP_HASH_PEPPER lanza un error que dice qué variable falta, sin repetir la IP', () => {
		assert.throws(
			() => hashearIp('203.0.113.7', { CODIGO_HASH_PEPPER: ENTORNO.CODIGO_HASH_PEPPER }),
			(error: unknown) =>
				error instanceof Error && error.message.includes('IP_HASH_PEPPER') && !error.message.includes('203.0.113.7'),
		);
	});

	it('una IP vacía lanza un error', () => {
		assert.throws(() => hashearIp('  ', ENTORNO));
	});
});

describe('codigos.ts es solo de servidor', () => {
	const RAIZ = join(import.meta.dirname, '..', '..', '..');
	const CARPETAS_DEL_CLIENTE = ['src/components', 'src/pages', 'src/layouts'];

	function archivos(carpeta: string): string[] {
		let entradas: string[];
		try {
			entradas = readdirSync(carpeta);
		} catch {
			return [];
		}
		return entradas.flatMap((nombre) => {
			const ruta = join(carpeta, nombre);
			return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
		});
	}

	it('ningún componente, página ni layout lo importa', () => {
		const infractores = CARPETAS_DEL_CLIENTE.flatMap((carpeta) => archivos(join(RAIZ, carpeta))).filter(
			(ruta) => /\.(astro|ts|tsx|js|mjs|jsx)$/.test(ruta) && /inscripciones\/codigos(\.ts)?['"]/.test(readFileSync(ruta, 'utf8')),
		);
		assert.deepEqual(infractores, []);
	});

	it('la cabecera del módulo avisa de que no se puede importar desde el navegador', () => {
		const origen = readFileSync(join(import.meta.dirname, 'codigos.ts'), 'utf8');
		assert.match(origen.split('*/')[0], /solo (de|del) servidor/i);
	});
});
