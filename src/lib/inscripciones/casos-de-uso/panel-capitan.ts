/**
 * Caso de uso «panel del capitán» (`POST /api/gestion/panel`, T188, US20, FR-073, FR-074, contracts/api-publica.md).
 *
 * SOLO DE SERVIDOR. Entra con el token de gestión y pregunta a `panel_capitan`; no cambia nada y no lleva límite
 * por IP (el token es de 128 bits, research R4). La respuesta es una lista blanca: del equipo, el nombre, la
 * categoría, el estado, el código y el enlace de invitación; de cada jugador, el nombre y el estado; los números
 * del mínimo y el máximo, el cierre y si las inscripciones siguen abiertas. Lo demás que devolviera la base no
 * sale de aquí. El enlace de invitación va en el idioma de la página que lo pide.
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { enlacesDelEquipo } from '../enlaces-equipo.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { IDIOMAS, esObjeto, leerToken, type IdiomaPeticion } from '../lectura-peticion.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';

export interface DependenciasPanelCapitan {
	repositorio: Repositorio;
	/** Origen público de la web (`URL` de Netlify), para el enlace de invitación. */
	origen: string;
}

const ESTADOS_DE_EQUIPO = new Set(['creado', 'inscrito', 'completo']);
const ESTADOS_DE_JUGADOR = new Set(['pendiente_verificacion', 'inscrito_pendiente_pago', 'pagado']);

interface Jugador {
	nombre: string;
	estado: string;
}

/** Los jugadores solo con su nombre y su estado, o `null` si alguno no tiene la forma del contrato. */
function leerJugadores(valor: unknown): Jugador[] | null {
	if (!Array.isArray(valor)) {
		return null;
	}
	const jugadores: Jugador[] = [];
	for (const jugador of valor as unknown[]) {
		if (!esObjeto(jugador) || typeof jugador.nombre !== 'string' || typeof jugador.estado !== 'string'
			|| !ESTADOS_DE_JUGADOR.has(jugador.estado)) {
			return null;
		}
		jugadores.push({ nombre: jugador.nombre, estado: jugador.estado });
	}
	return jugadores;
}

/** La respuesta de la RPC como la ve la interfaz, o `null` si no tiene la forma del contrato. */
function aRespuesta(rpc: Record<string, unknown>, idioma: IdiomaPeticion, origen: string): Record<string, unknown> | null {
	const { equipo, minimo, maximo, faltan, quedan, cierre_efectivo: cierre, inscripciones_abiertas: abiertas } = rpc;
	const jugadores = leerJugadores(rpc.jugadores);
	if (!esObjeto(equipo) || jugadores === null) {
		return null;
	}
	const { nombre, categoria, estado, codigo, token_invitacion: invitacion } = equipo;
	const token = leerToken(invitacion);
	if (typeof nombre !== 'string' || typeof categoria !== 'string' || typeof estado !== 'string'
		|| !ESTADOS_DE_EQUIPO.has(estado) || typeof codigo !== 'string' || token === null) {
		return null;
	}
	if (![minimo, maximo, faltan, quedan].every((numero) => Number.isInteger(numero))
		|| typeof cierre !== 'string' || typeof abiertas !== 'boolean') {
		return null;
	}
	// El token de gestión no se usa aquí: solo se toma el enlace de invitación.
	const { enlaceInvitacion } = enlacesDelEquipo(origen, idioma, token, '');
	return {
		equipo: { nombre, categoria, estado, codigo, enlaceInvitacion },
		cierreEfectivo: cierre,
		inscripcionesAbiertas: abiertas,
		jugadores,
		minimo,
		maximo,
		faltanParaMinimo: faltan,
		plazasLibres: quedan,
	};
}

/** `POST /api/gestion/panel`: ver la cabecera del archivo. */
export async function panelCapitan(
	entrada: { cuerpo: Record<string, unknown> },
	dependencias: DependenciasPanelCapitan,
): Promise<Response> {
	if (entrada.cuerpo.token === undefined) {
		return datosMalFormados({ token: 'obligatorio' });
	}
	const idioma = IDIOMAS.find((candidato) => candidato === entrada.cuerpo.idioma);
	if (idioma === undefined) {
		return datosMalFormados({ idioma: 'formato' });
	}
	const token = leerToken(entrada.cuerpo.token);
	if (token === null) {
		return errorDeNegocio('enlace_no_valido');
	}
	const rpc = await dependencias.repositorio.panel_capitan({ p_token_gestion: token });
	if (!rpc.ok) {
		return rpc.error === 'enlace_no_valido' ? errorDeNegocio(rpc.error) : noDisponible();
	}
	const respuesta = aRespuesta(rpc, idioma, dependencias.origen);
	return respuesta === null ? noDisponible() : exito(respuesta);
}

/** El caso de uso listo para `manejarApiPublica`. */
export function casoPanelCapitan(opciones: { origen: string }): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		return panelCapitan(
			{ cuerpo: peticion.cuerpo },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				origen: opciones.origen,
			},
		);
	};
}
