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
 * Lo que la spec no escribe no se inventa: va con `MARCA_PENDIENTE` y en `PENDIENTES_DE_REDACTAR`.
 */
import { MARCA_PENDIENTE } from '../pendientes.ts';
import { rellenar } from '../../../components/textos-eventos.ts';

export { rellenar };

/** Dónde se anota el motivo del pie de cada correo: lo único que se sabe es cuándo sale (correos.md). */
function motivoPendiente(correo: string, cuando: string): string {
	return `${MARCA_PENDIENTE} Rep aquest correu perquè … (${correo}: ${cuando}, correos.md).`;
}

function motivoPendienteEs(correo: string, cuando: string): string {
	return `${MARCA_PENDIENTE} Recibe este correo porque … (${correo}: ${cuando}, correos.md).`;
}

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

		// --- Pie: por qué lo recibe (pendiente de redactar; diseno.md solo da «Rep aquest correu perquè …») ---
		pie_motivo_c1: motivoPendiente('C1', 'al crear el equipo'),
		pie_motivo_c2: motivoPendiente('C2', 'al enviar el formulario del tutor o pedir un código nuevo'),
		pie_motivo_c3: motivoPendiente('C3', 'a las 24 h sin verificar'),
		pie_motivo_c4: motivoPendiente('C4', 'al enviar el formulario un jugador juvenil/sénior'),
		pie_motivo_c5: motivoPendiente('C5', 'al verificar el código el tutor'),
		pie_motivo_c6: motivoPendiente('C6', 'la primera vez que se marca el pago de un menor'),
		pie_motivo_c7: motivoPendiente('C7', 'la primera vez que se marca el pago de un adulto'),
		pie_motivo_c8: motivoPendiente('C8', 'al pedir el enlace de gestión con código y correo'),
		pie_motivo_aviso_de_borrado: motivoPendiente('aviso de borrado', 'el día de cada fecha de borrado, a los webmasters'),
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

		pie_motivo_c1: motivoPendienteEs('C1', 'al crear el equipo'),
		pie_motivo_c2: motivoPendienteEs('C2', 'al enviar el formulario del tutor o pedir un código nuevo'),
		pie_motivo_c3: motivoPendienteEs('C3', 'a las 24 h sin verificar'),
		pie_motivo_c4: motivoPendienteEs('C4', 'al enviar el formulario un jugador juvenil/sénior'),
		pie_motivo_c5: motivoPendienteEs('C5', 'al verificar el código el tutor'),
		pie_motivo_c6: motivoPendienteEs('C6', 'la primera vez que se marca el pago de un menor'),
		pie_motivo_c7: motivoPendienteEs('C7', 'la primera vez que se marca el pago de un adulto'),
		pie_motivo_c8: motivoPendienteEs('C8', 'al pedir el enlace de gestión con código y correo'),
		pie_motivo_aviso_de_borrado: motivoPendienteEs('aviso de borrado', 'el día de cada fecha de borrado, a los webmasters'),
	},
} as const;

export type ClaveTextoCorreo = keyof (typeof textosCorreos)['ca'];

/** Claves cuyo texto está por redactar (llevan `MARCA_PENDIENTE`). La lista la comprueba `diccionarios.test.ts`. */
export const PENDIENTES_DE_REDACTAR: readonly ClaveTextoCorreo[] = [
	'pie_motivo_c1',
	'pie_motivo_c2',
	'pie_motivo_c3',
	'pie_motivo_c4',
	'pie_motivo_c5',
	'pie_motivo_c6',
	'pie_motivo_c7',
	'pie_motivo_c8',
	'pie_motivo_aviso_de_borrado',
];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: 'ca' | 'es', clave: ClaveTextoCorreo): string {
	return textosCorreos[lang][clave];
}
