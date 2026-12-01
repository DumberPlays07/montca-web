/**
 * Las palabras de los estados de equipo y de jugador (T076, US4, FR-096): `EtiquetaEstado` recibe el texto ya
 * traducido y los estados se dicen siempre con su palabra, no solo con el color (diseno.md §2 y §6).
 * `diccionarios.test.ts` ya comprueba la paridad de claves y el trato; aquí, que cada estado del modelo tiene su
 * palabra y que dice lo que diseno.md escribe.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Estado del modelo (`EtiquetaEstado`) → clave de su palabra → lo que dice en cada idioma. */
const ESTADOS: ReadonlyArray<[string, ClaveTextoInscripcion, Record<(typeof IDIOMAS)[number], string>]> = [
	['equipo_creado', 'estado_equipo_creado', { ca: 'creat', es: 'creado' }],
	['equipo_inscrito', 'estado_equipo_inscrito', { ca: 'inscrit', es: 'inscrito' }],
	['equipo_completo', 'estado_equipo_completo', { ca: 'complet', es: 'completo' }],
	['pagado', 'estado_jugador_pagado', { ca: 'pagat', es: 'pagado' }],
	['inscrito_pendiente_pago', 'estado_jugador_pendiente_pago', { ca: 'pendent de pagament', es: 'pendiente de pago' }],
	['pendiente_verificacion', 'estado_jugador_pendiente_verificacion', { ca: 'pendent de verificació', es: 'pendiente de verificación' }],
];

describe('estados de equipo y de jugador · palabras (T076, FR-096)', () => {
	for (const [estado, clave, palabras] of ESTADOS) {
		for (const idioma of IDIOMAS) {
			it(`${estado} · ${idioma}: «${palabras[idioma]}»`, () => {
				assert.equal(t(idioma, clave), palabras[idioma]);
			});
		}
	}

	it('cada estado tiene una palabra distinta: nunca se distinguen solo por el color', () => {
		for (const idioma of IDIOMAS) {
			const palabras = ESTADOS.map(([, clave]) => t(idioma, clave));
			assert.equal(new Set(palabras).size, palabras.length);
		}
	});
});
