import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { construirSemilla, sqlDeSemilla } from './semilla-torneo.ts';

const RAIZ = new URL('../../../', import.meta.url);
const ID_TORNEO = 'torneig-nadal-2026';

function leer(ruta: string): string {
	return readFileSync(new URL(ruta, RAIZ), 'utf8');
}

/** El YAML real del torneo, para probar contra lo que se publica de verdad. */
function yamlReal(): Record<string, any> {
	return parse(leer(`src/content/eventos/${ID_TORNEO}.yaml`));
}

/** Copia profunda editable del YAML real. */
function copia(): Record<string, any> {
	return structuredClone(yamlReal());
}

describe('construirSemilla · datos del torneo', () => {
	it('toma del YAML el nombre en valenciano, el último día, el cierre y el importe', () => {
		const { torneo } = construirSemilla(ID_TORNEO, yamlReal());
		assert.equal(torneo.id, ID_TORNEO);
		assert.equal(torneo.nombre, "Torneig Multiesportiu d'Hivern");
		assert.equal(torneo.ultimoDia, '2027-01-03');
		assert.equal(torneo.cierre, '2026-12-20T23:59:59+01:00');
		assert.equal(torneo.importeCentimos, 1000);
	});

	it('el último día es el de la última jornada, aunque haya más de dos', () => {
		const evento = copia();
		evento.jornadas.push({ fecha: '2027-01-10', nombre: { ca: '3a', es: '3.ª' } });
		assert.equal(construirSemilla(ID_TORNEO, evento).torneo.ultimoDia, '2027-01-10');
	});

	it('el importe puede ser 0 (inscripción gratuita)', () => {
		const evento = copia();
		evento.precio.importeCentimos = 0;
		assert.equal(construirSemilla(ID_TORNEO, evento).torneo.importeCentimos, 0);
	});
});

describe('construirSemilla · categorías', () => {
	it('infantil/cadet: 6 equipos, 5 a 10 jugadores, nacidos de 2011 a 2014', () => {
		const infantil = construirSemilla(ID_TORNEO, yamlReal()).categorias.find((c) => c.categoria === 'infantil-cadet');
		assert.deepEqual(infantil, {
			categoria: 'infantil-cadet',
			maxEquipos: 6,
			minJugadores: 5,
			maxJugadores: 10,
			anioDesde: 2011,
			anioHasta: 2014,
		});
	});

	it('juvenil/sènior: 8 equipos, sin año mínimo (null), nacidos en 2010 o antes', () => {
		const juvenil = construirSemilla(ID_TORNEO, yamlReal()).categorias.find((c) => c.categoria === 'juvenil-senior');
		assert.deepEqual(juvenil, {
			categoria: 'juvenil-senior',
			maxEquipos: 8,
			minJugadores: 5,
			maxJugadores: 12,
			anioDesde: null,
			anioHasta: 2010,
		});
	});
});

describe('construirSemilla · falla si falta un número (research R11)', () => {
	const casos: [string, (evento: Record<string, any>) => void, RegExp][] = [
		['sin importeCentimos', (e) => delete e.precio.importeCentimos, /precio\.importeCentimos/],
		['importeCentimos con decimales', (e) => (e.precio.importeCentimos = 10.5), /precio\.importeCentimos/],
		['importeCentimos negativo', (e) => (e.precio.importeCentimos = -1), /precio\.importeCentimos/],
		['importeCentimos en texto', (e) => (e.precio.importeCentimos = '1000'), /precio\.importeCentimos/],
		['sin maxEquipos', (e) => delete e.categorias[0].maxEquipos, /categorias\[0\]\.maxEquipos/],
		['sin minJugadores', (e) => delete e.categorias[1].minJugadores, /categorias\[1\]\.minJugadores/],
		['sin maxJugadores', (e) => delete e.categorias[0].maxJugadores, /categorias\[0\]\.maxJugadores/],
		['maxEquipos a 0', (e) => (e.categorias[0].maxEquipos = 0), /categorias\[0\]\.maxEquipos/],
		['minJugadores mayor que maxJugadores', (e) => (e.categorias[0].minJugadores = 11), /minJugadores/],
		['sin ningún año de nacimiento', (e) => delete e.categorias[1].anioNacimientoHasta, /anioNacimiento/],
		['año desde mayor que hasta', (e) => (e.categorias[0].anioNacimientoDesde = 2015), /anioNacimientoDesde/],
		['año de nacimiento con decimales', (e) => (e.categorias[0].anioNacimientoHasta = 2014.5), /anioNacimientoHasta/],
		['sin cierre de inscripción', (e) => delete e.inscripcion.cierre, /inscripcion\.cierre/],
		['cierre sin diferencia horaria', (e) => (e.inscripcion.cierre = '2026-12-20T23:59:59'), /inscripcion\.cierre/],
		['sin jornadas', (e) => (e.jornadas = []), /jornadas/],
		['sin nombre en valenciano', (e) => delete e.nombre.ca, /nombre\.ca/],
		['sin categorías', (e) => (e.categorias = []), /categorias/],
		['categoría con id repetido', (e) => (e.categorias[1].id = e.categorias[0].id), /repetid/],
	];

	for (const [titulo, estropear, mensaje] of casos) {
		it(titulo, () => {
			const evento = copia();
			estropear(evento);
			assert.throws(() => construirSemilla(ID_TORNEO, evento), mensaje);
		});
	}

	it('el evento vacío o que no es un objeto falla con un mensaje claro', () => {
		assert.throws(() => construirSemilla(ID_TORNEO, null), /YAML/);
		assert.throws(() => construirSemilla(ID_TORNEO, 'hola'), /YAML/);
	});

	it('el identificador del torneo vacío falla', () => {
		assert.throws(() => construirSemilla('  ', yamlReal()), /identificador/);
	});
});

describe('sqlDeSemilla', () => {
	const sql = sqlDeSemilla(construirSemilla(ID_TORNEO, yamlReal()));

	it('es una transacción con el torneo y las dos categorías', () => {
		assert.match(sql, /^begin;/m);
		assert.match(sql, /^commit;/m);
		assert.match(sql, /insert into inscripciones\.torneo/);
		assert.equal((sql.match(/insert into inscripciones\.categoria_torneo/g) ?? []).length, 1);
		assert.match(sql, /'infantil-cadet'/);
		assert.match(sql, /'juvenil-senior'/);
	});

	it('se puede ejecutar varias veces: actualiza y no duplica', () => {
		assert.match(sql, /on conflict \(id\) do update/);
		assert.match(sql, /on conflict \(torneo, categoria\) do update/);
	});

	it('al repetirla no toca lo que decide el webmaster: cerrada_a_mano y cierre_efectivo', () => {
		const actualizacion = sql.slice(sql.indexOf('on conflict (id) do update'), sql.indexOf('insert into inscripciones.categoria_torneo'));
		assert.doesNotMatch(actualizacion, /cerrada_a_mano|cierre_efectivo/);
	});

	it('la primera vez el cierre efectivo es el automático y la web queda cerrada a mano', () => {
		const insercion = sql.slice(0, sql.indexOf('on conflict (id)'));
		assert.match(insercion, /cierre_efectivo/);
		// cerrada_a_mano no se escribe: la base la deja en true (data-model §3).
		assert.doesNotMatch(insercion, /cerrada_a_mano/);
		const [automatico, efectivo] = insercion.match(/timestamptz '2026-12-20T23:59:59\+01:00'/g) ?? [];
		assert.ok(automatico && efectivo, 'el cierre aparece dos veces, igual');
	});

	it('escapa las comillas simples de los textos', () => {
		const evento = copia();
		evento.nombre.ca = "Torneig d'Estiu";
		const conComilla = sqlDeSemilla(construirSemilla(ID_TORNEO, evento));
		assert.match(conComilla, /'Torneig d''Estiu'/);
	});

	it('un identificador de torneo con comillas o caracteres raros se rechaza, no se escapa', () => {
		assert.throws(() => construirSemilla("torneo'; drop table x;--", yamlReal()), /identificador/);
	});
});

describe('el YAML y la semilla local no se contradicen (research R11)', () => {
	const seed = leer('supabase/seed.sql');
	const { torneo, categorias } = construirSemilla(ID_TORNEO, yamlReal());

	it('supabase/seed.sql lleva el mismo torneo: nombre, último día e importe', () => {
		// En SQL, la comilla de «d'Hivern» va doblada.
		const nombre = torneo.nombre.replaceAll("'", "''");
		assert.ok(seed.includes(`'${torneo.id}', '${nombre}', date '${torneo.ultimoDia}'`), 'id, nombre y último día');
		assert.match(seed, new RegExp(`false, ${torneo.importeCentimos}\\)`), 'importe en céntimos');
	});

	for (const cat of categorias) {
		it(`supabase/seed.sql lleva los mismos números de ${cat.categoria}`, () => {
			const desde = cat.anioDesde ?? 'null';
			const fila = `('${ID_TORNEO}', '${cat.categoria}', ${cat.maxEquipos}, ${cat.minJugadores}, ${cat.maxJugadores}, ${desde}, ${cat.anioHasta})`;
			assert.ok(seed.includes(fila), `falta en seed.sql la fila ${fila}`);
		});
	}
});
