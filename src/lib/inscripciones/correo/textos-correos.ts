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
 * Huecos: `{evento}` (nombre del evento, del YAML), `{equipo}` y `{tipo}` (datos reales).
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
		detalle_menor: 'Menor',
		detalle_lugar: 'Lloc',
		detalle_fechas: 'Dates',
		detalle_nacimiento: 'Naixement',
		detalle_autorizado: "Data i hora de l'autorització",
		detalle_correo_verificado: 'Correu verificat',
		detalle_version_privacidad: 'Versió de la política de privacitat',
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
		// Sense el nom del menor: és l'assumpte, i el correu va a una adreça encara sense verificar.
		titulo_c3: 'Falta verificar la inscripció',
		titulo_c4_c5: 'Com pagar la inscripció',
		// Sense el nom del menor: és l'assumpte, com en C2 i C3.
		titulo_c6: 'Inscripció confirmada',
		titulo_c7: 'Inscripció confirmada',
		titulo_c8: "Enllaç del panell de l'equip",
		titulo_aviso_de_borrado: 'Ja es poden esborrar {tipo}',

		// --- C1 · equip creat. Frases de diseno.md S2 (pantalla de confirmación), nombres de la YAML y vista previa y recordatorio de pago aprobados el 01/12/2026 ---
		c1_intro: "Passe l'enllaç o el codi als companys perquè s'hi apunten.",
		c1_codigo: "Codi de l'equip",
		c1_enlace_invitacion: "Enllaç d'invitació",
		c1_aviso_capitan_no_inscrito: 'El capità encara no està inscrit.',
		c1_aviso_panel: "Panell de l'equip (privat). Per a veure qui s'ha apuntat. No el passe al grup.",
		c1_vista_previa: "L'equip {equipo} ja està creat. Ací té l'enllaç i el codi per a convidar la resta de jugadors.",
		c1_aviso_pago: "Com que vosté també s'ha inscrit com a jugador, rebrà un altre correu amb les dades per a pagar la seua inscripció.",
		categoria_juvenil_senior: 'Juvenil/Sènior',
		categoria_infantil_cadet: 'Infantil/Cadet',

		// --- C2 · codi de verificació del tutor. Enllaç de diseno.md (pieza 10); avís aprovat el 02/12/2026 ---
		c2_enlace_verificacion: 'Tornar a la verificació',
		c2_aviso:
			"El codi caduca en 30 minuts. Si vosté no ha emplenat cap inscripció, pot ignorar aquest correu: sense aquest codi no s'inscriu ningú.",

		// --- C3 · recordatori a les 24 h (FR-049). Avís aprovat el 02/12/2026 ------
		c3_borrado_el: 'Esborrat previst',
		c3_aviso: "Si no verifica el seu correu abans d'aquesta hora, esborrarem la inscripció i totes les dades que va enviar.",

		// --- C4 i C5 · com pagar (FR-058). Rètols de les dades i avís de validesa (diseno.md pieza 10) ---
		pago_metodo: 'Mètode',
		pago_transferencia: 'Transferència bancària',
		pago_importe: 'Import',
		pago_iban: 'IBAN',
		pago_concepto: 'Concepte',
		pago_aviso: 'La plaça només és vàlida quan Montca confirma el pagament. Quan el confirme, rebrà un correu.',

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

		// --- Aviso de borrado a los webmasters (T181; frases aprobadas el 05/12/2026). Se envía solo en valenciano ---
		aviso_borrado_tipo_inscripciones: "les dades d'inscripció",
		aviso_borrado_tipo_registros: "els registres d'autorització",
		aviso_borrado_texto: 'Des del {fecha} es pot usar el botó «{boton}» del panell.',
		aviso_borrado_exportaciones: "Cal esborrar també les exportacions fetes fora de la web (fulls de càlcul, llistes per a l'asseguradora…).",
	},
	es: {
		marca: 'Montca Actiu · {evento}',
		pie_contacto: 'Contacto',
		pie_politica: 'Política de privacidad',
		titulo_siguientes_pasos: 'Qué pasa ahora',
		titulo_aviso: 'Aviso',
		detalle_equipo: 'Equipo',
		detalle_categoria: 'Categoría',
		detalle_menor: 'Menor',
		detalle_lugar: 'Lugar',
		detalle_fechas: 'Fechas',
		detalle_nacimiento: 'Nacimiento',
		detalle_autorizado: 'Fecha y hora de la autorización',
		detalle_correo_verificado: 'Correo verificado',
		detalle_version_privacidad: 'Versión de la política de privacidad',
		autorizacion_aceptada: 'Aceptada',
		autorizacion_no_aceptada: 'No aceptada',

		boton_inscribir_capitan: 'Inscribir al capitán',
		boton_verificar_ahora: 'Verificar ahora',
		boton_abrir_panel: 'Abrir el panel',

		titulo_c1: 'Equipo creado: {equipo}',
		titulo_c2: 'Código de verificación',
		titulo_c3: 'Falta verificar la inscripción',
		titulo_c4_c5: 'Cómo pagar la inscripción',
		titulo_c6: 'Inscripción confirmada',
		titulo_c7: 'Inscripción confirmada',
		titulo_c8: 'Enlace del panel del equipo',
		titulo_aviso_de_borrado: 'Ya se pueden borrar {tipo}',

		c1_intro: 'Pase el enlace o el código a los compañeros para que se apunten.',
		c1_codigo: 'Código del equipo',
		c1_enlace_invitacion: 'Enlace de invitación',
		c1_aviso_capitan_no_inscrito: 'El capitán todavía no está inscrito.',
		c1_aviso_panel: 'Panel del equipo (privado). Para ver quién se ha apuntado. No lo pase al grupo.',
		c1_vista_previa: 'El equipo {equipo} ya está creado. Aquí tiene el enlace y el código para invitar al resto de jugadores.',
		c1_aviso_pago: 'Como usted también se ha inscrito como jugador, recibirá otro correo con los datos para pagar su inscripción.',
		categoria_juvenil_senior: 'Juvenil/Sénior',
		categoria_infantil_cadet: 'Infantil/Cadete',

		c2_enlace_verificacion: 'Volver a la verificación',
		c2_aviso:
			'El código caduca en 30 minutos. Si usted no ha rellenado ninguna inscripción, puede ignorar este correo: sin este código no se inscribe a nadie.',

		c3_borrado_el: 'Borrado previsto',
		c3_aviso: 'Si no verifica su correo antes de esa hora, borraremos la inscripción y todos los datos que envió.',

		pago_metodo: 'Método',
		pago_transferencia: 'Transferencia bancaria',
		pago_importe: 'Importe',
		pago_iban: 'IBAN',
		pago_concepto: 'Concepto',
		pago_aviso: 'La plaza solo es válida cuando Montca confirma el pago. Cuando lo confirme, recibirá un correo.',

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

		aviso_borrado_tipo_inscripciones: 'los datos de inscripción',
		aviso_borrado_tipo_registros: 'los registros de autorización',
		aviso_borrado_texto: 'Desde el {fecha} se puede usar el botón «{boton}» del panel.',
		aviso_borrado_exportaciones: 'Hay que borrar también las exportaciones hechas fuera de la web (hojas de cálculo, listas para la aseguradora…).',
	},
} as const;

export type ClaveTextoCorreo = keyof (typeof textosCorreos)['ca'];

/** Devuelve el texto de `clave` en el idioma pedido. */
export function t(lang: 'ca' | 'es', clave: ClaveTextoCorreo): string {
	return textosCorreos[lang][clave];
}
