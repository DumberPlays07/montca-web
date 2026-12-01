/**
 * Cliente base de las pantallas de inscripción (T041, spec 002): lo que comparten todos los
 * formularios y pantallas para hablar con `/api/…` y con la página. Cada historia añade después su
 * parte (`/api/acceso` en T085 y T092, la verificación en T134…); aquí solo está lo común.
 *
 * - Llamadas a la API (`crearClienteApi`): un `POST` de JSON a una ruta de `/api/`, con tiempo máximo.
 *   Nunca lanza: un fallo de red, una página de error de Netlify o un JSON que no es del contrato
 *   vuelven como `{ ok: false, error: 'no_disponible' }`.
 * - Modo `prueba` (`clienteDelEntorno`): `PUBLIC_INSCRIPCIONES_MODO=prueba` cambia la red por
 *   `inscripciones-prueba.ts`. El build de producción lo rechaza (T035).
 * - `claveEnvio` (`crearClaveEnvio`): un UUID por formulario cargado; reenviarlo no crea nada dos
 *   veces (FR-018).
 * - Token del enlace (`leerFragmento`): sale del fragmento `#t=`, `#r=`, `#v=` o `#g=`, que el
 *   navegador no envía al servidor (research R4).
 * - Errores (`textoDeError`, `tituloResumenErrores`): el servidor devuelve un código, nunca un texto;
 *   aquí se traduce con el diccionario `textos-inscripciones.ts` (FR-093, FR-094).
 * - Interfaz: botón ocupado, resumen de errores con foco, error de campo y aviso al salir con datos
 *   sin enviar.
 *
 * Nada de lo que se escribe en un formulario se guarda en el navegador (ni almacenamiento local, ni
 * de sesión, ni cookies): hay datos de menores y de salud (diseno.md §2). Lo rellenado vive mientras
 * la página está abierta. El script tampoco escribe esos datos en la consola.
 *
 * El módulo no toca el DOM al cargarse: cada función recibe los elementos que usa, y por eso se
 * prueba en Node (`src/lib/inscripciones/inscripciones-cliente.test.ts`).
 */
import type { Idioma } from '../components/textos-navegacion';
import { rellenar, textosInscripciones } from '../components/inscripciones/textos-inscripciones.ts';
import { limitarTiempo } from '../lib/tiempo-maximo.ts';

// ---------------------------------------------------------------------------------------------
// Llamadas a la API
// ---------------------------------------------------------------------------------------------

/**
 * `{ ok: true, ...datos }` o `{ ok: false, error, ...extras }` (contracts/api-publica.md). Los extras
 * que el contrato nombra son `campos`, `reintentarEnSegundos`, `intentosRestantes` y `categoriaCorrecta`.
 */
export type RespuestaApi =
	| { ok: true; [clave: string]: unknown }
	| {
			ok: false;
			error: string;
			campos?: Record<string, string>;
			reintentarEnSegundos?: number;
			intentosRestantes?: number;
			categoriaCorrecta?: string;
			[clave: string]: unknown;
	  };

/** Lo que responde el modo `prueba` en lugar de la red. */
export type SimuladorApi = (ruta: string, cuerpo: object) => Promise<RespuestaApi>;

export interface ClienteApi {
	/** `POST` de `cuerpo` a `ruta` (siempre bajo `/api/`). Nunca lanza por un fallo de red. */
	llamar(ruta: string, cuerpo: object): Promise<RespuestaApi>;
}

export interface OpcionesClienteApi {
	/** Solo para las pruebas: por defecto, el `fetch` del navegador. */
	peticion?: typeof fetch;
	/** Responde en lugar de la red (modo `prueba`). */
	simulador?: SimuladorApi;
	/** Tiempo máximo de una llamada: pasado, el botón ocupado se libera y se avisa del fallo. */
	tiempoMaximoMs?: number;
}

/** Más que lo que tarda un envío normal y menos que lo que aguanta una persona mirando un botón ocupado. */
const TIEMPO_MAXIMO_POR_DEFECTO_MS = 15_000;

const NO_DISPONIBLE: RespuestaApi = { ok: false, error: 'no_disponible' };

/** Solo estas rutas: una ruta de otro sitio sería un fallo del programador, no algo que reintentar. */
const RUTA_DE_API = /^\/api\/[a-z0-9/_-]*$/;

function esRespuestaApi(cuerpo: unknown): cuerpo is RespuestaApi {
	if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
		return false;
	}
	const { ok, error } = cuerpo as Record<string, unknown>;
	return ok === true || (ok === false && typeof error === 'string' && error !== '');
}

export function crearClienteApi(opciones: OpcionesClienteApi = {}): ClienteApi {
	const tiempoMaximoMs = opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_POR_DEFECTO_MS;
	return {
		async llamar(ruta, cuerpo) {
			if (!RUTA_DE_API.test(ruta)) {
				throw new Error(`El cliente de inscripciones solo llama a rutas de /api/ y recibió «${ruta}».`);
			}
			if (opciones.simulador !== undefined) {
				return opciones.simulador(ruta, cuerpo);
			}
			// Variable local: llamar a `fetch` como método de otro objeto da «Illegal invocation» en el navegador.
			const peticion = opciones.peticion ?? fetch;
			const tiempo = limitarTiempo(tiempoMaximoMs);
			try {
				const respuesta = await peticion(ruta, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(cuerpo),
					cache: 'no-store',
					credentials: 'same-origin',
					signal: tiempo.signal,
				});
				const datos: unknown = await respuesta.json();
				return esRespuestaApi(datos) ? datos : NO_DISPONIBLE;
			} catch {
				// Sin red, tiempo agotado o una respuesta que no es JSON: la persona ve «no disponible» y sus datos siguen ahí.
				return NO_DISPONIBLE;
			} finally {
				tiempo.cancelar();
			}
		},
	};
}

export interface OpcionesClienteDelEntorno {
	peticion?: typeof fetch;
	tiempoMaximoMs?: number;
	/** Solo del modo `prueba`: espera antes de responder. */
	retardoMs?: number;
}

/**
 * El cliente que pide `PUBLIC_INSCRIPCIONES_MODO`: con `prueba`, el simulador; con cualquier otra cosa,
 * la red. El simulador se carga solo si se pide, para que no pese en la página real.
 */
export async function clienteDelEntorno(
	modo: string | undefined,
	opciones: OpcionesClienteDelEntorno = {},
): Promise<ClienteApi> {
	if (modo === 'prueba') {
		const { crearSimulador } = await import('./inscripciones-prueba.ts');
		return crearClienteApi({ simulador: crearSimulador({ retardoMs: opciones.retardoMs }) });
	}
	return crearClienteApi({ peticion: opciones.peticion, tiempoMaximoMs: opciones.tiempoMaximoMs });
}

// ---------------------------------------------------------------------------------------------
// Identificadores y enlaces
// ---------------------------------------------------------------------------------------------

/** Un identificador nuevo por formulario cargado (no por clic): el mismo valor no crea nada dos veces (FR-018). */
export function crearClaveEnvio(generador: () => string = () => crypto.randomUUID()): string {
	return generador();
}

/**
 * Los fragmentos de los enlaces: `t` invitación, `r` reanudación, `v` verificación y `g` gestión
 * (research R10). El código de equipo no tiene fragmento: se escribe en un formulario (FR-028).
 */
export type FragmentoEnlace = Partial<Record<'t' | 'r' | 'v' | 'g', string>>;

const CLAVES_DE_FRAGMENTO = ['t', 'r', 'v', 'g'];

/** Un token de la base: 16 bytes en base64url sin relleno (22 caracteres). */
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

/**
 * Lee los tokens de `location.hash`. Descarta lo que no tiene la forma de un token, para no mandar al
 * servidor lo que alguien haya escrito en la dirección. Nunca devuelve un código de equipo: los
 * formularios solo aceptan el token (FR-028).
 */
export function leerFragmento(hash: string): FragmentoEnlace {
	const resultado: FragmentoEnlace = {};
	for (const parte of (hash.startsWith('#') ? hash.slice(1) : hash).split('&')) {
		const igual = parte.indexOf('=');
		if (igual < 1) {
			continue;
		}
		const clave = parte.slice(0, igual) as keyof FragmentoEnlace;
		const valor = parte.slice(igual + 1);
		if (CLAVES_DE_FRAGMENTO.includes(clave) && resultado[clave] === undefined && TOKEN.test(valor)) {
			resultado[clave] = valor;
		}
	}
	return resultado;
}

// ---------------------------------------------------------------------------------------------
// Textos de error
// ---------------------------------------------------------------------------------------------

const SEGUNDOS_POR_MINUTO = 60;
/** Si el servidor no dice cuánto hay que esperar, un minuto: la ventana más corta es de 10, pero así nunca se promete de menos. */
const ESPERA_POR_DEFECTO_SEGUNDOS = 60;

type Diccionario = Record<string, string>;

function diccionario(lang: Idioma): Diccionario {
	return textosInscripciones[lang];
}

/** «40 segons» o «8 minuts»: redondea hacia arriba para no prometer menos de lo que falta. */
export function formatearEspera(lang: Idioma, segundos: number | undefined): string {
	const textos = diccionario(lang);
	const total =
		typeof segundos === 'number' && Number.isFinite(segundos)
			? Math.max(1, Math.ceil(segundos))
			: ESPERA_POR_DEFECTO_SEGUNDOS;
	if (total < SEGUNDOS_POR_MINUTO) {
		return total === 1 ? textos.comun_segundos_uno : rellenar(textos.comun_segundos, { n: total });
	}
	const minutos = Math.ceil(total / SEGUNDOS_POR_MINUTO);
	return minutos === 1 ? textos.comun_minutos_uno : rellenar(textos.comun_minutos, { n: minutos });
}

/** Qué formulario recibe el error: algunos códigos se dicen distinto según dónde salen. */
export interface ContextoError {
	formulario?: 'crear_equipo' | 'formulario_tutor' | 'jugador_infantil' | 'equipo_infantil';
	/** Valores de los huecos `{…}` del texto (nombre del equipo, máximo de jugadores, categoría…). Mandan sobre los de la respuesta. */
	huecos?: Record<string, string | number>;
}

/** La clave del diccionario de un código de error, con las variantes de singular y de formulario. */
function claveDeError(respuesta: { error: string; intentosRestantes?: number }, contexto: ContextoError): string {
	const textos = diccionario('es');
	const conocido = `error_${respuesta.error}` in textos;
	const codigo = conocido ? respuesta.error : 'no_disponible';
	switch (codigo) {
		case 'limite_intentos':
			if (contexto.formulario === 'crear_equipo') {
				return 'error_limite_equipos';
			}
			return contexto.formulario === 'formulario_tutor' ? 'error_limite_formularios' : 'error_limite_intentos';
		case 'codigo_incorrecto':
			return respuesta.intentosRestantes === 1 ? 'error_codigo_incorrecto_uno' : 'error_codigo_incorrecto';
		case 'fuera_de_categoria':
			if (contexto.formulario === 'jugador_infantil') {
				return 'error_fuera_de_categoria_jugador_infantil';
			}
			return contexto.formulario === 'equipo_infantil'
				? 'error_fuera_de_categoria_equipo_infantil'
				: 'error_fuera_de_categoria';
		case 'no_disponible':
			return contexto.formulario === 'crear_equipo' ? 'error_no_disponible_crear_equipo' : 'error_no_disponible';
		default:
			return `error_${codigo}`;
	}
}

/**
 * El texto de un error del servidor, en el idioma de la página. Un código que la interfaz no conoce o
 * que solo sale del servidor (`no_implementado`, `cuerpo_demasiado_grande`…) se dice como «no disponible».
 * El servidor nunca manda texto para la persona: si la respuesta trae uno, se ignora. Un hueco que
 * nadie rellenó se quita, para que no se vea `{max}` en pantalla.
 */
export function textoDeError(
	lang: Idioma,
	respuesta: { ok: false; error: string; reintentarEnSegundos?: number; intentosRestantes?: number; categoriaCorrecta?: string },
	contexto: ContextoError = {},
): string {
	const plantilla = diccionario(lang)[claveDeError(respuesta, contexto)];
	const huecos: Record<string, string | number> = {
		espera: formatearEspera(lang, respuesta.reintentarEnSegundos),
		...(respuesta.intentosRestantes === undefined ? {} : { intentos: respuesta.intentosRestantes }),
		...(respuesta.categoriaCorrecta === undefined ? {} : { categoriaCorrecta: respuesta.categoriaCorrecta }),
		...contexto.huecos,
	};
	return rellenar(plantilla, huecos)
		.replace(/\{\w+\}/g, '')
		.replace(/\s{2,}/g, ' ')
		.replace(/\s+([.,:;!?])/g, '$1')
		.trim();
}

/** «Hi ha 3 coses per corregir». */
export function tituloResumenErrores(lang: Idioma, cantidad: number): string {
	const textos = diccionario(lang);
	return cantidad === 1 ? textos.comun_resumen_errores_uno : rellenar(textos.comun_resumen_errores, { n: cantidad });
}

// ---------------------------------------------------------------------------------------------
// Interfaz: botón ocupado, errores y aviso al salir
// ---------------------------------------------------------------------------------------------

/**
 * Botón de `BotonEnviar`: ocupado se desactiva, lleva `aria-busy` y cambia el texto («Enviant…»).
 * Sin rueda que gira (DESIGN.md): el texto es lo que avisa.
 */
export function marcarBotonOcupado(boton: HTMLElement, ocupado: boolean): void {
	const etiqueta = boton.querySelector('[data-texto-boton]');
	const texto = ocupado ? boton.dataset.textoOcupado : boton.dataset.texto;
	if (etiqueta !== null && texto !== undefined) {
		etiqueta.textContent = texto;
	}
	(boton as HTMLButtonElement).disabled = ocupado;
	if (ocupado) {
		boton.setAttribute('aria-busy', 'true');
	} else {
		boton.removeAttribute('aria-busy');
	}
}

/**
 * Ejecuta `accion` con el botón ocupado y lo libera al terminar, aunque falle. Si el botón ya está
 * ocupado (doble clic, Enter repetido), no hace nada y devuelve `undefined`.
 */
export async function ejecutarOcupado<T>(boton: HTMLElement, accion: () => Promise<T>): Promise<T | undefined> {
	if (boton.getAttribute('aria-busy') === 'true') {
		return undefined;
	}
	marcarBotonOcupado(boton, true);
	try {
		return await accion();
	} finally {
		marcarBotonOcupado(boton, false);
	}
}

export interface ErrorDeCampo {
	/** `id` del primer control del campo: el destino del enlace del resumen. */
	campo: string;
	texto: string;
}

/**
 * Rellena `ResumenErrores`, lo muestra y le da el foco (diseno.md §2). Los textos se escriben como
 * texto, nunca como HTML. Con la lista vacía lo oculta. Cada enlace lleva el foco al campo sin tocar la
 * dirección de la página: cambiar su fragmento borraría el token del enlace.
 */
export function mostrarResumenErrores(resumen: HTMLElement, titulo: string, errores: readonly ErrorDeCampo[]): void {
	if (errores.length === 0) {
		ocultarResumenErrores(resumen);
		return;
	}
	const documento = resumen.ownerDocument;
	const elementos = errores.map(({ campo, texto }) => {
		const elemento = documento.createElement('li');
		const enlace = documento.createElement('a');
		enlace.setAttribute('href', `#${campo}`);
		enlace.textContent = texto;
		enlace.addEventListener('click', (evento) => {
			evento.preventDefault();
			documento.getElementById(campo)?.focus();
		});
		elemento.append(enlace);
		return elemento;
	});
	const tituloElemento = resumen.querySelector('[data-titulo-resumen]');
	if (tituloElemento !== null) {
		tituloElemento.textContent = titulo;
	}
	resumen.querySelector('[data-lista-errores]')?.replaceChildren(...elementos);
	resumen.hidden = false;
	resumen.focus();
}

export function ocultarResumenErrores(resumen: HTMLElement): void {
	resumen.hidden = true;
	resumen.querySelector('[data-lista-errores]')?.replaceChildren();
	const titulo = resumen.querySelector('[data-titulo-resumen]');
	if (titulo !== null) {
		titulo.textContent = '';
	}
}

/**
 * Muestra u oculta el error de un campo (`ErrorCampo`) y marca el control como inválido. `idError` es
 * `{campo}-error` salvo en los campos de varios controles (`CampoFecha`, `GrupoOpciones`), que comparten
 * un solo error. Un campo que la página no tiene no es un fallo: las variantes de un formulario no
 * comparten todos los campos.
 */
export function pintarErrorCampo(
	raiz: ParentNode,
	campo: string,
	texto: string | null,
	idError: string = `${campo}-error`,
): void {
	const control = raiz.querySelector(`#${campo}`);
	const error = raiz.querySelector<HTMLElement>(`#${idError}`);
	if (error !== null) {
		error.hidden = texto === null;
		const contenido = error.querySelector('[data-texto-error]');
		if (contenido !== null) {
			contenido.textContent = texto ?? '';
		}
	}
	if (control !== null) {
		if (texto === null) {
			control.removeAttribute('aria-invalid');
		} else {
			control.setAttribute('aria-invalid', 'true');
		}
	}
}

export interface ProteccionDatos {
	/** Tras un envío correcto: ya no hay nada que perder. */
	marcarEnviado(): void;
	hayDatosSinEnviar(): boolean;
	quitar(): void;
}

/**
 * Pide confirmación al cerrar o recargar la página si hay algo escrito sin enviar (diseno.md §2): como
 * nada se guarda en el navegador, lo escrito se perdería. Escribir de nuevo después de enviar vuelve a avisar.
 */
export function protegerDatosSinEnviar(
	ventana: Pick<Window, 'addEventListener' | 'removeEventListener'>,
	formularios: Iterable<EventTarget>,
): ProteccionDatos {
	let hayCambios = false;
	const alEscribir = () => {
		hayCambios = true;
	};
	const alSalir = (evento: BeforeUnloadEvent) => {
		if (!hayCambios) {
			return;
		}
		evento.preventDefault();
		// Los navegadores antiguos piden también este valor para enseñar su aviso.
		evento.returnValue = '';
	};
	const lista = Array.from(formularios);
	for (const formulario of lista) {
		formulario.addEventListener('input', alEscribir);
	}
	ventana.addEventListener('beforeunload', alSalir);
	return {
		marcarEnviado() {
			hayCambios = false;
		},
		hayDatosSinEnviar: () => hayCambios,
		quitar() {
			for (const formulario of lista) {
				formulario.removeEventListener('input', alEscribir);
			}
			ventana.removeEventListener('beforeunload', alSalir);
		},
	};
}
