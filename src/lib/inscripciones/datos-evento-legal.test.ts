import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { datosEventoDeYaml, formatearFechas } from './datos-evento-legal.ts';

function yamlReal(): Record<string, any> {
	return parse(readFileSync(new URL('../../content/eventos/torneig-nadal-2026.yaml', import.meta.url), 'utf8'));
}

describe('formatearFechas', () => {
	it('dos días, en valenciano y en castellano', () => {
		assert.equal(formatearFechas(['2026-12-27', '2027-01-03'], 'ca'), 'els dies 27 de desembre de 2026 i 3 de gener de 2027');
		assert.equal(formatearFechas(['2026-12-27', '2027-01-03'], 'es'), 'los días 27 de diciembre de 2026 y 3 de enero de 2027');
	});

	it('un solo día va en singular', () => {
		assert.equal(formatearFechas(['2026-12-27'], 'ca'), 'el dia 27 de desembre de 2026');
		assert.equal(formatearFechas(['2026-12-27'], 'es'), 'el día 27 de diciembre de 2026');
	});

	it('tres días: comas y la conjunción antes del último', () => {
		assert.equal(
			formatearFechas(['2026-12-27', '2027-01-03', '2027-01-10'], 'es'),
			'los días 27 de diciembre de 2026, 3 de enero de 2027 y 10 de enero de 2027',
		);
		assert.equal(
			formatearFechas(['2026-12-27', '2027-01-03', '2027-01-10'], 'ca'),
			'els dies 27 de desembre de 2026, 3 de gener de 2027 i 10 de gener de 2027',
		);
	});

	it('sin fechas o con una fecha que no existe, falla', () => {
		assert.throws(() => formatearFechas([], 'es'), /jornada/);
		assert.throws(() => formatearFechas(['2026-02-30'], 'es'), /2026-02-30/);
		assert.throws(() => formatearFechas(['27/12/2026'], 'es'), /27\/12\/2026/);
	});
});

describe('datosEventoDeYaml', () => {
	it('el torneo de Navidad da los valores de docs/legal/consentimientos.md', () => {
		assert.deepEqual(datosEventoDeYaml(yamlReal()), {
			ca: {
				evento: "Torneig Multiesportiu d'Hivern de Montca Sports",
				fechas: 'els dies 27 de desembre de 2026 i 3 de gener de 2027',
				lugar: 'el Poliesportiu Municipal de Cocentaina',
			},
			es: {
				evento: 'Torneo Multideporte de Invierno de Montca Sports',
				fechas: 'los días 27 de diciembre de 2026 y 3 de enero de 2027',
				lugar: 'el Poliesportiu Municipal de Cocentaina',
			},
		});
	});

	const casos: [string, (evento: Record<string, any>) => void, RegExp][] = [
		['sin nombre en valenciano', (e) => delete e.nombre.ca, /nombre\.ca/],
		['sin nombre en castellano', (e) => delete e.nombre.es, /nombre\.es/],
		['sin marca', (e) => delete e.marca, /marca/],
		['sin nombre del lugar', (e) => (e.lugar.nombre = ' '), /lugar\.nombre/],
		['sin jornadas', (e) => (e.jornadas = []), /jornada/],
	];
	for (const [titulo, estropear, mensaje] of casos) {
		it(`falla ${titulo}`, () => {
			const evento = structuredClone(yamlReal());
			estropear(evento);
			assert.throws(() => datosEventoDeYaml(evento), mensaje);
		});
	}

	it('falla si no es un bloque de datos', () => {
		assert.throws(() => datosEventoDeYaml(null), /YAML/);
	});
});
