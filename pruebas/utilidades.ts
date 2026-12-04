/**
 * Utilidades de las pruebas de extremo a extremo y de concurrencia (T046, plan §3 y §4, research R12).
 *
 * Estas pruebas viven en `pruebas/`, fuera de lo que ejecuta `npm test`, porque necesitan la pila
 * local de Supabase (Docker y `supabase start`). Se lanzan con `npm run test:e2e`, que ejecuta los
 * archivos de uno en uno (`--test-concurrency=1`): comparten la misma base y `reiniciarBase` la rehace.
 *
 * - `entornoLocal`, `repositorioLocal`: la URL y la clave de la base local, que se leen de
 *   `supabase status`; nunca se escriben en el repositorio.
 * - `reiniciarBase`: `supabase db reset`, la base como recién creada con la semilla de desarrollo.
 * - `ejecutarSql`, `moverFecha`: para preparar datos. **Nunca se mueve el reloj**: se mueven las
 *   fechas de los datos (data-model §8, principio 4), porque la base lee su propio reloj y una
 *   Function no puede mentir sobre la hora.
 * - `crearPeticion`, `crearContexto`, `entornoDeFunciones`: lo que necesita un *handler*
 *   `(Request, Context) => Response` para llamarlo sin Netlify.
 * - `proveedorMemoria`, `correosPara`: el proveedor de correo que guarda los envíos en una lista.
 * - `sinValoresAleatorios`: quita el código y los tokens de un equipo antes de buscar un trozo corto.
 * - `lanzarSimultaneas`: N llamadas a la vez para las pruebas de concurrencia (SC-003).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ContextoApi } from '../src/lib/inscripciones/api-publica.ts';
import type { Entorno } from '../src/lib/inscripciones/codigos.ts';
import { proveedorMemoria, type ProveedorEnMemoria } from '../src/lib/inscripciones/correo/memoria.ts';
import type { CorreoSaliente } from '../src/lib/inscripciones/correo/proveedor.ts';
import { repositorioSupabase, type Repositorio } from '../src/lib/inscripciones/repositorio.ts';

export { proveedorMemoria };
export type { ProveedorEnMemoria };

const RAIZ = new URL('../', import.meta.url);
const CARPETA_RAIZ = fileURLToPath(RAIZ);

// ---------------------------------------------------------------------------------------------
// La pila local
// ---------------------------------------------------------------------------------------------

export interface EntornoLocal {
	/** URL de la API de la base local (PostgREST). */
	supabaseUrl: string;
	/** Clave de `service_role` de la pila local: solo existe en esta máquina. */
	claveServicio: string;
	/** Clave pública (`anon`) de la pila local, para Supabase Auth en el panel de webmaster. */
	clavePublica: string;
	/** Nombre del contenedor de Postgres, para ejecutar SQL con `psql`. */
	contenedorDb: string;
}

const MENSAJE_SIN_BASE =
	'No se puede usar la base local. Arranque Docker y ejecute «supabase start» (si hay otro proyecto de Supabase en marcha, páralo antes con «supabase stop --project-id <proyecto>»), y vuelva a lanzar «npm run test:e2e».';

let entornoEnCache: EntornoLocal | undefined;

/** El proyecto de Supabase de este repositorio: de él salen el nombre del contenedor y las claves locales. */
function idDelProyecto(): string {
	const configuracion = readFileSync(new URL('supabase/config.toml', RAIZ), 'utf8');
	const coincidencia = /^project_id\s*=\s*"([^"]+)"/m.exec(configuracion);
	if (coincidencia === null) {
		throw new Error('No encuentro «project_id» en supabase/config.toml.');
	}
	return coincidencia[1];
}

export function entornoLocal(): EntornoLocal {
	if (entornoEnCache !== undefined) {
		return entornoEnCache;
	}
	let salida: string;
	try {
		salida = execFileSync('supabase', ['status', '-o', 'json'], {
			cwd: CARPETA_RAIZ,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe'],
		});
	} catch {
		throw new Error(MENSAJE_SIN_BASE);
	}
	// La CLI puede escribir avisos delante del JSON.
	const inicio = salida.indexOf('{');
	const fin = salida.lastIndexOf('}');
	const estado: { API_URL?: string; SERVICE_ROLE_KEY?: string; ANON_KEY?: string } =
		inicio === -1 || fin === -1 ? {} : JSON.parse(salida.slice(inicio, fin + 1));
	if (!estado.API_URL || !estado.SERVICE_ROLE_KEY || !estado.ANON_KEY) {
		throw new Error(MENSAJE_SIN_BASE);
	}
	entornoEnCache = {
		supabaseUrl: estado.API_URL,
		claveServicio: estado.SERVICE_ROLE_KEY,
		clavePublica: estado.ANON_KEY,
		contenedorDb: `supabase_db_${idDelProyecto()}`,
	};
	return entornoEnCache;
}

/** El repositorio de las Functions apuntando a la base local: las mismas RPC que en producción. */
export function repositorioLocal(): Repositorio {
	const local = entornoLocal();
	return repositorioSupabase({ url: local.supabaseUrl, claveServicio: local.claveServicio });
}

const ESPERA_ENTRE_COMPROBACIONES_MS = 1_000;
const COMPROBACIONES_MAXIMAS = 60;
/**
 * `supabase db reset` destruye y recrea el contenedor de Postgres, pero PostgREST sigue en marcha con las
 * conexiones de su *pool* muertas. Una sola consulta puede salir bien por una conexión nueva y la siguiente,
 * por una muerta (`PGRST001`, 503). Una ráfaga más ancha que el pool (10 por defecto) las gasta todas.
 */
const CONSULTAS_SIMULTANEAS_DE_ESPERA = 12;

/**
 * `supabase db reset`: aplica las migraciones sobre una base vacía y carga `supabase/seed.sql`. Tarda
 * unos segundos: se llama una vez por archivo de pruebas, no por test. Cada test usa nombres, correos y
 * `ip_hash` propios para no pisar a los demás. Espera a que la API vuelva a responder.
 */
export async function reiniciarBase(): Promise<void> {
	const local = entornoLocal();
	try {
		execFileSync('supabase', ['db', 'reset'], { cwd: CARPETA_RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
	} catch (error) {
		const detalle = error instanceof Error && 'stderr' in error ? String(error.stderr) : String(error);
		throw new Error(`«supabase db reset» ha fallado:\n${detalle}`);
	}
	const repositorio = repositorioSupabase({ url: local.supabaseUrl, claveServicio: local.claveServicio });
	for (let intento = 0; intento < COMPROBACIONES_MAXIMAS; intento += 1) {
		// Consultar no cuenta ni escribe nada. Se vuelve a intentar hasta que **todas** las de la ráfaga respondan bien.
		const respuestas = await Promise.all(
			Array.from({ length: CONSULTAS_SIMULTANEAS_DE_ESPERA }, () =>
				repositorio.registrar_intento({ p_ip_hash: 'e2e-espera', p_accion: 'codigo_equipo', p_contar: false }),
			),
		);
		if (respuestas.every((respuesta) => respuesta.ok)) {
			return;
		}
		await new Promise((resolver) => setTimeout(resolver, ESPERA_ENTRE_COMPROBACIONES_MS));
	}
	throw new Error('Tras «supabase db reset», la API de la base local no responde.');
}

// ---------------------------------------------------------------------------------------------
// SQL para preparar datos
// ---------------------------------------------------------------------------------------------

const IDENTIFICADOR = /^[a-z][a-z0-9_]*$/;

/**
 * Ejecuta SQL en la base local con `psql` y devuelve la salida sin cabeceras. Los valores van en
 * `variables` y se escriben en el SQL como `:'nombre'`: psql los entrecomilla, así que un valor nunca
 * es SQL. Falla, con lo que dice Postgres, si la sentencia falla.
 */
export function ejecutarSql(sql: string, variables: Record<string, string> = {}): string {
	const { contenedorDb } = entornoLocal();
	const argumentosDeVariables = Object.entries(variables).flatMap(([nombre, valor]) => {
		if (!/^[a-z_][a-z0-9_]*$/i.test(nombre)) {
			throw new Error(`La variable de SQL «${nombre}» no es un identificador.`);
		}
		return ['-v', `${nombre}=${valor}`];
	});
	try {
		return execFileSync(
			'docker',
			['exec', '-i', contenedorDb, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', ...argumentosDeVariables],
			{ input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
		).trim();
	} catch (error) {
		const detalle = error instanceof Error && 'stderr' in error ? String(error.stderr).trim() : String(error);
		throw new Error(`El SQL ha fallado: ${detalle}`);
	}
}

export interface MovimientoDeFecha {
	/** Tabla del esquema `inscripciones`. */
	tabla: string;
	columna: string;
	/** Filas a mover: cada columna igual a su valor (todas a la vez). Obligatorio: no se mueve una tabla entera por descuido. */
	donde: Record<string, string>;
	/** Un intervalo de Postgres: `-3 hours` (al pasado) o `2 days`. */
	desplazamiento: string;
}

/**
 * Mueve una fecha de los datos, no el reloj: así «han pasado 25 horas» se prueba cambiando
 * `jugador.creado_en`, y «ya cerró el plazo» cambiando `torneo.cierre_efectivo`. Devuelve cuántas filas movió.
 * Tabla, columna y columnas del filtro se validan como identificadores; los valores van como variables de SQL.
 */
export function moverFecha(movimiento: MovimientoDeFecha): number {
	const { tabla, columna, donde, desplazamiento } = movimiento;
	if (!IDENTIFICADOR.test(tabla)) {
		throw new Error(`moverFecha: la tabla «${tabla}» no es un identificador.`);
	}
	if (!IDENTIFICADOR.test(columna)) {
		throw new Error(`moverFecha: la columna «${columna}» no es un identificador.`);
	}
	const columnasDelFiltro = Object.keys(donde);
	if (columnasDelFiltro.length === 0) {
		throw new Error('moverFecha: «donde» no puede estar vacío; mover todas las filas de una tabla casi nunca es lo que se quiere.');
	}
	for (const nombre of columnasDelFiltro) {
		if (!IDENTIFICADOR.test(nombre)) {
			throw new Error(`moverFecha: la columna «${nombre}» de «donde» no es un identificador.`);
		}
	}
	const variables: Record<string, string> = { desplazamiento };
	const condiciones = columnasDelFiltro.map((nombre, indice) => {
		variables[`valor${indice}`] = donde[nombre];
		return `${nombre}::text = :'valor${indice}'`;
	});
	const sql =
		`with movidas as (update inscripciones.${tabla} set ${columna} = ${columna} + :'desplazamiento'::interval ` +
		`where ${condiciones.join(' and ')} returning 1) select count(*) from movidas`;
	return Number(ejecutarSql(sql, variables));
}

// ---------------------------------------------------------------------------------------------
// Handlers, correo y concurrencia
// ---------------------------------------------------------------------------------------------

const ORIGEN_DE_PRUEBA = 'https://montca.test';
/** Una IP de documentación (RFC 5737): la misma para todas las llamadas que no digan otra. */
const IP_POR_DEFECTO = '203.0.113.10';

export interface OpcionesPeticion {
	metodo?: string;
	cabeceras?: Record<string, string>;
}

/** Una `Request` de JSON como la que recibe un *handler* de Netlify. */
export function crearPeticion(ruta: string, cuerpo: object, opciones: OpcionesPeticion = {}): Request {
	const metodo = opciones.metodo ?? 'POST';
	const tieneCuerpo = metodo !== 'GET' && metodo !== 'HEAD';
	return new Request(`${ORIGEN_DE_PRUEBA}${ruta}`, {
		method: metodo,
		headers: { 'content-type': 'application/json', ...opciones.cabeceras },
		body: tieneCuerpo ? JSON.stringify(cuerpo) : undefined,
	});
}

/** El `Context` que los *handlers* leen: solo la IP, que es de donde sale el límite de intentos. */
export function crearContexto(ip: string = IP_POR_DEFECTO): ContextoApi {
	return { ip };
}

/**
 * Las variables de entorno de las Functions con la base local, el proveedor de correo `memoria` y un
 * IBAN que no lo es (el repositorio es público y los E2E no necesitan uno real). `cambios` sirve para
 * probar un fallo de configuración (sin IBAN, otro proveedor…).
 */
export function entornoDeFunciones(local: EntornoLocal, cambios: Record<string, string | undefined> = {}): Entorno {
	const { claveServicio: clave } = local;
	return {
		SUPABASE_URL: local.supabaseUrl,
		SUPABASE_SERVICE_ROLE_KEY: clave,
		PUBLIC_SUPABASE_ANON_KEY: local.clavePublica,
		IP_HASH_PEPPER: 'secreto-de-ip-solo-para-pruebas',
		CODIGO_HASH_PEPPER: 'secreto-de-codigo-solo-para-pruebas',
		IBAN_ASOCIACION: 'IBAN-DE-PRUEBA',
		CORREO_PROVEEDOR: 'memoria',
		CORREO_REMITENTE: 'inscripciones@montca.test',
		CORREO_RESPONDER_A: 'contacto@montca.test',
		// Cualquier cosa menos `production`: con ese contexto la configuración rechaza el proveedor `memoria`.
		CONTEXT: 'dev',
		...cambios,
	};
}

/** Lo enviado a `destinatario` (sin distinguir mayúsculas), en orden. */
export function correosPara(proveedor: ProveedorEnMemoria, destinatario: string): CorreoSaliente[] {
	const buscado = destinatario.toLowerCase();
	return proveedor.enviados.filter((correo) => correo.para.toLowerCase() === buscado);
}

export interface ValoresDeEquipo {
	/** El código de equipo, seis cifras. */
	codigo: string;
	enlaceInvitacion: string;
	enlaceGestion: string;
}

/**
 * `texto` sin lo que el equipo tiene de aleatorio: el código (seguido y en dos grupos de tres) y los tokens
 * de sus enlaces. Es para comprobar que algo corto, como un año, **no** aparece: sin esto, un código o un
 * token que por azar lo contenga hace fallar la prueba. Falla si falta alguno de los valores, para que la
 * limpieza no se quede en nada sin avisar.
 */
export function sinValoresAleatorios(texto: string, equipo: ValoresDeEquipo): string {
	const { codigo, enlaceInvitacion, enlaceGestion } = equipo;
	if (!/^\d{6}$/.test(codigo)) {
		throw new Error('sinValoresAleatorios: el código de equipo no son seis cifras.');
	}
	const tokens = [enlaceInvitacion, enlaceGestion].map((enlace) => {
		const token = /#[tg]=([\w-]{22})$/.exec(enlace)?.[1];
		if (token === undefined) {
			throw new Error('sinValoresAleatorios: un enlace del equipo no termina en un token.');
		}
		return token;
	});
	return [...tokens, codigo, `${codigo.slice(0, 3)} ${codigo.slice(3)}`].reduce(
		(resto, valor) => resto.replaceAll(valor, '[aleatorio]'),
		texto,
	);
}

/**
 * Lanza `cantidad` llamadas a la vez: todas se crean y esperan en la misma puerta, y se abren juntas, así
 * que llegan a la base a la vez y no una detrás de otra (SC-003). Los resultados salen en el orden de la
 * tarea. Un fallo de una tarea no se pierde ni cancela a las demás: ocupa su sitio como `Error`.
 */
export async function lanzarSimultaneas<T>(
	cantidad: number,
	tarea: (indice: number) => Promise<T>,
): Promise<Array<T | Error>> {
	let abrirPuerta: () => void = () => {};
	const puerta = new Promise<void>((resolver) => {
		abrirPuerta = resolver;
	});
	const llamadas = Array.from({ length: cantidad }, async (_, indice): Promise<T | Error> => {
		await puerta;
		try {
			return await tarea(indice);
		} catch (error) {
			return error instanceof Error ? error : new Error(String(error));
		}
	});
	abrirPuerta();
	return Promise.all(llamadas);
}
