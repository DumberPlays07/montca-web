/**
 * Caso de uso «enviar un código nuevo» (`POST /api/inscripciones/menor/reenviar`, T130, US11,
 * contracts/api-publica.md, FR-047, FR-048, FR-107).
 *
 * SOLO DE SERVIDOR. Cuenta el intento por IP (`reenviar_codigo`, 10 por hora), genera un código, manda a la base
 * **solo su HMAC** y envía C2 al momento y sin reintento (el código en claro no se guarda, research R7). El idioma
 * de C2 es el de la petición. La respuesta lleva solo la caducidad del código nuevo: ni el código ni el correo.
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { generarCodigoVerificacion, hashearCodigoVerificacion, type Entorno } from '../codigos.ts';
import { correoC2 } from '../correo/c2.ts';
import { despachar } from '../correo/despachar.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from '../correo/proveedor.ts';
import { enlaceDeVerificacion } from '../enlaces-equipo.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { IDIOMAS, cadena, esObjeto, leerToken, type IdiomaPeticion } from '../lectura-peticion.ts';
import { contarIntento } from '../limite-intentos.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';
import type { TextosLegales } from '../textos-legales.ts';

export interface DependenciasReenviar {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify), para el enlace de C2. */
	origen: string;
	responderA: string;
	generarCodigo: () => string;
	/** HMAC del código con `CODIGO_HASH_PEPPER`. */
	hashearCodigo: (codigo: string) => string;
}

export interface EntradaReenviar {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'reenviar_codigo';
const ERRORES_DE_NEGOCIO = new Set(['inscripcion_bloqueada', 'inscripcion_caducada', 'enlace_no_valido']);

/** C2 al momento y sin reintento. Verdadero si no salió. */
async function enviarC2(
	rpc: Record<string, unknown>,
	idioma: IdiomaPeticion,
	codigo: string,
	tokenReanudacion: string,
	dependencias: DependenciasReenviar,
): Promise<boolean> {
	const filas = Array.isArray(rpc.correos) ? (rpc.correos as { id?: unknown; tipo?: unknown }[]) : [];
	const fila = filas.find((candidata) => candidata.tipo === 'C2' && typeof candidata.id === 'string');
	if (fila === undefined) {
		return false;
	}
	const resultado = await despachar({
		repositorio: dependencias.repositorio,
		proveedor: dependencias.proveedor,
		id: fila.id as string,
		reintentable: false,
		construir: () =>
			correoC2({
				para: cadena(esObjeto(rpc.destinatario) ? rpc.destinatario.correo : ''),
				idioma,
				evento: dependencias.textosLegales.datosEvento[dependencias.torneo][idioma].evento,
				equipo: { nombre: cadena(esObjeto(rpc.equipo) ? rpc.equipo.nombre : '') },
				codigo,
				enlaceReanudacion: enlaceDeVerificacion(dependencias.origen, idioma, tokenReanudacion),
				urlBase: dependencias.origen,
				responderA: dependencias.responderA,
			}),
	});
	return !resultado.enviado;
}

/** `POST /api/inscripciones/menor/reenviar`: ver la cabecera del archivo. */
export async function reenviar(entrada: EntradaReenviar, dependencias: DependenciasReenviar): Promise<Response> {
	if (entrada.cuerpo.tokenReanudacion === undefined) {
		return datosMalFormados({ tokenReanudacion: 'obligatorio' });
	}
	const idioma = IDIOMAS.find((candidato) => candidato === entrada.cuerpo.idioma);
	if (idioma === undefined) {
		return datosMalFormados({ idioma: 'formato' });
	}
	const token = leerToken(entrada.cuerpo.tokenReanudacion);
	if (token === null) {
		return errorDeNegocio('enlace_no_valido');
	}
	const frenado = await contarIntento(dependencias.repositorio, entrada.ipHash, ACCION_LIMITE);
	if (frenado !== null) {
		return frenado;
	}

	const codigo = dependencias.generarCodigo();
	const rpc = await dependencias.repositorio.renovar_codigo({
		p_token_reanudacion: token,
		p_codigo_hash: dependencias.hashearCodigo(codigo),
	});
	if (!rpc.ok) {
		if (rpc.error === 'reenvio_demasiado_pronto') {
			return errorDeNegocio(rpc.error, { reintentarEnSegundos: Number(rpc.reintentar_en) });
		}
		return ERRORES_DE_NEGOCIO.has(rpc.error) ? errorDeNegocio(rpc.error) : noDisponible();
	}
	if (typeof rpc.caduca_codigo !== 'string') {
		return noDisponible();
	}
	const avisoCorreo = await enviarC2(rpc, idioma, codigo, token, dependencias);
	return exito({ caduca: { codigoEn: rpc.caduca_codigo }, ...(avisoCorreo ? { avisoCorreo: true } : {}) });
}

export interface OpcionesCasoReenviar {
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify). */
	origen: string;
	/** De donde sale `CODIGO_HASH_PEPPER`. Por defecto, `process.env`. */
	entorno?: Entorno;
	/** Solo para las pruebas: un proveedor que la prueba puede leer. */
	proveedor?: ProveedorCorreo;
}

/** El caso de uso listo para `manejarApiPublica`. */
export function casoReenviar(opciones: OpcionesCasoReenviar): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null) {
			return noDisponible();
		}
		return reenviar(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				origen: opciones.origen,
				responderA: configuracion.correo.responderA,
				generarCodigo: () => generarCodigoVerificacion(),
				hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, opciones.entorno ?? process.env),
			},
		);
	};
}
