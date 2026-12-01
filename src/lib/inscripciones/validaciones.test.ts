import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	esCorreoValido,
	esFechaFutura,
	esFechaValida,
	esMayorDeEdad,
	esTelefonoValido,
	validarDniNie,
} from './validaciones.ts';

describe('validarDniNie', () => {
	it('un DNI con la letra correcta es válido y queda en mayúsculas', () => {
		assert.deepEqual(validarDniNie('12345678Z'), { ok: true, valor: '12345678Z' });
		assert.deepEqual(validarDniNie('00000000T'), { ok: true, valor: '00000000T' });
	});

	it('acepta minúsculas, espacios y guiones', () => {
		assert.deepEqual(validarDniNie('12345678z'), { ok: true, valor: '12345678Z' });
		assert.deepEqual(validarDniNie(' 12 345 678 z '), { ok: true, valor: '12345678Z' });
		assert.deepEqual(validarDniNie('12345678-Z'), { ok: true, valor: '12345678Z' });
	});

	it('un DNI con la letra incorrecta se rechaza con el motivo «letra»', () => {
		assert.deepEqual(validarDniNie('12345678A'), { ok: false, motivo: 'letra' });
	});

	it('NIE con X, Y y Z: la letra inicial cuenta como 0, 1 y 2', () => {
		assert.deepEqual(validarDniNie('X1234567L'), { ok: true, valor: 'X1234567L' });
		assert.deepEqual(validarDniNie('Y1234567X'), { ok: true, valor: 'Y1234567X' });
		assert.deepEqual(validarDniNie('Z1234567R'), { ok: true, valor: 'Z1234567R' });
		assert.deepEqual(validarDniNie('x-1234567-l'), { ok: true, valor: 'X1234567L' });
	});

	it('NIE con la letra incorrecta se rechaza con el motivo «letra»', () => {
		assert.deepEqual(validarDniNie('X1234567A'), { ok: false, motivo: 'letra' });
	});

	it('vacío o solo espacios y guiones: motivo «vacio»', () => {
		assert.deepEqual(validarDniNie(''), { ok: false, motivo: 'vacio' });
		assert.deepEqual(validarDniNie('   '), { ok: false, motivo: 'vacio' });
		assert.deepEqual(validarDniNie(' - '), { ok: false, motivo: 'vacio' });
	});

	it('formato dudoso: motivo «formato»', () => {
		for (const dni of ['1234567Z', '123456789Z', '12345678', 'ABCDEFGHZ', 'W1234567L', 'X12345678L', '12345678ZZ', '1234567ñZ']) {
			assert.deepEqual(validarDniNie(dni), { ok: false, motivo: 'formato' }, dni);
		}
	});
});

describe('esCorreoValido', () => {
	it('acepta correos corrientes', () => {
		for (const correo of ['ana@correo.es', 'ana.lopez+torneo@dominio.cat', 'a_b-c@sub.dominio.com']) {
			assert.equal(esCorreoValido(correo), true, correo);
		}
	});

	it('rechaza vacío, sin arroba, sin dominio, con espacios o con dos arrobas', () => {
		for (const correo of ['', '   ', 'ana', 'ana@', '@correo.es', 'ana@correo', 'ana@@correo.es', 'ana @correo.es', 'ana@correo..es', 'ana@.es']) {
			assert.equal(esCorreoValido(correo), false, `«${correo}»`);
		}
	});

	it('rechaza un correo de más de 254 caracteres', () => {
		assert.equal(esCorreoValido(`${'a'.repeat(250)}@x.es`), false);
	});

	it('ignora los espacios de los extremos', () => {
		assert.equal(esCorreoValido('  ana@correo.es '), true);
	});
});

describe('esTelefonoValido', () => {
	it('acepta móviles y fijos españoles con espacios, puntos o guiones', () => {
		for (const telefono of ['612345678', '612 34 56 78', '965-56-12-34', '965.561.234', '+34 612 345 678', '0034612345678']) {
			assert.equal(esTelefonoValido(telefono), true, telefono);
		}
	});

	it('acepta un número internacional con prefijo +', () => {
		assert.equal(esTelefonoValido('+44 20 7946 0958'), true);
	});

	it('rechaza vacío, letras, muy corto, muy largo o que empieza por una cifra no española', () => {
		for (const telefono of ['', '   ', 'abcdefghi', '61234567', '6123456789', '512345678', '12345', '+34 61234', '+1']) {
			assert.equal(esTelefonoValido(telefono), false, `«${telefono}»`);
		}
	});
});

describe('esFechaValida y esFechaFutura', () => {
	it('esFechaValida comprueba formato y calendario', () => {
		assert.equal(esFechaValida('2012-02-29'), true);
		assert.equal(esFechaValida('2013-02-29'), false);
		assert.equal(esFechaValida('2012-1-1'), false);
		assert.equal(esFechaValida(''), false);
	});

	it('una fecha de mañana es futura; la de hoy y la de ayer no', () => {
		assert.equal(esFechaFutura('2026-12-02', '2026-12-01'), true);
		assert.equal(esFechaFutura('2026-12-01', '2026-12-01'), false);
		assert.equal(esFechaFutura('2026-11-30', '2026-12-01'), false);
	});

	it('un año futuro lejano es futuro', () => {
		assert.equal(esFechaFutura('2099-01-01', '2026-12-01'), true);
	});

	it('una fecha inválida no se considera futura (la rechaza esFechaValida)', () => {
		assert.equal(esFechaFutura('mañana', '2026-12-01'), false);
	});
});

describe('esMayorDeEdad (tutor)', () => {
	const HOY = '2026-12-01';

	it('el día que cumple 18 años ya es mayor de edad', () => {
		assert.equal(esMayorDeEdad('2008-12-01', HOY), true);
	});

	it('un día antes de cumplir 18 años no lo es (17 años y 364 días)', () => {
		assert.equal(esMayorDeEdad('2008-12-02', HOY), false);
	});

	it('18 años y un día sí; 17 años exactos no', () => {
		assert.equal(esMayorDeEdad('2008-11-30', HOY), true);
		assert.equal(esMayorDeEdad('2009-12-01', HOY), false);
	});

	it('quien nació un 29 de febrero cumple 18 el 1 de marzo en los años no bisiestos', () => {
		assert.equal(esMayorDeEdad('2008-02-29', '2026-02-28'), false);
		assert.equal(esMayorDeEdad('2008-02-29', '2026-03-01'), true);
	});

	it('una fecha futura o inválida no es mayor de edad', () => {
		assert.equal(esMayorDeEdad('2030-01-01', HOY), false);
		assert.equal(esMayorDeEdad('no es fecha', HOY), false);
	});
});
