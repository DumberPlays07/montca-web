/**
 * El enlace de gestión que se envía por correo (C1) y sale en la confirmación de crear equipo tiene que llevar a una
 * página publicada. Mira el `dist/` real, así que corre después del build (`postbuild`), no con `npm test`: en
 * Netlify las pruebas van antes de construir. Por eso el nombre no acaba en `.test.ts`.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { enlacesDelEquipo } from '../src/lib/inscripciones/enlaces-equipo.ts';

const DIST = join(import.meta.dirname, '..', 'dist');

describe('enlace de gestión del equipo en dist/', () => {
	for (const idioma of ['ca', 'es'] as const) {
		it(`${idioma}: la página existe y lleva noindex`, () => {
			const { enlaceGestion } = enlacesDelEquipo('https://montca.example', idioma, 'INV', 'GES');
			const pagina = join(DIST, new URL(enlaceGestion).pathname, 'index.html');
			assert.ok(existsSync(pagina), `no existe ${pagina}`);
			assert.match(readFileSync(pagina, 'utf8'), /<meta name="robots" content="noindex, nofollow"/);
		});
	}
});
