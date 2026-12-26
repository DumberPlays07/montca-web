/**
 * Carga `Logica.js` y `Textos.js` del Apps Script en un contexto `node:vm` para probarlos en Node (spec 003,
 * research R7). Son JavaScript plano, como los pega Montca en el editor de Apps Script: sin módulos, con sus
 * objetos `Logica` y `Textos` en el ámbito global. `Codigo.js` no se carga: usa los servicios de Google.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const CARPETA = import.meta.dirname;

/** Las funciones del script, sin tipos: son JavaScript plano. */
type Modulo = Record<string, any>;

export function cargarScript(): { Logica: Modulo; Textos: Modulo } {
	const contexto = createContext({});
	for (const archivo of ['Logica.js', 'Textos.js']) {
		runInContext(readFileSync(join(CARPETA, archivo), 'utf8'), contexto, { filename: archivo });
	}
	return { Logica: contexto.Logica as Modulo, Textos: contexto.Textos as Modulo };
}
