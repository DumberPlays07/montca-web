/**
 * Semilla del torneo (T015, research R11, data-model §3): pasa los números del YAML del evento
 * (`src/content/eventos/<id>.yaml`) a las tablas `torneo` y `categoria_torneo`, para que no haya
 * dos fuentes escritas a mano. Es lógica pura: recibe el YAML ya leído (`scripts/sembrar-torneo.ts`
 * lo lee con `yaml`) y devuelve los datos o el SQL. No lee archivos ni toca la base.
 *
 * Si falta un número o no es válido, falla con la ruta exacta del campo en el YAML: es mejor no
 * sembrar que sembrar un torneo con un límite inventado (constitución III).
 */

export interface SemillaTorneo {
	id: string;
	/** `nombre.ca`: lo que escribe el webmaster para confirmar los borrados (FR-084). */
	nombre: string;
	/** Fecha `AAAA-MM-DD` de la última jornada. De ella salen los plazos de conservación. */
	ultimoDia: string;
	/** `inscripcion.cierre`, con diferencia horaria. */
	cierre: string;
	importeCentimos: number;
}

export interface SemillaCategoria {
	categoria: string;
	maxEquipos: number;
	minJugadores: number;
	maxJugadores: number;
	/** `null`: no hay año mínimo (juvenil/sénior). */
	anioDesde: number | null;
	anioHasta: number | null;
}

export interface Semilla {
	torneo: SemillaTorneo;
	categorias: SemillaCategoria[];
}

const FORMATO_ID = /^[a-z0-9-]+$/;
const FORMATO_DIA = /^\d{4}-\d{2}-\d{2}$/;
// Instante con la diferencia horaria escrita, como exige el esquema de la 001.
const FORMATO_INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

type Objeto = Record<string, unknown>;

function esObjeto(valor: unknown): valor is Objeto {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function fallo(ruta: string, problema: string): never {
	throw new Error(`El YAML del torneo no es válido en «${ruta}»: ${problema}.`);
}

function entero(valor: unknown, ruta: string, minimo: number): number {
	if (typeof valor !== 'number' || !Number.isInteger(valor)) {
		fallo(ruta, 'tiene que ser un número entero');
	}
	if (valor < minimo) {
		fallo(ruta, `tiene que ser ${minimo} o más`);
	}
	return valor;
}

function enteroOpcional(valor: unknown, ruta: string): number | null {
	if (valor === undefined || valor === null) {
		return null;
	}
	return entero(valor, ruta, Number.MIN_SAFE_INTEGER);
}

function texto(valor: unknown, ruta: string): string {
	if (typeof valor !== 'string' || valor.trim() === '') {
		fallo(ruta, 'falta el texto');
	}
	return valor.trim();
}

function objeto(valor: unknown, ruta: string): Objeto {
	if (!esObjeto(valor)) {
		fallo(ruta, 'falta el bloque');
	}
	return valor;
}

function dia(valor: unknown, ruta: string): string {
	const fecha = texto(valor, ruta);
	if (!FORMATO_DIA.test(fecha) || Number.isNaN(Date.parse(fecha))) {
		fallo(ruta, 'la fecha va como AAAA-MM-DD');
	}
	return fecha;
}

function instante(valor: unknown, ruta: string): string {
	const momento = texto(valor, ruta);
	if (!FORMATO_INSTANTE.test(momento) || Number.isNaN(Date.parse(momento))) {
		fallo(ruta, 'la fecha y hora van con la diferencia horaria, por ejemplo 2026-12-20T23:59:59+01:00');
	}
	return momento;
}

function categoria(valor: unknown, posicion: number): SemillaCategoria {
	const ruta = `categorias[${posicion}]`;
	const datos = objeto(valor, ruta);
	const id = texto(datos.id, `${ruta}.id`);
	if (!FORMATO_ID.test(id)) {
		fallo(`${ruta}.id`, 'va en minúsculas y con guiones');
	}
	const maxEquipos = entero(datos.maxEquipos, `${ruta}.maxEquipos`, 1);
	const minJugadores = entero(datos.minJugadores, `${ruta}.minJugadores`, 1);
	const maxJugadores = entero(datos.maxJugadores, `${ruta}.maxJugadores`, 1);
	if (minJugadores > maxJugadores) {
		fallo(`${ruta}.minJugadores`, 'no puede ser mayor que maxJugadores');
	}
	const anioDesde = enteroOpcional(datos.anioNacimientoDesde, `${ruta}.anioNacimientoDesde`);
	const anioHasta = enteroOpcional(datos.anioNacimientoHasta, `${ruta}.anioNacimientoHasta`);
	if (anioDesde === null && anioHasta === null) {
		// Una categoría sin ningún año aceptaría a cualquiera: casi seguro es un olvido.
		fallo(`${ruta}.anioNacimientoHasta`, 'falta al menos uno de anioNacimientoDesde y anioNacimientoHasta');
	}
	if (anioDesde !== null && anioHasta !== null && anioDesde > anioHasta) {
		fallo(`${ruta}.anioNacimientoDesde`, 'no puede ser mayor que anioNacimientoHasta');
	}
	return { categoria: id, maxEquipos, minJugadores, maxJugadores, anioDesde, anioHasta };
}

/**
 * Extrae la semilla del YAML ya leído.
 * @param id identificador del torneo: el nombre del archivo YAML sin extensión.
 * @throws Error con la ruta del campo si falta un dato o no es válido.
 */
export function construirSemilla(id: string, evento: unknown): Semilla {
	const idLimpio = id.trim();
	if (!FORMATO_ID.test(idLimpio)) {
		throw new Error(`El identificador del torneo «${id}» solo puede llevar minúsculas, números y guiones.`);
	}
	if (!esObjeto(evento)) {
		throw new Error('El YAML del torneo está vacío o no es un bloque de datos.');
	}

	const nombre = texto(objeto(evento.nombre, 'nombre').ca, 'nombre.ca');

	if (!Array.isArray(evento.jornadas) || evento.jornadas.length === 0) {
		fallo('jornadas', 'tiene que haber al menos una jornada');
	}
	const ultimoDia = dia(objeto(evento.jornadas[evento.jornadas.length - 1], 'jornadas[última]').fecha, 'jornadas[última].fecha');

	const cierre = instante(objeto(evento.inscripcion, 'inscripcion').cierre, 'inscripcion.cierre');
	const importeCentimos = entero(objeto(evento.precio, 'precio').importeCentimos, 'precio.importeCentimos', 0);

	if (!Array.isArray(evento.categorias) || evento.categorias.length === 0) {
		fallo('categorias', 'tiene que haber al menos una categoría');
	}
	const categorias = evento.categorias.map(categoria);
	const ids = categorias.map((cat) => cat.categoria);
	if (new Set(ids).size !== ids.length) {
		fallo('categorias', 'hay identificadores de categoría repetidos');
	}

	return { torneo: { id: idLimpio, nombre, ultimoDia, cierre, importeCentimos }, categorias };
}

/** Texto SQL entre comillas simples; duplica las comillas del propio texto. */
function literal(valor: string): string {
	return `'${valor.replaceAll("'", "''")}'`;
}

function numeroONulo(valor: number | null): string {
	return valor === null ? 'null' : String(valor);
}

/**
 * SQL de la semilla, repetible: la primera vez crea, las siguientes actualizan.
 *
 * En una repetición NO se tocan `cerrada_a_mano` ni `cierre_efectivo`: los decide el webmaster
 * al abrir, cerrar o reabrir (data-model §3). Al crear, `cerrada_a_mano` no se escribe y la base
 * lo deja en `true`: las inscripciones se abren con el botón del panel, no con la semilla.
 */
export function sqlDeSemilla({ torneo, categorias }: Semilla): string {
	const cierre = `timestamptz ${literal(torneo.cierre)}`;
	const filas = categorias.map(
		(cat) =>
			`  (${literal(torneo.id)}, ${literal(cat.categoria)}, ${cat.maxEquipos}, ${cat.minJugadores}, ${cat.maxJugadores}, ${numeroONulo(cat.anioDesde)}, ${numeroONulo(cat.anioHasta)})`,
	);

	return [
		'-- Semilla del torneo generada por scripts/sembrar-torneo.ts desde el YAML del evento.',
		'-- No la edites a mano: cambia el YAML y vuelve a generarla.',
		'begin;',
		'',
		'insert into inscripciones.torneo',
		'  (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)',
		'values',
		`  (${literal(torneo.id)}, ${literal(torneo.nombre)}, date ${literal(torneo.ultimoDia)}, ${cierre}, ${cierre}, ${torneo.importeCentimos})`,
		'on conflict (id) do update set',
		'  nombre = excluded.nombre,',
		'  ultimo_dia = excluded.ultimo_dia,',
		'  cierre_automatico = excluded.cierre_automatico,',
		'  importe_centimos = excluded.importe_centimos,',
		'  actualizado_en = now();',
		'',
		'insert into inscripciones.categoria_torneo',
		'  (torneo, categoria, max_equipos, min_jugadores, max_jugadores, anio_nacimiento_desde, anio_nacimiento_hasta)',
		'values',
		filas.join(',\n'),
		'on conflict (torneo, categoria) do update set',
		'  max_equipos = excluded.max_equipos,',
		'  min_jugadores = excluded.min_jugadores,',
		'  max_jugadores = excluded.max_jugadores,',
		'  anio_nacimiento_desde = excluded.anio_nacimiento_desde,',
		'  anio_nacimiento_hasta = excluded.anio_nacimiento_hasta;',
		'',
		'commit;',
		'',
	].join('\n');
}
