/**
 * Reintento de los correos pendientes, para la función programada (T070, research R7, FR-024).
 *
 * SOLO DE SERVIDOR. `reclamar_correos` → construir → enviar → `marcar_correo`. El envío y la marca son los de
 * `despachar` (el mismo que usa `POST /api/equipos` en el momento), así que un correo reintentado es el mismo
 * correo y se marca igual: error reintentable con espera creciente y `fallido` al quinto intento.
 *
 * Qué se reintenta lo decide `CONSTRUCTORES`: solo los tipos que ya tienen plantilla. Se piden por su nombre
 * a `reclamar_correos` (`p_tipos`), así que lo que no se puede construir ni se reserva ni gasta intentos. Es lo
 * que pasa con C4 y C5 sin `IBAN_ASOCIACION`: siguen pendientes, sin contar como fallo (FR-060).
 * **C2 no está nunca**: su código en claro no se guarda y no se puede volver a construir
 * (research R7); si falla, la pantalla ofrece «Reenviar código».
 *
 * El resumen que devuelve solo lleva números y un código: ni destinatarios, ni nombres, ni códigos.
 */
import { enlaceDeVerificacion, enlacesDelEquipo } from '../enlaces-equipo.ts';
import type { Repositorio } from '../repositorio.ts';
import type { DatosEventoPorIdioma } from '../textos-legales.ts';
import { correoC1 } from './c1.ts';
import { correoC8 } from './c8.ts';
import { correoDeConfirmacion } from './confirmacion.ts';
import { despachar } from './despachar.ts';
import { esFila, idiomaDe, texto, type Fila } from './fila.ts';
import { correoDePago } from './pago.ts';
import { construirC3 } from './plantillas.ts';
import type { CorreoSaliente, ProveedorCorreo } from './proveedor.ts';

/**
 * Correos por pasada. Cada uno espera como mucho 3 s (`despachar`) y se envían a la vez, así que la pasada
 * cabe de sobra en el tiempo de una función programada (30 s); lo que sobre se coge en la siguiente.
 */
const LIMITE_POR_PASADA = 10;

export interface DependenciasReintentos {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	/** URL de producción de la web (`URL` de Netlify). */
	origen: string;
	/** Correo público de contacto de Montca (`CORREO_RESPONDER_A`). */
	responderA: string;
	/** `IBAN_ASOCIACION`. `null` o vacío: C4 y C5 no se envían. */
	iban: string | null;
	/** Nombre, fechas y lugar del evento en cada idioma, del JSON legal. */
	datosEvento: DatosEventoPorIdioma;
	/** Solo para las pruebas. Por defecto, `LIMITE_POR_PASADA`. */
	limite?: number;
	/** Solo para las pruebas. Por defecto, el de `despachar`. */
	tiempoMaximoMs?: number;
}

export interface ResumenReintentos {
	reclamados: number;
	enviados: number;
	/** Con plantilla, pero el envío o la construcción falló: quedan para el siguiente intento o `fallido`. */
	noEnviados: number;
	/** De un tipo que esta función no construye: no se envían ni se marcan (no debería pasar). */
	omitidos: number;
	/** `null` si se pudo reclamar; si no, el código de la base. */
	fallo: string | null;
}

type Constructor = (fila: Fila, dependencias: DependenciasReintentos) => CorreoSaliente;

/** Una entrada por tipo con plantilla y datos para montarlo. */
const CONSTRUCTORES: Readonly<Record<string, Constructor>> = {
	C1: construirC1DesdeLaFila,
	C3: construirC3DesdeLaFila,
	C4: (fila, dependencias) => construirPagoDesdeLaFila('C4', fila, dependencias),
	C5: (fila, dependencias) => construirPagoDesdeLaFila('C5', fila, dependencias),
	C6: (fila, dependencias) => correoDeConfirmacion('C6', fila, dependencias),
	C7: (fila, dependencias) => correoDeConfirmacion('C7', fila, dependencias),
	C8: construirC8DesdeLaFila,
};

const TIPOS_DE_PAGO: readonly string[] = ['C4', 'C5'];

function hayIban(iban: string | null): iban is string {
	return iban !== null && iban.trim() !== '';
}

/** Los tipos que se piden a `reclamar_correos`: sin IBAN, ninguno de pago. */
export function tiposQueSeReintentan(iban: string | null): string[] {
	return Object.keys(CONSTRUCTORES).filter((tipo) => hayIban(iban) || !TIPOS_DE_PAGO.includes(tipo));
}

export async function reintentarCorreos(dependencias: DependenciasReintentos): Promise<ResumenReintentos> {
	const reclamo = await dependencias.repositorio.reclamar_correos({
		p_limite: dependencias.limite ?? LIMITE_POR_PASADA,
		p_tipos: tiposQueSeReintentan(dependencias.iban),
	});
	if (!reclamo.ok) {
		return { reclamados: 0, enviados: 0, noEnviados: 0, omitidos: 0, fallo: reclamo.error };
	}

	const filas = Array.isArray(reclamo.correos) ? (reclamo.correos as unknown[]).filter(esFila) : [];
	const resultados = await Promise.all(filas.map((fila) => reintentar(fila, dependencias)));
	return {
		reclamados: filas.length,
		enviados: resultados.filter((resultado) => resultado === 'enviado').length,
		noEnviados: resultados.filter((resultado) => resultado === 'no_enviado').length,
		omitidos: resultados.filter((resultado) => resultado === 'omitido').length,
		fallo: null,
	};
}

async function reintentar(fila: Fila, dependencias: DependenciasReintentos): Promise<'enviado' | 'no_enviado' | 'omitido'> {
	const tipo = typeof fila.tipo === 'string' && tiposQueSeReintentan(dependencias.iban).includes(fila.tipo) ? fila.tipo : null;
	const constructor = tipo === null ? undefined : CONSTRUCTORES[tipo];
	if (constructor === undefined || typeof fila.id !== 'string') {
		return 'omitido';
	}
	const resultado = await despachar({
		repositorio: dependencias.repositorio,
		proveedor: dependencias.proveedor,
		id: fila.id,
		construir: () => constructor(fila, dependencias),
		tiempoMaximoMs: dependencias.tiempoMaximoMs,
	});
	return resultado.enviado ? 'enviado' : 'no_enviado';
}

/** C4 y C5: a quien paga (el jugador o, en un menor, su tutor), con el IBAN de la configuración. */
function construirPagoDesdeLaFila(tipo: 'C4' | 'C5', fila: Fila, dependencias: DependenciasReintentos): CorreoSaliente {
	if (!esFila(fila.equipo) || !esFila(fila.jugador) || !hayIban(dependencias.iban)) {
		throw new Error('Faltan datos para el correo de pago.');
	}
	const jugador = fila.jugador;
	const idioma = idiomaDe(jugador.idioma);
	return correoDePago(tipo, {
		para: texto(jugador.correo, 'correo'),
		idioma,
		evento: dependencias.datosEvento[idioma].evento,
		equipo: { nombre: texto(fila.equipo.nombre, 'nombre') },
		jugador: { nombre: texto(jugador.nombre, 'nombre') },
		importeCentimos: Number(fila.importe_centimos),
		iban: dependencias.iban,
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	});
}

function construirC1DesdeLaFila(fila: Fila, dependencias: DependenciasReintentos): CorreoSaliente {
	if (!esFila(fila.equipo)) {
		throw new Error('La fila no tiene equipo.');
	}
	const equipo = fila.equipo;
	const idioma = idiomaDe(equipo.idioma);
	const enlaces = enlacesDelEquipo(dependencias.origen, idioma, texto(equipo.token_invitacion, 'token_invitacion'), texto(equipo.token_gestion, 'token_gestion'));
	return correoC1({
		para: texto(equipo.contacto_correo, 'contacto_correo'),
		idioma,
		evento: dependencias.datosEvento[idioma].evento,
		equipo: { nombre: texto(equipo.nombre, 'nombre'), categoria: texto(equipo.categoria, 'categoria') },
		codigo: texto(equipo.codigo, 'codigo'),
		...enlaces,
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	});
}

/** C8: el enlace del panel, a quien creó el equipo. */
function construirC8DesdeLaFila(fila: Fila, dependencias: DependenciasReintentos): CorreoSaliente {
	if (!esFila(fila.equipo)) {
		throw new Error('La fila no tiene equipo.');
	}
	const equipo = fila.equipo;
	const idioma = idiomaDe(equipo.idioma);
	const { enlaceGestion } = enlacesDelEquipo(dependencias.origen, idioma, '', texto(equipo.token_gestion, 'token_gestion'));
	return correoC8({
		para: texto(equipo.contacto_correo, 'contacto_correo'),
		idioma,
		evento: dependencias.datosEvento[idioma].evento,
		equipo: { nombre: texto(equipo.nombre, 'nombre') },
		enlaceGestion,
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	});
}

/** C3: el recordatorio al tutor, con el enlace para verificar y cuándo se borrará la inscripción (FR-049). */
function construirC3DesdeLaFila(fila: Fila, dependencias: DependenciasReintentos): CorreoSaliente {
	if (!esFila(fila.equipo) || !esFila(fila.jugador) || !esFila(fila.verificacion)) {
		throw new Error('Faltan datos para el recordatorio.');
	}
	const jugador = fila.jugador;
	const idioma = idiomaDe(jugador.idioma);
	const para = texto(jugador.correo, 'correo');
	const { asunto, texto: cuerpo, html } = construirC3({
		idioma,
		evento: dependencias.datosEvento[idioma].evento,
		equipo: { nombre: texto(fila.equipo.nombre, 'nombre') },
		menor: { nombre: texto(jugador.nombre, 'nombre') },
		enlaceReanudacion: enlaceDeVerificacion(dependencias.origen, idioma, texto(fila.verificacion.token_reanudacion, 'token_reanudacion')),
		borradoEn: new Date(texto(fila.verificacion.borrado_en, 'borrado_en')),
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	});
	return { para, asunto, texto: cuerpo, html, responderA: dependencias.responderA };
}
