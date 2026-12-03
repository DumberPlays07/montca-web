/**
 * Panel de webmaster (T155 y T166, US14 y US17, diseno.md S8, contracts/api-admin.md). Se engancha a
 * `src/components/inscripciones/panel/`.
 *
 * La sesión vive en cookies `HttpOnly` que este script no ve: aquí no hay tokens. Nada de lo que pasa por la página
 * (contraseña, código, clave del segundo factor, datos de personas) se guarda en el navegador, se escribe en la
 * consola ni va en la dirección, y todo lo que llega del servidor se pinta como texto.
 */
import { t, type ClaveTextoInscripcion } from '../components/inscripciones/textos-inscripciones.ts';
import { rellenar } from '../components/textos-eventos.ts';
import type { Idioma } from '../components/textos-navegacion';
import { limitarTiempo } from '../lib/tiempo-maximo.ts';
import { ejecutarOcupado, formatearEspera, pintarErrorCampo, type RespuestaApi } from './inscripciones-cliente.ts';

// ---------------------------------------------------------------------------------------------
// Peticiones
// ---------------------------------------------------------------------------------------------

export interface ClienteAdmin {
	/** Llama a `/api/admin/{ruta}`. Nunca lanza por un fallo de red. */
	llamar(ruta: string, cuerpo?: object, metodo?: 'POST' | 'DELETE'): Promise<RespuestaApi>;
}

const TIEMPO_MAXIMO_MS = 15_000;
const NO_DISPONIBLE: RespuestaApi = { ok: false, error: 'no_disponible' };

export function crearClienteAdmin(opciones: { peticion?: typeof fetch; tiempoMaximoMs?: number } = {}): ClienteAdmin {
	return {
		async llamar(ruta, cuerpo, metodo = 'POST') {
			// Variable local: llamar a `fetch` como método de otro objeto da «Illegal invocation» en el navegador.
			const peticion = opciones.peticion ?? fetch;
			const tiempo = limitarTiempo(opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_MS);
			try {
				const respuesta = await peticion(`/api/admin/${ruta}`, {
					method: metodo,
					// La cabecera propia es la que impide que otro sitio mande peticiones con la sesión (api-admin.md).
					headers: { 'content-type': 'application/json', 'x-montca-panel': '1' },
					body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
					cache: 'no-store',
					credentials: 'same-origin',
					signal: tiempo.signal,
				});
				const datos = (await respuesta.json()) as Record<string, unknown> | null;
				const valida = datos?.ok === true || (datos?.ok === false && typeof datos.error === 'string');
				return valida ? (datos as RespuestaApi) : NO_DISPONIBLE;
			} catch {
				return NO_DISPONIBLE;
			} finally {
				tiempo.cancelar();
			}
		},
	};
}

// ---------------------------------------------------------------------------------------------
// El panel
// ---------------------------------------------------------------------------------------------

type Fallo = Extract<RespuestaApi, { ok: false }>;

export interface OpcionesPanel {
	cliente: ClienteAdmin;
}

export function iniciarPanel(raiz: HTMLElement, opciones: OpcionesPanel): void {
	const { cliente } = opciones;
	const lang: Idioma = raiz.dataset.idioma === 'es' ? 'es' : 'ca';
	const texto = (clave: ClaveTextoInscripcion, huecos: Record<string, string | number> = {}) => rellenar(t(lang, clave), huecos);
	const uno = <T extends HTMLElement = HTMLElement>(selector: string, dentro: ParentNode = raiz) => dentro.querySelector<T>(selector)!;

	/** Un aviso de `AvisoFormulario` en su hueco; `null` lo quita. */
	const avisar = (selector: string, mensaje: string | null) => {
		const hueco = uno(selector);
		uno('[data-texto-aviso]', hueco).textContent = mensaje ?? '';
		hueco.hidden = mensaje === null;
	};

	const acceso = uno('[data-acceso]');
	const contenido = uno('[data-contenido-panel]');
	const salirBoton = uno<HTMLButtonElement>('[data-salir]');
	const formularioContrasena = uno<HTMLFormElement>('[data-formulario="contrasena"]');
	const formularioCodigo = uno<HTMLFormElement>('[data-formulario="codigo"]');
	const correo = uno<HTMLInputElement>('#acceso-correo');
	const contrasena = uno<HTMLInputElement>('#acceso-contrasena');
	const codigo = uno<HTMLInputElement>('#acceso-codigo');
	const alta = uno('[data-alta]');

	/** El QR y la clave son el segundo factor: en cuanto dejan de hacer falta, se quitan del DOM. */
	function quitarAlta(): void {
		uno('[data-hueco-qr]').replaceChildren();
		uno('[data-texto-clave]').textContent = '';
		uno('[data-clave]').hidden = true;
		alta.hidden = true;
	}

	function limpiarAvisos(): void {
		for (const selector of ['[data-aviso-sesion]', '[data-aviso-contrasena]', '[data-aviso-codigo]', '[data-aviso-salir]']) {
			avisar(selector, null);
		}
		pintarErrorCampo(raiz, 'acceso-codigo', null);
	}

	/** El primer paso, sin nada de la sesión anterior. Con `motivo`, la frase de por qué se ha vuelto. */
	function pedirContrasena(motivo?: ClaveTextoInscripcion): void {
		limpiarAvisos();
		quitarAlta();
		formularioContrasena.reset();
		formularioCodigo.reset();
		contenido.hidden = true;
		salirBoton.hidden = true;
		acceso.hidden = false;
		formularioContrasena.hidden = false;
		formularioCodigo.hidden = true;
		if (motivo !== undefined) {
			avisar('[data-aviso-sesion]', texto(motivo));
		}
		correo.focus();
	}

	function pedirCodigo(): void {
		limpiarAvisos();
		acceso.hidden = false;
		formularioContrasena.hidden = true;
		formularioCodigo.hidden = false;
		salirBoton.hidden = false;
		codigo.value = '';
		codigo.focus();
	}

	/** La primera vez: da de alta el factor y enseña el QR (si lo hay), la clave y el campo del primer código. */
	async function darDeAlta(): Promise<void> {
		const respuesta = await cliente.llamar('sesion/mfa/alta', {});
		if (!respuesta.ok) {
			if (respuesta.error === 'mfa_ya_activa') {
				quitarAlta();
				pedirCodigo();
				return;
			}
			volverPorError(respuesta, '[data-aviso-contrasena]');
			return;
		}
		quitarAlta();
		pedirCodigo();
		const qr = typeof respuesta.qr === 'string' && respuesta.qr.startsWith('data:image/svg+xml') ? respuesta.qr : null;
		if (qr !== null) {
			const imagen = raiz.ownerDocument.createElement('img');
			imagen.setAttribute('src', qr);
			imagen.setAttribute('alt', raiz.dataset.textoQr ?? '');
			uno('[data-hueco-qr]').append(imagen);
		}
		const clave = claveDeUri(respuesta.uri);
		uno('[data-texto-clave]').textContent = clave;
		uno('[data-clave]').hidden = clave === '';
		alta.hidden = false;
		uno('[data-titulo-alta]').focus();
	}

	/** Una negativa que echa fuera (sesión, permiso) vuelve al primer paso; el resto se dice en `aviso`. */
	function volverPorError(fallo: Fallo, aviso: string): void {
		if (fallo.error === 'sin_sesion') {
			pedirContrasena('panel_error_sin_sesion');
			return;
		}
		if (fallo.error === 'no_autorizado') {
			pedirContrasena('panel_error_no_autorizado');
			return;
		}
		avisar(aviso, mensajeDeAcceso(fallo));
	}

	function mensajeDeAcceso(fallo: Fallo): string {
		if (fallo.error === 'credenciales') {
			return texto('panel_error_credenciales');
		}
		if (fallo.error === 'limite_intentos') {
			return texto('panel_error_limite_intentos', { espera: formatearEspera(lang, fallo.reintentarEnSegundos) });
		}
		return texto('panel_error_cargar');
	}

	function entrar(): void {
		quitarAlta();
		acceso.hidden = true;
		formularioCodigo.reset();
		contenido.hidden = false;
		salirBoton.hidden = false;
		uno('[data-titulo-panel]').focus();
	}

	formularioContrasena.addEventListener('submit', (evento) => {
		evento.preventDefault();
		void ejecutarOcupado(uno('[data-boton-enviar]', formularioContrasena), async () => {
			limpiarAvisos();
			const datos = { correo: correo.value.trim(), contrasena: contrasena.value };
			if (datos.correo === '' || datos.contrasena === '') {
				avisar('[data-aviso-contrasena]', texto('panel_error_credenciales'));
				(datos.correo === '' ? correo : contrasena).focus();
				return;
			}
			const respuesta = await cliente.llamar('sesion', datos);
			if (!respuesta.ok) {
				if (respuesta.error === 'credenciales') {
					contrasena.value = '';
					contrasena.focus();
				}
				volverPorError(respuesta, '[data-aviso-contrasena]');
				return;
			}
			contrasena.value = '';
			if (respuesta.mfa === 'alta') {
				await darDeAlta();
			} else {
				pedirCodigo();
			}
		});
	});

	formularioCodigo.addEventListener('submit', (evento) => {
		evento.preventDefault();
		void ejecutarOcupado(uno('[data-boton-enviar]', formularioCodigo), async () => {
			avisar('[data-aviso-codigo]', null);
			pintarErrorCampo(raiz, 'acceso-codigo', null);
			const codigoMalo = () => {
				pintarErrorCampo(raiz, 'acceso-codigo', texto('panel_error_codigo_mfa'));
				codigo.focus();
			};
			// Vacío no se manda: cada petición gasta uno de los 5 intentos.
			if (codigo.value.trim() === '') {
				codigoMalo();
				return;
			}
			const respuesta = await cliente.llamar('sesion/mfa', { codigo: codigo.value });
			if (respuesta.ok) {
				entrar();
			} else if (respuesta.error === 'codigo_mfa') {
				codigoMalo();
			} else if (respuesta.error === 'mfa_sin_alta') {
				await darDeAlta();
			} else {
				volverPorError(respuesta, '[data-aviso-codigo]');
			}
		});
	});

	salirBoton.addEventListener('click', () => {
		void (async () => {
			avisar('[data-aviso-salir]', null);
			salirBoton.disabled = true;
			const respuesta = await cliente.llamar('sesion', undefined, 'DELETE');
			salirBoton.disabled = false;
			if (respuesta.ok) {
				pedirContrasena();
			} else {
				// Las cookies siguen ahí: no se finge que se ha salido.
				avisar('[data-aviso-salir]', texto('panel_error_desar'));
			}
		})();
	});

	acceso.hidden = false;
}

/** La clave para escribirla a mano, del `otpauth://`. */
function claveDeUri(uri: unknown): string {
	try {
		return new URL(String(uri)).searchParams.get('secret') ?? '';
	} catch {
		return '';
	}
}
