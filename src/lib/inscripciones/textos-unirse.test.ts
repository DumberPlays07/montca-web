/**
 * Los textos de la página de unirse (T082, US5, diseno.md S3 «Página de unirse», FR-025 y FR-026) y los de la
 * entrada por código (T090, US6, diseno.md S3, FR-027 y FR-028). `diccionarios.test.ts` ya comprueba de `textos-inscripciones.ts` la
 * paridad de claves, los huecos y el trato de usted; aquí, que cada pantalla tiene su texto, que dice lo que
 * diseno.md escribe y que lo que nadie ha redactado está aparte y marcado.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rellenar, t, textosInscripciones, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Clave → lo que diseno.md escribe en valenciano (S3, «Página de unirse»). */
const DE_DISENO: ReadonlyArray<[ClaveTextoInscripcion, string]> = [
	['unirse_etiqueta_cabecera', "Inscripció a l'equip"],
	['unirse_enlace_titulo', 'Aquest enllaç no funciona'],
	['unirse_enlace_frase', "Pot ser que estiga incomplet o que l'equip ja no existisca. Si té el codi de l'equip, escriga'l ací."],
	['unirse_cerradas_titulo', 'Les inscripcions estan tancades'],
	['unirse_completo_titulo', '{equipo} ja està complet'],
	['unirse_completo_frase', 'Té el màxim de {max} jugadors.'],
	['unirse_volver_inscripcion', 'Tornar a la inscripció'],
	['codigo_error_formato', 'El codi té 6 números'],
	['error_codigo_no_valido', 'Codi no vàlid'],
	['error_limite_intentos', "Massa intents seguits. Torne-ho a provar d'ací a {espera}."],
];

describe('página de unirse · textos (T082)', () => {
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

	it('el título de «completo» lleva el hueco {equipo} y la frase el hueco {max}, en los dos idiomas', () => {
		for (const idioma of IDIOMAS) {
			assert.match(t(idioma, 'unirse_completo_titulo'), /\{equipo\}/);
			assert.match(t(idioma, 'unirse_completo_frase'), /\{max\}/);
			assert.equal(rellenar(t(idioma, 'unirse_completo_titulo'), { equipo: 'Los Rayos' }).includes('Los Rayos'), true);
		}
	});
});

describe('página de unirse · frases que dio Montca (T082)', () => {
	const FRASES: ReadonlyArray<[ClaveTextoInscripcion, Record<(typeof IDIOMAS)[number], string>]> = [
		['unirse_cerradas_frase', { ca: 'Ja no es poden afegir jugadors als equips.', es: 'Ya no se pueden añadir jugadores a los equipos.' }],
		[
			'unirse_servicio_caido_frase',
			{
				ca: "Ara no es pot obrir el formulari de l'equip. Torne-ho a provar d'ací a uns minuts.",
				es: 'Ahora no se puede abrir el formulario del equipo. Vuelva a probarlo dentro de unos minutos.',
			},
		],
	];
	for (const [clave, textos] of FRASES) {
		for (const idioma of IDIOMAS) {
			it(`${clave} · ${idioma}: dice lo que dio Montca`, () => {
				assert.equal(t(idioma, clave), textos[idioma]);
			});
		}
	}

	it('no queda ninguna marca pendiente en el diccionario', () => {
		for (const idioma of IDIOMAS) {
			for (const texto of Object.values(textosInscripciones[idioma])) {
				assert.equal(texto.includes('[' + 'PENDIENTE]'), false);
			}
		}
	});
});

describe('entrada por código · textos de S3 (T090)', () => {
	it('«Código no válido» es la frase literal de la historia en castellano, sin punto final', () => {
		assert.equal(t('es', 'error_codigo_no_valido'), 'Código no válido');
	});

	it('el campo dice que son 6 números en los dos idiomas', () => {
		for (const idioma of IDIOMAS) {
			assert.match(t(idioma, 'codigo_error_formato'), /6/);
		}
	});

	it('el aviso del límite lleva el hueco {espera} y no dice si algún código existe', () => {
		for (const idioma of IDIOMAS) {
			assert.match(t(idioma, 'error_limite_intentos'), /\{espera\}/);
			assert.doesNotMatch(t(idioma, 'error_limite_intentos'), /existe|existeix|válido|vàlid/i);
		}
	});
});
