/**
 * Escribe en la salida estándar el SQL que siembra las tablas `torneo` y `categoria_torneo`
 * con los números del YAML del evento (T015, research R11). Solo genera texto: no se conecta
 * a ninguna base ni lleva claves.
 *
 * Uso:
 *   node scripts/sembrar-torneo.ts [id-del-evento] > semilla.sql
 *
 * Sin argumento usa `torneig-nadal-2026`. La semilla se puede ejecutar varias veces: ver
 * `sqlDeSemilla` en src/lib/inscripciones/semilla-torneo.ts.
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { construirSemilla, sqlDeSemilla } from '../src/lib/inscripciones/semilla-torneo.ts';

const ID_POR_DEFECTO = 'torneig-nadal-2026';

const id = process.argv[2] ?? ID_POR_DEFECTO;
const rutaYaml = new URL(`../src/content/eventos/${id}.yaml`, import.meta.url);

try {
	const evento = parse(readFileSync(rutaYaml, 'utf8'));
	process.stdout.write(sqlDeSemilla(construirSemilla(id, evento)));
} catch (error) {
	const mensaje = error instanceof Error ? error.message : String(error);
	console.error(`No se ha podido generar la semilla de «${id}»: ${mensaje}`);
	process.exitCode = 1;
}
