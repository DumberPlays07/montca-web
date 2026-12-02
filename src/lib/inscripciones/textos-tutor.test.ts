/**
 * Los textos del formulario del tutor (S5, diseno.md): tramos 1 a 3 (T112, US9) y 4 y 5 (T119, US10). El valenciano
 * es el literal de diseno.md S5 y el castellano su equivalente. `diccionarios.test.ts` comprueba la paridad, los
 * huecos y el trato de usted. Las etiquetas de nombre, fecha, correo y teléfono y los errores se comparten con S1 y S4.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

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
