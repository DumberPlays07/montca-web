/**
 * Los textos de la explicación de «crear equipo» (T062, US2, FR-015, diseno.md S1) y que las cifras salen de
 * los datos del evento y no del diccionario (constitución III).
 *
 * `ExplicacionInscripcion.astro` (Pablo) todavía lee `textos-provisionales.ts`. Hasta que cambie ese `import` a
 * `textos-inscripciones.ts`, los dos sitios dicen lo mismo: el test lo exige, para que no se desvíen.
 * `diccionarios.test.ts` ya comprueba de estos textos la paridad de claves, los huecos y el trato de usted.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { t as tProvisional, type ClaveTextoProvisional } from '../../components/inscripciones/textos-provisionales.ts';
import { rellenar, t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';
import { cierreEfectivo } from '../eventos/estado.ts';
import { diaMes } from '../eventos/fechas.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Clave de `textos-inscripciones.ts` → clave provisional de la que sale. */
const CLAVES: ReadonlyArray<[ClaveTextoInscripcion, ClaveTextoProvisional]> = [
	['expl_titulo', 'tituloExplicacion'],
	['expl_tabla_categorias', 'tablaCategorias'],
	['expl_nacidos', 'nacidos'],
	['expl_equipos_maximo', 'equiposMaximo'],
	['expl_jugadores_rango', 'jugadoresRango'],
	['expl_punto1', 'punto1'],
	['expl_punto2', 'punto2'],
	['expl_punto3', 'punto3'],
	['expl_punto4', 'punto4'],
	['expl_punto5', 'punto5'],
	['expl_punto6', 'punto6'],
];

const evento = parse(readFileSync(new URL('../../content/eventos/torneig-nadal-2026.yaml', import.meta.url), 'utf8')) as Record<string, any>;

describe('explicación de crear equipo · claves del diccionario (T062)', () => {
	for (const [clave, provisional] of CLAVES) {
		for (const idioma of IDIOMAS) {
			it(`${clave} · ${idioma}: existe y dice lo mismo que el texto provisional`, () => {
				assert.equal(t(idioma, clave), tProvisional(idioma, provisional));
			});
		}
	}

	it('los textos con una cifra del evento llevan su hueco y ninguna cifra escrita', () => {
		const huecos: Record<string, string[]> = {
			expl_nacidos: ['{nacidos}'],
			expl_equipos_maximo: ['{max}'],
			expl_jugadores_rango: ['{min}', '{max}'],
			expl_punto5: ['{precio}'],
			expl_punto6: ['{fecha}'],
		};
		for (const idioma of IDIOMAS) {
			for (const [clave, esperados] of Object.entries(huecos)) {
				const texto = t(idioma, clave as ClaveTextoInscripcion);
				for (const hueco of esperados) {
					assert.ok(texto.includes(hueco), `${idioma}.${clave} debería llevar ${hueco}`);
				}
			}
		}
	});

	it('ningún texto de la explicación escribe una cifra del evento (equipos, jugadores, importe o fecha)', () => {
		for (const idioma of IDIOMAS) {
			for (const [clave] of CLAVES) {
				// El «6» del código de equipo es una regla fija (FR-020), no un dato del evento.
				const sinHuecos = t(idioma, clave).replace(/\{\w+\}/g, '').replace(/6 (xifres|cifras)/, '');
				assert.ok(!/\d/.test(sinHuecos), `${idioma}.${clave}: «${sinHuecos}»`);
				assert.ok(!sinHuecos.includes('€'), `${idioma}.${clave} escribe un importe`);
			}
		}
	});
});

describe('explicación de crear equipo · las cifras salen de los datos del evento (FR-015)', () => {
	const categorias = evento.categorias as Array<{ id: string; maxEquipos: number; minJugadores: number; maxJugadores: number }>;
	const porId = (id: string) => categorias.find((categoria) => categoria.id === id)!;

	it('con el YAML real salen 6 y 8 equipos, 5–10 y 5–12 jugadores', () => {
		for (const idioma of IDIOMAS) {
			const equipos = (id: string) => rellenar(t(idioma, 'expl_equipos_maximo'), { max: porId(id).maxEquipos });
			const jugadores = (id: string) =>
				rellenar(t(idioma, 'expl_jugadores_rango'), { min: porId(id).minJugadores, max: porId(id).maxJugadores });
			assert.equal(equipos('infantil-cadet'), idioma === 'ca' ? '6 equips' : '6 equipos');
			assert.equal(equipos('juvenil-senior'), idioma === 'ca' ? '8 equips' : '8 equipos');
			assert.equal(jugadores('infantil-cadet'), idioma === 'ca' ? 'De 5 a 10 jugadors' : 'De 5 a 10 jugadores');
			assert.equal(jugadores('juvenil-senior'), idioma === 'ca' ? 'De 5 a 12 jugadors' : 'De 5 a 12 jugadores');
		}
	});

	it('con el YAML real salen 10 € y el cierre efectivo, el 23/12 (reabiertas, FR-080)', () => {
		for (const idioma of IDIOMAS) {
			const precio = rellenar(t(idioma, 'expl_punto5'), { precio: evento.precio.texto[idioma] });
			assert.ok(precio.startsWith(idioma === 'ca' ? '10 € per jugador. ' : '10 € por jugador. '), precio);
			const cierre = rellenar(t(idioma, 'expl_punto6'), { fecha: diaMes(cierreEfectivo(evento.inscripcion)) });
			assert.equal(cierre, idioma === 'ca' ? 'Les inscripcions tanquen el 23/12.' : 'Las inscripciones cierran el 23/12.');
		}
	});

	it('si el evento cambia una cifra, la explicación la sigue sin tocar el diccionario', () => {
		const rango = rellenar(t('es', 'expl_jugadores_rango'), { min: 6, max: 14 });
		assert.equal(rango, 'De 6 a 14 jugadores');
		assert.equal(rellenar(t('ca', 'expl_punto6'), { fecha: '31/12' }), 'Les inscripcions tanquen el 31/12.');
	});
});
