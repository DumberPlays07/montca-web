/**
 * Los textos de la inscripción juvenil/sénior (S4, diseno.md, HU-06): los mensajes de categoría y de jugador
 * único (T096, US7, FR-003, FR-004) y el resto de S4 (T102, US8, FR-059). `diccionarios.test.ts` ya comprueba la
 * paridad de claves, los huecos y el trato de usted; aquí, que cada frase de S4 existe y dice lo que diseno.md escribe.
 *
 * S4 comparte con S1 los títulos de tramo, las etiquetas de los campos y los títulos de las casillas
 * (`crear_*` y `casilla_titulo_*`): no se duplican aquí, y este test comprueba que siguen existiendo.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import textosLegalesGenerados from '../../content/legal/textos-legales.generated.json' with { type: 'json' };
import { textosFormularioAdulto, textosLegalesAdulto } from '../../components/inscripciones/textos-adulto.ts';
import { rellenar, t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';
import { leerTextosLegales } from './textos-legales.ts';

const IDIOMAS = ['ca', 'es'] as const;

/** Clave → lo que diseno.md escribe en valenciano (S4). */
const DE_DISENO: ReadonlyArray<[ClaveTextoInscripcion, string]> = [
	['error_fuera_de_categoria_jugador_infantil', "Pel seu any de naixement, la seua categoria és infantil/cadet: l'ha d'inscriure el seu tutor legal en un equip infantil/cadet."],
	['error_sin_categoria_jugador', 'Per a aquesta edat no hi ha categoria en el torneig.'],
	['error_jugador_duplicado', 'Aquest jugador ja està inscrit en un altre equip del torneig'],
	['adulto_categoria_linea', 'Juvenil/sènior · nascuts el {hasta} o abans'],
	['adulto_boton', 'Enviar la inscripció'],
	['adulto_completo_titulo', "L'equip s'ha completat mentre emplenava el formulari"],
	['adulto_completo_frase', '{equipo} ha arribat al màxim de {max} jugadors.'],
	['adulto_exito_titulo', 'Inscripció feta'],
	['adulto_exito_frase', 'Ja forma part de {equipo}.'],
	['adulto_exito_etiqueta', 'inscrit, pendent de pagament'],
	['adulto_exito_pago', 'Li hem enviat un correu amb les instruccions per a pagar els {importe}. La plaça és vàlida quan Montca confirma el pagament.'],
	['adulto_exito_sin_correo', 'Ara mateix no hem pogut enviar el correu amb les instruccions de pagament; ho tornarem a intentar. La plaça és vàlida quan Montca confirma el pagament.'],
];

/** Lo que S4 reutiliza de S1: tiene que seguir en el diccionario. */
const COMPARTIDAS_CON_S1: readonly ClaveTextoInscripcion[] = [
	'unirse_etiqueta_cabecera',
	'crear_titulo_datos_capitan',
	'crear_nombre_capitan',
	'crear_etiqueta_fecha',
	'crear_correo_capitan',
	'crear_telefono_capitan',
	'crear_titulo_emergencia',
	'crear_titulo_condiciones',
	'casilla_titulo_normas',
	'casilla_titulo_aptitud',
	'casilla_titulo_proteccion_datos',
	'casilla_titulo_imagen',
	'casilla_titulo_info_actividades',
	'comun_enviando',
	'error_casilla_obligatoria',
	'error_no_disponible',
];

describe('S4 · inscripción juvenil/sénior · textos', () => {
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

	it('lo que S4 comparte con S1 sigue en el diccionario, en los dos idiomas', () => {
		for (const clave of COMPARTIDAS_CON_S1) {
			for (const idioma of IDIOMAS) {
				assert.notEqual(t(idioma, clave).trim(), '', `${idioma}.${clave}`);
			}
		}
	});

	it('los huecos de S4 están en los dos idiomas y se rellenan: ni el equipo ni el importe se escriben aquí', () => {
		for (const idioma of IDIOMAS) {
			const completo = rellenar(t(idioma, 'adulto_completo_frase'), { equipo: 'Los Rayos', max: 12 });
			assert.match(completo, /Los Rayos/);
			assert.match(completo, /12/);
			assert.doesNotMatch(completo, /\{/);
			assert.match(rellenar(t(idioma, 'adulto_exito_frase'), { equipo: 'Los Rayos' }), /Los Rayos/);
			assert.match(rellenar(t(idioma, 'adulto_exito_pago'), { importe: '10 €' }), /10 €/);
			assert.match(rellenar(t(idioma, 'adulto_categoria_linea'), { hasta: 2010 }), /2010/);
		}
	});

	it('sin correo enviado, la frase en castellano es la aprobada y tampoco da fecha límite', () => {
		assert.equal(t('es', 'adulto_exito_sin_correo'), 'Ahora mismo no hemos podido enviar el correo con las instrucciones de pago; lo volveremos a intentar. La plaza es válida cuando Montca confirma el pago.');
	});

	it('el título del éxito no lleva marca: ya la pone el icono de la pantalla', () => {
		for (const idioma of IDIOMAS) {
			assert.doesNotMatch(t(idioma, 'adulto_exito_titulo'), /[✓✔]/);
			assert.doesNotMatch(t(idioma, 'verif_exito_titulo'), /[✓✔]/);
		}
	});

	it('el éxito no da fecha límite de pago (FR-059): ni números ni fechas fuera de los huecos', () => {
		for (const idioma of IDIOMAS) {
			const sinHuecos = t(idioma, 'adulto_exito_pago').replace(/\{[a-zA-Z]+\}/g, '');
			assert.doesNotMatch(sinHuecos, /\d/, `${idioma}: no puede llevar cifras ni fechas escritas`);
			assert.doesNotMatch(sinHuecos, /(fins|hasta|abans de|antes del?)\b/i, `${idioma}: no puede decir «hasta» una fecha`);
		}
	});

	it('los mensajes de categoría no llevan huecos: el servidor solo dice el código', () => {
		for (const idioma of IDIOMAS) {
			assert.doesNotMatch(t(idioma, 'error_sin_categoria_jugador'), /\{/);
			assert.doesNotMatch(t(idioma, 'error_fuera_de_categoria_jugador_infantil'), /\{/);
		}
	});
});

describe('S4 · textos que recibe FormularioAdulto (T103)', () => {
	const datos = { importe: '10 €', hasta: 2010 };

	for (const idioma of IDIOMAS) {
		it(`${idioma}: rellena en el build el año y el importe, y deja al script el equipo y el máximo (FR-088)`, () => {
			const textos = textosFormularioAdulto(idioma, datos);
			assert.equal(textos.categoriaLinea, rellenar(t(idioma, 'adulto_categoria_linea'), { hasta: 2010 }));
			assert.equal(textos.exitoPago, rellenar(t(idioma, 'adulto_exito_pago'), { importe: '10 €' }));
			assert.equal(textos.completoFrase, t(idioma, 'adulto_completo_frase'));
			assert.match(textos.completoFrase, /\{equipo\}.*\{max\}/);
			assert.match(textos.exitoFrase, /\{equipo\}/);
			assert.equal(textos.enviar, t(idioma, 'adulto_boton'));
			assert.equal(textos.enviando, t(idioma, 'comun_enviando'));
			assert.equal(textos.exitoEtiqueta, t(idioma, 'adulto_exito_etiqueta'));
			assert.equal(textos.exitoSinCorreo, t(idioma, 'adulto_exito_sin_correo'));
		});

		it(`${idioma}: las cinco casillas de adulto y la capa de inscripción juvenil/sénior, desde el JSON legal`, () => {
			const generados = leerTextosLegales(textosLegalesGenerados);
			const legales = textosLegalesAdulto(generados, 'torneig-nadal-2026', idioma);
			assert.deepEqual(Object.keys(legales.casillas), ['normas', 'aptitud', 'proteccionDatos', 'imagen', 'infoActividades']);
			for (const casilla of Object.values(legales.casillas)) {
				assert.notEqual(casilla.texto.trim(), '');
				assert.doesNotMatch(casilla.texto, /\{(evento|fechas|lugar)\}/);
			}
			const plantilla = generados.capas['capa-inscripcion-juvenil-senior']![idioma].plantilla;
			const parrafos = new RegExp('\\n{2,}');
			assert.equal(legales.capa.texto.split(parrafos).length, plantilla.split(parrafos).length);
			assert.notEqual(legales.capa.texto.trim(), '');
		});
	}
});
