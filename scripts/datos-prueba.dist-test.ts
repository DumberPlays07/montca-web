/**
 * Ningún dato de prueba llega a la web publicada (T199, FR-088): ni nombres de equipo, correos, teléfonos o fechas de
 * nacimiento de la semilla y los tests, ni los tokens del simulador. La lista sale de esas fuentes, no se escribe a
 * mano. Mira el `dist/` real, así que corre después del build (`postbuild`), como `enlaces-equipo.dist-test.ts`.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { TOKENS_PRUEBA } from '../src/scripts/inscripciones-prueba.ts';

const RAIZ = join(import.meta.dirname, '..');

function ficheros(carpeta: string, patron: RegExp): string[] {
	return readdirSync(join(RAIZ, carpeta), { recursive: true, encoding: 'utf8' })
		.filter((ruta) => patron.test(ruta))
		.map((ruta) => join(RAIZ, carpeta, ruta));
}

const leer = (ruta: string) => readFileSync(ruta, 'utf8');

const FUENTES = [
	...ficheros('supabase', /(^seed|\.test)\.sql$/),
	...ficheros('src', /(\.test|inscripciones-prueba|datos-prueba|dom-falso)\.ts$/),
].map(leer);

function extraer(...patrones: RegExp[]): string[] {
	const valores = FUENTES.flatMap((texto) => patrones.flatMap((patron) => [...texto.matchAll(patron)].map((m) => m[1])));
	return [...new Set(valores)];
}

// Los contactos de Montca son públicos y salen en el pie de todas las páginas.
const contacto = leer(join(RAIZ, 'src/components/contacto.ts'));
const CORREOS_PUBLICOS = [...contacto.matchAll(/'([^'\s]+@[^'\s]+)'/g)].map((m) => m[1]);
const TELEFONOS_PUBLICOS = [...contacto.matchAll(/'34(\d{9})'/g)].map((m) => m[1]);

/**
 * Solo nombres propios de dos o más palabras («Los Rayos»): los de una («Equipo», «Lobos») coinciden con texto corriente
 * de la web, y así quedan fuera las claves y los mensajes de los tests que los patrones también recogen.
 */
const NOMBRE_PROPIO = /^\p{Lu}[^.<>@]* \S/u;

const equipos = extraer(
	/\bequipo(?:\(|:\s*)\s*['"]([^'"\n]+)['"]/g,
	/\bnombre:\s*'([^'\n]+)',\s*categoria:/g,
	// SQL: el nombre va detrás de la categoría, o es el primer argumento de `pg_temp.crear`.
	/'(?:juvenil-senior|infantil-cadet|cat-[\w-]+)',\s*'([^'\n]+)'/g,
	/pg_temp\.crear\(\s*'(?!juvenil-senior|infantil-cadet)([^'\n]+)'/g,
).filter((nombre) => NOMBRE_PROPIO.test(nombre));

const correos = extraer(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g).filter((correo) => !CORREOS_PUBLICOS.includes(correo));

const telefonos = extraer(/(?<![\w.-])(?:\+34 ?)?([67]\d{2}(?: ?\d{2,3}){2,3})(?![\w.-])/g)
	.map((telefono) => telefono.replaceAll(' ', ''))
	.filter((telefono) => telefono.length === 9 && !TELEFONOS_PUBLICOS.includes(telefono));

// Solo fechas de personas: las del torneo son posteriores a 2019.
const fechas = extraer(/['"]((?:19[5-9]\d|20[01]\d)-\d\d-\d\d)['"]/g);

const DATOS: Record<string, { valores: string[]; formas: (valor: string) => (string | RegExp)[] }> = {
	'nombres de equipo': { valores: equipos, formas: (nombre) => [nombre] },
	correos: { valores: correos, formas: (correo) => [correo] },
	teléfonos: {
		valores: telefonos,
		// Seguidas o con espacios, sin confundirse con un trozo de otro número.
		formas: (telefono) => [new RegExp(`(?<![\\d.])${[...telefono].join(' ?')}(?![\\d.])`)],
	},
	'fechas de nacimiento': { valores: fechas, formas: (fecha) => [fecha, fecha.split('-').reverse().join('/')] },
	'tokens del simulador': { valores: Object.values(TOKENS_PRUEBA), formas: (token) => [token] },
};

// En una vista previa con el simulador, los datos de prueba van a propósito (producción rechaza ese modo al construir).
const conSimulador = process.env.PUBLIC_INSCRIPCIONES_MODO === 'prueba';

describe('datos de prueba en dist/', { skip: conSimulador }, () => {
	const paginas = ficheros('dist', /\.(html|js)$/).map((ruta) => ({ ruta: relative(RAIZ, ruta), texto: leer(ruta) }));

	it('hay páginas que mirar y contactos públicos que excluir', () => {
		assert.ok(paginas.length > 0);
		assert.ok(CORREOS_PUBLICOS.length > 0 && TELEFONOS_PUBLICOS.length > 0);
	});

	for (const [tipo, { valores, formas }] of Object.entries(DATOS)) {
		it(`sin ${tipo}`, () => {
			assert.ok(valores.length > 0, `no se ha sacado ningún dato de las fuentes: ${tipo}`);
			const encontrados = valores.flatMap((valor) =>
				paginas
					.filter(({ texto }) => formas(valor).some((forma) => (typeof forma === 'string' ? texto.includes(forma) : forma.test(texto))))
					.map(({ ruta }) => `${valor} en ${ruta}`),
			);
			assert.deepEqual(encontrados, []);
		});
	}
});
