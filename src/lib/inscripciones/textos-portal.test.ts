/**
 * Los textos del portal de inscripción para las plazas (T177, US18, diseno.md P y pieza 9, FR-078).
 * `diccionarios.test.ts` ya comprueba la paridad de claves, los huecos y el trato de `textos-inscripciones.ts`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rellenar, t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';
import { t as tEvento, type ClaveTextoEvento } from '../../components/textos-eventos.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Estados del portal → la clave de la página del torneo que dice lo mismo. No pueden llegar a decir cosas distintas. */
const COMO_EN_LA_PAGINA_DEL_TORNEO: ReadonlyArray<[ClaveTextoInscripcion, ClaveTextoEvento, string]> = [
	['portal_completas', 'estadoCompletes', 'Places completes'],
	['portal_cerradas', 'estadoTancades', 'Inscripcions tancades'],
	['portal_error_plazas', 'errorCargaPlazas', "No s'han pogut carregar les places"],
];

describe('portal · botón por categoría (pieza 9)', () => {
	it('el nombre accesible empieza por el texto visible y lleva la categoría', () => {
		assert.equal(rellenar(t('ca', 'portal_crear_boton_categoria'), { categoria: 'infantil/cadet' }), 'Crear un equip infantil/cadet');
		assert.equal(rellenar(t('es', 'portal_crear_boton_categoria'), { categoria: 'infantil/cadete' }), 'Crear un equipo infantil/cadete');
		for (const idioma of IDIOMAS) {
			assert.equal(t(idioma, 'portal_crear_boton_categoria'), `${t(idioma, 'portal_crear_boton')} {categoria}`);
		}
	});
});

describe('portal · estados de las plazas (diseno.md P)', () => {
	for (const [clave, claveEvento, enValenciano] of COMO_EN_LA_PAGINA_DEL_TORNEO) {
		it(`${clave}: la frase de diseno.md, la misma que en la página del torneo`, () => {
			assert.equal(t('ca', clave), enValenciano);
			for (const idioma of IDIOMAS) {
				assert.equal(t(idioma, clave), tEvento(idioma, claveEvento), idioma);
			}
		});
	}
});

describe('portal · entrada de «Crear un equipo» (diseno.md P)', () => {
	it('dice quién es el capitán, sin «n\'» en valenciano', () => {
		assert.equal(t('ca', 'portal_crear_intro'), "Qui crea l'equip és el capità.");
		assert.equal(t('es', 'portal_crear_intro'), 'Quien crea el equipo es el capitán.');
	});
});
