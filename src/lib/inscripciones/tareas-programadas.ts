/**
 * Tareas de la función programada (`netlify/functions/tareas-programadas.mts`), escritas aquí para probarlas
 * sin Netlify: encolar los recordatorios C3 (T129, FR-049) y reintentar los correos (T070, research R7) y avisar a los
 * webmasters cuando llega una fecha de borrado (T181, FR-081).
 *
 * SOLO DE SERVIDOR. Una tarea nunca lanza: la función programada no tiene a quién responder, y una excepción
 * sin control solo dejaría una traza con datos personales. Deja una línea de registro con los tres campos de
 * FR-091 (endpoint, código de error, duración) y nada más.
 */
import { leerConfiguracion } from './configuracion.ts';
import type { Entorno } from './codigos.ts';
import { enviarConLimite, TIEMPO_MAXIMO_ENVIO_MS } from './correo/despachar.ts';
import { construirAvisoBorrado } from './correo/plantillas.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from './correo/proveedor.ts';
import { reintentarCorreos, type ResumenReintentos } from './correo/reintentos.ts';
import { escribirRegistro, type RegistroTecnico } from './http.ts';
import { repositorioSupabase, type Repositorio } from './repositorio.ts';
import type { TextosLegales } from './textos-legales.ts';

export const ENDPOINT_REINTENTOS = 'tarea:reintentar_correos';
export const ENDPOINT_RECORDATORIOS = 'tarea:encolar_recordatorios';
export const ENDPOINT_AVISOS_BORRADO = 'tarea:avisos_borrado';

export interface OpcionesRecordatorios {
	/** Solo para las pruebas: por defecto, el de Supabase con la configuración del entorno. */
	repositorio?: Repositorio;
	registrar?: (linea: RegistroTecnico) => void;
}

/** Encola un C3 por cada inscripción que lleva 24 horas sin verificar. Quién lo recibe lo decide la base. */
export async function encolarRecordatorios(entorno: Entorno, opciones: OpcionesRecordatorios = {}): Promise<void> {
	const registrar = opciones.registrar ?? escribirRegistro;
	const inicio = performance.now();
	let error: string | null = null;
	try {
		const lectura = leerConfiguracion(entorno, {});
		if (!lectura.ok) {
			error = 'no_disponible';
		} else {
			const { configuracion } = lectura;
			const repositorio = opciones.repositorio ?? repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio });
			const resultado = await repositorio.encolar_recordatorios({});
			error = resultado.ok ? null : resultado.error;
		}
	} catch {
		error = 'error_interno';
	}
	registrar({ endpoint: ENDPOINT_RECORDATORIOS, error, duracionMs: Math.round(performance.now() - inicio) });
}

export interface OpcionesReintentoPendientes {
	/** Perezoso: un JSON legal roto lanza al leerlo y la tarea lo registra en vez de lanzar. */
	textosLegales: () => TextosLegales;
	/** Identificador del torneo: la clave de `datosEvento` en el JSON legal. */
	torneo: string;
	/** URL de producción de la web (`URL` de Netlify). */
	origen: string;
	/** Solo para las pruebas: por defecto, el de Supabase con la configuración del entorno. */
	repositorio?: Repositorio;
	/** Solo para las pruebas: por defecto, el que dice `CORREO_PROVEEDOR`. */
	proveedor?: ProveedorCorreo;
	registrar?: (linea: RegistroTecnico) => void;
}

/**
 * Reintenta los correos pendientes. Devuelve el resumen, o `null` si no se pudo ni empezar (configuración
 * incompleta o un fallo inesperado); en los dos casos queda registrado el código y no se lanza nada.
 */
export async function reintentarCorreosPendientes(
	entorno: Entorno,
	opciones: OpcionesReintentoPendientes,
): Promise<ResumenReintentos | null> {
	const registrar = opciones.registrar ?? escribirRegistro;
	const inicio = performance.now();
	let resumen: ResumenReintentos | null = null;
	let error: string | null = null;
	try {
		const lectura = leerConfiguracion(entorno, { correo: true });
		if (!lectura.ok || lectura.configuracion.correo === null) {
			// El resultado de fallo solo lleva los nombres de lo que falta; ni siquiera eso se registra.
			error = 'no_disponible';
		} else {
			const { configuracion } = lectura;
			const datosEvento = opciones.textosLegales().datosEvento[opciones.torneo];
			if (datosEvento === undefined) {
				throw new Error(`El JSON legal no tiene datos del evento «${opciones.torneo}».`);
			}
			resumen = await reintentarCorreos({
				repositorio: opciones.repositorio ?? repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo!),
				origen: opciones.origen,
				responderA: configuracion.correo!.responderA,
				iban: configuracion.iban,
				datosEvento,
			});
			error = resumen.fallo;
		}
	} catch {
		// El texto de la excepción podría llevar datos personales: solo se guarda el código.
		resumen = null;
		error = 'error_interno';
	}
	registrar({ endpoint: ENDPOINT_REINTENTOS, error, duracionMs: Math.round(performance.now() - inicio) });
	return resumen;
}

/**
 * El aviso de borrado, sin cola: `avisos_borrado_vencidos` → enviar a cada webmaster → `marcar_aviso_borrado`. Se marca
 * solo si salió a todos: si falla alguno, la siguiente pasada lo repite entero (quien ya lo recibió lo recibe otra
 * vez, que es preferible a que alguien no se entere).
 */
export async function enviarAvisosDeBorrado(entorno: Entorno, opciones: OpcionesReintentoPendientes): Promise<void> {
	const registrar = opciones.registrar ?? escribirRegistro;
	const inicio = performance.now();
	let error: string | null = null;
	try {
		const lectura = leerConfiguracion(entorno, { correo: true });
		if (!lectura.ok || lectura.configuracion.correo === null) {
			error = 'no_disponible';
		} else {
			const { configuracion } = lectura;
			const correo = lectura.configuracion.correo;
			const repositorio = opciones.repositorio ?? repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio });
			const vencidos = await repositorio.avisos_borrado_vencidos({ p_torneo: opciones.torneo });
			if (!vencidos.ok) {
				error = vencidos.error;
			} else {
				const avisos = Array.isArray(vencidos.avisos) ? (vencidos.avisos as Array<{ tipo?: unknown; fecha?: unknown; correos?: unknown }>) : [];
				for (const aviso of avisos) {
					const destinatarios = Array.isArray(aviso.correos) ? aviso.correos.filter((valor): valor is string => typeof valor === 'string') : [];
					if ((aviso.tipo !== 'inscripciones' && aviso.tipo !== 'registros') || destinatarios.length === 0) {
						error = 'aviso_sin_destinatario';
						continue;
					}
					const datosEvento = opciones.textosLegales().datosEvento[opciones.torneo];
					if (datosEvento === undefined) {
						throw new Error(`El JSON legal no tiene datos del evento «${opciones.torneo}».`);
					}
					const { asunto, texto, html } = construirAvisoBorrado({
						tipo: aviso.tipo,
						evento: datosEvento.ca.evento,
						desde: new Date(String(aviso.fecha)),
						urlBase: opciones.origen,
						responderA: correo.responderA,
					});
					const proveedor = opciones.proveedor ?? crearProveedorCorreo(correo);
					const envios = await Promise.all(
						destinatarios.map((para) => enviarConLimite(proveedor, { para, asunto, texto, html, responderA: correo.responderA }, TIEMPO_MAXIMO_ENVIO_MS)),
					);
					if (envios.some((envio) => !envio.ok)) {
						error = 'envio_fallido';
						continue;
					}
					const marcado = await repositorio.marcar_aviso_borrado({ p_torneo: opciones.torneo, p_tipo: aviso.tipo });
					if (!marcado.ok) {
						error = marcado.error;
					}
				}
			}
		}
	} catch {
		error = 'error_interno';
	}
	registrar({ endpoint: ENDPOINT_AVISOS_BORRADO, error, duracionMs: Math.round(performance.now() - inicio) });
}
