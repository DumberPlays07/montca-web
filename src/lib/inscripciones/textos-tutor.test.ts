/**
 * Los textos del formulario del tutor (S5, diseno.md): tramos 1 a 3 (T112, US9) y 4 y 5 (T119, US10). El valenciano
 * es el literal de diseno.md S5 y el castellano su equivalente. `diccionarios.test.ts` comprueba la paridad, los
 * huecos y el trato de usted. Las etiquetas de nombre, fecha, correo y teléfono y los errores se comparten con S1 y S4.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import textosLegalesGenerados from '../../content/legal/textos-legales.generated.json' with { type: 'json' };
import { textosFormularioTutor, textosLegalesTutor } from '../../components/inscripciones/textos-tutor.ts';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';
import { leerTextosLegales } from './textos-legales.ts';

type Fila = [ClaveTextoInscripcion, string, string];

const TRAMOS_1_A_3: Fila[] = [
	['tutor_categoria_linea', 'Infantil/cadet · nascuts del {desde} al {hasta}', 'Infantil/cadete · nacidos de {desde} a {hasta}'],
	['tutor_aviso_titulo', 'Per al pare, la mare o el tutor legal', 'Para el padre, la madre o el tutor legal'],
	['tutor_aviso_texto', "L'ha d'emplenar el pare, la mare o el tutor legal del menor, no el menor. Quan l'envie, rebrà un codi al correu: el menor no queda inscrit fins que el verifique.", 'Debe rellenarlo el padre, la madre o el tutor legal del menor, no el menor. Cuando lo envíe, recibirá un código en el correo: el menor no queda inscrito hasta que lo verifique.'],
	['tutor_indice_titulo', 'En aquest formulari', 'En este formulario'],
	['tutor_tramo_tutor', 'Dades del tutor', 'Datos del tutor'],
	['tutor_tramo_menor', 'Dades del menor', 'Datos del menor'],
	['tutor_tramo_emergencia', "Contactes d'emergència", 'Contactos de emergencia'],
	['tutor_tramo_salud', 'Salut (opcional)', 'Salud (opcional)'],
	['tutor_tramo_autorizaciones', 'Autoritzacions', 'Autorizaciones'],
	['tutor_dni', 'DNI o NIE', 'DNI o NIE'],
	['tutor_dni_ayuda', '8 números i una lletra, o el NIE (X, Y o Z)', '8 números y una letra, o el NIE (X, Y o Z)'],
	['tutor_correo_ayuda', 'Ací rebrà el codi de verificació', 'Aquí recibirá el código de verificación'],
	['tutor_telefono_ayuda', "També és el contacte d'emergència principal", 'También es el contacto de emergencia principal'],
	['tutor_relacion', 'Relació amb el menor', 'Relación con el menor'],
	['tutor_relacion_padre', 'Pare', 'Padre'],
	['tutor_relacion_madre', 'Mare', 'Madre'],
	['tutor_relacion_tutor_legal', 'Tutor legal', 'Tutor legal'],
	['tutor_menor_fecha_ayuda', 'Nascuts del {desde} al {hasta}', 'Nacidos de {desde} a {hasta}'],
	['tutor_emergencia_texto', 'El telèfon del tutor és el contacte principal.', 'El teléfono del tutor es el contacto principal.'],
	['tutor_contacto2_anadir', 'Afegir un segon contacte', 'Añadir un segundo contacto'],
	['tutor_contacto2_quitar', 'Llevar el segon contacte', 'Quitar el segundo contacto'],
];

/** Lo que los tramos 1 a 3 reutilizan: no se duplica. */
const COMPARTIDAS: ClaveTextoInscripcion[] = [
	'unirse_etiqueta_cabecera',
	'crear_nombre_capitan',
	'crear_etiqueta_fecha',
	'crear_correo_capitan',
	'crear_telefono_capitan',
	'error_dni_no_valido',
	'error_tutor_menor_de_edad',
	'error_fuera_de_categoria_equipo_infantil',
	'error_jugador_duplicado',
	'error_limite_formularios',
	'error_no_disponible',
];

function comprobar(filas: Fila[]): void {
	for (const [clave, ca, es] of filas) {
		it(clave, () => {
			assert.equal(t('ca', clave), ca);
			assert.equal(t('es', clave), es);
		});
	}
}

describe('S5 · tramos 1 a 3 (T112)', () => {
	comprobar(TRAMOS_1_A_3);

	it('lo compartido con otras pantallas sigue en el diccionario', () => {
		for (const clave of COMPARTIDAS) {
			assert.notEqual(t('ca', clave).trim(), '', clave);
			assert.notEqual(t('es', clave).trim(), '', clave);
		}
	});
});

const TRAMOS_4_Y_5: Fila[] = [
	['tutor_salud_texto', "Només si cal per a la seguretat del menor. Si no n'emplena cap, no guardem cap dada de salut.", 'Solo si hace falta para la seguridad del menor. Si no rellena ninguno, no guardamos ningún dato de salud.'],
	['tutor_salud_anadir', 'Afegir informació de salut', 'Añadir información de salud'],
	['tutor_salud_alergias', 'Al·lèrgies', 'Alergias'],
	['tutor_salud_lesiones', 'Lesions actuals', 'Lesiones actuales'],
	['tutor_salud_enfermedad', 'Malaltia o circumstància rellevant per a la pràctica esportiva', 'Enfermedad o circunstancia relevante para la práctica deportiva'],
	['tutor_salud_medicacion', "Medicació d'emergència", 'Medicación de emergencia'],
	['tutor_salud_observaciones', 'Altres observacions', 'Otras observaciones'],
	['tutor_salud_resumen', 'Informació de salut ({n} camps emplenats)', 'Información de salud ({n} campos rellenados)'],
	['tutor_salud_resumen_uno', 'Informació de salut (1 camp emplenat)', 'Información de salud (1 campo rellenado)'],
	['tutor_salud_borrar', 'Esborrar la informació de salut', 'Borrar la información de salud'],
	['tutor_salud_aviso_a4', 'Com ha emplenat dades de salut, en les autoritzacions apareix la casella A4, que és obligatòria.', 'Como ha rellenado datos de salud, en las autorizaciones aparece la casilla A4, que es obligatoria.'],
	['tutor_autorizaciones_texto', 'Llija-les i marque cada una per separat.', 'Léalas y marque cada una por separado.'],
	['casilla_titulo_representacion', 'Declaració de representació legal', 'Declaración de representación legal'],
	['casilla_titulo_participacion', 'Autorització de participació', 'Autorización de participación'],
	['casilla_titulo_salud', 'Consentiment específic de dades de salut', 'Consentimiento específico de datos de salud'],
	['casilla_titulo_emergencias', 'Emergències mèdiques', 'Emergencias médicas'],
	['tutor_boton', 'Enviar i rebre el codi', 'Enviar y recibir el código'],
];

describe('S5 · tramos 4 y 5 (T119)', () => {
	comprobar(TRAMOS_4_Y_5);

	it('el error de A4 explica las dos salidas: marcar la casilla o borrar los datos', () => {
		assert.match(t('ca', 'error_salud_sin_consentimiento'), /marque la casella A4 o esborre/);
		assert.match(t('es', 'error_salud_sin_consentimiento'), /marque la casilla A4 o borre/);
	});

	it('A3, A6 y A7 usan los títulos de las casillas de adultos', () => {
		for (const clave of ['casilla_titulo_proteccion_datos', 'casilla_titulo_imagen', 'casilla_titulo_info_actividades'] as const) {
			assert.notEqual(t('ca', clave).trim(), '', clave);
		}
	});
});

describe('S5 · textos que recibe FormularioTutor (T113)', () => {
	for (const idioma of ['ca', 'es'] as const) {
		it(`${idioma}: los años salen del evento y lo demás del diccionario`, () => {
			const textos = textosFormularioTutor(idioma, { desde: 2011, hasta: 2014 });
			assert.match(textos.categoriaLinea, /2011.*2014/);
			assert.match(textos.menorFechaAyuda, /2011.*2014/);
			assert.doesNotMatch(textos.categoriaLinea + textos.menorFechaAyuda, /[{}]/);
			assert.equal(textos.enviar, t(idioma, 'tutor_boton'));
			assert.equal(textos.avisoTitulo, t(idioma, 'tutor_aviso_titulo'));
			// El contador lo rellena el script.
			assert.match(textos.saludResumen, /\{n\}/);
		});

		it(`${idioma}: las siete casillas en el orden del Anexo A y la capa infantil/cadete, desde el JSON legal`, () => {
			const generados = leerTextosLegales(textosLegalesGenerados);
			const legales = textosLegalesTutor(generados, 'torneig-nadal-2026', idioma);
			assert.deepEqual(legales.casillas.map((casilla) => casilla.codigo), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
			assert.deepEqual(legales.casillas.map((casilla) => casilla.titulo), [
				'casilla_titulo_representacion', 'casilla_titulo_participacion', 'casilla_titulo_proteccion_datos',
				'casilla_titulo_salud', 'casilla_titulo_emergencias', 'casilla_titulo_imagen', 'casilla_titulo_info_actividades',
			].map((clave) => t(idioma, clave as ClaveTextoInscripcion)));
			for (const casilla of legales.casillas) {
				assert.notEqual(casilla.texto.trim(), '');
				assert.equal(typeof casilla.obligatoria, 'boolean');
				assert.doesNotMatch(casilla.texto, /\{(evento|fechas|lugar)\}/);
			}
			// A3 enlaza a la política (FR-042).
			assert.match(legales.casillas[2]!.texto, /\]\(\/(es\/)?privacitat\)/);
			const plantilla = generados.capas['capa-inscripcion-infantil-cadet']![idioma].plantilla;
			assert.equal(legales.capa.texto.split(/\n{2,}/).length, plantilla.split(/\n{2,}/).length);
		});
	}
});
