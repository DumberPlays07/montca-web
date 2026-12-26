/**
 * Red de seguridad de los diccionarios de la feature de inscripciones (FR-093, FR-094, SC-011):
 * mismas claves en valenciano y castellano, ningún texto vacío ni a medias, mismos huecos en los dos
 * idiomas, un texto por cada código de error de la API y ninguna forma de tuteo en formularios
 * ni correos. No sustituye a la revisión humana: solo atrapa los descuidos más frecuentes.
 *
 * Cada historia que añade claves a un diccionario vuelve a pasar por aquí. Un diccionario nuevo de
 * formularios o de correos se añade a `DICCIONARIOS_CON_USTED`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { textosInscripciones } from '../../components/inscripciones/textos-inscripciones.ts';
import { textosCorreos } from './correo/textos-correos.ts';
import { textosSolicitudes } from '../../components/solicitudes/textos-solicitudes.ts';

type Idioma = 'ca' | 'es';
type Diccionario = Record<Idioma, Record<string, string>>;

const RAIZ = join(import.meta.dirname, '..', '..', '..');
const IDIOMAS: Idioma[] = ['ca', 'es'];

/** Formularios (con sus errores y avisos) y correos: trato de usted, vosté en valenciano (FR-094). */
const DICCIONARIOS_CON_USTED: Array<{ nombre: string; textos: Diccionario }> = [
	{ nombre: 'textos-inscripciones', textos: textosInscripciones },
	{ nombre: 'textos-correos', textos: textosCorreos },
	// Formulario de solicitudes (spec 003, D7): de usted, aunque Contacte tutee.
	{ nombre: 'textos-solicitudes', textos: textosSolicitudes },
];

// --- Detector de tuteo -------------------------------------------------------------------------
// «\b» de JavaScript no entiende las letras con tilde: los límites de palabra se escriben a mano.
const ANTES = String.raw`(?<![\p{L}\p{N}_'’])`;
const DESPUES = String.raw`(?![\p{L}\p{N}_])`;
const INICIO_DE_FRASE = String.raw`(?:^|[.!?¡¿:;\n]\s*)["«'¡¿]?`;

function alternativa(palabras: string[]): string {
	return palabras.map((palabra) => palabra.replaceAll("'", "['’]")).join('|');
}

/** Pronombres, posesivos y formas verbales de la segunda persona que valen en cualquier sitio de la frase. */
const EN_CUALQUIER_SITIO: Record<Idioma, string[]> = {
	es: [
		'tú', 'ti', 'contigo', 'tu', 'tus', 'tuyo', 'tuya', 'tuyos', 'tuyas', 'te', 'vosotros', 'vosotras',
		'vuestro', 'vuestra', 'vuestros', 'vuestras', 'os',
		'puedes', 'debes', 'tienes', 'quieres', 'necesitas', 'eres', 'estás', 'has', 'vas', 'haces', 'sabes',
		'ves', 'dices', 'recibes', 'verás', 'recibirás', 'podrás', 'tendrás', 'deberás', 'serás', 'estarás',
		'escribes', 'pulsas', 'rellenas', 'marcas', 'introduces', 'indicas', 'olvidas', 'prefieres', 'decides',
		'usas', 'utilizas',
	],
	ca: [
		'tu', 'ti', 'teu', 'teua', 'teus', 'teues', 'vosaltres', 'et',
		'tens', 'pots', 'has', 'vols', 'ets', 'estàs', 'necessites', 'fas', 'saps', 'veus', 'reps', 'rebràs',
		'podràs', 'hauràs', 'seràs', 'tindràs', 'escrius', 'prems', 'emplenes', 'introdueixes', 'indiques',
		'trobes',
	],
};

/**
 * Imperativos de tú. Solo cuentan al **empezar una frase**: en medio, «Montca confirma el pago»
 * o «el sistema guarda» son tercera persona y no son tuteo.
 */
const AL_EMPEZAR_FRASE: Record<Idioma, string[]> = {
	es: [
		'haz', 'ven', 'sal', 'pon', 'di', 'ten', 'rellena', 'introduce', 'escribe', 'pulsa', 'elige', 'selecciona',
		'marca', 'indica', 'completa', 'espera', 'guarda', 'copia', 'envía', 'pasa', 'mira', 'lee', 'acepta',
		'confirma', 'añade', 'recuerda', 'asegúrate', 'fíjate', 'comprueba', 'revisa', 'vuelve', 'inténtalo',
		'intenta', 'cuéntanos', 'escríbenos', 'llámanos', 'avísanos', 'contáctanos', 'pásalo', 'cierra', 'abre',
	],
	ca: [
		'comprova', 'revisa', 'emplena', 'introdueix', 'escriu', 'prem', 'tria', 'selecciona', 'marca', 'indica',
		'completa', 'espera', 'guarda', 'copia', 'envia', 'passa', 'mira', 'llig', 'accepta', 'confirma', 'afig',
		'recorda', 'torna', 'prova', 'intenta', 'escriu-nos', "telefona'ns", "avisa'ns", 'contacta',
	],
};

/** Clítico de tú pegado a un verbo valenciano: «apunta't», «assegura't». */
const CLITICO_CA = String.raw`(?<=[\p{L}])['’]t(?![\p{L}\p{N}_])`;

/** Devuelve las formas de tuteo que encuentra en `texto`. Vacío si no hay ninguna. */
export function detectarTuteo(texto: string, idioma: Idioma): string[] {
	const hallazgos: string[] = [];
	const patrones = [
		new RegExp(`${ANTES}(${alternativa(EN_CUALQUIER_SITIO[idioma])})${DESPUES}`, 'giu'),
		new RegExp(`${INICIO_DE_FRASE}(${alternativa(AL_EMPEZAR_FRASE[idioma])})${DESPUES}`, 'giu'),
		...(idioma === 'ca' ? [new RegExp(`(\\p{L}+${CLITICO_CA})`, 'giu')] : []),
	];
	for (const patron of patrones) {
		for (const coincidencia of texto.matchAll(patron)) {
			hallazgos.push(coincidencia[1]);
		}
	}
	return hallazgos;
}

function huecos(texto: string): string[] {
	return [...texto.matchAll(/\{(\w+)\}/g)].map((coincidencia) => coincidencia[1]).sort();
}

describe('detectarTuteo (el detector se prueba a sí mismo)', () => {
	it('encuentra pronombres, posesivos y verbos de tú en castellano', () => {
		assert.ok(detectarTuteo('Si quieres, tu equipo puede inscribirse.', 'es').length >= 2);
		assert.deepEqual(detectarTuteo('Te hemos enviado un correo.', 'es'), ['Te']);
		assert.deepEqual(detectarTuteo('Ya has recibido el código.', 'es'), ['has']);
		assert.deepEqual(detectarTuteo('Vuestro equipo está completo.', 'es'), ['Vuestro']);
	});

	it('encuentra imperativos de tú al empezar la frase, también tras punto o dos puntos', () => {
		assert.deepEqual(detectarTuteo('Rellena el formulario.', 'es'), ['Rellena']);
		assert.deepEqual(detectarTuteo('Falta un dato. Introduce el código.', 'es'), ['Introduce']);
		assert.deepEqual(detectarTuteo('Atención: revisa el número.', 'es'), ['revisa']);
		assert.deepEqual(detectarTuteo('¡Escríbenos por WhatsApp!', 'es'), ['Escríbenos']);
	});

	it('encuentra tuteo en valenciano: pronoms, verbs, imperatius i clítics', () => {
		assert.deepEqual(detectarTuteo('Et responem en menys de 24 hores.', 'ca'), ['Et']);
		assert.deepEqual(detectarTuteo('Si vols, el teu equip pot apuntar-se.', 'ca').length >= 2, true);
		assert.deepEqual(detectarTuteo("Apunta't al nostre equip.", 'ca'), ["Apunta't"]);
		assert.deepEqual(detectarTuteo('Emplena el formulari.', 'ca'), ['Emplena']);
		assert.deepEqual(detectarTuteo('Falta una dada. Comprova el número.', 'ca'), ['Comprova']);
	});

	it('no marca el trato de usted ni la tercera persona', () => {
		const usted = [
			'Rellene el formulario. Introduzca el código que le hemos enviado.',
			'Si quiere, puede volver más tarde con el enlace del correo.',
			'La plaza solo es válida cuando Montca confirma el pago.',
			'Le queda 1 intento. Revise el número y la letra.',
			'Pase el enlace o el código a los compañeros.',
		];
		for (const frase of usted) {
			assert.deepEqual(detectarTuteo(frase, 'es'), [], frase);
		}
		const vosté = [
			"Emplene el formulari. Introduïsca el codi que li hem enviat.",
			"Si vol, pot tornar més tard amb l'enllaç del correu.",
			"La plaça només és vàlida quan Montca confirma el pagament.",
			"Li queda 1 intent. Revise el número i la lletra.",
			"Guarde l'enllaç i el codi d'aquesta pantalla. Torne a emplenar el formulari.",
			"Inscriure's i Entrar són botons, no ordres.",
		];
		for (const frase of vosté) {
			assert.deepEqual(detectarTuteo(frase, 'ca'), [], frase);
		}
	});

	it('las palabras con tilde se separan bien: «estás» se marca y «estaría» no', () => {
		assert.deepEqual(detectarTuteo('Ya estás inscrito.', 'es'), ['estás']);
		assert.deepEqual(detectarTuteo('Ya estaría inscrito.', 'es'), []);
	});
});

/**
 * Claves que llevan tuteo a propósito. Solo el mensaje que el capitán envía a sus amigos: diseno.md D3 dice
 * que no es un formulario, un texto legal ni un correo de la web, así que se permite el tuteo (constitución II:
 * «el trato es de tú en general»). Cualquier otra clave con tuteo sigue fallando.
 */
const EXCEPCIONES_DE_TUTEO = new Set(['textos-inscripciones.crear_mensaje_compartir']);

for (const { nombre, textos } of DICCIONARIOS_CON_USTED) {
	describe(`diccionario ${nombre}`, () => {
		it('tiene los dos idiomas y las mismas claves en cada uno', () => {
			assert.deepEqual(Object.keys(textos).sort(), ['ca', 'es']);
			assert.deepEqual(Object.keys(textos.ca).sort(), Object.keys(textos.es).sort());
		});

		it('no tiene ninguna clave sin contenido: ningún texto vacío ni solo espacios', () => {
			for (const idioma of IDIOMAS) {
				assert.ok(Object.keys(textos[idioma]).length > 0, `${idioma} sin textos`);
				for (const [clave, texto] of Object.entries(textos[idioma])) {
					assert.equal(typeof texto, 'string', `${idioma}.${clave}`);
					assert.ok(texto.trim().length > 0, `${idioma}.${clave} está vacío`);
				}
			}
		});

		it('usa los mismos huecos {entre llaves} en valenciano y en castellano', () => {
			for (const clave of Object.keys(textos.ca)) {
				assert.deepEqual(huecos(textos.es[clave]), huecos(textos.ca[clave]), clave);
			}
		});

		it('no mezcla idiomas ni tiene dobles espacios ni espacios en los extremos', () => {
			for (const idioma of IDIOMAS) {
				for (const [clave, texto] of Object.entries(textos[idioma])) {
					assert.equal(texto, texto.trim(), `${idioma}.${clave}: espacios en los extremos`);
					assert.ok(!/ {2,}/.test(texto), `${idioma}.${clave}: dobles espacios`);
				}
			}
		});

		it('ninguna forma de tuteo (trato de usted / vosté, FR-094)', () => {
			for (const idioma of IDIOMAS) {
				for (const [clave, texto] of Object.entries(textos[idioma])) {
					if (EXCEPCIONES_DE_TUTEO.has(`${nombre}.${clave}`)) {
						continue;
					}
					assert.deepEqual(detectarTuteo(texto, idioma), [], `${idioma}.${clave}: «${texto}»`);
				}
			}
		});
	});
}

describe('textos sin redactar', () => {
	it('ningún texto lleva la marca [PENDIENTE]: todo está escrito', () => {
		for (const { nombre, textos } of DICCIONARIOS_CON_USTED) {
			for (const idioma of IDIOMAS) {
				for (const [clave, texto] of Object.entries(textos[idioma])) {
					assert.ok(!texto.includes('[PENDIENTE]'), `${nombre}.${idioma}.${clave}`);
				}
			}
		}
	});
});

describe('textos de inscripciones: códigos de error de la API', () => {
	const contrato = readFileSync(join(RAIZ, 'specs/002-inscripciones-torneo/contracts/api-publica.md'), 'utf8');
	const codigosDeLaTabla = [...contrato.matchAll(/^\| `([a-z_]+)` \| \d{3} \|/gm)].map((coincidencia) => coincidencia[1]);
	// Códigos que el contrato nombra en la descripción de cada endpoint, fuera de la tabla común.
	const codigosDeLosEndpoints = [
		'dni_no_valido',
		'tutor_menor_de_edad',
		'codigo_incorrecto',
		'codigo_anulado',
		'codigo_caducado',
		'inscripcion_caducada',
		'reenvio_demasiado_pronto',
	];

	it('la tabla de códigos del contrato se lee entera (el test no se queda sin nada que comprobar)', () => {
		assert.ok(codigosDeLaTabla.length >= 15, `solo ${codigosDeLaTabla.length} códigos leídos`);
	});

	it('cada código del contrato tiene su texto «error_<código>» en los dos idiomas', () => {
		const sinTexto = [...codigosDeLaTabla, ...codigosDeLosEndpoints].filter(
			(codigo) => !(`error_${codigo}` in textosInscripciones.ca) || !(`error_${codigo}` in textosInscripciones.es),
		);
		assert.deepEqual(sinTexto, []);
	});

	it('cada código de los endpoints nombrado en el contrato sigue ahí (si cambia el contrato, se revisa esta lista)', () => {
		for (const codigo of codigosDeLosEndpoints) {
			assert.ok(contrato.includes(`\`${codigo}\``), codigo);
		}
	});
});

describe('textos literales de las historias', () => {
	it('se guardan en castellano tal cual, sin punto final ni cambios (FR-004, FR-010, HU-05)', () => {
		const t = textosInscripciones.es;
		assert.equal(t.error_nombre_repetido, 'Ya hay un equipo con este nombre');
		assert.equal(t.error_nombre_ofensivo, 'Este nombre no está permitido por ser ofensivo');
		assert.equal(t.error_jugador_duplicado, 'Este jugador ya está inscrito en otro equipo del torneo');
		assert.equal(t.error_codigo_no_valido, 'Código no válido');
	});
});
