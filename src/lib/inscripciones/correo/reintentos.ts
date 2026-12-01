/**
 * Reintento de los correos pendientes, para la función programada (T070, research R7, FR-024).
 *
 * SOLO DE SERVIDOR. `reclamar_correos` → construir → enviar → `marcar_correo`. El envío y la marca son los de
 * `despachar` (el mismo que usa `POST /api/equipos` en el momento), así que un correo reintentado es el mismo
 * correo y se marca igual: error reintentable con espera creciente y `fallido` al quinto intento.
 *
 * Qué se reintenta lo decide `CONSTRUCTORES`: solo los tipos que ya tienen plantilla. Se piden por su nombre
 * a `reclamar_correos` (`p_tipos`), así que un correo sin plantilla (C4, hasta la US13) ni se reserva ni
 * gasta intentos. **C2 no está nunca**: su código en claro no se guarda y no se puede volver a construir
 * (research R7); si falla, la pantalla ofrece «Reenviar código».
 *
 * El resumen que devuelve solo lleva números y un código: ni destinatarios, ni nombres, ni códigos.
 */
import { enlacesDelEquipo } from '../enlaces-equipo.ts';
import type { Repositorio } from '../repositorio.ts';
import { correoC1 } from './c1.ts';
import { despachar } from './despachar.ts';
import type { IdiomaCorreo } from './plantillas.ts';
import type { CorreoSaliente, ProveedorCorreo } from './proveedor.ts';

/**
 * Correos por pasada. Cada uno espera como mucho 3 s (`despachar`) y se envían a la vez, así que la pasada
 * cabe de sobra en el tiempo de una función programada (30 s); lo que sobre se coge en la siguiente.
 */
const LIMITE_POR_PASADA = 10;

const IDIOMAS: readonly IdiomaCorreo[] = ['ca', 'es'];

export interface DependenciasReintentos {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	/** URL de producción de la web (`URL` de Netlify). */
	origen: string;
	/** Correo público de contacto de Montca (`CORREO_RESPONDER_A`). */
	responderA: string;
	/** Nombre del evento para la marca, en cada idioma. */
	eventos: Record<IdiomaCorreo, string>;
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

type Fila = Record<string, unknown>;
type Constructor = (fila: Fila, dependencias: DependenciasReintentos) => CorreoSaliente;

/** Una entrada por tipo con plantilla. C3 a C8 se añaden aquí con la tarea de cada uno. */
const CONSTRUCTORES: Readonly<Record<string, Constructor>> = {
	C1: construirC1DesdeLaFila,
};

/** Los tipos que se piden a `reclamar_correos`. */
export const TIPOS_QUE_SE_REINTENTAN: readonly string[] = Object.keys(CONSTRUCTORES);

export async function reintentarCorreos(dependencias: DependenciasReintentos): Promise<ResumenReintentos> {
	const reclamo = await dependencias.repositorio.reclamar_correos({
		p_limite: dependencias.limite ?? LIMITE_POR_PASADA,
		p_tipos: TIPOS_QUE_SE_REINTENTAN,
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
	const constructor = typeof fila.tipo === 'string' ? CONSTRUCTORES[fila.tipo] : undefined;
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

function esFila(valor: unknown): valor is Fila {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Un texto que tiene que estar: si falta, el correo no se construye (y se marca con error). */
function texto(valor: unknown, campo: string): string {
	if (typeof valor !== 'string' || valor.trim() === '') {
		throw new Error(`La fila no tiene «${campo}».`);
	}
	return valor;
}

function construirC1DesdeLaFila(fila: Fila, dependencias: DependenciasReintentos): CorreoSaliente {
	if (!esFila(fila.equipo)) {
		throw new Error('La fila no tiene equipo.');
	}
	const equipo = fila.equipo;
	const idioma = IDIOMAS.find((candidato) => candidato === equipo.idioma);
	if (idioma === undefined) {
		throw new Error('La fila tiene un idioma que no existe.');
	}
	const enlaces = enlacesDelEquipo(dependencias.origen, idioma, texto(equipo.token_invitacion, 'token_invitacion'), texto(equipo.token_gestion, 'token_gestion'));
	return correoC1({
		para: texto(equipo.contacto_correo, 'contacto_correo'),
		idioma,
		evento: dependencias.eventos[idioma],
		equipo: { nombre: texto(equipo.nombre, 'nombre'), categoria: texto(equipo.categoria, 'categoria') },
		codigo: texto(equipo.codigo, 'codigo'),
		...enlaces,
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	});
}
