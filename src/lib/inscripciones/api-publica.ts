/**
 * Reparto de rutas de la API pública (`netlify/functions/api-publica.mts`, contracts/api-publica.md).
 *
 * ESQUELETO: reparte por ruta, responde `404` (ruta desconocida), `405` (no es `POST`), `503`
 * (falta configuración o IP), `400` (cuerpo mal formado) y `501` mientras la ruta no tenga caso de
 * uso. Todavía no habla con la base. Cada caso de uso se enchufa en `casos` cuando exista.
 *
 * La IP en claro no sale de aquí: el caso de uso solo recibe `HMAC-SHA-256(IP, IP_HASH_PEPPER)`
 * (research R4). El registro técnico lleva el nombre de la ruta, el código de error y la duración
 * (FR-091).
 */
import { hashearIp, type Entorno } from './codigos.ts';
import { leerConfiguracion, type Configuracion, type Requisitos } from './configuracion.ts';
import { conRegistro, leerCuerpoJson, metodoNoPermitido, noDisponible, noEncontrada, noImplementado } from './http.ts';

/** Lo único que las Functions necesitan del `Context` de Netlify. */
export interface ContextoApi {
	/** IP del cliente (`context.ip`). */
	ip: string;
	/** `context.waitUntil`: la Function sigue viva hasta que acabe la promesa, con la respuesta ya dada. */
	waitUntil?: (promesa: Promise<unknown>) => void;
}

/** Lo que recibe un caso de uso: nunca la IP en claro. */
export interface PeticionApi {
	ruta: string;
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`. */
	ipHash: string;
	configuracion: Configuracion;
	/** Para dejar trabajo para después de responder; solo si el entorno lo permite. */
	enSegundoPlano?: (promesa: Promise<unknown>) => void;
}

export type CasoDeUso = (peticion: PeticionApi) => Promise<Response>;

export interface OpcionesApi {
	entorno: Entorno;
	casos?: Readonly<Record<string, CasoDeUso>>;
}

/**
 * Rutas bajo `/api/` y qué configuración exige cada una. `iban`: los cuatro endpoints que crean o
 * completan una inscripción responden `503` sin IBAN (api-publica.md). `correo`: los que envían
 * correo necesitan proveedor (supuesto del esqueleto: sin proveedor no se guarda algo que luego no
 * se pueda avisar).
 */
export const RUTAS_PUBLICAS: Readonly<Record<string, Requisitos>> = {
	equipos: { iban: true, correo: true },
	acceso: {},
	'jugadores/adulto': { iban: true, correo: true },
	'inscripciones/menor': { iban: true, correo: true },
	'inscripciones/menor/verificar': { iban: true, correo: true },
	'inscripciones/menor/reenviar': { correo: true },
	'inscripciones/menor/estado': {},
	'gestion/panel': {},
	'gestion/recuperar': { correo: true },
};

const PREFIJO = '/api/';
/** En el registro no se copia una ruta desconocida: la escribe quien sea. */
const ENDPOINT_DESCONOCIDO = 'desconocido';

function rutaDe(peticion: Request): string | null {
	const { pathname } = new URL(peticion.url);
	if (!pathname.startsWith(PREFIJO)) {
		return null;
	}
	const ruta = pathname.slice(PREFIJO.length).replace(/\/+$/, '');
	return Object.hasOwn(RUTAS_PUBLICAS, ruta) ? ruta : null;
}

export async function manejarApiPublica(
	peticion: Request,
	contexto: ContextoApi,
	opciones: OpcionesApi,
): Promise<Response> {
	const ruta = rutaDe(peticion);
	return conRegistro(ruta ?? ENDPOINT_DESCONOCIDO, async () => {
		if (ruta === null) {
			return noEncontrada();
		}
		if (peticion.method !== 'POST') {
			return metodoNoPermitido();
		}
		const resultado = leerConfiguracion(opciones.entorno, RUTAS_PUBLICAS[ruta]);
		if (!resultado.ok || contexto.ip.trim() === '') {
			return noDisponible();
		}
		const cuerpo = await leerCuerpoJson(peticion);
		if (!cuerpo.ok) {
			return cuerpo.respuesta;
		}
		const caso = opciones.casos?.[ruta];
		if (caso === undefined) {
			return noImplementado();
		}
		return caso({
			ruta,
			cuerpo: cuerpo.cuerpo,
			ipHash: hashearIp(contexto.ip, opciones.entorno),
			configuracion: resultado.configuracion,
			enSegundoPlano: contexto.waitUntil,
		});
	});
}
