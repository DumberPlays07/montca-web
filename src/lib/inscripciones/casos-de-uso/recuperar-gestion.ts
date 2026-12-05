/**
 * Caso de uso «recuperar el enlace de gestión» (`POST /api/gestion/recuperar`, T188, US20 crit. 8, FR-075).
 *
 * SOLO DE SERVIDOR. Con el código del equipo y el correo con el que se creó. Los datos mal formados son un `400`
 * y no gastan intento; lo demás cuenta (`recuperar_gestion`, 5 cada 10 minutos por IP) y pregunta a la base.
 * La respuesta es **siempre** `200 { ok: true }`, coincidan o no, y C8 sale solo al correo guardado, en el idioma
 * del equipo (el mismo correo que mandaría el reintento).
 *
 * C8 se envía **después de responder** (`enSegundoPlano`, el `waitUntil` de Netlify): si la respuesta esperase al
 * envío, tardar más delataría que el código y el correo coinciden. Si no sale, queda en la cola.
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { correoC8 } from '../correo/c8.ts';
import { despachar } from '../correo/despachar.ts';
import { esFila, idiomaDe, texto } from '../correo/fila.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from '../correo/proveedor.ts';
import { enlacesDelEquipo } from '../enlaces-equipo.ts';
import { datosMalFormados, exito, noDisponible } from '../http.ts';
import { IDIOMAS, cadena, leerCorreo, type Campos } from '../lectura-peticion.ts';
import { contarIntento } from '../limite-intentos.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';
import type { TextosLegales } from '../textos-legales.ts';

export interface DependenciasRecuperarGestion {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify), para el enlace de C8. */
	origen: string;
	responderA: string;
	/** Deja el envío para después de responder. Sin él, se espera al envío. */
	enSegundoPlano?: (promesa: Promise<unknown>) => void;
}

export interface EntradaRecuperarGestion {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'recuperar_gestion';
const FORMATO_CODIGO = /^[0-9]{6}$/;
const ESPACIOS = /\s/g;

function leerCodigo(valor: unknown, campos: Campos): string | null {
	const codigo = cadena(valor).replace(ESPACIOS, '');
	if (FORMATO_CODIGO.test(codigo)) {
		return codigo;
	}
	campos.codigo = codigo === '' ? 'obligatorio' : 'formato';
	return null;
}

/** C8 de la fila que ha encolado la base. `despachar` nunca lanza: si no sale, lo reintenta la función programada. */
async function enviarC8(rpc: Record<string, unknown>, dependencias: DependenciasRecuperarGestion): Promise<void> {
	const filas = Array.isArray(rpc.correos) ? (rpc.correos as unknown[]).filter(esFila) : [];
	const fila = filas.find((candidata) => candidata.tipo === 'C8' && typeof candidata.id === 'string');
	if (fila === undefined) {
		return;
	}
	await despachar({
		repositorio: dependencias.repositorio,
		proveedor: dependencias.proveedor,
		id: fila.id as string,
		construir: () => {
			if (!esFila(rpc.equipo)) {
				throw new Error('Faltan los datos del equipo para C8.');
			}
			const idioma = idiomaDe(rpc.equipo.idioma);
			const { enlaceGestion } = enlacesDelEquipo(dependencias.origen, idioma, '', texto(rpc.equipo.token_gestion, 'token_gestion'));
			return correoC8({
				para: texto(rpc.equipo.contacto_correo, 'contacto_correo'),
				idioma,
				evento: dependencias.textosLegales.datosEvento[dependencias.torneo][idioma].evento,
				equipo: { nombre: texto(rpc.equipo.nombre, 'nombre') },
				enlaceGestion,
				urlBase: dependencias.origen,
				responderA: dependencias.responderA,
			});
		},
	});
}

/** `POST /api/gestion/recuperar`: ver la cabecera del archivo. */
export async function recuperarGestion(
	entrada: EntradaRecuperarGestion,
	dependencias: DependenciasRecuperarGestion,
): Promise<Response> {
	const campos: Campos = {};
	const codigo = leerCodigo(entrada.cuerpo.codigo, campos);
	const correo = leerCorreo(entrada.cuerpo.correo, 'correo', campos);
	if (!IDIOMAS.some((candidato) => candidato === entrada.cuerpo.idioma)) {
		campos.idioma = 'formato';
	}
	if (codigo === null || correo === null || Object.keys(campos).length > 0) {
		return datosMalFormados(campos);
	}
	const frenado = await contarIntento(dependencias.repositorio, entrada.ipHash, ACCION_LIMITE);
	if (frenado !== null) {
		return frenado;
	}
	const rpc = await dependencias.repositorio.recuperar_gestion({ p_codigo: codigo, p_correo: correo });
	if (!rpc.ok) {
		return noDisponible();
	}
	const envio = enviarC8(rpc, dependencias);
	if (dependencias.enSegundoPlano === undefined) {
		await envio;
	} else {
		dependencias.enSegundoPlano(envio);
	}
	return exito({});
}

export interface OpcionesCasoRecuperarGestion {
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify). */
	origen: string;
	/** Solo para las pruebas: un proveedor que la prueba puede leer. */
	proveedor?: ProveedorCorreo;
}

/** El caso de uso listo para `manejarApiPublica`. */
export function casoRecuperarGestion(opciones: OpcionesCasoRecuperarGestion): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null) {
			return noDisponible();
		}
		return recuperarGestion(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				origen: opciones.origen,
				responderA: configuracion.correo.responderA,
				enSegundoPlano: peticion.enSegundoPlano,
			},
		);
	};
}
