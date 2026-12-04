/**
 * Casillas obligatorias con asterisco (diseno.md §2 «Casillas legales»): qué casillas lo llevan según el JSON
 * legal, la leyenda de cada formulario y el texto para lectores de pantalla. La nota literal de
 * `consentimientos.md` ya no se pinta; sigue en el JSON y nunca ha formado parte del texto que se guarda.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import textosLegalesGenerados from '../../content/legal/textos-legales.generated.json' with { type: 'json' };
import { textosFormularioAdulto, textosLegalesAdulto } from '../../components/inscripciones/textos-adulto.ts';
import { textosFormularioCrearEquipo, textosLegalesCrearEquipo } from '../../components/inscripciones/textos-crear-equipo.ts';
import { t } from '../../components/inscripciones/textos-inscripciones.ts';
import { textosFormularioTutor, textosLegalesTutor } from '../../components/inscripciones/textos-tutor.ts';
import { leerTextosLegales } from './textos-legales.ts';

const IDIOMAS = ['ca', 'es'] as const;
const TORNEO = 'torneig-nadal-2026';
const generados = leerTextosLegales(textosLegalesGenerados);

const ADULTO = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
// A4 solo se ve con algún dato de salud, y entonces es obligatoria (FR-040).
const TUTOR = { A1: true, A2: true, A3: true, A4: true, A5: true, A6: false, A7: false };

const componente = (nombre: string) =>
	readFileSync(new URL(`../../components/inscripciones/${nombre}.astro`, import.meta.url), 'utf8');

describe('casillas obligatorias · qué casillas llevan asterisco', () => {
	for (const idioma of IDIOMAS) {
		it(`${idioma}: las de adulto y la de «he leído la política»`, () => {
			for (const { casillas } of [
				textosLegalesAdulto(generados, TORNEO, idioma),
				textosLegalesCrearEquipo(generados, TORNEO, idioma),
			]) {
				assert.deepEqual(Object.fromEntries(Object.entries(casillas).map(([clave, c]) => [clave, c.obligatoria])), ADULTO);
			}
			assert.equal(textosLegalesCrearEquipo(generados, TORNEO, idioma).privacidadLeida.obligatoria, true);
		});

		it(`${idioma}: las del tutor`, () => {
			const { casillas } = textosLegalesTutor(generados, TORNEO, idioma);
			assert.deepEqual(Object.fromEntries(casillas.map((c) => [c.codigo, c.obligatoria])), TUTOR);
		});

		it(`${idioma}: ninguna lleva la nota de debajo`, () => {
			for (const casilla of [
				...Object.values(textosLegalesAdulto(generados, TORNEO, idioma).casillas),
				...textosLegalesTutor(generados, TORNEO, idioma).casillas,
				textosLegalesCrearEquipo(generados, TORNEO, idioma).privacidadLeida,
			]) {
				assert.equal('nota' in casilla, false);
			}
		});
	}
});

describe('casillas obligatorias · leyenda y lectores de pantalla', () => {
	const ESPERADO = {
		ca: { leyenda: 'Les caselles amb * són obligatòries.', oculto: '(obligatòria)' },
		es: { leyenda: 'Las casillas con * son obligatorias.', oculto: '(obligatoria)' },
	};

	for (const idioma of IDIOMAS) {
		it(`${idioma}: los tres formularios reciben las dos frases`, () => {
			assert.equal(t(idioma, 'casillas_leyenda'), ESPERADO[idioma].leyenda);
			assert.equal(t(idioma, 'casilla_obligatoria_lectores'), ESPERADO[idioma].oculto);
			for (const textos of [
				textosFormularioCrearEquipo(idioma, '20/12'),
				textosFormularioAdulto(idioma, { importe: '10 €', hasta: 2010 }),
				textosFormularioTutor(idioma, { desde: 2011, hasta: 2014 }),
			]) {
				assert.equal(textos.casillasLeyenda, ESPERADO[idioma].leyenda);
				assert.equal(textos.casillaObligatoria, ESPERADO[idioma].oculto);
			}
		});
	}

	it('CasillaLegal: asterisco oculto al lector, texto solo para él, aria-required y color roig-motxilla', () => {
		const casilla = componente('CasillaLegal');
		assert.match(casilla, /class="casilla-asterisco" aria-hidden="true">\*</);
		assert.match(casilla, /class="solo-lector">\{textoObligatoria\}</);
		assert.match(casilla, /aria-required=\{obligatoria \? 'true' : undefined\}/);
		assert.match(casilla, /\.casilla-asterisco \{[^}]*color: var\(--color-roig-motxilla\)/);
		assert.doesNotMatch(casilla, /casilla-nota|\bnota\b/);
	});

	for (const formulario of ['FormularioCrearEquipo', 'FormularioAdulto', 'FormularioTutor']) {
		it(`${formulario}: pinta la leyenda`, () => {
			assert.match(componente(formulario), /\{textos\.casillasLeyenda\}/);
		});
	}
});
