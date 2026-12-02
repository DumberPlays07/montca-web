/**
 * Caso de uso «introducir el código» (`POST /api/inscripciones/menor/verificar`, T130 y T142, US11,
 * contracts/api-publica.md, FR-044 a FR-046, FR-051, FR-052, FR-107).
 *
 * SOLO DE SERVIDOR. Hace, por este orden:
 *   1. Valida la forma: `tokenReanudacion` y un código de 6 cifras, con o sin espacios. Un código mal formado no
 *      gasta intentos ni llega a la base.
 *   2. Cuenta el intento por IP (`verificar_codigo`, 20 cada 10 minutos). Pasado el límite no se prueba nada.
 *   3. Llama a `verificar_inscripcion` **solo con el HMAC** del código. La base decide todo lo demás.
 *   4. Si acierta, envía C5 al momento. Si no sale, queda en la cola para el reintento y la respuesta lleva
 *      `avisoCorreo: true`.
 *
 * La respuesta es una lista blanca: ni el correo del tutor ni el nombre del menor, que la base devuelve solo para
 * construir C5. El código no aparece en respuestas, errores ni registros. Sin IBAN la ruta responde `503` antes de
 * llegar aquí (api-publica.ts).
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { hashearCodigoVerificacion, normalizarCodigoEquipo, type Entorno } from '../codigos.ts';
import { despachar } from '../correo/despachar.ts';
import { correoDePago } from '../correo/pago.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from '../correo/proveedor.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import { esObjeto, leerToken, type IdiomaPeticion } from '../lectura-peticion.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';
import type { TextosLegales } from '../textos-legales.ts';

export interface DependenciasVerificar {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	/** De aquí sale el nombre del evento que nombra C5. */
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify), para el enlace a la política en el pie de C5. */
	origen: string;
	responderA: string;
	iban: string;
	/** HMAC del código con `CODIGO_HASH_PEPPER`. */
	hashearCodigo: (codigo: string) => string;
}

export interface EntradaVerificar {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'verificar_codigo';

/** Errores de la RPC que tienen texto en la interfaz (api-publica.md). Cualquier otro es «servicio caído». */
const ERRORES_DE_NEGOCIO = new Set([
	'codigo_anulado',
	'codigo_caducado',
	'inscripcion_bloqueada',
	'inscripcion_caducada',
	'equipo_completo',
	'jugador_duplicado',
	'enlace_no_valido',
]);

/** C5 al momento. Verdadero si no salió. */
async function enviarC5(rpc: Record<string, unknown>, equipo: string, dependencias: DependenciasVerificar): Promise<boolean> {
	const filas = Array.isArray(rpc.correos) ? (rpc.correos as { id?: unknown; tipo?: unknown }[]) : [];
	const fila = filas.find((candidata) => candidata.tipo === 'C5' && typeof candidata.id === 'string');
	if (fila === undefined) {
		return false;
	}
	const resultado = await despachar({
		repositorio: dependencias.repositorio,
		proveedor: dependencias.proveedor,
		id: fila.id as string,
		// Si a la base le faltara un dato, la plantilla lo rechaza y la fila queda para el reintento.
		construir: () => {
			const destinatario = rpc.destinatario as { correo: string; idioma: IdiomaPeticion; menor: string };
			return correoDePago('C5', {
				para: destinatario.correo,
				idioma: destinatario.idioma,
				evento: dependencias.textosLegales.datosEvento[dependencias.torneo][destinatario.idioma].evento,
				equipo: { nombre: equipo },
				jugador: { nombre: destinatario.menor },
				importeCentimos: Number(rpc.importe_centimos),
				iban: dependencias.iban,
				urlBase: dependencias.origen,
				responderA: dependencias.responderA,
			});
		},
	});
	return !resultado.enviado;
}

/** `POST /api/inscripciones/menor/verificar`: ver la cabecera del archivo. */
export async function verificar(entrada: EntradaVerificar, dependencias: DependenciasVerificar): Promise<Response> {
	const { tokenReanudacion, codigo: escrito } = entrada.cuerpo;
	if (tokenReanudacion === undefined) {
		return datosMalFormados({ tokenReanudacion: 'obligatorio' });
	}
	if (escrito === undefined) {
		return datosMalFormados({ codigo: 'obligatorio' });
	}
	const codigo = normalizarCodigoEquipo(escrito);
	if (codigo === null) {
		return datosMalFormados({ codigo: 'formato' });
	}
	const token = leerToken(tokenReanudacion);
	if (token === null) {
		return errorDeNegocio('enlace_no_valido');
	}
	if (entrada.ipHash.trim() === '') {
		return noDisponible();
	}

	const limite = await dependencias.repositorio.registrar_intento({ p_ip_hash: entrada.ipHash, p_accion: ACCION_LIMITE, p_contar: true });
	if (!limite.ok) {
		return noDisponible();
	}
	if (limite.permitido === false) {
		return errorDeNegocio('limite_intentos', { reintentarEnSegundos: Number(limite.reintentar_en) });
	}

	const rpc = await dependencias.repositorio.verificar_inscripcion({
		p_token_reanudacion: token,
		p_codigo_hash: dependencias.hashearCodigo(codigo),
	});
	if (!rpc.ok) {
		if (rpc.error === 'codigo_incorrecto') {
			return errorDeNegocio(rpc.error, { intentosRestantes: Number(rpc.intentos_restantes) });
		}
		return ERRORES_DE_NEGOCIO.has(rpc.error) ? errorDeNegocio(rpc.error) : noDisponible();
	}

	const { jugador, equipo } = rpc;
	if (!esObjeto(jugador) || typeof jugador.estado !== 'string' || !esObjeto(equipo) || typeof equipo.nombre !== 'string') {
		return noDisponible();
	}
	const avisoCorreo = await enviarC5(rpc, equipo.nombre, dependencias);
	return exito({
		jugador: { estado: jugador.estado },
		equipo: { nombre: equipo.nombre },
		...(avisoCorreo ? { avisoCorreo: true } : {}),
	});
}

export interface OpcionesCasoVerificar {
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
export function casoVerificar(opciones: OpcionesCasoVerificar): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null || configuracion.iban === null) {
			return noDisponible();
		}
		return verificar(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				origen: opciones.origen,
				responderA: configuracion.correo.responderA,
				iban: configuracion.iban,
				hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, opciones.entorno ?? process.env),
			},
		);
	};
}
