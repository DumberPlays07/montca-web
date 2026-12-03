/**
 * El navegador del webmaster para los E2E del panel (E8 y E9): llama al handler real de
 * `netlify/functions/api-admin.mts` y guarda las cookies de la sesión. El código TOTP se calcula aquí (RFC 6238) con
 * la clave que devuelve el alta, como haría la aplicación de autenticación.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import apiAdmin from '../../netlify/functions/api-admin.mts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { crearPeticion } from '../utilidades.ts';

/** Las del seed: solo existen en la base local. */
export const WEBMASTER = { correo: 'webmaster@local.test', contrasena: 'webmaster-local-1234' };

// ---------------------------------------------------------------------------------------------
// Sesión: las cookies que guardaría el navegador
// ---------------------------------------------------------------------------------------------

export interface Respuesta {
	estado: number;
	datos: Record<string, any>;
	setCookie: string[];
}

export class Navegador {
	readonly cookies = new Map<string, string>();
	/** El handler real. Una prueba puede cambiarlo para enchufar un caso de uso con un correo que pueda leer. */
	manejador: (peticion: Request, contexto: Context) => Promise<Response> = apiAdmin;
	readonly ip: string;

	constructor(ip: string) {
		this.ip = ip;
	}

	async pedir(ruta: string, cuerpo: object = {}, metodo = 'POST'): Promise<Respuesta> {
		const cookie = [...this.cookies].map(([nombre, valor]) => `${nombre}=${valor}`).join('; ');
		const peticion = crearPeticion(`/api/admin/${ruta}`, cuerpo, {
			metodo,
			cabeceras: { 'x-montca-panel': '1', ...(cookie === '' ? {} : { cookie }) },
		});
		const respuesta = await this.manejador(peticion, { ip: this.ip } as Context);
		const setCookie = respuesta.headers.getSetCookie();
		for (const linea of setCookie) {
			const [par, ...atributos] = linea.split(';').map((parte) => parte.trim());
			const [nombre, valor] = par.split('=');
			if (atributos.includes('Max-Age=0')) {
				this.cookies.delete(nombre);
			} else {
				this.cookies.set(nombre, valor);
			}
		}
		return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, setCookie };
	}

	entrar(correo: string, contrasena: string): Promise<Respuesta> {
		return this.pedir('sesion', { correo, contrasena });
	}
}

/** RFC 6238 con los valores de Supabase Auth: SHA-1, 6 cifras, pasos de 30 s. */
export function codigoTotp(claveBase32: string, ahora = Date.now()): string {
	const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	let bits = '';
	for (const letra of claveBase32.replace(/=+$/, '').toUpperCase()) {
		bits += ALFABETO.indexOf(letra).toString(2).padStart(5, '0');
	}
	const clave = Buffer.from((bits.match(/.{8}/g) ?? []).map((octeto) => parseInt(octeto, 2)));
	const contador = Buffer.alloc(8);
	contador.writeBigUInt64BE(BigInt(Math.floor(ahora / 30_000)));
	const resumen = createHmac('sha1', clave).update(contador).digest();
	const desplazamiento = resumen[19] & 0x0f;
	return String((resumen.readUInt32BE(desplazamiento) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function claveDeUri(uri: string): string {
	const clave = new URL(uri).searchParams.get('secret');
	assert.ok(clave, 'la uri lleva la clave');
	return clave;
}

/** Entra con la contraseña y da de alta el segundo paso: solo para la base recién reiniciada, sin factor todavía. */
export async function entrarConDosPasos(ip: string): Promise<Navegador> {
	const navegador = new Navegador(ip);
	const acceso = await navegador.entrar(WEBMASTER.correo, WEBMASTER.contrasena);
	assert.deepEqual(acceso.datos, { ok: true, mfa: 'alta' });
	const alta = await navegador.pedir('sesion/mfa/alta');
	assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
	const verificado = await navegador.pedir('sesion/mfa', { codigo: codigoTotp(claveDeUri(alta.datos.uri)) });
	assert.equal(verificado.estado, 200, JSON.stringify(verificado.datos));
	return navegador;
}
