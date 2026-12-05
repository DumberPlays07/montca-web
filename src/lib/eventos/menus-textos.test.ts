/** Los textos fijos del bloque de menús, tal como los ha mandado Montca. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type ClaveTextoEvento, t } from '../../components/textos-eventos.ts';

const ESPERADOS: ReadonlyArray<[ClaveTextoEvento, string, string]> = [
	['menusTitulo', 'Vols menú durant el torneig?', '¿Quieres menú durante el torneo?'],
	[
		'menusContacto',
		"Si vols reservar esmorzar i/o dinar, contacta amb Montca Actiu per {whatsapp} i indica'ns quins dies i serveis vols.",
		'Si quieres reservar almuerzo y/o comida, contacta con Montca Actiu por {whatsapp} e indícanos qué días y servicios quieres.',
	],
	['menusMensajeWhatsapp', "Hola! Vull reservar menú per al Torneig Multiesportiu d'Hivern.", '¡Hola! Quiero reservar menú para el Torneo Multideporte de Invierno.'],
	['menusEsmorzar', 'Esmorzar: {precio}/dia', 'Almuerzo: {precio}/día'],
	['menusDinar', 'Dinar: {precio}/dia', 'Comida: {precio}/día'],
	['menusEjemplos', 'Exemples de preus per persona:', 'Ejemplos de precios por persona:'],
	[
		'menusImportante',
		"Important: La reserva del menú s'ha de confirmar per WhatsApp amb l'organització.",
		'Importante: La reserva del menú debe confirmarse por WhatsApp con la organización.',
	],
];

describe('menús · textos fijos', () => {
	for (const [clave, ca, es] of ESPERADOS) {
		it(clave, () => {
			assert.equal(t('ca', clave), ca);
			assert.equal(t('es', clave), es);
		});
	}
});
