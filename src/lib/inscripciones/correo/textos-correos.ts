/**
 * PROVISIONAL (hasta B-07): textos comunes de los correos C1 a C8 y del aviso de borrado
 * (contracts/correos.md, diseno.md pieza 10).
 *
 * Un diccionario `{ ca, es }` con `rellenar()`: nada de texto escrito en la plantilla. Trato de
 * usted en castellano y de vosté en valenciano (constitución II, FR-094, FR-101). Los textos de las
 * autorizaciones de C6 y C7 **no están aquí**: son los guardados en el registro (textos-legales.md).
 *
 * Aquí solo van las piezas comunes de la plantilla: marca, pie, rótulos de bloques, nombres de
 * botones, palabras de estado de C6 y los títulos de la tabla de la pieza 10. El cuerpo de cada
 * correo lo añade la tarea de ese correo.
 *
 * Huecos: `{evento}` (nombre del evento, del YAML), `{equipo}`, `{menor}` y `{tipo}` (datos reales).
 * Lo que la spec no escribe no se inventa: se deja sin texto y se pide a quien lo redacta.
 */
import { rellenar } from '../../../components/textos-eventos.ts';

export { rellenar };

export const textosCorreos = {
	ca: {
		// --- Plantilla común (pieza 10) ---------------------------------------------------------
		marca: 'Montca Actiu · {evento}',
		pie_contacto: 'Contacte',
		pie_politica: 'Política de privacitat',
		titulo_siguientes_pasos: 'Què passa ara',
		titulo_aviso: 'Avís',
		detalle_equipo: 'Equip',
		detalle_categoria: 'Categoria',
		// C6: cada autorización va con su palabra, no solo con una marca de color (diseno.md pieza 10).
		autorizacion_aceptada: 'Acceptada',
		autorizacion_no_aceptada: 'No acceptada',

		// --- Botones de acción principal (uno por correo) ---------------------------------------
		boton_inscribir_capitan: 'Inscriure el capità',
		boton_verificar_ahora: 'Verificar ara',
		boton_abrir_panel: 'Obrir el panell',

		// --- Títulos de la tabla de la pieza 10 --------------------------------------------------
		titulo_c1: 'Equip creat: {equipo}',
		titulo_c2: 'Codi de verificació',
		titulo_c3: 'Falta verificar la inscripció de {menor}',
		titulo_c4_c5: 'Com pagar la inscripció',
		titulo_c6: 'Inscripció confirmada: {menor}',
		titulo_c7: 'Inscripció confirmada',
		titulo_c8: "Enllaç del panell de l'equip",
		titulo_aviso_de_borrado: 'Ja es poden esborrar {tipo}',

		// --- Pie: por qué lo recibe ---
		pie_motivo_c1:
			"Rep aquest correu perquè ha creat l'equip {equipo} a la web de Montca Actiu.",
		pie_motivo_c2:
			"Rep aquest correu perquè ha omplit la inscripció d'un menor en l'equip {equipo} i cal verificar el seu correu.",
		pie_motivo_c3:
			"Rep aquest correu perquè va començar la inscripció d'un menor en l'equip {equipo} i encara no ha verificat el seu correu.",
		pie_motivo_c4:
			"Rep aquest correu perquè s'ha inscrit en l'equip {equipo}.",
		pie_motivo_c5:
			"Rep aquest correu perquè ha inscrit un menor en l'equip {equipo} i ha verificat el seu correu.",
		pie_motivo_c6:
			'Rep aquest correu perquè Montca ha confirmat el pagament de la inscripció del menor que va inscriure.',
		pie_motivo_c7:
			'Rep aquest correu perquè Montca ha confirmat el pagament de la seua inscripció.',
		pie_motivo_c8:
			"Rep aquest correu perquè s'ha demanat l'enllaç de gestió de l'equip {equipo} amb la seua adreça.",
		pie_motivo_aviso_de_borrado:
			'Rep aquest correu perquè és webmaster de la web de Montca Actiu.',
	},
	es: {
		marca: 'Montca Actiu · {evento}',
		pie_contacto: 'Contacto',
		pie_politica: 'Política de privacidad',
		titulo_siguientes_pasos: 'Qué pasa ahora',
		titulo_aviso: 'Aviso',
		detalle_equipo: 'Equipo',
		detalle_categoria: 'Categoría',
		autorizacion_aceptada: 'Aceptada',
		autorizacion_no_aceptada: 'No aceptada',

		boton_inscribir_capitan: 'Inscribir al capitán',
		boton_verificar_ahora: 'Verificar ahora',
		boton_abrir_panel: 'Abrir el panel',

		titulo_c1: 'Equipo creado: {equipo}',
		titulo_c2: 'Código de verificación',
		titulo_c3: 'Falta verificar la inscripción de {menor}',
		titulo_c4_c5: 'Cómo pagar la inscripción',
		titulo_c6: 'Inscripción confirmada: {menor}',
		titulo_c7: 'Inscripción confirmada',
		titulo_c8: 'Enlace del panel del equipo',
		titulo_aviso_de_borrado: 'Ya se pueden borrar {tipo}',

		pie_motivo_c1:
			'Recibe este correo porque ha creado el equipo {equipo} en la web de Montca Actiu.',
		pie_motivo_c2:
			'Recibe este correo porque ha rellenado la inscripción de un menor en el equipo {equipo} y hay que verificar su correo.',
		pie_motivo_c3:
			'Recibe este correo porque empezó la inscripción de un menor en el equipo {equipo} y todavía no ha verificado su correo.',
		pie_motivo_c4:
			'Recibe este correo porque se ha inscrito en el equipo {equipo}.',
		pie_motivo_c5:
			'Recibe este correo porque ha inscrito a un menor en el equipo {equipo} y ha verificado su correo.',
		pie_motivo_c6:
			'Recibe este correo porque Montca ha confirmado el pago de la inscripción del menor que inscribió.',
		pie_motivo_c7:
			'Recibe este correo porque Montca ha confirmado el pago de su inscripción.',
		pie_motivo_c8:
			'Recibe este correo porque se ha pedido el enlace de gestión del equipo {equipo} con su dirección.',
		pie_motivo_aviso_de_borrado:
			'Recibe este correo porque es webmaster de la web de Montca Actiu.',
	},
} as const;

export type ClaveTextoCorreo = keyof (typeof textosCorreos)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: 'ca' | 'es', clave: ClaveTextoCorreo): string {
	return textosCorreos[lang][clave];
}
