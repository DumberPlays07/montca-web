/**
 * Red de seguridad contra secretos en el repositorio (FR-060, plan §1): el IBAN, la clave de servicio
 * de Supabase y los `.env` no se suben nunca. Se recorren los archivos que Git conoce (los versionados
 * y los nuevos que `.gitignore` no oculta), así un secreto se detecta antes del `git add`, y no
 * los `.env` locales que están ignorados a propósito.
 *
 * Los ejemplos de los tests se construyen en tiempo de ejecución: este archivo no contiene nada
 * que cumpla los patrones.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';

const RAIZ = join(import.meta.dirname, '..', '..', '..');
const TAMANO_MAXIMO_BYTES = 2 * 1024 * 1024;

// «ES», dos dígitos de control y veinte más (22 cifras), con o sin espacios cada cuatro.
const IBAN_ESPANOL = /\bES\s?\d{2}(?:\s?\d{4}){5}\b/;
const TRES_PARTES_JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;
const CLAVE_SECRETA_NUEVA = /\bsb_secret_[A-Za-z0-9_-]{16,}/;
const CLAVE_ASIGNADA = /\bSUPABASE_SERVICE_ROLE_KEY\s*[=:]\s*["']?[A-Za-z0-9._-]{20,}/;

export type TipoSecreto = 'iban' | 'clave_de_servicio';

/** Devuelve qué tipos de secreto aparecen en `texto`. */
export function buscarSecretos(texto: string): TipoSecreto[] {
	const encontrados = new Set<TipoSecreto>();
	if (IBAN_ESPANOL.test(texto)) {
		encontrados.add('iban');
	}
	if (CLAVE_SECRETA_NUEVA.test(texto) || CLAVE_ASIGNADA.test(texto)) {
		encontrados.add('clave_de_servicio');
	}
	// La clave anónima de Supabase también es un JWT y es pública por diseño: solo falla el que
	// declara `role: service_role` en su contenido.
	for (const coincidencia of texto.matchAll(TRES_PARTES_JWT)) {
		try {
			const contenido = JSON.parse(Buffer.from(coincidencia[1], 'base64url').toString('utf8')) as { role?: unknown };
			if (contenido.role === 'service_role') {
				encontrados.add('clave_de_servicio');
			}
		} catch {
			// No era un JWT de verdad (por ejemplo, un texto que empieza por «eyJ»): se ignora.
		}
	}
	return [...encontrados];
}

/** `true` si la ruta es un `.env` de verdad; `.env.example` solo lleva nombres y se permite. */
export function esEnvSubido(ruta: string): boolean {
	const nombre = basename(ruta);
	return /^\.env(\..+)?$/.test(nombre) && nombre !== '.env.example';
}

function codificar(objeto: object): string {
	return Buffer.from(JSON.stringify(objeto)).toString('base64url');
}

function jwtDeEjemplo(role: string): string {
	return `${codificar({ alg: 'HS256', typ: 'JWT' })}.${codificar({ iss: 'supabase-demo', role })}.${'x'.repeat(24)}`;
}

describe('buscarSecretos', () => {
	const cifras = (n: number) => '0123456789'.repeat(3).slice(0, n);

	it('detecta un IBAN español pegado, con espacios y en medio de un texto', () => {
		assert.deepEqual(buscarSecretos(`ES${cifras(22)}`), ['iban']);
		assert.deepEqual(buscarSecretos(['ES91', '2100', '0418', '4502', '0005', '1332'].join(' ')), ['iban']);
		assert.deepEqual(buscarSecretos(`Pague a ES${cifras(22)} antes del viernes`), ['iban']);
	});

	it('no se confunde con números parecidos', () => {
		assert.deepEqual(buscarSecretos(`ES${cifras(21)}`), []);
		assert.deepEqual(buscarSecretos(`ES${cifras(23)}`), []);
		assert.deepEqual(buscarSecretos(`es${cifras(22)}`), []);
		assert.deepEqual(buscarSecretos('IBAN_ASOCIACION='), []);
		assert.deepEqual(buscarSecretos('El IBAN sale de IBAN_ASOCIACION al enviar el correo.'), []);
	});

	it('detecta una clave de servicio en formato JWT, y no la clave anónima', () => {
		assert.deepEqual(buscarSecretos(`clave: ${jwtDeEjemplo('service_role')}`), ['clave_de_servicio']);
		assert.deepEqual(buscarSecretos(`clave: ${jwtDeEjemplo('anon')}`), []);
	});

	it('detecta una clave secreta en el formato nuevo de Supabase', () => {
		assert.deepEqual(buscarSecretos(`sb_${'secret'}_${'a1B2c3D4e5F6g7H8i9'}`), ['clave_de_servicio']);
		assert.deepEqual(buscarSecretos(`sb_${'publishable'}_${'a1B2c3D4e5F6g7H8i9'}`), []);
	});

	it('detecta la variable asignada con un valor, pero no vacía ni solo con el nombre', () => {
		assert.deepEqual(buscarSecretos(`SUPABASE_SERVICE_ROLE_KEY=${'k'.repeat(30)}`), ['clave_de_servicio']);
		assert.deepEqual(buscarSecretos('SUPABASE_SERVICE_ROLE_KEY='), []);
		assert.deepEqual(buscarSecretos('Pon SUPABASE_SERVICE_ROLE_KEY en Netlify como secreta.'), []);
	});

	it('un texto que empieza por «eyJ» pero no es un JWT no falla', () => {
		assert.deepEqual(buscarSecretos('eyJhbGciOi.eyJzdWIiOi.firma-de-prueba'), []);
	});
});

describe('esEnvSubido', () => {
	it('.env y sus variantes son secretos; .env.example, no', () => {
		for (const ruta of ['.env', '.env.local', '.env.production', 'netlify/.env', 'supabase/.env.local']) {
			assert.equal(esEnvSubido(ruta), true, ruta);
		}
		for (const ruta of ['.env.example', 'docs/entorno.md', 'src/env.ts', '.environment.md']) {
			assert.equal(esEnvSubido(ruta), false, ruta);
		}
	});
});

describe('el repositorio no contiene secretos', () => {
	function archivosDelRepositorio(): string[] {
		const salida = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
			cwd: RAIZ,
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
		});
		return salida.split('\0').filter((ruta) => ruta !== '');
	}

	function leerComoTexto(ruta: string): string | null {
		try {
			if (statSync(join(RAIZ, ruta)).size > TAMANO_MAXIMO_BYTES) {
				return null;
			}
			const contenido = readFileSync(join(RAIZ, ruta));
			// Un byte nulo delata un archivo binario (imágenes, fuentes): no tiene texto que mirar.
			return contenido.includes(0) ? null : contenido.toString('utf8');
		} catch {
			// Versionado pero borrado en el disco: no hay nada que leer.
			return null;
		}
	}

	const archivos = archivosDelRepositorio();

	it('Git conoce archivos (el recorrido funciona)', () => {
		assert.ok(archivos.length > 0);
		assert.ok(archivos.includes('package.json'));
	});

	it('no hay ningún .env subido ni sin ignorar', () => {
		assert.deepEqual(archivos.filter(esEnvSubido), []);
	});

	it('ningún archivo contiene un IBAN ni una clave de servicio de Supabase', () => {
		const hallazgos: string[] = [];
		for (const ruta of archivos) {
			const texto = leerComoTexto(ruta);
			if (texto === null) {
				continue;
			}
			for (const tipo of buscarSecretos(texto)) {
				// Solo se dice dónde y qué tipo, nunca el valor: el fallo no debe copiar el secreto a los registros.
				hallazgos.push(`${ruta}: ${tipo}`);
			}
		}
		assert.deepEqual(hallazgos, []);
	});
});
