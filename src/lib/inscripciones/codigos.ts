/**
 * Códigos de 6 cifras y hashes con secreto (research R4, FR-028, FR-045).
 *
 * SOLO DE SERVIDOR: usa `node:crypto` y lee `CODIGO_HASH_PEPPER` e `IP_HASH_PEPPER`, que existen
 * únicamente en las Functions de Netlify. Ningún componente, página ni layout puede importarlo
 * (lo comprueba `codigos.test.ts`).
 *
 * Los errores nombran la variable que falta y nunca repiten el código ni la IP recibidos: lo que
 * entra aquí no debe acabar en los registros de la Function (FR-091).
 */
import { createHmac, randomInt } from 'node:crypto';

const CIFRAS_CODIGO = 6;
/** Cuántos códigos hay: del 000000 al 999999. */
const TOTAL_CODIGOS = 10 ** CIFRAS_CODIGO;
const FORMATO_CODIGO = new RegExp(`^\\d{${CIFRAS_CODIGO}}$`);

export type Entorno = Readonly<Record<string, string | undefined>>;

/**
 * Código de equipo escrito por una persona: «123 456» da «123456». Los ceros de delante se
 * conservan porque es texto. Devuelve `null` si no son exactamente 6 cifras (el caso normal de
 * un código mal escrito, que la API responde como `codigo_no_valido`) o si no es un texto.
 */
export function normalizarCodigoEquipo(entrada: unknown): string | null {
	if (typeof entrada !== 'string') {
		return null;
	}
	const sinEspacios = entrada.replace(/\s/g, '');
	return FORMATO_CODIGO.test(sinEspacios) ? sinEspacios : null;
}

/**
 * Código de verificación del tutor (C2). `randomInt` elige con muestreo con rechazo, así que cada
 * código tiene la misma probabilidad (sin el sesgo de calcular un módulo). El parámetro permite
 * sustituir la fuente aleatoria en los tests.
 */
export function generarCodigoVerificacion(aleatorio: (minimo: number, maximo: number) => number = randomInt): string {
	return String(aleatorio(0, TOTAL_CODIGOS)).padStart(CIFRAS_CODIGO, '0');
}

function leerSecreto(nombre: string, entorno: Entorno): string {
	const valor = entorno[nombre];
	if (valor === undefined || valor.trim() === '') {
		throw new Error(`Falta la variable de entorno ${nombre}. Defínala en Netlify (secreta) o en un .env local.`);
	}
	return valor;
}

function hmacHexadecimal(secreto: string, texto: string): string {
	return createHmac('sha256', secreto).update(texto).digest('hex');
}

/**
 * HMAC-SHA-256 del código de verificación con `CODIGO_HASH_PEPPER`. Es lo único que se guarda:
 * sin el secreto, que no está en la base, un hash de 10⁶ posibilidades no se puede invertir.
 */
export function hashearCodigoVerificacion(codigo: string, entorno: Entorno = process.env): string {
	const secreto = leerSecreto('CODIGO_HASH_PEPPER', entorno);
	if (!FORMATO_CODIGO.test(codigo)) {
		throw new Error(`El código de verificación debe tener ${CIFRAS_CODIGO} cifras.`);
	}
	return hmacHexadecimal(secreto, codigo);
}

/**
 * HMAC-SHA-256 de la IP con `IP_HASH_PEPPER`. La IP en claro no llega a la base ni a los registros
 * (research R4); un SHA simple se invertiría en minutos porque IPv4 solo tiene 2³² valores.
 */
export function hashearIp(ip: string, entorno: Entorno = process.env): string {
	const secreto = leerSecreto('IP_HASH_PEPPER', entorno);
	if (ip.trim() === '') {
		throw new Error('La IP no puede estar vacía.');
	}
	return hmacHexadecimal(secreto, ip);
}
