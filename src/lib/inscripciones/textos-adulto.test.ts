/**
 * Los textos de la inscripción juvenil/sénior (S4, diseno.md, HU-06): los mensajes de categoría y de jugador
 * único (T096, US7, FR-003, FR-004). `diccionarios.test.ts` ya comprueba la paridad de claves, los huecos y el
 * trato de usted; aquí, que cada frase existe y dice lo que diseno.md escribe.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Clave → lo que diseno.md escribe en valenciano (S4). */
const DE_DISENO: ReadonlyArray<[ClaveTextoInscripcion, string]> = [
	['error_fuera_de_categoria_jugador_infantil', "Pel seu any de naixement, la seua categoria és infantil/cadet: l'ha d'inscriure el seu tutor legal en un equip infantil/cadet."],
	['error_sin_categoria_jugador', 'Per a aquesta edat no hi ha categoria en el torneig.'],
	['error_jugador_duplicado', 'Aquest jugador ja està inscrit en un altre equip del torneig'],
];

describe('S4 · categoría y jugador único · textos', () => {
	for (const [clave, texto] of DE_DISENO) {
		it(`${clave} · ca: dice lo que diseno.md escribe`, () => {
			assert.equal(t('ca', clave), texto);
		});
		for (const idioma of IDIOMAS) {
			it(`${clave} · ${idioma}: existe y no está vacío`, () => {
				assert.notEqual(t(idioma, clave).trim(), '');
			});
		}
	}

	it('las frases literales de las historias se guardan en castellano tal cual (FR-004)', () => {
		assert.equal(t('es', 'error_jugador_duplicado'), 'Este jugador ya está inscrito en otro equipo del torneo');
	});

	it('los mensajes de categoría no llevan huecos: el servidor solo dice el código', () => {
		for (const idioma of IDIOMAS) {
			assert.doesNotMatch(t(idioma, 'error_sin_categoria_jugador'), /\{/);
			assert.doesNotMatch(t(idioma, 'error_fuera_de_categoria_jugador_infantil'), /\{/);
		}
	});
});
