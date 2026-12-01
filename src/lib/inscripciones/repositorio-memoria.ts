/**
 * Repositorio falso en memoria para los tests de casos de uso (T030). No es una base de datos:
 * devuelve lo que cada prueba prepara para cada RPC y guarda las llamadas para comprobarlas.
 *
 * Una RPC sin respuesta preparada lanza: así una prueba no pasa por casualidad con una respuesta
 * inventada.
 */
import { NOMBRES_RPC, type NombreRpc, type ParametrosRpc, type Repositorio, type ResultadoRpc } from './repositorio.ts';

export type RespuestaPreparada = ResultadoRpc | ((parametros: ParametrosRpc) => ResultadoRpc | Promise<ResultadoRpc>);

export interface LlamadaRegistrada {
	nombre: NombreRpc;
	parametros: ParametrosRpc;
}

export function repositorioEnMemoria(respuestas: Partial<Record<NombreRpc, RespuestaPreparada>>): {
	repositorio: Repositorio;
	llamadas: LlamadaRegistrada[];
} {
	const llamadas: LlamadaRegistrada[] = [];
	const operaciones = {} as Record<NombreRpc, Repositorio[NombreRpc]>;
	for (const nombre of NOMBRES_RPC) {
		operaciones[nombre] = async (parametros = {}) => {
			llamadas.push({ nombre, parametros });
			const respuesta = respuestas[nombre];
			if (respuesta === undefined) {
				throw new Error(`El repositorio en memoria no tiene respuesta preparada para ${nombre}.`);
			}
			return typeof respuesta === 'function' ? respuesta(parametros) : respuesta;
		};
	}
	return { repositorio: operaciones, llamadas };
}
