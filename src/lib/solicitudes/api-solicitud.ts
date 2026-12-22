/**
 * `POST /api/solicitud`: recibe el formulario de solicitudes y lo reenvía al Apps Script de Montca
 * (spec 003, contracts/api-solicitud.md, D1).
 *
 * SOLO DE SERVIDOR. La URL del Apps Script y el secreto viven en variables de Netlify y nunca llegan al
 * navegador. La IP en claro no sale de aquí: al script le llega su HMAC con `IP_HASH_PEPPER`, que usa
 * para el límite de 5 solicitudes por hora (G1).
 *
 * Responde en JSON si el navegador envió JSON (con JavaScript) y con una redirección 303 si llegó un
 * formulario normal (sin JavaScript, D15).
 */
import type { Idioma } from '../../components/textos-navegacion.ts';
import { hashearIp, type Entorno } from '../inscripciones/codigos.ts';
import { datosMalFormados, errorDeNegocio, exito, leerTextoLimitado, metodoNoPermitido, noDisponible } from '../inscripciones/http.ts';
import { limitarTiempo } from '../tiempo-maximo.ts';
import { LIMITES, nombreActividad, nombreTipo } from './catalogo.ts';
import { validarSolicitud, type DatosSolicitud } from './validacion.ts';

/** Tiempo máximo de la llamada al Apps Script (research R5). Sin reintentos: duplicaría la fila. */
const TIEMPO_MAXIMO_SCRIPT_MS = 8000;
const CAMPO_TRAMPA = 'sitio_web';
const CAMPO_TIEMPO = 'ms';

const PAGINA_GRACIAS: Record<Idioma, string> = { ca: '/contacte/gracies/', es: '/es/contacte/gracias/' };
const PAGINA_ERROR: Record<Idioma, string> = { ca: '/contacte/error/', es: '/es/contacte/error/' };

export type ResultadoSolicitud = 'ok' | 'antispam' | 'datos_no_validos' | 'cuerpo_no_valido' | 'limite_intentos' | 'no_disponible' | 'metodo_no_permitido';

/** Línea del registro técnico: nunca el cuerpo, la IP, el hash, el secreto ni la URL del script (FR-027). */
export interface RegistroSolicitud {
	endpoint: 'solicitud';
	resultado: ResultadoSolicitud;
	duracionMs: number;
}

export interface OpcionesSolicitud {
	entorno: Entorno;
	/** La versión de la política vigente (`textos-legales.generated.json`), que se guarda con la fila. */
	versionPrivacidad: string;
	fetch?: typeof fetch;
	registrar?: (linea: RegistroSolicitud) => void;
}

interface Salida {
	resultado: ResultadoSolicitud;
	respuestaJson: Response;
}

/** Recibe la petición del navegador y devuelve la respuesta, con una línea de registro. */
export async function manejarSolicitud(peticion: Request, contexto: { ip: string }, opciones: OpcionesSolicitud): Promise<Response> {
	const inicio = performance.now();
	const registrar = opciones.registrar ?? ((linea: RegistroSolicitud) => console.log(JSON.stringify(linea)));
	const esJson = (peticion.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json');

	let idioma: Idioma = 'ca';
	let salida: Salida;
	if (peticion.method !== 'POST') {
		salida = { resultado: 'metodo_no_permitido', respuestaJson: metodoNoPermitido() };
	} else {
		const entrada = await leerEntrada(peticion, esJson);
		if (entrada === null) {
			salida = { resultado: 'cuerpo_no_valido', respuestaJson: errorDeNegocio('cuerpo_no_valido') };
		} else {
			idioma = entrada.idioma === 'es' ? 'es' : 'ca';
			salida = await procesar(entrada, contexto.ip, opciones);
		}
	}

	registrar({ endpoint: 'solicitud', resultado: salida.resultado, duracionMs: Math.round(performance.now() - inicio) });
	if (esJson || salida.resultado === 'metodo_no_permitido') {
		return salida.respuestaJson;
	}
	const exitosa = salida.resultado === 'ok' || salida.resultado === 'antispam';
	return redirigir(exitosa ? PAGINA_GRACIAS[idioma] : PAGINA_ERROR[idioma]);
}

async function procesar(entrada: Record<string, unknown>, ip: string, opciones: OpcionesSolicitud): Promise<Salida> {
	if (esSpam(entrada)) {
		// Se responde como si hubiera ido bien: un robot no aprende nada (US6).
		return { resultado: 'antispam', respuestaJson: exito() };
	}
	const validacion = validarSolicitud(entrada);
	if (!validacion.ok) {
		return { resultado: 'datos_no_validos', respuestaJson: datosMalFormados(validacion.campos) };
	}

	const url = (opciones.entorno.SOLICITUDES_APPS_SCRIPT_URL ?? '').trim();
	const secreto = (opciones.entorno.SOLICITUDES_SECRETO ?? '').trim();
	const pimienta = (opciones.entorno.IP_HASH_PEPPER ?? '').trim();
	if (url === '' || secreto === '' || pimienta === '' || ip.trim() === '') {
		return { resultado: 'no_disponible', respuestaJson: noDisponible() };
	}

	const cuerpo = {
		secreto,
		ipHash: hashearIp(ip, opciones.entorno),
		solicitud: solicitudParaElScript(validacion.datos, opciones.versionPrivacidad),
	};
	const respuesta = await llamarAlScript(url, cuerpo, opciones.fetch ?? fetch);
	if (respuesta === 'ok') {
		return { resultado: 'ok', respuestaJson: exito() };
	}
	if (respuesta === 'limite_intentos') {
		return { resultado: 'limite_intentos', respuestaJson: errorDeNegocio('limite_intentos') };
	}
	return { resultado: 'no_disponible', respuestaJson: noDisponible() };
}

/** Lee el cuerpo (JSON o formulario normal) como un objeto de campos, o `null` si no se puede. */
async function leerEntrada(peticion: Request, esJson: boolean): Promise<Record<string, unknown> | null> {
	const texto = await leerTextoLimitado(peticion);
	if (texto === null) {
		return null;
	}
	if (!esJson) {
		return Object.fromEntries(new URLSearchParams(texto));
	}
	try {
		const valor: unknown = JSON.parse(texto);
		return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
	} catch {
		// JSON roto: es una petición mal hecha, no un fallo nuestro.
		return null;
	}
}

/**
 * El campo trampa relleno, o un envío con JavaScript hecho en menos de 3 s. Sin JavaScript no llega el
 * tiempo y no se comprueba (research R3). Un tiempo que no es un número no es de nuestro script: se ignora.
 */
function esSpam(entrada: Record<string, unknown>): boolean {
	const trampa = entrada[CAMPO_TRAMPA];
	if (typeof trampa === 'string' && trampa.trim() !== '') {
		return true;
	}
	const tiempo = entrada[CAMPO_TIEMPO];
	if (tiempo === undefined || tiempo === null || tiempo === '') {
		return false;
	}
	const ms = Number(tiempo);
	return Number.isFinite(ms) && ms < LIMITES.tiempoMinimoMs;
}

function solicitudParaElScript(datos: DatosSolicitud, versionPrivacidad: string) {
	return {
		tipo: datos.tipo,
		tipoNombre: nombreTipo(datos.tipo, 'ca'),
		nombre: datos.nombre,
		correo: datos.correo,
		telefono: datos.telefono,
		entidad: datos.entidad,
		personas: datos.personas,
		edades: datos.edades,
		fecha: datos.fecha,
		actividad: datos.actividad,
		actividadNombre: nombreActividad(datos.actividad, 'ca'),
		mensaje: datos.mensaje,
		idioma: datos.idioma,
		versionPrivacidad,
	};
}

/**
 * Llama al Apps Script una sola vez. Devuelve `ok`, `limite_intentos` o `fallo` para cualquier otra cosa:
 * caído, lento, una página HTML de Google, el secreto rechazado o la fila sin guardar (contracts/apps-script.md).
 */
async function llamarAlScript(url: string, cuerpo: object, llamar: typeof fetch): Promise<'ok' | 'limite_intentos' | 'fallo'> {
	const tiempo = limitarTiempo(TIEMPO_MAXIMO_SCRIPT_MS);
	let valor: unknown;
	try {
		const respuesta = await llamar(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(cuerpo),
			redirect: 'follow',
			signal: tiempo.signal,
		});
		if (respuesta.status !== 200) {
			return 'fallo';
		}
		valor = await respuesta.json();
	} catch {
		// Red caída, tiempo agotado o una respuesta que no es JSON: no se sabe si se guardó, y no se reintenta.
		return 'fallo';
	} finally {
		tiempo.cancelar();
	}
	if (typeof valor !== 'object' || valor === null) {
		return 'fallo';
	}
	const resultado = valor as { ok?: unknown; error?: unknown };
	if (resultado.ok === true) {
		return 'ok';
	}
	return resultado.error === 'limite_intentos' ? 'limite_intentos' : 'fallo';
}

function redirigir(ruta: string): Response {
	return new Response(null, { status: 303, headers: { location: ruta, 'cache-control': 'no-store' } });
}
