/**
 * Puerta de build de los textos sin redactar de las inscripciones (como la de `BORRADOR` de los textos
 * legales, research R8): con `CONTEXT=production`, el build falla si algún diccionario de textos de las
 * inscripciones conserva la marca `[PENDIENTE]`. Fuera de producción solo avisa, para poder trabajar con
 * textos a medias.
 *
 * Uso: `npm run comprobar:textos` (lo ejecuta `prebuild`). Mira los archivos `textos-*.ts` de
 * `src/components/inscripciones/` y de `src/lib/inscripciones/` (correos incluidos), los de las solicitudes (spec 003) y los de las actividades (spec 004); una carpeta nueva con
 * diccionarios se añade a `ARCHIVOS_DE_TEXTOS`. Nunca modifica nada.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Dónde viven los diccionarios `textos-*.ts` (carpetas, con sus subcarpetas). */
export const ARCHIVOS_DE_TEXTOS = ['src/components/inscripciones', 'src/lib/inscripciones', 'src/components/solicitudes', 'src/lib/solicitudes', 'src/components/actividades'];

const MARCA = '[PENDIENTE]';
const FORMATO_DICCIONARIO = /^textos-.+\.ts$/;

export interface EntradaComprobacion {
	/** Raíz del repositorio. */
	raiz: string;
	/** Valor de `CONTEXT` de Netlify. */
	contexto: string | undefined;
}

export interface TextoPendiente {
	/** Ruta relativa a la raíz, con `/`. */
	archivo: string;
	linea: number;
}

export interface ResultadoComprobacion {
	/** `false` solo con `CONTEXT=production` y alguna marca. */
	ok: boolean;
	pendientes: TextoPendiente[];
	mensaje: string;
}

/** Los archivos `textos-*.ts` de las carpetas de diccionarios, con `/` como separador. */
export function listarArchivosDeTextos(raiz: string): string[] {
	const archivos: string[] = [];
	const recorrer = (carpeta: string): void => {
		if (!existsSync(carpeta)) {
			return;
		}
		for (const nombre of readdirSync(carpeta)) {
			const ruta = join(carpeta, nombre);
			if (statSync(ruta).isDirectory()) {
				recorrer(ruta);
			} else if (FORMATO_DICCIONARIO.test(nombre)) {
				archivos.push(ruta.replaceAll('\\', '/'));
			}
		}
	};
	for (const carpeta of ARCHIVOS_DE_TEXTOS) {
		recorrer(join(raiz, carpeta));
	}
	return archivos.sort();
}

export function comprobarTextosPendientes(entrada: EntradaComprobacion): ResultadoComprobacion {
	const pendientes: TextoPendiente[] = [];
	for (const archivo of listarArchivosDeTextos(entrada.raiz)) {
		readFileSync(archivo, 'utf8')
			.split(/\r?\n/)
			.forEach((texto, indice) => {
				if (texto.includes(MARCA)) {
					pendientes.push({ archivo: relative(entrada.raiz, archivo).replaceAll('\\', '/'), linea: indice + 1 });
				}
			});
	}
	const lugares = pendientes.map((pendiente) => `${pendiente.archivo}:${pendiente.linea}`).join(', ');
	if (pendientes.length === 0) {
		return { ok: true, pendientes, mensaje: 'Sin textos pendientes de redactar en los diccionarios de las inscripciones.' };
	}
	if (entrada.contexto !== 'production') {
		return { ok: true, pendientes, mensaje: `Aviso: ${pendientes.length} texto(s) con la marca ${MARCA} (${lugares}). Con CONTEXT=production el build fallaría.` };
	}
	return {
		ok: false,
		pendientes,
		mensaje: `Con CONTEXT=production no se puede publicar ningún texto con la marca ${MARCA}: ${lugares}. Hay que redactarlo y quitar la marca.`,
	};
}

if (import.meta.main) {
	const resultado = comprobarTextosPendientes({ raiz: fileURLToPath(new URL('../', import.meta.url)), contexto: process.env.CONTEXT });
	(resultado.ok ? console.log : console.error)(resultado.mensaje);
	process.exitCode = resultado.ok ? 0 : 1;
}
