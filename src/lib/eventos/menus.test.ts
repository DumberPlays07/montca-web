/**
 * Menús durante el torneo: los precios y los ejemplos del YAML del evento cuadran entre sí.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { type Menus, ejemplosQueNoCuadran, precioEnEuros } from './menus.ts';

const yaml = parse(
	readFileSync(new URL('../../content/eventos/torneig-nadal-2026.yaml', import.meta.url), 'utf8'),
) as { menus: Menus };

const PRECIOS = { esmorzarCentimos: 600, dinarCentimos: 1000 };
const texto = { ca: 'x', es: 'x' };

describe('menús del Torneo de Navidad (YAML)', () => {
	it('lleva los precios de Montca: almuerzo 6 € y comida 10 €', () => {
		assert.equal(yaml.menus.esmorzarCentimos, PRECIOS.esmorzarCentimos);
		assert.equal(yaml.menus.dinarCentimos, PRECIOS.dinarCentimos);
	});

	it('lleva los tres ejemplos: 16 €, 20 € y 32 €', () => {
		assert.deepEqual(
			yaml.menus.ejemplos.map((e) => [e.dias, e.servicios, e.totalCentimos]),
			[
				[1, ['esmorzar', 'dinar'], 1600],
				[2, ['dinar'], 2000],
				[2, ['esmorzar', 'dinar'], 3200],
			],
		);
	});

	it('cada total cuadra con los precios', () => {
		assert.deepEqual(ejemplosQueNoCuadran(yaml.menus), []);
	});

	it('lo que incluye la comida y cada ejemplo van en valenciano y en castellano', () => {
		for (const t of [yaml.menus.incluyeDinar, ...yaml.menus.ejemplos.map((e) => e.texto)]) {
			assert.ok(t.ca.trim() && t.es.trim());
		}
	});
});

describe('ejemplosQueNoCuadran', () => {
	it('señala el total que no sale de los precios y lo que debería ser', () => {
		const menus: Menus = {
			...PRECIOS,
			incluyeDinar: texto,
			ejemplos: [
				{ texto, dias: 1, servicios: ['esmorzar', 'dinar'], totalCentimos: 1600 },
				{ texto, dias: 2, servicios: ['dinar'], totalCentimos: 1900 },
			],
		};
		assert.deepEqual(ejemplosQueNoCuadran(menus), [{ indice: 1, esperadoCentimos: 2000 }]);
	});
});

describe('precioEnEuros', () => {
	it('sin decimales cuando son euros justos y con coma cuando no', () => {
		assert.equal(precioEnEuros(600), '6 €');
		assert.equal(precioEnEuros(1000), '10 €');
		assert.equal(precioEnEuros(650), '6,50 €');
	});
});
