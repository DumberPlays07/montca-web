/**
 * Reglas de los campos del formulario de solicitudes (spec 003, data-model §3, FR-021).
 *
 * Recorre la tabla compartida con el Apps Script (`apps-script/solicitudes/casos-validacion.json`,
 * research R7): si una de las dos implementaciones cambia una regla, falla su prueba.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import tabla from '../../../apps-script/solicitudes/casos-validacion.json' with { type: 'json' };
import { validarSolicitud } from './validacion.ts';

type Entrada = Record<string, string>;

/** «@@N» en la tabla es un texto de N caracteres. */
function expandir(valor: string): string {
	const largo = /^@@(\d+)$/.exec(valor);
	return largo ? 'a'.repeat(Number(largo[1])) : valor;
}

function entradaDe(caso: (typeof tabla.casos)[number]): Entrada {
	const base = tabla.base[caso.tipo as keyof typeof tabla.base] as Entrada;
	const cambios = Object.fromEntries(Object.entries(caso.cambios as Entrada).map(([campo, valor]) => [campo, expandir(valor)]));
	return { ...base, ...cambios };
}

describe('validarSolicitud · tabla compartida con el Apps Script', () => {
	for (const caso of tabla.casos) {
		it(caso.nombre, () => {
			const resultado = validarSolicitud(entradaDe(caso));
			const errores = resultado.ok ? {} : resultado.campos;
			assert.deepEqual(errores, caso.errores);
		});
	}
});

describe('validarSolicitud · datos que devuelve', () => {
	it('recorta los textos, convierte las personas en número y conserva los saltos de línea del mensaje', () => {
		const resultado = validarSolicitud({
			...(tabla.base.escola as Entrada),
			nombre: '  Joan Soler ',
			correo: ' joan@example.test ',
			personas: ' 25 ',
			mensaje: '  Primera línia\r\nSegona línia  ',
		});
		assert.equal(resultado.ok, true);
		if (!resultado.ok) return;
		assert.equal(resultado.datos.nombre, 'Joan Soler');
		assert.equal(resultado.datos.correo, 'joan@example.test');
		assert.equal(resultado.datos.personas, 25);
		assert.equal(resultado.datos.mensaje, 'Primera línia\nSegona línia');
	});

	it('descarta los campos que no tocan al tipo', () => {
		const resultado = validarSolicitud({ ...(tabla.base.particular as Entrada), entidad: 'Algo', personas: '30', edades: '12', fecha: 'maig' });
		assert.equal(resultado.ok, true);
		if (!resultado.ok) return;
		assert.equal(resultado.datos.entidad, '');
		assert.equal(resultado.datos.personas, null);
		assert.equal(resultado.datos.edades, '');
		assert.equal(resultado.datos.fecha, '');
	});

	it('en un grupo, la entidad se descarta aunque llegue', () => {
		const resultado = validarSolicitud({ ...(tabla.base.escola as Entrada), tipo: 'grup' });
		assert.equal(resultado.ok, true);
		if (!resultado.ok) return;
		assert.equal(resultado.datos.entidad, '');
		assert.equal(resultado.datos.personas, 25);
	});

	it('la actividad vacía se guarda como «no-ho-se»', () => {
		const resultado = validarSolicitud({ ...(tabla.base.particular as Entrada), actividad: '' });
		assert.equal(resultado.ok && resultado.datos.actividad, 'no-ho-se');
	});

	it('la casilla de privacidad vale marcada como «si», «on» o true', () => {
		for (const privacidad of ['si', 'on', true]) {
			const resultado = validarSolicitud({ ...(tabla.base.particular as Entrada), privacidad } as Record<string, unknown>);
			assert.equal(resultado.ok, true, String(privacidad));
		}
	});

	it('un valor que no es texto cuenta como vacío y no lanza', () => {
		const resultado = validarSolicitud({ ...(tabla.base.particular as Entrada), nombre: 42, mensaje: null } as Record<string, unknown>);
		assert.equal(resultado.ok, false);
		if (resultado.ok) return;
		assert.equal(resultado.campos.nombre, 'obligatorio');
		assert.equal(resultado.campos.mensaje, 'obligatorio');
	});

	it('cuenta caracteres, no bytes: 200 letras con tilde valen', () => {
		const resultado = validarSolicitud({ ...(tabla.base.particular as Entrada), nombre: 'à'.repeat(200) });
		assert.equal(resultado.ok, true);
	});
});
