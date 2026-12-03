/**
 * Los textos de la verificación del tutor (S6, diseno.md; T131, US11). El valenciano es el literal de diseno.md S6 y
 * el castellano su equivalente. `diccionarios.test.ts` comprueba la paridad, los huecos y el trato de usted.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { textosPantallaVerificacion } from '../../components/inscripciones/textos-verificacion.ts';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

type Fila = [ClaveTextoInscripcion, string, string];

const PROPIAS: Fila[] = [
	['verif_cargando', "Carregant l'equip…", 'Cargando el equipo…'],
	['verif_titulo', 'Verifique el seu correu', 'Verifique su correo'],
	['verif_enviado_a', 'Hem enviat un codi de 6 xifres a {correo}.', 'Hemos enviado un código de 6 cifras a {correo}.'],
	['verif_codigo', 'Codi de verificació', 'Código de verificación'],
	['verif_boton', 'Verificar', 'Verificar'],
	['verif_verificando', 'Verificant…', 'Verificando…'],
	['verif_valido_hasta', 'El codi és vàlid fins a les {hora}.', 'El código es válido hasta las {hora}.'],
	['verif_no_llega_titulo', 'No li ha arribat?', '¿No le ha llegado?'],
	['verif_no_llega_texto', 'Revise la carpeta de correu brossa.', 'Revise la carpeta de correo no deseado.'],
	['verif_reenviar', 'Enviar un codi nou', 'Enviar un código nuevo'],
	['verif_reenviar_espera', "Podrà demanar-ne un altre d'ací a 1 minut", 'Podrá pedir otro dentro de 1 minuto'],
	['verif_reenviado', "Li hem enviat un codi nou. L'anterior ja no val.", 'Le hemos enviado un código nuevo. El anterior ya no vale.'],
	['verif_correo_equivocado_titulo', "S'ha equivocat de correu?", '¿Se ha equivocado de correo?'],
	['verif_correo_equivocado_texto', 'Torne a emplenar el formulari amb el correu correcte. La nova inscripció substituirà aquesta i aquest codi deixarà de valer.', 'Vuelva a rellenar el formulario con el correo correcto. La nueva inscripción sustituirá a esta y este código dejará de valer.'],
	['verif_volver_formulario', 'Torne a emplenar el formulari', 'Vuelva a rellenar el formulario'],
	['verif_aviso_titulo', 'Pot tornar més tard', 'Puede volver más tarde'],
	['verif_aviso_texto', "Pot tancar aquesta pàgina i tornar amb l'enllaç del correu.", 'Puede cerrar esta página y volver con el enlace del correo.'],
	['verif_aviso_plazo', 'Si no verifica abans del {fecha}, esborrarem la inscripció i les dades.', 'Si no verifica antes del {fecha}, borraremos la inscripción y los datos.'],
	['verif_correo_no_enviado', 'No hem pogut enviar el correu amb el codi. Espere un minut i polse "Enviar un codi nou".', 'No hemos podido enviar el correo con el código. Espere un minuto y pulse "Enviar un código nuevo".'],
	['verif_fecha_plazo', '{dia} {fecha} a les {hora}', '{dia} {fecha} a las {hora}'],
	['verif_caducada_titulo', 'La inscripció ha caducat', 'La inscripción ha caducado'],
	['verif_caducada_frase', "Han passat més de {horas} hores sense verificar i hem esborrat les dades. Per a inscriure el menor, cal emplenar el formulari de nou amb l'enllaç o el codi de l'equip.", 'Han pasado más de {horas} horas sin verificar y hemos borrado los datos. Para inscribir al menor, hay que rellenar el formulario de nuevo con el enlace o el código del equipo.'],
	['verif_completo_titulo', "L'equip s'ha completat", 'El equipo se ha completado'],
	['verif_completo_frase', '{equipo} ha arribat al màxim de {max} jugadors abans de la verificació. Hem esborrat les dades del menor.', '{equipo} ha llegado al máximo de {max} jugadores antes de la verificación. Hemos borrado los datos del menor.'],
	['verif_bloqueada_titulo', "S'han fet massa intents", 'Se han hecho demasiados intentos'],
	['verif_enlace_titulo', 'Aquest enllaç ja no funciona', 'Este enlace ya no funciona'],
	['verif_enlace_frase', "Pot ser que la inscripció haja caducat o que s'haja tornat a emplenar el formulari del menor. Si ha rebut un codi més nou, use l'enllaç d'aquell correu.", 'Puede que la inscripción haya caducado o que se haya vuelto a rellenar el formulario del menor. Si ha recibido un código más nuevo, use el enlace de ese correo.'],
	['verif_exito_titulo', 'Inscripció completada', 'Inscripción completada'],
	['verif_exito_frase', 'El menor ja està inscrit a {equipo}.', 'El menor ya está inscrito en {equipo}.'],
];

/** Estados de la tabla de S6 que ya tenían texto: no se duplican. */
const COMPARTIDAS: ClaveTextoInscripcion[] = [
	'error_limite_intentos',
	'error_codigo_incorrecto',
	'error_codigo_incorrecto_uno',
	'error_codigo_anulado',
	'error_codigo_caducado',
	'error_reenvio_demasiado_pronto',
	'error_inscripcion_bloqueada',
	'codigo_error_formato',
	'crear_tengo_codigo',
	'adulto_exito_etiqueta',
	'adulto_exito_pago',
];

/** Frases que también salen en S3 y S4: el castellano se fija aquí porque sus tests solo miran el valenciano. */
const CAMBIADAS_EN_S6: Fila[] = [
	['codigo_error_formato', 'El codi té 6 xifres', 'El código tiene 6 cifras'],
	[
		'adulto_exito_pago',
		'Li hem enviat un correu amb les instruccions per a pagar els {importe}. La plaça és vàlida quan Montca confirma el pagament.',
		'Le hemos enviado un correo con las instrucciones para pagar los {importe}. La plaza es válida cuando Montca confirma el pago.',
	],
];

describe('textos de S6 (verificación)', () => {
	for (const [clave, ca, es] of [...PROPIAS, ...CAMBIADAS_EN_S6]) {
		it(clave, () => {
			assert.equal(t('ca', clave), ca);
			assert.equal(t('es', clave), es);
		});
	}

	it('lasCompartidasExistenEnLosDosIdiomas', () => {
		for (const clave of COMPARTIDAS) {
			assert.ok(t('ca', clave) && t('es', clave), clave);
		}
	});
});

describe('textosPantallaVerificacion (T133)', () => {
	it('rellena lo que sale del evento y de las reglas, y deja para el script lo que sale de la respuesta', () => {
		const textos = textosPantallaVerificacion('ca', { importe: '10 €' });
		assert.equal(textos.caducadaFrase, t('ca', 'verif_caducada_frase').replace('{horas}', '48'));
		assert.equal(textos.exitoPago, t('ca', 'adulto_exito_pago').replace('{importe}', '10 €'));
		assert.equal(textos.bloqueadaFrase, t('ca', 'error_inscripcion_bloqueada'));
		assert.equal(textos.completoFrase, t('ca', 'verif_completo_frase'));
		assert.equal(textos.exitoFrase, t('ca', 'verif_exito_frase'));
		assert.equal(textosPantallaVerificacion('es', { importe: '10 €' }).titulo, 'Verifique su correo');
	});
});
