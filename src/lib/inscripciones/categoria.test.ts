import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { categoriaPorAnio, categoriaPorFecha } from './categoria.ts';

describe('categoriaPorAnio', () => {
	it('2010 y antes es juvenil/sénior (el límite y los de al lado)', () => {
		assert.equal(categoriaPorAnio(2009), 'juvenil-senior');
		assert.equal(categoriaPorAnio(2010), 'juvenil-senior');
		assert.equal(categoriaPorAnio(1980), 'juvenil-senior');
	});

	it('2011 a 2014 es infantil/cadete (los dos extremos)', () => {
		assert.equal(categoriaPorAnio(2011), 'infantil-cadet');
		assert.equal(categoriaPorAnio(2012), 'infantil-cadet');
		assert.equal(categoriaPorAnio(2014), 'infantil-cadet');
	});

	it('2015 y después no tiene categoría', () => {
		assert.equal(categoriaPorAnio(2015), 'sin-categoria');
		assert.equal(categoriaPorAnio(2026), 'sin-categoria');
	});

	it('un año que no es un entero devuelve null', () => {
		assert.equal(categoriaPorAnio(2010.5), null);
		assert.equal(categoriaPorAnio(Number.NaN), null);
		assert.equal(categoriaPorAnio(Number('2010a')), null);
	});

	it('acepta los límites del evento (el YAML) en vez de los de por defecto', () => {
		const limites = { infantilDesde: 2012, infantilHasta: 2015 };
		assert.equal(categoriaPorAnio(2011, limites), 'juvenil-senior');
		assert.equal(categoriaPorAnio(2015, limites), 'infantil-cadet');
		assert.equal(categoriaPorAnio(2016, limites), 'sin-categoria');
	});
});

describe('categoriaPorFecha', () => {
	it('decide por el año de la fecha, no por la edad exacta (RN-01)', () => {
		assert.equal(categoriaPorFecha('2010-12-31'), 'juvenil-senior');
		assert.equal(categoriaPorFecha('2011-01-01'), 'infantil-cadet');
		assert.equal(categoriaPorFecha('2014-12-31'), 'infantil-cadet');
		assert.equal(categoriaPorFecha('2015-01-01'), 'sin-categoria');
	});

	it('una fecha con formato incorrecto devuelve null', () => {
		for (const fecha of ['', '   ', '2012', '12/05/2012', '2012-5-1', 'abcd-ef-gh', '2012-05-01T00:00']) {
			assert.equal(categoriaPorFecha(fecha), null, `«${fecha}»`);
		}
	});

	it('una fecha que no existe en el calendario devuelve null', () => {
		assert.equal(categoriaPorFecha('2012-02-30'), null);
		assert.equal(categoriaPorFecha('2012-13-01'), null);
		assert.equal(categoriaPorFecha('2012-00-10'), null);
		assert.equal(categoriaPorFecha('2013-02-29'), null);
	});

	it('el 29 de febrero de un año bisiesto sí existe', () => {
		assert.equal(categoriaPorFecha('2012-02-29'), 'infantil-cadet');
	});
});
