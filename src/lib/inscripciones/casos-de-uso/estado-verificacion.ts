/**
 * Caso de uso «estado del enlace de verificación» (`POST /api/inscripciones/menor/estado`, T130, US11,
 * contracts/api-publica.md, FR-104). Lo llama S6 al cargar.
 *
 * SOLO DE SERVIDOR. Cuenta el intento por IP (`estado_verificacion`, 10 cada 10 minutos) y consulta. No cambia
 * nada. La respuesta es una lista blanca: el estado y el nombre y la categoría del equipo, nada más.
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { esObjeto, leerToken } from '../lectura-peticion.ts';
import { contarIntento } from '../limite-intentos.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';

export interface DependenciasEstadoVerificacion {
	repositorio: Repositorio;
}

export interface EntradaEstadoVerificacion {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'estado_verificacion';
const ESTADOS = new Set(['pendiente', 'bloqueado', 'caducado', 'sustituido', 'verificado']);

/** `POST /api/inscripciones/menor/estado`: ver la cabecera del archivo. */
export async function estadoVerificacion(
	entrada: EntradaEstadoVerificacion,
	dependencias: DependenciasEstadoVerificacion,
): Promise<Response> {
	if (entrada.cuerpo.tokenReanudacion === undefined) {
		return datosMalFormados({ tokenReanudacion: 'obligatorio' });
	}
	const token = leerToken(entrada.cuerpo.tokenReanudacion);
	if (token === null) {
		return errorDeNegocio('enlace_no_valido');
	}
	const frenado = await contarIntento(dependencias.repositorio, entrada.ipHash, ACCION_LIMITE);
	if (frenado !== null) {
		return frenado;
	}

	const rpc = await dependencias.repositorio.estado_verificacion({ p_token_reanudacion: token });
	if (!rpc.ok) {
		return rpc.error === 'enlace_no_valido' ? errorDeNegocio(rpc.error) : noDisponible();
	}
	const { estado, equipo } = rpc;
	if (typeof estado !== 'string' || !ESTADOS.has(estado) || !esObjeto(equipo)
		|| typeof equipo.nombre !== 'string' || typeof equipo.categoria !== 'string') {
		return noDisponible();
	}
	return exito({ estado, equipo: { nombre: equipo.nombre, categoria: equipo.categoria } });
}

/** El caso de uso listo para `manejarApiPublica`. */
export function casoEstadoVerificacion(): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		return estadoVerificacion(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{ repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }) },
		);
	};
}
