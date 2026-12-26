/** El panel de webmasters no se puede incrustar en otra web (cabeceras de `netlify.toml`). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const toml = readFileSync(join(import.meta.dirname, '..', 'netlify.toml'), 'utf8');

/** El bloque `[[headers]]` de una ruta, hasta el siguiente. */
function cabecerasDe(ruta: string): string {
	return toml.split('[[headers]]').find((bloque) => bloque.includes(`for = "${ruta}"`)) ?? '';
}

describe('cabeceras de administración en netlify.toml', () => {
	for (const ruta of ['/admin/*', '/es/admin/*']) {
		it(`${ruta} no se deja incrustar en otra web`, () => {
			const cabeceras = cabecerasDe(ruta);
			assert.match(cabeceras, /^\s*Content-Security-Policy = "frame-ancestors 'none'"$/m);
			assert.match(cabeceras, /^\s*X-Frame-Options = "DENY"$/m);
		});

		it(`${ruta} conserva las cabeceras que ya tenía`, () => {
			const cabeceras = cabecerasDe(ruta);
			for (const linea of ['X-Robots-Tag = "noindex"', 'Referrer-Policy = "no-referrer"', 'Cache-Control = "no-store"']) {
				assert.ok(cabeceras.includes(linea), linea);
			}
		});
	}
});
