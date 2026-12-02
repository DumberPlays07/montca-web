/**
 * Caso de uso «inscribir a un menor como tutor» (T111 y T118, US9 y US10, `POST /api/inscripciones/menor`,
 * contracts/api-publica.md, FR-028, FR-035 a FR-040, FR-045, FR-104 a FR-106).
 *
 * SOLO DE SERVIDOR. Hace, por este orden:
 *   1. Rechaza un `codigo`: el equipo se resuelve solo por el token de invitación o por el `tokenReanudacion`.
 *   2. Valida **todo** en el servidor (FR-030): tutor (DNI/NIE y mayoría de edad), menor y su categoría, segundo
 *      contacto, salud y casillas. Con algún campo de salud que tenga algo más que espacios, A4 es obligatoria
 *      (`salud_sin_consentimiento`); sin ninguno, la salud se descarta y no sale de aquí.
 *   3. Resuelve las siete casillas desde el JSON legal en el idioma de la petición, con su SHA-256.
 *   4. Genera el código de verificación y manda a la base **solo su HMAC**.
 *   5. Consulta el límite por IP sin contar, llama a `inscribir_menor` y cuenta después solo si el alta es nueva
 *      (FR-106): un reenvío con la misma `claveEnvio` ni sustituye, ni envía correo, ni gasta el límite.
 *   6. Envía C2 al momento y **sin reintento** (el código en claro no se guarda, research R7). Si no sale, la
 *      inscripción sigue guardada y la respuesta lleva `avisoCorreo: true`: S6 ofrece pedir un código nuevo.
 *
 * Los datos de salud no se escriben en ningún registro ni vuelven en ninguna respuesta. La respuesta es una lista
 * blanca y nunca lleva texto para la persona, solo códigos.
 */
import type { CasoDeUso, PeticionApi } from '../api-publica.ts';
import { categoriaPorFecha, type LimitesCategoria } from '../categoria.ts';
import { generarCodigoVerificacion, hashearCodigoVerificacion, type Entorno } from '../codigos.ts';
import { correoC2 } from '../correo/c2.ts';
import { despachar } from '../correo/despachar.ts';
import { crearProveedorCorreo, type ProveedorCorreo } from '../correo/proveedor.ts';
import { enlaceDeVerificacion } from '../enlaces-equipo.ts';
import { datosMalFormados, errorDeNegocio, exito, noDisponible } from '../http.ts';
import {
	FORMATO_UUID,
	IDIOMAS,
	cadena,
	esObjeto,
	hoyEnMadrid,
	leerCasillas,
	leerCorreo,
	leerNombre,
	leerTelefono,
	leerToken,
	texto,
	type Campos,
	type CasillaGuardada,
	type IdiomaPeticion,
} from '../lectura-peticion.ts';
import { identidadNormalizada } from '../normalizar.ts';
import { repositorioSupabase, type Repositorio } from '../repositorio.ts';
import type { TextosLegales } from '../textos-legales.ts';
import { esFechaFutura, esMayorDeEdad, parsearFecha, validarDniNie } from '../validaciones.ts';
import { comprobarCategoriaDelJugador, errorDeCategoriaARespuesta } from './comprobaciones.ts';

export interface DependenciasInscribirMenor {
	repositorio: Repositorio;
	proveedor: ProveedorCorreo;
	textosLegales: TextosLegales;
	/** Identificador del torneo (`torneo.id`); también la clave de `datosEvento` en el JSON legal. */
	torneo: string;
	/** Origen público de la web (`URL` de Netlify), para el enlace de C2. */
	origen: string;
	/** `Reply-To` y contacto del pie de C2. */
	responderA: string;
	/** Reloj de la Function: fechas futuras y mayoría de edad del tutor. */
	hoy: () => Date;
	generarCodigo: () => string;
	/** HMAC del código con `CODIGO_HASH_PEPPER`. */
	hashearCodigo: (codigo: string) => string;
	limites?: LimitesCategoria;
}

export interface EntradaInscribirMenor {
	cuerpo: Record<string, unknown>;
	/** `HMAC-SHA-256(IP, IP_HASH_PEPPER)`: la IP en claro no llega aquí (research R4). */
	ipHash: string;
}

const ACCION_LIMITE = 'formulario_tutor';
const CATEGORIA = 'infantil-cadet';
const RELACIONES = ['padre', 'madre', 'tutor_legal'];
const CAMPOS_DE_SALUD = ['alergias', 'lesiones', 'enfermedad', 'medicacion', 'observaciones'] as const;
const CASILLAS_TUTOR = ['1', '2', '3', '4', '5', '6', '7'].map((numero) => ({ campo: `a${numero}`, codigo: `A${numero}` }));

/** Errores de la RPC que tienen texto en la interfaz (api-publica.md). Cualquier otro es «servicio caído». */
const ERRORES_DE_NEGOCIO = new Set([
	'enlace_no_valido',
	'inscripciones_cerradas',
	'jugador_duplicado',
	'sin_categoria',
	'fuera_de_categoria',
	'casilla_obligatoria',
	'salud_sin_consentimiento',
]);

type Salud = Record<(typeof CAMPOS_DE_SALUD)[number], string | null>;

interface DatosValidos {
	idioma: IdiomaPeticion;
	claveEnvio: string;
	/** Una de las dos entradas al equipo. */
	acceso: { p_token: string } | { p_token_reanudacion: string };
	menor: { nombre: string; fecha_nacimiento: string; identidad_norm: string };
	tutor: {
		nombre: string;
		dni: string;
		fecha_nacimiento: string;
		correo: string;
		telefono: string;
		relacion: string;
		contacto2_nombre: string | null;
		contacto2_telefono: string | null;
		contacto2_relacion: string | null;
	};
	salud: Salud | null;
	casillas: CasillaGuardada[];
}

type ResultadoValidacion = { ok: true; datos: DatosValidos } | { ok: false; respuesta: Response };

function rechazo(respuesta: Response): ResultadoValidacion {
	return { ok: false, respuesta };
}

/** Una fecha de nacimiento escrita, real y no futura; si no, `null` y el código en `campos`. */
function leerFecha(valor: unknown, ruta: string, hoy: string, campos: Campos): string | null {
	const fecha = (texto(valor) ?? '').trim();
	if (fecha === '') {
		campos[ruta] = 'obligatorio';
	} else if (parsearFecha(fecha) === null) {
		campos[ruta] = 'formato';
	} else if (esFechaFutura(fecha, hoy)) {
		campos[ruta] = 'futura';
	} else {
		return fecha;
	}
	return null;
}

function leerTutor(valor: unknown, hoy: string, campos: Campos): DatosValidos['tutor'] | null {
	const tutor = esObjeto(valor) ? valor : {};
	const nombre = leerNombre(tutor.nombre, 'tutor.nombre', campos);

	const dni = validarDniNie(cadena(tutor.dni));
	if (!dni.ok) {
		campos['tutor.dni'] = dni.motivo === 'vacio' ? 'obligatorio' : 'dni_no_valido';
	}

	const fecha = leerFecha(tutor.fechaNacimiento, 'tutor.fechaNacimiento', hoy, campos);
	if (fecha !== null && !esMayorDeEdad(fecha, hoy)) {
		campos['tutor.fechaNacimiento'] = 'tutor_menor_de_edad';
	}

	const correo = leerCorreo(tutor.correo, 'tutor.correo', campos);
	const telefono = leerTelefono(tutor.telefono, 'tutor.telefono', campos);

	const relacion = cadena(tutor.relacion).trim();
	if (!RELACIONES.includes(relacion)) {
		campos['tutor.relacion'] = relacion === '' ? 'obligatorio' : 'formato';
	}

	if (nombre === null || !dni.ok || fecha === null || correo === null || telefono === null) {
		return null;
	}
	return {
		nombre,
		dni: dni.valor,
		fecha_nacimiento: fecha,
		correo,
		telefono,
		relacion,
		contacto2_nombre: null,
		contacto2_telefono: null,
		contacto2_relacion: null,
	};
}

/** Segundo contacto, opcional: los tres datos o ninguno (FR-037; la tabla `tutor` lo exige). */
function leerContacto2(valor: unknown, campos: Campos) {
	const contacto = esObjeto(valor) ? valor : {};
	if ([contacto.nombre, contacto.telefono, contacto.relacion].every((dato) => cadena(dato).trim() === '')) {
		return {};
	}
	return {
		contacto2_nombre: leerNombre(contacto.nombre, 'contacto2.nombre', campos),
		contacto2_telefono: leerTelefono(contacto.telefono, 'contacto2.telefono', campos),
		contacto2_relacion: leerNombre(contacto.relacion, 'contacto2.relacion', campos),
	};
}

/** Los cinco campos, sin los espacios de los extremos; `null` si ninguno tiene nada (FR-040). */
function leerSalud(valor: unknown, campos: Campos): Salud | null {
	if (valor === undefined || valor === null) {
		return null;
	}
	if (!esObjeto(valor)) {
		campos.salud = 'formato';
		return null;
	}
	const salud = {} as Salud;
	for (const campo of CAMPOS_DE_SALUD) {
		const dato = valor[campo];
		if (dato !== undefined && dato !== null && typeof dato !== 'string') {
			campos[`salud.${campo}`] = 'formato';
		}
		salud[campo] = cadena(dato).trim() || null;
	}
	return Object.values(salud).some((dato) => dato !== null) ? salud : null;
}

function validar(cuerpo: Record<string, unknown>, dependencias: DependenciasInscribirMenor): ResultadoValidacion {
	// FR-028: el código no vale aquí. No se elige por la persona cuál de las entradas quería usar.
	if (cuerpo.codigo !== undefined) {
		return rechazo(datosMalFormados({ codigo: 'formato' }));
	}
	if (cuerpo.token === undefined && cuerpo.tokenReanudacion === undefined) {
		return rechazo(datosMalFormados({ token: 'obligatorio' }));
	}
	if (cuerpo.token !== undefined && cuerpo.tokenReanudacion !== undefined) {
		return rechazo(datosMalFormados({ tokenReanudacion: 'formato' }));
	}

	const campos: Campos = {};
	const idioma = IDIOMAS.find((candidato) => candidato === cuerpo.idioma);
	if (idioma === undefined) {
		campos.idioma = 'formato';
	}
	const claveEnvio = texto(cuerpo.claveEnvio);
	if (claveEnvio === undefined || !FORMATO_UUID.test(claveEnvio)) {
		campos.claveEnvio = 'formato';
	}
	if (idioma === undefined || claveEnvio === undefined || Object.keys(campos).length > 0) {
		return rechazo(datosMalFormados(campos));
	}
	const esReanudacion = cuerpo.token === undefined;
	const token = leerToken(esReanudacion ? cuerpo.tokenReanudacion : cuerpo.token);
	if (token === null) {
		return rechazo(errorDeNegocio('enlace_no_valido'));
	}

	const hoy = hoyEnMadrid(dependencias.hoy());
	const datosMenor = esObjeto(cuerpo.menor) ? cuerpo.menor : {};
	const fechaMenor = leerFecha(datosMenor.fechaNacimiento, 'menor.fechaNacimiento', hoy, campos);
	if (fechaMenor !== null) {
		const errorDeCategoria = comprobarCategoriaDelJugador(fechaMenor, CATEGORIA, dependencias.limites);
		if (errorDeCategoria !== null) {
			return rechazo(errorDeCategoriaARespuesta(errorDeCategoria));
		}
	}
	const nombreMenor = leerNombre(datosMenor.nombre, 'menor.nombre', campos);
	const tutor = leerTutor(cuerpo.tutor, hoy, campos);
	const contacto2 = leerContacto2(cuerpo.contacto2, campos);
	const salud = leerSalud(cuerpo.salud, campos);

	const casillas = leerCasillas(cuerpo.casillas, idioma, campos, {
		formulario: 'tutor',
		casillas: CASILLAS_TUTOR,
		haySalud: salud !== null,
		textosLegales: dependencias.textosLegales,
		torneo: dependencias.torneo,
	});

	const identidad = nombreMenor === null || fechaMenor === null ? null : identidadNormalizada(nombreMenor, fechaMenor);
	const rutas = Object.keys(campos);
	if (rutas.length > 0 || nombreMenor === null || fechaMenor === null || identidad === null || tutor === null) {
		// Los campos que faltan van antes que las casillas: sin los datos, marcar una casilla no arregla nada.
		if (rutas.length === 0 || !rutas.every((ruta) => ruta.startsWith('casillas.'))) {
			return rechazo(datosMalFormados(campos));
		}
		// Como en la RPC, la salud sin A4 manda aunque falte otra casilla; `campos` las dice todas.
		return rechazo(errorDeNegocio('casillas.a4' in campos && salud !== null ? 'salud_sin_consentimiento' : 'casilla_obligatoria', { campos }));
	}
	return {
		ok: true,
		datos: {
			idioma,
			claveEnvio,
			acceso: esReanudacion ? { p_token_reanudacion: token } : { p_token: token },
			menor: { nombre: nombreMenor, fecha_nacimiento: fechaMenor, identidad_norm: identidad },
			tutor: { ...tutor, ...contacto2 },
			salud,
			casillas,
		},
	};
}

/** C2 al momento y sin reintento. Verdadero si no salió. */
async function enviarC2(
	rpc: Record<string, unknown>,
	datos: DatosValidos,
	codigo: string,
	tokenReanudacion: string,
	dependencias: DependenciasInscribirMenor,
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
		construir: () => {
			const datosEvento = dependencias.textosLegales.datosEvento[dependencias.torneo];
			return correoC2({
				para: datos.tutor.correo,
				idioma: datos.idioma,
				evento: datosEvento[datos.idioma].evento,
				equipo: { nombre: cadena(esObjeto(rpc.equipo) ? rpc.equipo.nombre : '') },
				codigo,
				enlaceReanudacion: enlaceDeVerificacion(dependencias.origen, datos.idioma, tokenReanudacion),
				urlBase: dependencias.origen,
				responderA: dependencias.responderA,
			});
		},
	});
	return !resultado.enviado;
}

/** `POST /api/inscripciones/menor`: ver la cabecera del archivo. */
export async function inscribirMenor(entrada: EntradaInscribirMenor, dependencias: DependenciasInscribirMenor): Promise<Response> {
	const validacion = validar(entrada.cuerpo, dependencias);
	if (!validacion.ok) {
		return validacion.respuesta;
	}
	const { datos } = validacion;
	if (entrada.ipHash.trim() === '') {
		return noDisponible();
	}

	// El límite se consulta antes y se cuenta después, solo si el alta es nueva (FR-106).
	const limite = await dependencias.repositorio.registrar_intento({ p_ip_hash: entrada.ipHash, p_accion: ACCION_LIMITE, p_contar: false });
	if (!limite.ok) {
		return noDisponible();
	}
	if (limite.permitido === false) {
		return errorDeNegocio('limite_intentos', { reintentarEnSegundos: Number(limite.reintentar_en) });
	}

	const codigo = dependencias.generarCodigo();
	const rpc = await dependencias.repositorio.inscribir_menor({
		...datos.acceso,
		p_idioma: datos.idioma,
		p_clave_envio: datos.claveEnvio,
		p_menor: datos.menor,
		p_tutor: datos.tutor,
		p_casillas: datos.casillas,
		p_version_privacidad: dependencias.textosLegales.versionPrivacidad,
		p_codigo_hash: dependencias.hashearCodigo(codigo),
		...(datos.salud === null ? {} : { p_salud: datos.salud }),
	});
	if (!rpc.ok) {
		if (!ERRORES_DE_NEGOCIO.has(rpc.error)) {
			return noDisponible();
		}
		// El token puede ser de un equipo juvenil/sénior: la categoría correcta sale de la fecha.
		const correcta = rpc.error === 'fuera_de_categoria' ? categoriaPorFecha(datos.menor.fecha_nacimiento, dependencias.limites) : null;
		return errorDeNegocio(rpc.error, correcta === null || correcta === 'sin-categoria' ? {} : { categoriaCorrecta: correcta });
	}

	const { token_reanudacion: tokenReanudacion, caduca_codigo: codigoEn, caduca_inscripcion: inscripcionEn } = rpc;
	if (typeof tokenReanudacion !== 'string' || typeof codigoEn !== 'string' || typeof inscripcionEn !== 'string') {
		return noDisponible();
	}
	const reutilizado = rpc.reutilizado === true;
	if (!reutilizado) {
		// La inscripción ya está guardada: si el contador falla, no se deshace nada.
		await dependencias.repositorio.registrar_intento({ p_ip_hash: entrada.ipHash, p_accion: ACCION_LIMITE, p_contar: true });
	}

	const avisoCorreo = await enviarC2(rpc, datos, codigo, tokenReanudacion, dependencias);
	return exito({
		tokenReanudacion,
		caduca: { codigoEn, inscripcionEn },
		reutilizado,
		sustituida: rpc.sustituida === true,
		...(avisoCorreo ? { avisoCorreo: true } : {}),
	});
}

export interface OpcionesCasoInscribirMenor {
	textosLegales: TextosLegales;
	torneo: string;
	/** Origen público de la web (`URL` de Netlify). */
	origen: string;
	/** De donde sale `CODIGO_HASH_PEPPER`. Por defecto, `process.env`. */
	entorno?: Entorno;
	/** Solo para las pruebas: un proveedor que la prueba puede leer. */
	proveedor?: ProveedorCorreo;
	/** Solo para las pruebas. */
	hoy?: () => Date;
}

/** El caso de uso listo para `manejarApiPublica`. */
export function casoInscribirMenor(opciones: OpcionesCasoInscribirMenor): CasoDeUso {
	return async (peticion: PeticionApi) => {
		const { configuracion } = peticion;
		if (configuracion.correo === null) {
			return noDisponible();
		}
		return inscribirMenor(
			{ cuerpo: peticion.cuerpo, ipHash: peticion.ipHash },
			{
				repositorio: repositorioSupabase({ url: configuracion.supabaseUrl, claveServicio: configuracion.claveServicio }),
				proveedor: opciones.proveedor ?? crearProveedorCorreo(configuracion.correo),
				textosLegales: opciones.textosLegales,
				torneo: opciones.torneo,
				origen: opciones.origen,
				responderA: configuracion.correo.responderA,
				hoy: opciones.hoy ?? (() => new Date()),
				generarCodigo: () => generarCodigoVerificacion(),
				hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, opciones.entorno ?? process.env),
			},
		);
	};
}
