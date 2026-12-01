import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { proveedorConsola } from './consola.ts';
import { proveedorMemoria } from './memoria.ts';
import { crearProveedorCorreo, type CorreoSaliente } from './proveedor.ts';

const CORREO: CorreoSaliente = {
	para: 'marta@ejemplo.test',
	asunto: 'Falta verificar la inscripción de Marta García',
	texto: 'Código 048213 para marta@ejemplo.test',
	html: '<p>Código 048213</p>',
	responderA: 'contacto@ejemplo.test',
};

describe('proveedorMemoria', () => {
	it('guardaLosCorreosEnviadosEnOrden', async () => {
		const memoria = proveedorMemoria();
		assert.deepEqual(await memoria.enviar(CORREO), { ok: true });
		await memoria.enviar({ ...CORREO, para: 'otra@ejemplo.test' });
		assert.deepEqual(
			memoria.enviados.map((correo) => correo.para),
			['marta@ejemplo.test', 'otra@ejemplo.test'],
		);
	});

	it('guardaUnaCopia_cambiarElOriginalNoAlteraLoGuardado', async () => {
		const memoria = proveedorMemoria();
		const original = { ...CORREO };
		await memoria.enviar(original);
		original.para = 'cambiado@ejemplo.test';
		assert.equal(memoria.enviados[0].para, 'marta@ejemplo.test');
	});

	it('conUnResultadoPreparado_loDevuelveYNoGuardaElCorreoFallido', async () => {
		const memoria = proveedorMemoria();
		memoria.preparar({ ok: false, codigo: 'red', reintentable: true });
		assert.deepEqual(await memoria.enviar(CORREO), { ok: false, codigo: 'red', reintentable: true });
		assert.equal(memoria.enviados.length, 0);
		// El resultado preparado se gasta: el siguiente envío vuelve a salir bien.
		assert.deepEqual(await memoria.enviar(CORREO), { ok: true });
		assert.equal(memoria.enviados.length, 1);
	});
});

describe('proveedorConsola', () => {
	it('noEscribeElCuerpoNiElDestinatarioNiElAsunto', async () => {
		const lineas: string[] = [];
		const consola = proveedorConsola((linea) => lineas.push(linea));
		assert.deepEqual(await consola.enviar(CORREO), { ok: true });
		assert.equal(lineas.length, 1);
		for (const secreto of ['048213', 'marta', 'García', 'contacto@', 'Código']) {
			assert.ok(!lineas[0].includes(secreto), secreto);
		}
	});

	it('porDefectoEscribeConConsoleLog', async () => {
		const original = console.log;
		const escritas: string[] = [];
		console.log = (texto: string) => {
			escritas.push(texto);
		};
		try {
			await proveedorConsola().enviar(CORREO);
		} finally {
			console.log = original;
		}
		assert.equal(escritas.length, 1);
	});
});

describe('crearProveedorCorreo', () => {
	const config = { apiKey: '', remitente: '', responderA: '' };

	it('conMemoria_devuelveElProveedorEnMemoria', async () => {
		const proveedor = crearProveedorCorreo({ ...config, proveedor: 'memoria' });
		assert.deepEqual(await proveedor.enviar(CORREO), { ok: true });
	});

	it('conConsola_devuelveElProveedorDeConsola', async () => {
		const original = console.log;
		console.log = () => {};
		try {
			const proveedor = crearProveedorCorreo({ ...config, proveedor: 'consola' });
			assert.deepEqual(await proveedor.enviar(CORREO), { ok: true });
		} finally {
			console.log = original;
		}
	});
});
