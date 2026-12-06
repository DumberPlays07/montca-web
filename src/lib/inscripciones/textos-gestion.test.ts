/**
 * Textos del panel del capitán (S7) y de «He perdut l'enllaç del panell» (T189, US20, diseno.md S7 y P).
 * `diccionarios.test.ts` ya comprueba la paridad de claves, los huecos y el tuteo.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { textosPanelCapitan } from '../../components/inscripciones/textos-gestion.ts';
import { t, type ClaveTextoInscripcion } from '../../components/inscripciones/textos-inscripciones.ts';

/** Tal como las escribe diseno.md; los huecos sustituyen a sus cifras de ejemplo. */
const LITERALES: ReadonlyArray<[ClaveTextoInscripcion, string]> = [
	['gestion_titulo', "Panell de l'equip"],
	['gestion_faltan', 'Falten {n} jugadors per a arribar al mínim de {min}.'],
	['gestion_quedan', 'Queden {n} places de {max}'],
	['gestion_completo', 'Equip complet'],
	['gestion_marcador', '{n} de {max} · mínim {min}'],
	['gestion_jugadores', 'Jugadors'],
	['gestion_nota_pendiente', '«Pendent de verificació» no compta fins que el tutor verifica el correu.'],
	['gestion_apuntarse', 'Per a apuntar-se'],
	['gestion_privado_titulo', 'Enllaç privat'],
	['gestion_privado_texto', "Aquest panell és només per a qui ha creat l'equip. Al grup, cal passar l'enllaç d'invitació o el codi."],
	['gestion_cambios', 'Per a canviar el nom o donar de baixa un jugador, cal escriure a Montca.'],
	['gestion_sin_jugadores', "Encara no s'hi ha apuntat ningú. El capità també s'ha d'inscriure: ho fa el seu tutor amb l'enllaç d'invitació."],
	['gestion_cerradas', "Ja no s'hi pot apuntar ningú"],
	['recuperar_titulo', "He perdut l'enllaç del panell"],
	['recuperar_boton', "Enviar l'enllaç"],
	['recuperar_respuesta', "Si el codi i el correu coincideixen, rebrà l'enllaç en uns minuts."],
];

describe('panel del capitán y recuperar el enlace', () => {
	it('el título del equipo inscrito y la ayuda del correo, en las dos lenguas', () => {
		assert.equal(textosPanelCapitan('ca').recuperar.ayudaCorreo, "El correu amb què es va crear l'equip");
		assert.equal(textosPanelCapitan('es').recuperar.ayudaCorreo, 'El correo con el que se creó el equipo');
		assert.equal(t('ca', 'gestion_inscrito'), 'Equip inscrit');
		assert.equal(t('es', 'gestion_inscrito'), 'Equipo inscrito');
	});

	for (const [clave, enValenciano] of LITERALES) {
		it(`${clave}: la frase de diseno.md`, () => {
			assert.equal(t('ca', clave), enValenciano);
			assert.ok(t('es', clave).trim() !== '');
		});
	}

	it('el singular no dice «1 jugadors» ni «1 places»', () => {
		assert.equal(t('ca', 'gestion_faltan_uno'), 'Falta 1 jugador per a arribar al mínim de {min}.');
		assert.equal(t('es', 'gestion_faltan_uno'), 'Falta 1 jugador para llegar al mínimo de {min}.');
		assert.equal(t('ca', 'gestion_quedan_uno'), 'Queda 1 plaça de {max}');
		assert.equal(t('es', 'gestion_quedan_uno'), 'Queda 1 plaza de {max}');
		assert.equal(t('ca', 'gestion_resumen_pagados_uno'), '1 pagat');
		assert.equal(t('ca', 'gestion_resumen_pendientes_pago_uno'), '1 pendent de pagament');
		assert.equal(t('ca', 'gestion_resumen_pendientes_verificacion_uno'), '1 pendent de verificació');
	});

	it('el panel va con frases neutras: la castellana de la spec, sin usted', () => {
		assert.equal(t('es', 'gestion_faltan'), 'Faltan {n} jugadores para llegar al mínimo de {min}.');
		const delPanel = LITERALES.filter(([clave]) => clave.startsWith('gestion_')).map(([clave]) => t('es', clave));
		assert.doesNotMatch(delPanel.join(' '), /\b(usted|su equipo|recibirá|escriba|pase)\b/i);
	});
});
