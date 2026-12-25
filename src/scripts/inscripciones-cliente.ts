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
import { mensajeCompartir } from '../components/inscripciones/textos-crear-equipo.ts';
import { rellenar, t, textosInscripciones } from '../components/inscripciones/textos-inscripciones.ts';
import { FALLOS_DE_UN_CODIGO, MINUTOS_DE_UN_CODIGO } from '../components/inscripciones/textos-verificacion.ts';
import { equiposPorCategoria, fechaEnMadrid, plazasCategoria } from '../lib/eventos/estado.ts';
import { diaMes } from '../lib/eventos/fechas.ts';
import type { FuentePlazas } from '../lib/eventos/fuente-plazas.ts';
import { pintarFrasesDeCierre } from './frases-cierre.ts';
import { LIMITES_POR_DEFECTO, categoriaPorAnio, categoriaPorFecha } from '../lib/inscripciones/categoria.ts';
import { LONGITUD_MAXIMA_NOMBRE, limpiarNombre } from '../lib/inscripciones/normalizar.ts';
import {
	esCorreoValido,
	esFechaFutura,
	esFechaValida,
	esMayorDeEdad,
	esTelefonoValido,
	validarDniNie,
} from '../lib/inscripciones/validaciones.ts';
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
	// La condición lee la variable aquí mismo: Vite la sustituye al construir y, sin `prueba`, quita el `import()` y el
	// simulador no llega a `dist/` (FR-088). `!import.meta.env` es para las pruebas de Node, donde no existe.
	if (modo === 'prueba' && (!import.meta.env || import.meta.env.PUBLIC_INSCRIPCIONES_MODO === 'prueba')) {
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
 *
 * Desactivar el botón le quita el foco: si lo tenía y la acción no lo ha llevado a otro sitio, se lo devuelve.
 */
export async function ejecutarOcupado<T>(boton: HTMLElement, accion: () => Promise<T>): Promise<T | undefined> {
	if (boton.getAttribute('aria-busy') === 'true') {
		return undefined;
	}
	const documento = boton.ownerDocument;
	const teniaFoco = documento?.activeElement === boton;
	marcarBotonOcupado(boton, true);
	try {
		return await accion();
	} finally {
		marcarBotonOcupado(boton, false);
		const foco = documento?.activeElement;
		if (teniaFoco && (foco === null || foco === documento.body || foco === boton)) {
			// Sin desplazar la página: quien envía puede estar leyendo el aviso que ha salido.
			boton.focus({ preventScroll: true });
		}
	}
}

/** Freno por límite de intentos: el botón se desactiva y, si tenía el foco, pasa antes al campo. */
function desactivarPorFreno(boton: HTMLElement, campo: HTMLElement): void {
	if (boton.ownerDocument?.activeElement === boton) {
		campo.focus();
	}
	(boton as HTMLButtonElement).disabled = true;
}

export interface ErrorDeCampo {
	/** `id` del primer control del campo: el destino del enlace del resumen. */
	campo: string;
	texto: string;
	/** Etiqueta solo para el resumen, cuando la del campo no basta para saber de quién es. */
	etiqueta?: string;
}

/**
 * La línea del resumen con el campo delante («Nom i cognoms: aquest camp és obligatori», WCAG 3.3.1): la etiqueta
 * visible del campo o el título corto de una casilla. Se quita «(opcional)»: si el campo sale en el resumen, ya hay
 * que rellenarlo o corregirlo. La inicial del mensaje pasa a minúscula salvo en una sigla («DNI»). Sin etiqueta, el
 * mensaje va tal cual.
 */
function lineaDeResumen(documento: Document, { campo, texto, etiqueta: propia }: ErrorDeCampo): string {
	const etiqueta =
		propia ??
		documento
			.getElementById(campo)
			?.closest('[data-campo]')
			?.querySelector('.campo-etiqueta, .casilla-titulo')
			?.textContent?.replace(/\s*\(opcional\)\s*$/, '')
			.trim();
	if (!etiqueta) {
		return texto;
	}
	const [primera = '', segunda = ''] = texto;
	const enMinuscula = segunda !== segunda.toUpperCase() || segunda === ' ';
	return `${etiqueta}: ${enMinuscula ? primera.toLowerCase() + texto.slice(1) : texto}`;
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
	const elementos = errores.map((error) => {
		const { campo } = error;
		const elemento = documento.createElement('li');
		const enlace = documento.createElement('a');
		enlace.setAttribute('href', `#${campo}`);
		enlace.textContent = lineaDeResumen(documento, error);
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

// ---------------------------------------------------------------------------------------------
// S1 · Crear equipo (T057, diseno.md S1, FR-012 a FR-019)
// ---------------------------------------------------------------------------------------------

export type VarianteCrearEquipo = 'juvenil-senior' | 'infantil-cadet';

/** Lo que escribe la persona en las dos variantes (los campos que no son de una variante van vacíos). */
export interface ValoresCrearEquipo {
	/** Nombre y apellidos del capitán (solo juvenil/sénior). */
	nombre: string;
	correo: string;
	telefono: string;
	equipo: string;
	emergenciaNombre: string;
	emergenciaTelefono: string;
	/** Casillas marcadas: `normas`, `aptitud`, `proteccionDatos`, `imagen`, `infoActividades` y `privacidadLeida`. */
	casillas: Readonly<Record<string, boolean>>;
}

export interface PartesDeFecha {
	dia: string;
	mes: string;
	anyo: string;
}

export type ResultadoFechaCapitan =
	| { ok: true; fecha: string; anio: number }
	| { ok: false; motivo: 'obligatorio' | 'formato' | 'futura' };

/**
 * La fecha de nacimiento escrita en tres campos (dia, mes, any) como `AAAA-MM-DD`. `hoy` es la fecha de
 * hoy en Madrid (`fechaEnMadrid`): una fecha futura no vale. El año tiene que llevar cuatro cifras.
 */
export function leerFechaCapitan(partes: PartesDeFecha, hoy: string): ResultadoFechaCapitan {
	const dia = partes.dia.trim();
	const mes = partes.mes.trim();
	const anyo = partes.anyo.trim();
	if (dia === '' && mes === '' && anyo === '') {
		return { ok: false, motivo: 'obligatorio' };
	}
	if (!/^\d{1,2}$/.test(dia) || !/^\d{1,2}$/.test(mes) || !/^\d{4}$/.test(anyo)) {
		return { ok: false, motivo: 'formato' };
	}
	const fecha = `${anyo}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
	if (!esFechaValida(fecha)) {
		return { ok: false, motivo: 'formato' };
	}
	if (esFechaFutura(fecha, hoy)) {
		return { ok: false, motivo: 'futura' };
	}
	return { ok: true, fecha, anio: Number(anyo) };
}

/** `AAAA-MM-DD` como `DD/MM/AAAA` para el resumen de la fecha. */
export function fechaParaMostrar(fecha: string): string {
	const [anyo, mes, dia] = fecha.split('-');
	return `${dia}/${mes}/${anyo}`;
}

const LONGITUD_MAXIMA_NOMBRE_CAMPO = LONGITUD_MAXIMA_NOMBRE;

/**
 * Valida lo escrito con las mismas reglas que el servidor (`crear-equipo.ts`) y devuelve un código por
 * campo con la misma forma que `campos` de una respuesta `400`: así los errores locales y los del servidor
 * se pintan con el mismo código. Vacío si todo está bien. No mira la fecha (la decide el paso anterior).
 */
export function validarCrearEquipo(variante: VarianteCrearEquipo, valores: ValoresCrearEquipo): Record<string, string> {
	const campos: Record<string, string> = {};
	const { nombre, correo, telefono, emergencia, casillasObligatorias } = comprobadores(campos);
	nombre('equipo.nombre', valores.equipo);
	if (variante === 'juvenil-senior') {
		nombre('capitan.nombre', valores.nombre);
		correo('capitan.correo', valores.correo);
		telefono('capitan.telefono', valores.telefono);
		emergencia('capitan', valores);
		casillasObligatorias(valores.casillas);
	} else {
		correo('contacto.correo', valores.correo);
		telefono('contacto.telefono', valores.telefono);
		if (valores.casillas.privacidadLeida !== true) {
			campos.privacidadLeida = 'obligatoria';
		}
	}
	return campos;
}

/** Las comprobaciones de campo que comparten S1 y S4: cada una anota en `campos` un código por ruta del contrato. */
function comprobadores(campos: Record<string, string>) {
	const nombre = (ruta: string, texto: string) => {
		const resultado = limpiarNombre(texto, LONGITUD_MAXIMA_NOMBRE_CAMPO);
		if (!resultado.ok) {
			campos[ruta] = resultado.motivo === 'vacio' ? 'obligatorio' : resultado.motivo === 'demasiado_largo' ? 'demasiado_largo' : 'formato';
		}
	};
	const correo = (ruta: string, texto: string) => {
		if (texto.trim() === '') {
			campos[ruta] = 'obligatorio';
		} else if (!esCorreoValido(texto)) {
			campos[ruta] = 'formato';
		}
	};
	const telefono = (ruta: string, texto: string) => {
		if (texto.trim() === '') {
			campos[ruta] = 'obligatorio';
		} else if (!esTelefonoValido(texto)) {
			campos[ruta] = 'formato';
		}
	};
	// El contacto de emergencia es opcional, pero nombre y teléfono van juntos.
	const emergencia = (persona: string, valores: { emergenciaNombre: string; emergenciaTelefono: string }) => {
		if (valores.emergenciaNombre.trim() !== '' || valores.emergenciaTelefono.trim() !== '') {
			nombre(`${persona}.contactoEmergencia.nombre`, valores.emergenciaNombre);
			telefono(`${persona}.contactoEmergencia.telefono`, valores.emergenciaTelefono);
		}
	};
	const casillasObligatorias = (casillas: Readonly<Record<string, boolean>>) => {
		for (const casilla of CASILLAS_OBLIGATORIAS_ADULTO) {
			if (casillas[casilla] !== true) {
				campos[`casillas.${casilla}`] = 'obligatoria';
			}
		}
	};
	return { nombre, correo, telefono, emergencia, casillasObligatorias };
}

const CASILLAS_OBLIGATORIAS_ADULTO = ['normas', 'aptitud', 'proteccionDatos'] as const;

export interface DatosDePeticionCrearEquipo {
	idioma: Idioma;
	claveEnvio: string;
	/** La que sale de la fecha de nacimiento. */
	categoria: VarianteCrearEquipo;
	/** `AAAA-MM-DD`. Solo viaja al servidor para decidir la categoría: en infantil/cadete no se guarda (FR-014). */
	fechaNacimiento: string;
}

/** El cuerpo de `POST /api/equipos` de cada variante (contracts/api-publica.md). */
export function construirPeticionCrearEquipo(
	variante: VarianteCrearEquipo,
	valores: ValoresCrearEquipo,
	datos: DatosDePeticionCrearEquipo,
): Record<string, unknown> {
	const comun = { idioma: datos.idioma, claveEnvio: datos.claveEnvio, categoria: datos.categoria, equipo: { nombre: valores.equipo.trim() } };
	if (variante === 'infantil-cadet') {
		return {
			...comun,
			fechaNacimientoCapitan: datos.fechaNacimiento,
			contacto: { correo: valores.correo.trim(), telefono: valores.telefono.trim() },
			privacidadLeida: valores.casillas.privacidadLeida === true,
		};
	}
	return {
		...comun,
		capitan: personaAdulta(valores, datos.fechaNacimiento),
		casillas: casillasDeAdulto(valores.casillas),
	};
}

type ValoresPersona = Pick<ValoresCrearEquipo, 'nombre' | 'correo' | 'telefono' | 'emergenciaNombre' | 'emergenciaTelefono'>;

/** El capitán de `/api/equipos` y el jugador de `/api/jugadores/adulto` tienen la misma forma (contrato). */
function personaAdulta(valores: ValoresPersona, fechaNacimiento: string) {
	const emergencia = {
		nombre: valores.emergenciaNombre.trim(),
		telefono: valores.emergenciaTelefono.trim(),
	};
	return {
		nombre: valores.nombre.trim(),
		fechaNacimiento,
		correo: valores.correo.trim(),
		telefono: valores.telefono.trim(),
		...(emergencia.nombre === '' && emergencia.telefono === '' ? {} : { contactoEmergencia: emergencia }),
	};
}

function casillasDeAdulto(casillas: Readonly<Record<string, boolean>>) {
	return {
		normas: casillas.normas === true,
		aptitud: casillas.aptitud === true,
		proteccionDatos: casillas.proteccionDatos === true,
		imagen: casillas.imagen === true,
		infoActividades: casillas.infoActividades === true,
	};
}

/** Los ids de cada campo de S1 (los de `FormularioCrearEquipo`) a partir de la ruta del campo en la petición. */
export function idDeCampoCrearEquipo(variante: VarianteCrearEquipo, ruta: string): string | null {
	const prefijo = variante === 'juvenil-senior' ? 'crear-juvenil-senior' : 'crear-infantil-cadet';
	const rutas: Record<string, string> = {
		'equipo.nombre': `${prefijo}-nombre-equipo`,
		'capitan.nombre': `${prefijo}-nombre`,
		'capitan.correo': `${prefijo}-correo`,
		'capitan.telefono': `${prefijo}-telefono`,
		'capitan.contactoEmergencia.nombre': `${prefijo}-emergencia-nombre`,
		'capitan.contactoEmergencia.telefono': `${prefijo}-emergencia-telefono`,
		'contacto.correo': `${prefijo}-correo`,
		'contacto.telefono': `${prefijo}-telefono`,
		privacidadLeida: `${prefijo}-privacidad-leida`,
		'capitan.fechaNacimiento': 'crear-fecha-dia',
		fechaNacimientoCapitan: 'crear-fecha-dia',
	};
	if (ruta.startsWith('casillas.')) {
		return `${prefijo}-${ruta.slice('casillas.'.length)}`;
	}
	return rutas[ruta] ?? null;
}

/** El texto de un error de campo (código de `campos`) para el campo de esa ruta, en el idioma de la página. */
export function textoDeErrorDeCampo(lang: Idioma, ruta: string, codigo: string): string {
	const textos = diccionario(lang);
	if (codigo === 'obligatoria') {
		return textos.error_casilla_obligatoria;
	}
	if (codigo === 'obligatorio' && ruta.includes('.contactoEmergencia.')) {
		return ruta.endsWith('telefono') ? textos.campo_emergencia_falta_telefono : textos.campo_emergencia_falta_nombre;
	}
	if (codigo === 'formato') {
		if (ruta.endsWith('correo')) {
			return textos.campo_correo;
		}
		if (ruta.endsWith('telefono')) {
			return textos.campo_telefono;
		}
		return ruta.toLowerCase().includes('fecha') ? textos.campo_fecha : textos.campo_formato;
	}
	const porCodigo: Record<string, string> = {
		obligatorio: textos.campo_obligatorio,
		futura: textos.campo_fecha_futura,
		demasiado_largo: rellenar(textos.campo_demasiado_largo, { max: LONGITUD_MAXIMA_NOMBRE }),
	};
	return porCodigo[codigo] ?? textos.campo_formato;
}

/**
 * Los `campos` de un error (locales o de una respuesta `400`) como lista para el resumen: cada uno con el id
 * de su campo y su texto. Los campos que la página no conoce se saltan (no hay dónde pintarlos).
 */
export function erroresDeCamposCrearEquipo(
	lang: Idioma,
	variante: VarianteCrearEquipo,
	campos: Readonly<Record<string, string>>,
): ErrorDeCampo[] {
	const errores: ErrorDeCampo[] = [];
	for (const [ruta, codigo] of Object.entries(campos)) {
		const campo = idDeCampoCrearEquipo(variante, ruta);
		if (campo !== null) {
			errores.push({ campo, texto: textoDeErrorDeCampo(lang, ruta, codigo) });
		}
	}
	return errores;
}

/** Los errores del servidor que dicen cuál es el campo con el problema (diseno.md §2, «Errores del servidor»). */
export const ERRORES_DE_CAMPO_DEL_EQUIPO: Readonly<Record<string, string>> = {
	nombre_repetido: 'equipo.nombre',
	nombre_ofensivo: 'equipo.nombre',
};

// ---------------------------------------------------------------------------------------------
// S1 · Crear equipo: la página (T057, T073)
// ---------------------------------------------------------------------------------------------

/** Lo que la confirmación (S2) enseña, sacado de la respuesta de `POST /api/equipos`. Sin tocar el DOM. */
export interface DatosDeConfirmacion {
	nombre: string;
	categoria: VarianteCrearEquipo;
	/** Absoluto: sale de la respuesta y, si viniera relativo, se completa con el origen de la página. */
	enlaceInvitacion: string;
	enlaceGestion: string;
	/** Las seis cifras tal cual, sin espacio: es lo que se copia y se comparte. */
	codigo: string;
	/** Las dos mitades del código, para leerlo y dictarlo («048» y «213»). */
	grupos: [string, string];
	/** El texto de «Compartir»: solo el enlace de invitación y el código, nunca el enlace de gestión (D3). */
	mensajeCompartir: string;
	/** `true` solo si el servidor no pudo enviar el correo (FR-024). */
	avisoCorreo: boolean;
}

const CIFRAS_POR_GRUPO_DEL_CODIGO = 3;

export function datosDeConfirmacion(
	respuesta: Record<string, unknown>,
	opciones: { lang: Idioma; variante: VarianteCrearEquipo; origen: string; evento: string },
): DatosDeConfirmacion {
	const equipo = (respuesta.equipo ?? {}) as { nombre?: string; categoria?: string };
	const nombre = equipo.nombre ?? '';
	const codigo = String(respuesta.codigo ?? '');
	const enlaceInvitacion = new URL(String(respuesta.enlaceInvitacion ?? ''), opciones.origen).href;
	const enlaceGestion = new URL(String(respuesta.enlaceGestion ?? ''), opciones.origen).href;
	return {
		nombre,
		categoria: esVariante(equipo.categoria ?? null) ? (equipo.categoria as VarianteCrearEquipo) : opciones.variante,
		enlaceInvitacion,
		enlaceGestion,
		codigo,
		grupos: [codigo.slice(0, CIFRAS_POR_GRUPO_DEL_CODIGO), codigo.slice(CIFRAS_POR_GRUPO_DEL_CODIGO)],
		mensajeCompartir: mensajeCompartir(opciones.lang, { equipo: nombre, torneo: opciones.evento, enlace: enlaceInvitacion, codigo }),
		avisoCorreo: respuesta.avisoCorreo === true,
	};
}

export interface OpcionesCrearEquipoPagina {
	cliente: ClienteApi;
	/** Fuente de los recuentos de equipos, para avisar de una categoría completa antes de enseñar el formulario. */
	plazas: FuentePlazas;
	/** Solo para las pruebas. */
	ahora?: () => Date;
}

const RUTA_EQUIPOS = '/api/equipos';
const CATEGORIAS_DE_S1: readonly VarianteCrearEquipo[] = ['juvenil-senior', 'infantil-cadet'];

function esVariante(valor: string | null): valor is VarianteCrearEquipo {
	return CATEGORIAS_DE_S1.includes(valor as VarianteCrearEquipo);
}

function mostrar(elemento: Element | null | undefined, visible: boolean): void {
	if (elemento instanceof HTMLElement) {
		elemento.hidden = !visible;
	}
}

function valorDe(formulario: ParentNode, nombre: string): string {
	return formulario.querySelector<HTMLInputElement>(`[name="${nombre}"]`)?.value ?? '';
}

function marcadaEn(formulario: ParentNode, nombre: string): boolean {
	return formulario.querySelector<HTMLInputElement>(`input[type="checkbox"][name="${nombre}"]`)?.checked === true;
}

function leerValores(formulario: ParentNode): ValoresCrearEquipo {
	const casillas: Record<string, boolean> = {};
	for (const nombre of ['normas', 'aptitud', 'proteccionDatos', 'imagen', 'infoActividades', 'privacidadLeida']) {
		casillas[nombre] = marcadaEn(formulario, nombre);
	}
	return {
		nombre: valorDe(formulario, 'nombre'),
		correo: valorDe(formulario, 'correo'),
		telefono: valorDe(formulario, 'telefono'),
		equipo: valorDe(formulario, 'equipo'),
		emergenciaNombre: valorDe(formulario, 'emergenciaNombre'),
		emergenciaTelefono: valorDe(formulario, 'emergenciaTelefono'),
		casillas,
	};
}

function limpiarErrores(formulario: ParentNode): void {
	formulario.querySelectorAll<HTMLElement>('[aria-invalid]').forEach((campo) => campo.removeAttribute('aria-invalid'));
	formulario.querySelectorAll<HTMLElement>('[data-error]').forEach((error) => {
		error.hidden = true;
		const texto = error.querySelector('[data-texto-error]');
		if (texto !== null) {
			texto.textContent = '';
		}
	});
	const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
	if (resumen !== null) {
		ocultarResumenErrores(resumen);
	}
}

/** Si ya no se pueden crear equipos: cerradas en la base (a mano o por fecha) o pasado su cierre efectivo. */
export function inscripcionesCerradas(estado: { inscripcionesAbiertas: boolean; cierreEfectivo: string }, ahora: Date): boolean {
	return !estado.inscripcionesAbiertas || ahora.getTime() > Date.parse(estado.cierreEfectivo);
}

/**
 * Conecta la página «crear equipo»: paso de la fecha, las dos variantes, el envío a `POST /api/equipos`,
 * los errores por campo y las pantallas de estado. Todo el texto sale del HTML (lo dejó el build en el
 * idioma de la página) o del diccionario; aquí no hay frases. Nada de lo escrito se guarda en el navegador.
 */
export function iniciarCrearEquipo(pagina: HTMLElement, opciones: OpcionesCrearEquipoPagina): void {
	const lang: Idioma = pagina.dataset.idioma === 'es' ? 'es' : 'ca';
	const raiz = pagina.querySelector<HTMLElement>('[data-crear-equipo]');
	const zonaFormulario = pagina.querySelector<HTMLElement>('[data-zona-formulario]');
	const tituloPagina = pagina.querySelector<HTMLElement>('[data-titulo-pagina]');
	const confirmacion = pagina.querySelector<HTMLElement>('#crear-confirmacion');
	const formularioFecha = raiz?.querySelector<HTMLFormElement>('#crear-fecha-formulario') ?? null;
	if (raiz === null || zonaFormulario === null || confirmacion === null || formularioFecha === null) {
		return;
	}
	const variantes = new Map<VarianteCrearEquipo, HTMLFormElement>();
	for (const variante of CATEGORIAS_DE_S1) {
		const formulario = raiz.querySelector<HTMLFormElement>(`form[data-formulario="${variante}"]`);
		if (formulario !== null) {
			variantes.set(variante, formulario);
		}
	}
	const categorias: { id: string; maxEquipos: number }[] = JSON.parse(pagina.dataset.categorias ?? '[]');
	const ahora = opciones.ahora ?? (() => new Date());
	const claveEnvio = crearClaveEnvio();
	const proteccion = protegerDatosSinEnviar(window, [formularioFecha, ...variantes.values()]);

	// Los textos con huecos los deja el HTML; el script solo rellena lo que sabe en cada momento.
	const plantillaSinCategoria = raiz.querySelector('[data-aviso-sin-categoria] [data-texto-aviso]')?.textContent ?? '';
	const plantillaPista = raiz.querySelector('[data-aviso-pista] [data-texto-aviso]')?.textContent ?? '';
	const pantallaCompleta = raiz.querySelector<HTMLElement>('#crear-pantalla-categoria-completa');
	const plantillaTituloCompleta = pantallaCompleta?.querySelector('h1')?.textContent ?? '';

	let categoriaActual: VarianteCrearEquipo | null = null;
	let fechaActual = '';
	let cierreEnLaBase: string | null = null;

	function nombreDeCategoria(variante: VarianteCrearEquipo): string {
		return variantes.get(variante)?.dataset.nombreCategoria ?? variante;
	}

	function ocultarTodoMenosLaPantalla(): void {
		mostrar(zonaFormulario, false);
		mostrar(tituloPagina, false);
	}

	function mostrarPantalla(pantalla: HTMLElement | null): void {
		if (pantalla === null) {
			return;
		}
		// Un solo `h1` a la vez: la pantalla trae el suyo y el de la página se oculta.
		mostrar(tituloPagina, false);
		const formulariosEnPantalla = [formularioFecha, ...variantes.values()];
		for (const formulario of formulariosEnPantalla) {
			mostrar(formulario, false);
		}
		for (const selector of ['[data-resumen-fecha]', '[data-aviso-pista]', '[data-comprobando-plazas]']) {
			mostrar(raiz?.querySelector(selector), false);
		}
		// La explicación es de antes de los campos: con una pantalla de estado (cerradas, completa) ya no hay campos.
		mostrar(pagina.querySelector('#crear-explicacion'), false);
		mostrar(pantalla, true);
		pantalla.querySelector<HTMLElement>('h1')?.focus();
	}

	function mostrarCategoriaCompleta(variante: VarianteCrearEquipo): void {
		const titulo = pantallaCompleta?.querySelector('h1');
		if (titulo !== null && titulo !== undefined) {
			titulo.textContent = rellenar(plantillaTituloCompleta, { categoria: nombreDeCategoria(variante).toLowerCase() });
		}
		mostrarPantalla(pantallaCompleta ?? null);
	}

	/** Verdadero si la fuente de plazas dice que la categoría no tiene hueco. Si no responde, el servidor lo comprobará. */
	async function categoriaCompleta(variante: VarianteCrearEquipo): Promise<boolean> {
		const resultado = await opciones.plazas.obtenerPlazas(pagina.dataset.torneo ?? '');
		if (resultado.tipo !== 'ok') {
			return false;
		}
		const maximo = categorias.find((categoria) => categoria.id === variante)?.maxEquipos;
		const recuento = equiposPorCategoria(resultado.plazas, categorias.map((categoria) => categoria.id));
		return maximo !== undefined && recuento[variante] !== undefined && plazasCategoria({ id: variante, maxEquipos: maximo }, recuento[variante]).completa;
	}

	function mostrarVariante(variante: VarianteCrearEquipo, fecha: string): void {
		const formulario = variantes.get(variante);
		if (formulario === undefined) {
			return;
		}
		// Al cambiar de categoría se conserva lo común: el nombre del equipo.
		const nombreEquipo = [...variantes.values()].map((otra) => valorDe(otra, 'equipo')).find((valor) => valor !== '') ?? '';
		for (const [otra, formularioOtra] of variantes) {
			mostrar(formularioOtra, otra === variante);
		}
		const campoEquipo = formulario.querySelector<HTMLInputElement>('[name="equipo"]');
		if (campoEquipo !== null && campoEquipo.value === '') {
			campoEquipo.value = nombreEquipo;
		}
		mostrar(raiz?.querySelector('#crear-fecha-tramo'), false);
		mostrar(raiz?.querySelector('[data-aviso-sin-categoria]'), false);
		const resumen = raiz?.querySelector<HTMLElement>('[data-resumen-fecha]');
		mostrar(resumen, true);
		resumen?.querySelector('[data-valor-fecha]')?.replaceChildren(fechaParaMostrar(fecha));
		resumen?.querySelector('[data-valor-categoria]')?.replaceChildren(nombreDeCategoria(variante));
		raiz?.querySelector('[data-anuncio-categoria]')?.replaceChildren(
			`${t(lang, 'crear_resumen_categoria')}: ${nombreDeCategoria(variante)}`,
		);

		// La pista `?categoria=` solo informa: manda la fecha (FR-002).
		const pista = new URLSearchParams(window.location.search).get('categoria');
		const avisoPista = raiz?.querySelector<HTMLElement>('[data-aviso-pista]');
		if (esVariante(pista) && pista !== variante) {
			avisoPista?.querySelector('[data-texto-aviso]')?.replaceChildren(
				rellenar(plantillaPista, {
					categoriaCorrecta: nombreDeCategoria(variante).toLowerCase(),
					categoriaPedida: nombreDeCategoria(pista).toLowerCase(),
				}),
			);
			mostrar(avisoPista, true);
		} else {
			mostrar(avisoPista, false);
		}
		formulario.querySelector<HTMLElement>('[data-titulo-tramo]')?.focus();
	}

	async function continuar(): Promise<void> {
		const resultado = leerFechaCapitan(
			{ dia: valorDe(formularioFecha!, 'fecha-dia'), mes: valorDe(formularioFecha!, 'fecha-mes'), anyo: valorDe(formularioFecha!, 'fecha-anyo') },
			fechaEnMadrid(ahora()),
		);
		if (!resultado.ok) {
			pintarErrorCampo(formularioFecha!, 'crear-fecha-dia', textoDeErrorDeCampo(lang, 'fechaNacimientoCapitan', resultado.motivo === 'obligatorio' ? 'obligatorio' : resultado.motivo === 'futura' ? 'futura' : 'formato'), 'crear-fecha-error');
			formularioFecha!.querySelector<HTMLElement>('#crear-fecha-dia')?.focus();
			return;
		}
		pintarErrorCampo(formularioFecha!, 'crear-fecha-dia', null, 'crear-fecha-error');
		const categoria = categoriaPorFecha(resultado.fecha);
		const avisoSinCategoria = raiz!.querySelector<HTMLElement>('[data-aviso-sin-categoria]');
		if (categoria === 'sin-categoria' || categoria === null) {
			avisoSinCategoria?.querySelector('[data-texto-aviso]')?.replaceChildren(
				rellenar(plantillaSinCategoria, { anyo: LIMITES_POR_DEFECTO.infantilHasta }),
			);
			mostrar(avisoSinCategoria, true);
			return;
		}
		mostrar(avisoSinCategoria, false);
		const comprobando = raiz!.querySelector('[data-comprobando-plazas]');
		mostrar(comprobando, true);
		const completa = await categoriaCompleta(categoria);
		mostrar(comprobando, false);
		if (completa) {
			mostrarCategoriaCompleta(categoria);
			return;
		}
		categoriaActual = categoria;
		fechaActual = resultado.fecha;
		mostrarVariante(categoria, resultado.fecha);
	}

	formularioFecha.addEventListener('submit', (evento) => {
		evento.preventDefault();
		const boton = formularioFecha.querySelector<HTMLElement>('[data-boton-enviar]');
		if (boton !== null) {
			void ejecutarOcupado(boton, continuar);
		}
	});

	raiz.querySelector('[data-cambiar]')?.addEventListener('click', () => {
		categoriaActual = null;
		for (const formulario of variantes.values()) {
			mostrar(formulario, false);
		}
		mostrar(raiz.querySelector('[data-resumen-fecha]'), false);
		mostrar(raiz.querySelector('[data-aviso-pista]'), false);
		mostrar(raiz.querySelector('#crear-fecha-tramo'), true);
		raiz.querySelector<HTMLElement>('#crear-fecha-dia')?.focus();
	});

	/**
	 * La pantalla de cerradas solo dice «se cerraron el…» si ese día ya ha pasado. Cerradas a mano, la base conserva
	 * la fecha prevista, que todavía es futura; y sin respuesta de la vista no se sabe cuál es: se dice sin fecha.
	 */
	function mostrarCerradas(): void {
		const pantalla = raiz!.querySelector<HTMLElement>('#crear-pantalla-cerradas');
		const frase = pantalla?.querySelector('[data-frase-sin-fecha]');
		if (frase && (cierreEnLaBase === null || ahora().getTime() <= Date.parse(cierreEnLaBase))) {
			frase.textContent = frase.getAttribute('data-frase-sin-fecha');
		}
		mostrarPantalla(pantalla);
	}

	/**
	 * Lo que dice la vista pública al cargar. La explicación y la pantalla de cerradas nombran su cierre, no el del
	 * build (FR-080), y si ya están cerradas se dice antes de rellenar nada (diseno.md S1). Si no responde, la página
	 * se queda con lo del build y lo dirá el servidor.
	 */
	async function aplicarVistaPublica(): Promise<void> {
		const resultado = await opciones.plazas.obtenerPlazas(pagina.dataset.torneo ?? '');
		if (resultado.tipo !== 'ok') {
			return;
		}
		pintarFrasesDeCierre(pagina, resultado.estado.cierreEfectivo);
		cierreEnLaBase = resultado.estado.cierreEfectivo;
		if (inscripcionesCerradas(resultado.estado, ahora())) {
			mostrarCerradas();
		}
	}
	void aplicarVistaPublica();

	function pintarErrores(variante: VarianteCrearEquipo, formulario: HTMLFormElement, campos: Record<string, string>): void {
		const errores = erroresDeCamposCrearEquipo(lang, variante, campos).filter((error) => error.campo !== 'crear-fecha-dia');
		for (const error of errores) {
			pintarErrorCampo(formulario, error.campo, error.texto);
		}
		const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
		if (resumen !== null && errores.length > 0) {
			mostrarResumenErrores(resumen, tituloResumenErrores(lang, errores.length), errores);
		}
	}

	function avisoDeEnvio(formulario: HTMLFormElement, texto: string): void {
		const aviso = formulario.querySelector<HTMLElement>('[data-aviso-envio]');
		aviso?.querySelector('[data-texto-aviso]')?.replaceChildren(texto);
		mostrar(aviso, true);
	}

	function mostrarConfirmacion(respuesta: Record<string, unknown>, variante: VarianteCrearEquipo): void {
		const datos = datosDeConfirmacion(respuesta, { lang, variante, origen: window.location.origin, evento: pagina.dataset.nombreEvento ?? '' });

		confirmacion!.querySelector('[data-equipo-nombre]')?.replaceChildren(datos.nombre);
		confirmacion!.querySelector('[data-equipo-categoria]')?.replaceChildren(nombreDeCategoria(datos.categoria));
		confirmacion!.querySelectorAll<HTMLElement>('[data-que-pasa]').forEach((lista) => {
			lista.hidden = lista.dataset.quePasa !== datos.categoria;
		});
		mostrar(confirmacion!.querySelector('[data-aviso-correo]'), datos.avisoCorreo);
		confirmacion!.querySelector('[data-enlace-gestion]')?.setAttribute('href', datos.enlaceGestion);
		confirmacion!.querySelector('[data-enlace-invitacion]')?.replaceChildren(datos.enlaceInvitacion);
		confirmacion!.querySelector('[data-codigo-grupo="1"]')?.replaceChildren(datos.grupos[0]);
		confirmacion!.querySelector('[data-codigo-grupo="2"]')?.replaceChildren(datos.grupos[1]);
		confirmacion!.querySelector('[data-bloque-compartir]')?.setAttribute('data-mensaje-compartir', datos.mensajeCompartir);

		proteccion.marcarEnviado();
		ocultarTodoMenosLaPantalla();
		mostrar(confirmacion, true);
		confirmacion!.querySelector<HTMLElement>('h1')?.focus();
	}

	async function enviar(variante: VarianteCrearEquipo, formulario: HTMLFormElement): Promise<void> {
		mostrar(formulario.querySelector('[data-aviso-envio]'), false);
		limpiarErrores(formulario);
		const valores = leerValores(formulario);
		const locales = validarCrearEquipo(variante, valores);
		if (Object.keys(locales).length > 0) {
			pintarErrores(variante, formulario, locales);
			return;
		}
		const respuesta = await opciones.cliente.llamar(
			RUTA_EQUIPOS,
			construirPeticionCrearEquipo(variante, valores, { idioma: lang, claveEnvio, categoria: variante, fechaNacimiento: fechaActual }),
		);
		if (respuesta.ok) {
			mostrarConfirmacion(respuesta, variante);
			return;
		}
		switch (respuesta.error) {
			case 'inscripciones_cerradas':
				mostrarCerradas();
				return;
			case 'categoria_completa':
				mostrarCategoriaCompleta(variante);
				return;
			case 'nombre_repetido':
			case 'nombre_ofensivo': {
				const campo = idDeCampoCrearEquipo(variante, ERRORES_DE_CAMPO_DEL_EQUIPO[respuesta.error]);
				const texto = textoDeError(lang, respuesta, { formulario: 'crear_equipo' });
				pintarErrorCampo(formulario, campo ?? '', texto);
				const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
				if (resumen !== null && campo !== null) {
					mostrarResumenErrores(resumen, tituloResumenErrores(lang, 1), [{ campo, texto }]);
				}
				return;
			}
			case 'jugador_duplicado': {
				const campo = idDeCampoCrearEquipo(variante, 'capitan.nombre') ?? '';
				const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
				if (resumen !== null) {
					mostrarResumenErrores(resumen, tituloResumenErrores(lang, 1), [{ campo, texto: textoDeError(lang, respuesta, { formulario: 'crear_equipo' }) }]);
				}
				return;
			}
			default:
				if (respuesta.campos !== undefined && Object.keys(respuesta.campos).length > 0) {
					pintarErrores(variante, formulario, respuesta.campos);
					return;
				}
				avisoDeEnvio(
					formulario,
					textoDeError(lang, respuesta, {
						formulario: 'crear_equipo',
						huecos: { categoriaCorrecta: String(respuesta.categoriaCorrecta ?? ''), categoriaPedida: nombreDeCategoria(variante) },
					}),
				);
		}
	}

	for (const [variante, formulario] of variantes) {
		formulario.addEventListener('submit', (evento) => {
			evento.preventDefault();
			const boton = formulario.querySelector<HTMLElement>('[data-boton-enviar]');
			if (boton !== null && categoriaActual === variante) {
				void ejecutarOcupado(boton, () => enviar(variante, formulario));
			}
		});
	}
}

// ---------------------------------------------------------------------------------------------
// S4 · Inscripción juvenil/sénior (T104, diseno.md S4, FR-032 a FR-034 y FR-041)
// ---------------------------------------------------------------------------------------------

const RUTA_JUGADOR_ADULTO = '/api/jugadores/adulto';

/** Ruta del campo en la petición → `id` del primer control en `FormularioAdulto`. */
const CAMPOS_DE_S4: Readonly<Record<string, string>> = {
	'jugador.nombre': 'adulto-nombre',
	'jugador.fechaNacimiento': 'adulto-fecha-dia',
	'jugador.correo': 'adulto-correo',
	'jugador.telefono': 'adulto-telefono',
	'jugador.contactoEmergencia.nombre': 'adulto-emergencia-nombre',
	'jugador.contactoEmergencia.telefono': 'adulto-emergencia-telefono',
	'casillas.normas': 'adulto-normas',
	'casillas.aptitud': 'adulto-aptitud',
	'casillas.proteccionDatos': 'adulto-proteccionDatos',
};

/** La fecha son tres controles con un solo error, que no se llama como el primero. */
function idDeErrorDeS4(campo: string): string {
	return campo === 'adulto-fecha-dia' ? 'adulto-fecha-error' : `${campo}-error`;
}

/** Solo juvenil/sénior: el año decide (FR-001). */
function errorDeAnyoAdulto(anyo: number): 'fuera_de_categoria' | 'sin_categoria' | null {
	const categoria = categoriaPorAnio(anyo);
	if (categoria === 'infantil-cadet') {
		return 'fuera_de_categoria';
	}
	return categoria === 'sin-categoria' ? 'sin_categoria' : null;
}

/** El código de error de la fecha de nacimiento del jugador, o `null` si vale. */
function errorDeFechaAdulto(partes: PartesDeFecha, hoy: string): string | null {
	const fecha = leerFechaCapitan(partes, hoy);
	return fecha.ok ? errorDeAnyoAdulto(fecha.anio) : fecha.motivo;
}

/**
 * Al salir del campo del año (diseno.md S4): el año ya dice la categoría aunque falten el día o el mes, que no se
 * marcan mientras se escriben. Con la fecha completa se comprueba entera.
 */
function errorDeFechaAlSalirDelAnyo(partes: PartesDeFecha, hoy: string): string | null {
	const anyo = partes.anyo.trim();
	if (anyo === '') {
		return null;
	}
	if (!/^\d{4}$/.test(anyo)) {
		return 'formato';
	}
	if (partes.dia.trim() !== '' && partes.mes.trim() !== '') {
		return errorDeFechaAdulto(partes, hoy);
	}
	return Number(anyo) > Number(hoy.slice(0, 4)) ? 'futura' : errorDeAnyoAdulto(Number(anyo));
}

function textoDeErrorDeS4(lang: Idioma, ruta: string, codigo: string): string {
	if (codigo === 'fuera_de_categoria') {
		return diccionario(lang).error_fuera_de_categoria_jugador_infantil;
	}
	if (codigo === 'sin_categoria') {
		return diccionario(lang).error_sin_categoria_jugador;
	}
	return textoDeErrorDeCampo(lang, ruta, codigo);
}

type ValoresAdulto = ValoresPersona & { fecha: PartesDeFecha; casillas: Readonly<Record<string, boolean>> };

/** `nombre` es el `name` del `CampoFecha`: `{nombre}-dia`, `-mes` y `-anyo`. */
function leerFechaDe(formulario: ParentNode, nombre = 'fecha'): PartesDeFecha {
	return { dia: valorDe(formulario, `${nombre}-dia`), mes: valorDe(formulario, `${nombre}-mes`), anyo: valorDe(formulario, `${nombre}-anyo`) };
}

/** Los `campos` salen en el orden de la pantalla: así los lista el resumen. */
function validarAdulto(valores: ValoresAdulto, hoy: string): Record<string, string> {
	const campos: Record<string, string> = {};
	const { nombre, correo, telefono, emergencia, casillasObligatorias } = comprobadores(campos);
	nombre('jugador.nombre', valores.nombre);
	const errorDeFecha = errorDeFechaAdulto(valores.fecha, hoy);
	if (errorDeFecha !== null) {
		campos['jugador.fechaNacimiento'] = errorDeFecha;
	}
	correo('jugador.correo', valores.correo);
	telefono('jugador.telefono', valores.telefono);
	emergencia('jugador', valores);
	casillasObligatorias(valores.casillas);
	return campos;
}

/**
 * Lo que S4 y S5 hacen igual: pintar cada error en su campo, el resumen y el aviso de envío. `campos` va de la ruta en
 * la petición al `id` del primer control; `idDeError`, de ese `id` al de su mensaje.
 */
function piezasDeEnvio(
	lang: Idioma,
	formulario: HTMLFormElement,
	opciones: {
		campos: Readonly<Record<string, string>>;
		idDeError: (campo: string) => string;
		textoDe: (ruta: string, codigo: string) => string;
		/** Etiqueta del resumen por `id` del campo; sin ella, la del propio campo. */
		etiquetaDe?: (campo: string) => string | undefined;
	},
) {
	const aviso = formulario.querySelector<HTMLElement>('[data-aviso-envio]');
	const pintarError = (campo: string, texto: string | null) => pintarErrorCampo(formulario, campo, texto, opciones.idDeError(campo));
	const mostrarErroresEnResumen = (errores: ErrorDeCampo[]) => {
		const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
		if (resumen !== null) {
			const conEtiqueta = errores.map((error) => ({ ...error, etiqueta: opciones.etiquetaDe?.(error.campo) }));
			mostrarResumenErrores(resumen, tituloResumenErrores(lang, errores.length), conEtiqueta);
		}
	};
	return {
		pintarError,
		mostrarErroresEnResumen,
		/** Falso si ninguno de los `campos` es de este formulario. */
		pintarCampos(campos: Readonly<Record<string, string>>): boolean {
			const errores = Object.entries(campos)
				.filter(([ruta]) => opciones.campos[ruta] !== undefined)
				.map(([ruta, codigo]) => ({ campo: opciones.campos[ruta]!, texto: opciones.textoDe(ruta, codigo) }));
			if (errores.length > 0) {
				for (const error of errores) {
					pintarError(error.campo, error.texto);
				}
				mostrarErroresEnResumen(errores);
			}
			return errores.length > 0;
		},
		avisar(texto: string): void {
			aviso?.querySelector('[data-texto-aviso]')?.replaceChildren(texto);
			mostrar(aviso, true);
		},
		quitarAviso(): void {
			mostrar(aviso, false);
		},
	};
}

interface EquipoDeS4 {
	/** El token de invitación del enlace: el formulario no admite el código (FR-028). */
	token: string;
	nombre: string;
	/** De los datos del evento; `null` si no está la categoría. */
	max: number | null;
}

interface FormularioDeUnirse {
	preparar(equipo: EquipoDeS4): void;
	ocultar(): void;
}

/**
 * `FormularioAdulto` dentro de la página de unirse: validación, envío a `/api/jugadores/adulto` y sus dos
 * pantallas (equipo lleno y éxito). `bloquear` enseña las pantallas de la propia página de unirse. `null` si la
 * página no lleva el formulario. Nada de lo escrito se guarda en el navegador.
 */
function iniciarFormularioAdulto(
	marco: HTMLElement,
	opciones: OpcionesUnirse & { lang: Idioma; bloquear: (pantalla: 'unirse-cerradas' | 'unirse-enlace-no-valido') => void },
): FormularioDeUnirse | null {
	const { lang } = opciones;
	const raiz = marco.querySelector<HTMLElement>('[data-formulario-adulto]');
	const formulario = raiz?.querySelector<HTMLFormElement>('form[data-formulario="adulto"]');
	const boton = formulario?.querySelector<HTMLElement>('[data-boton-enviar]');
	if (!raiz || !formulario || !boton) {
		return null;
	}
	const cabecera = marco.querySelector<HTMLElement>('[data-cabecera-equipo]');
	const pantallaCompleta = raiz.querySelector<HTMLElement>('#adulto-pantalla-completo');
	const pantallaExito = raiz.querySelector<HTMLElement>('#adulto-pantalla-exito');
	const fraseCompleta = pantallaCompleta?.querySelector<HTMLElement>('[data-frase-equipo-lleno]');
	const fraseExito = pantallaExito?.querySelector<HTMLElement>('[data-frase-exito]');
	// Las plantillas se guardan antes de rellenarlas: otro equipo no hereda el nombre del anterior.
	const plantillaCompleta = fraseCompleta?.textContent ?? '';
	const plantillaExito = fraseExito?.textContent ?? '';
	const proteccion = protegerDatosSinEnviar(window, [formulario]);
	const hoy = () => fechaEnMadrid((opciones.ahora ?? (() => new Date()))());

	const { pintarError, pintarCampos, mostrarErroresEnResumen, avisar, quitarAviso } = piezasDeEnvio(lang, formulario, {
		campos: CAMPOS_DE_S4,
		idDeError: idDeErrorDeS4,
		textoDe: (ruta, codigo) => textoDeErrorDeS4(lang, ruta, codigo),
	});

	let equipo: EquipoDeS4 | null = null;
	let claveEnvio = '';
	let terminado = false;
	/** Cambia cada vez que la página vuelve a resolver el enlace: una respuesta anterior ya no se pinta. */
	let turno = 0;

	function mostrarPantalla(pantalla: HTMLElement | null): void {
		terminado = true;
		proteccion.marcarEnviado();
		mostrar(cabecera, false);
		mostrar(formulario, false);
		mostrar(pantalla, true);
		pantalla?.querySelector<HTMLElement>('h1')?.focus();
	}

	async function enviar(): Promise<void> {
		quitarAviso();
		limpiarErrores(formulario!);
		const valores: ValoresAdulto = { ...leerValores(formulario!), fecha: leerFechaDe(formulario!) };
		const locales = validarAdulto(valores, hoy());
		const fecha = leerFechaCapitan(valores.fecha, hoy());
		if (Object.keys(locales).length > 0 || !fecha.ok) {
			pintarCampos(locales);
			return;
		}
		const miTurno = turno;
		const { token, nombre, max } = equipo!;
		const respuesta = await opciones.cliente.llamar(RUTA_JUGADOR_ADULTO, {
			idioma: lang,
			claveEnvio,
			token,
			jugador: personaAdulta(valores, fecha.fecha),
			casillas: casillasDeAdulto(valores.casillas),
		});
		if (miTurno !== turno) {
			return;
		}
		if (respuesta.ok) {
			const confirmado = (respuesta.equipo as { nombre?: string } | undefined)?.nombre ?? nombre;
			fraseExito?.replaceChildren(rellenar(plantillaExito, { equipo: confirmado }));
			// Si el correo no salió (FR-024), no se dice que se ha enviado.
			mostrar(pantallaExito?.querySelector('[data-exito-pago]'), respuesta.avisoCorreo !== true);
			mostrar(pantallaExito?.querySelector('[data-exito-sin-correo]'), respuesta.avisoCorreo === true);
			mostrarPantalla(pantallaExito);
			return;
		}
		switch (respuesta.error) {
			case 'inscripciones_cerradas':
				proteccion.marcarEnviado();
				opciones.bloquear('unirse-cerradas');
				return;
			case 'enlace_no_valido':
				proteccion.marcarEnviado();
				opciones.bloquear('unirse-enlace-no-valido');
				return;
			case 'equipo_completo':
				// Sin cifra conocida la frase se quita entera: mejor callar que decir un máximo inventado.
				fraseCompleta?.replaceChildren(max === null ? '' : rellenar(plantillaCompleta, { equipo: nombre, max }));
				mostrar(fraseCompleta, max !== null);
				mostrarPantalla(pantallaCompleta);
				return;
			case 'jugador_duplicado':
				// Solo en el resumen (diseno.md S4): el nombre escrito no está mal.
				mostrarErroresEnResumen([{ campo: 'adulto-nombre', texto: textoDeError(lang, respuesta) }]);
				return;
			case 'fuera_de_categoria':
			case 'sin_categoria':
				pintarCampos({ 'jugador.fechaNacimiento': respuesta.error });
				return;
			default:
				if (!pintarCampos(respuesta.campos ?? {})) {
					avisar(textoDeError(lang, respuesta));
				}
		}
	}

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if (equipo !== null) {
			void ejecutarOcupado(boton, enviar);
		}
	});
	// Al salir de un campo, solo el formato (diseno.md §2): no se marca un error mientras se escribe.
	formulario.querySelector('#adulto-fecha-anyo')?.addEventListener('blur', () => {
		const codigo = errorDeFechaAlSalirDelAnyo(leerFechaDe(formulario), hoy());
		pintarError('adulto-fecha-dia', codigo === null ? null : textoDeErrorDeS4(lang, 'jugador.fechaNacimiento', codigo));
	});
	formulario.querySelector('#adulto-correo')?.addEventListener('blur', () => {
		const correo = valorDe(formulario, 'correo').trim();
		pintarError('adulto-correo', correo === '' || esCorreoValido(correo) ? null : diccionario(lang).campo_correo);
	});

	return {
		preparar(nuevo) {
			turno += 1;
			if (nuevo.token !== equipo?.token) {
				// Otro equipo es otro envío; después de uno terminado, además, el formulario empieza vacío.
				claveEnvio = crearClaveEnvio();
				if (terminado) {
					formulario.reset();
				}
				terminado = false;
				quitarAviso();
				limpiarErrores(formulario);
			}
			equipo = nuevo;
			mostrar(pantallaCompleta, false);
			mostrar(pantallaExito, false);
			mostrar(formulario, true);
			mostrar(raiz, true);
		},
		ocultar() {
			turno += 1;
			mostrar(raiz, false);
		},
	};
}

// ---------------------------------------------------------------------------------------------
// S5 · Formulario del tutor (T114, diseno.md S5, FR-035 a FR-038)
// ---------------------------------------------------------------------------------------------

const RUTA_MENOR = '/api/inscripciones/menor';

/** Ruta del campo en la petición → `id` del primer control en `FormularioTutor`. */
const CAMPOS_DE_S5: Readonly<Record<string, string>> = {
	'tutor.nombre': 'tutor-nombre',
	'tutor.dni': 'tutor-dni',
	'tutor.fechaNacimiento': 'tutor-fecha-dia',
	'tutor.correo': 'tutor-correo',
	'tutor.telefono': 'tutor-telefono',
	'tutor.relacion': 'tutor-relacion-1',
	'menor.nombre': 'tutor-menor-nombre',
	'menor.fechaNacimiento': 'tutor-menor-fecha-dia',
	'contacto2.nombre': 'tutor-contacto2-nombre',
	'contacto2.telefono': 'tutor-contacto2-telefono',
	'contacto2.relacion': 'tutor-contacto2-relacion',
	'casillas.a1': 'tutor-a1',
	'casillas.a2': 'tutor-a2',
	'casillas.a3': 'tutor-a3',
	'casillas.a4': 'tutor-a4',
	'casillas.a5': 'tutor-a5',
};

/** Las fechas y la relación son varios controles con un solo error. */
const ERRORES_DE_GRUPO_DE_S5: Readonly<Record<string, string>> = {
	'tutor-fecha-dia': 'tutor-fecha-error',
	'tutor-menor-fecha-dia': 'tutor-menor-fecha-error',
	'tutor-relacion-1': 'tutor-relacion-error',
};

const CASILLAS_DE_S5 = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] as const;
/** Los `name` de las áreas de texto, que son las claves de `salud` en la petición. */
const CAMPOS_DE_SALUD = ['alergias', 'lesiones', 'enfermedad', 'medicacion', 'observaciones'] as const;

/** En el resumen, los datos que se repiten dicen de quién son (diseno.md S5). */
const ETIQUETAS_DE_RESUMEN_DE_S5: Readonly<Record<string, string>> = {
	'tutor-nombre': 'tutor_resumen_nombre_tutor',
	'tutor-fecha-dia': 'tutor_resumen_fecha_tutor',
	'tutor-telefono': 'tutor_resumen_telefono_tutor',
	'tutor-relacion-1': 'tutor_resumen_relacion_tutor',
	'tutor-menor-nombre': 'tutor_resumen_nombre_menor',
	'tutor-menor-fecha-dia': 'tutor_resumen_fecha_menor',
	'tutor-contacto2-nombre': 'tutor_resumen_nombre_contacto2',
	'tutor-contacto2-telefono': 'tutor_resumen_telefono_contacto2',
	'tutor-contacto2-relacion': 'tutor_resumen_relacion_contacto2',
};

function textoDeErrorDeS5(lang: Idioma, ruta: string, codigo: string): string {
	// Los tres datos del segundo contacto van juntos: cada uno que falta, con su frase.
	if (codigo === 'obligatorio' && ruta.startsWith('contacto2.')) {
		return diccionario(lang)[`campo_contacto2_falta_${ruta.slice('contacto2.'.length)}`]!;
	}
	if (codigo === 'dni_no_valido' || codigo === 'tutor_menor_de_edad') {
		return diccionario(lang)[`error_${codigo}`]!;
	}
	if (codigo === 'salud_sin_consentimiento') {
		return diccionario(lang).error_salud_sin_consentimiento;
	}
	// En el menor, cualquier año fuera del equipo se dice igual (diseno.md S5).
	if (codigo === 'fuera_de_categoria' || codigo === 'sin_categoria') {
		return rellenar(diccionario(lang).error_fuera_de_categoria_equipo_infantil, {
			desde: LIMITES_POR_DEFECTO.infantilDesde,
			hasta: LIMITES_POR_DEFECTO.infantilHasta,
		});
	}
	return textoDeErrorDeCampo(lang, ruta, codigo);
}

function errorDeDni(texto: string): string | null {
	const dni = validarDniNie(texto);
	if (dni.ok) {
		return null;
	}
	return dni.motivo === 'vacio' ? 'obligatorio' : 'dni_no_valido';
}

function errorDeFechaTutor(partes: PartesDeFecha, hoy: string): string | null {
	const fecha = leerFechaCapitan(partes, hoy);
	if (!fecha.ok) {
		return fecha.motivo;
	}
	return esMayorDeEdad(fecha.fecha, hoy) ? null : 'tutor_menor_de_edad';
}

function errorDeAnyoMenor(anio: number): 'fuera_de_categoria' | null {
	return categoriaPorAnio(anio) === 'infantil-cadet' ? null : 'fuera_de_categoria';
}

function errorDeFechaMenor(partes: PartesDeFecha, hoy: string): string | null {
	const fecha = leerFechaCapitan(partes, hoy);
	return fecha.ok ? errorDeAnyoMenor(fecha.anio) : fecha.motivo;
}

/**
 * Al salir del año, como en S4: con la fecha completa se comprueba entera; si faltan el día o el mes, solo lo que el
 * año ya dice (`porAnyo`).
 */
function errorAlSalirDelAnyo(
	partes: PartesDeFecha,
	hoy: string,
	entera: (partes: PartesDeFecha, hoy: string) => string | null,
	porAnyo: (anio: number) => string | null,
): string | null {
	const anyo = partes.anyo.trim();
	if (anyo === '') {
		return null;
	}
	if (!/^\d{4}$/.test(anyo)) {
		return 'formato';
	}
	if (partes.dia.trim() !== '' && partes.mes.trim() !== '') {
		return entera(partes, hoy);
	}
	return Number(anyo) > Number(hoy.slice(0, 4)) ? 'futura' : porAnyo(Number(anyo));
}

function leerValoresDelTutor(formulario: ParentNode) {
	const radios = Array.from(formulario.querySelectorAll<HTMLInputElement>('[name="relacion"]'));
	const casillas = {} as Record<(typeof CASILLAS_DE_S5)[number], boolean>;
	for (const nombre of CASILLAS_DE_S5) {
		casillas[nombre] = marcadaEn(formulario, nombre);
	}
	const limpio = (nombre: string) => valorDe(formulario, nombre).trim();
	return {
		tutor: {
			nombre: limpio('nombre'),
			dni: limpio('dni'),
			fecha: leerFechaDe(formulario),
			correo: limpio('correo'),
			telefono: limpio('telefono'),
			relacion: radios.find((radio) => radio.checked)?.value ?? '',
		},
		menor: { nombre: limpio('menorNombre'), fecha: leerFechaDe(formulario, 'menorFecha') },
		contacto2: { nombre: limpio('contacto2Nombre'), telefono: limpio('contacto2Telefono'), relacion: limpio('contacto2Relacion') },
		casillas,
		salud: leerSalud(formulario),
	};
}

/** Solo los campos con algo más que espacios (FR-040). Los datos de salud no salen de aquí más que en la petición. */
function leerSalud(formulario: ParentNode): Partial<Record<(typeof CAMPOS_DE_SALUD)[number], string>> {
	return Object.fromEntries(
		CAMPOS_DE_SALUD.map((nombre) => [nombre, valorDe(formulario, nombre).trim()]).filter(([, dato]) => dato !== ''),
	);
}

type ValoresTutor = ReturnType<typeof leerValoresDelTutor>;

function hayContacto2(valores: ValoresTutor): boolean {
	return Object.values(valores.contacto2).some((dato) => dato !== '');
}

/** Los `campos` salen en el orden de la pantalla: así los lista el resumen. */
function validarTutor(valores: ValoresTutor, hoy: string): Record<string, string> {
	const campos: Record<string, string> = {};
	const { nombre, correo, telefono } = comprobadores(campos);
	const anotar = (ruta: string, codigo: string | null) => {
		if (codigo !== null) {
			campos[ruta] = codigo;
		}
	};
	nombre('tutor.nombre', valores.tutor.nombre);
	anotar('tutor.dni', errorDeDni(valores.tutor.dni));
	anotar('tutor.fechaNacimiento', errorDeFechaTutor(valores.tutor.fecha, hoy));
	correo('tutor.correo', valores.tutor.correo);
	telefono('tutor.telefono', valores.tutor.telefono);
	anotar('tutor.relacion', valores.tutor.relacion === '' ? 'obligatorio' : null);
	nombre('menor.nombre', valores.menor.nombre);
	anotar('menor.fechaNacimiento', errorDeFechaMenor(valores.menor.fecha, hoy));
	// El segundo contacto es opcional: los tres datos o ninguno (FR-037).
	if (hayContacto2(valores)) {
		nombre('contacto2.nombre', valores.contacto2.nombre);
		telefono('contacto2.telefono', valores.contacto2.telefono);
		nombre('contacto2.relacion', valores.contacto2.relacion);
	}
	const obligatoria = (casilla: (typeof CASILLAS_DE_S5)[number]) =>
		anotar(`casillas.${casilla}`, valores.casillas[casilla] ? null : 'obligatoria');
	obligatoria('a1');
	obligatoria('a2');
	obligatoria('a3');
	// A4 solo con datos de salud, y con su propia frase: dice las dos salidas (FR-040).
	if (Object.keys(valores.salud).length > 0 && !valores.casillas.a4) {
		campos['casillas.a4'] = 'salud_sin_consentimiento';
	}
	obligatoria('a5');
	return campos;
}

/**
 * Un `DesplegableOpcional`. Con `data-texto-quitar` (segundo contacto), cerrarlo vacía lo que lleva dentro. Sin él
 * (salud), plegar no borra: el botón cuenta lo escrito y «Esborrar» lo vacía. `alCambiar` se llama cada vez que cambia
 * lo escrito, con cuántos campos tienen algo más que espacios. `plegar` lo deja como recién cargado sin tocar los
 * valores: lo usa el formulario al vaciarse entero.
 */
function iniciarDesplegable(
	formulario: HTMLFormElement,
	id: string,
	pintarError: (campo: string, texto: string | null) => void,
	alCambiar: (rellenados: number) => void = () => undefined,
) {
	const boton = formulario.querySelector<HTMLElement>(`#${id}-boton`);
	const contenido = formulario.querySelector<HTMLElement>(`#${id}-contenido`);
	if (boton === null || contenido === null) {
		return { plegar: () => undefined };
	}
	const controles = () => Array.from(contenido.querySelectorAll<HTMLInputElement>('input, textarea'));
	let abierto = false;

	function pintar(): void {
		const rellenados = controles().filter((control) => control.value.trim() !== '').length;
		const { textoAnadir = '', textoQuitar, textoResumen, textoResumenUno } = boton!.dataset;
		let texto = abierto && textoQuitar !== undefined ? textoQuitar : textoAnadir;
		if (textoResumen !== undefined && rellenados > 0) {
			texto = rellenados === 1 ? (textoResumenUno ?? '') : rellenar(textoResumen, { n: rellenados });
		}
		mostrar(contenido, abierto);
		boton!.setAttribute('aria-expanded', String(abierto));
		boton!.replaceChildren(texto);
		alCambiar(rellenados);
	}
	function vaciar(): void {
		for (const control of controles()) {
			control.value = '';
			pintarError(control.id, null);
		}
	}

	boton.addEventListener('click', () => {
		if (abierto && boton.dataset.textoQuitar !== undefined) {
			vaciar();
		}
		abierto = !abierto;
		pintar();
	});
	// En el formulario: los `input` de cada control suben hasta él.
	formulario.addEventListener('input', pintar);
	contenido.querySelector('[data-borrar-desplegable]')?.addEventListener('click', () => {
		vaciar();
		pintar();
	});
	return {
		plegar(): void {
			abierto = false;
			pintar();
		},
	};
}

/** Lo que S6 necesita al venir de S5. No se guarda en el navegador ni va en la dirección, salvo el token. */
export interface PasoAVerificacion {
	/** `/inscripcio/verificar/#v=<token>`, con `/es/` en castellano (el mismo enlace que C2). */
	url: string;
	tokenReanudacion: string;
	correo: string;
	caduca: { codigoEn: string; inscripcionEn: string } | undefined;
	avisoCorreo: boolean;
}

interface EquipoDeS5 {
	/** `{ token }` o `{ tokenReanudacion }`, según el enlace: el formulario no admite el código (FR-028, FR-104). */
	acceso: { token: string } | { tokenReanudacion: string };
}

/**
 * `FormularioTutor` dentro de la página de unirse: validación, envío a `/api/inscripciones/menor` y paso a S6.
 * `completo` enseña la pantalla de equipo lleno de la propia página. `null` si la página no lleva el formulario.
 * Nada de lo escrito se guarda en el navegador.
 */
function iniciarFormularioTutor(
	marco: HTMLElement,
	opciones: OpcionesUnirse & {
		lang: Idioma;
		bloquear: (pantalla: 'unirse-cerradas' | 'unirse-enlace-no-valido') => void;
		completo: () => void;
	},
) {
	const { lang } = opciones;
	const raiz = marco.querySelector<HTMLElement>('[data-formulario-tutor]');
	const formulario = raiz?.querySelector<HTMLFormElement>('form[data-formulario="tutor"]');
	const boton = formulario?.querySelector<HTMLElement>('[data-boton-enviar]');
	if (!raiz || !formulario || !boton) {
		return null;
	}
	const { pintarError, pintarCampos, mostrarErroresEnResumen, avisar, quitarAviso } = piezasDeEnvio(lang, formulario, {
		campos: CAMPOS_DE_S5,
		idDeError: (campo) => ERRORES_DE_GRUPO_DE_S5[campo] ?? `${campo}-error`,
		textoDe: (ruta, codigo) => textoDeErrorDeS5(lang, ruta, codigo),
		etiquetaDe: (campo) => {
			const clave = ETIQUETAS_DE_RESUMEN_DE_S5[campo];
			return clave === undefined ? undefined : diccionario(lang)[clave];
		},
	});
	const proteccion = protegerDatosSinEnviar(window, [formulario]);
	const hoy = () => fechaEnMadrid((opciones.ahora ?? (() => new Date()))());
	const pasar = opciones.pasarAVerificacion ?? ((paso: PasoAVerificacion) => window.location.assign(paso.url));
	const contacto2 = iniciarDesplegable(formulario, 'tutor-contacto2', pintarError);
	const filaA4 = formulario.querySelector<HTMLElement>('[data-casilla-salud]');
	const avisoA4 = formulario.querySelector<HTMLElement>('[data-aviso-a4]');
	// A4 sale con el primer dato de salud; sin ninguno se quita **desmarcada**: no queda un consentimiento sin datos.
	const salud = iniciarDesplegable(formulario, 'tutor-salud', pintarError, (rellenados) => {
		const hay = rellenados > 0;
		const casilla = formulario.querySelector<HTMLInputElement>('#tutor-a4');
		if (!hay && casilla !== null) {
			casilla.checked = false;
			pintarError('tutor-a4', null);
		}
		mostrar(filaA4, hay);
		mostrar(avisoA4, hay);
	});

	let equipo: EquipoDeS5 | null = null;
	let claveEnvio = '';
	/** Cambia cada vez que la página vuelve a resolver el enlace: una respuesta anterior ya no se pinta. */
	let turno = 0;

	function vaciar(): void {
		formulario!.reset();
		contacto2.plegar();
		salud.plegar();
		quitarAviso();
		limpiarErrores(formulario!);
		proteccion.marcarEnviado();
		claveEnvio = crearClaveEnvio();
	}

	function exito(respuesta: RespuestaApi, correo: string): void {
		const token = respuesta.tokenReanudacion;
		if (typeof token !== 'string' || !TOKEN.test(token)) {
			avisar(textoDeError(lang, { ok: false, error: 'no_disponible' }));
			return;
		}
		const paso: PasoAVerificacion = {
			url: `${lang === 'es' ? '/es' : ''}/inscripcio/verificar/#v=${token}`,
			tokenReanudacion: token,
			correo,
			caduca: respuesta.caduca as PasoAVerificacion['caduca'],
			avisoCorreo: respuesta.avisoCorreo === true,
		};
		// Antes de salir: «Atrás» no debe devolver un formulario con datos del menor, y otro envío es otra inscripción.
		vaciar();
		pasar(paso);
	}

	async function enviar(): Promise<void> {
		quitarAviso();
		limpiarErrores(formulario!);
		const valores = leerValoresDelTutor(formulario!);
		const locales = validarTutor(valores, hoy());
		const fechaTutor = leerFechaCapitan(valores.tutor.fecha, hoy());
		const fechaMenor = leerFechaCapitan(valores.menor.fecha, hoy());
		const dni = validarDniNie(valores.tutor.dni);
		if (Object.keys(locales).length > 0 || !fechaTutor.ok || !fechaMenor.ok || !dni.ok) {
			pintarCampos(locales);
			return;
		}
		const miTurno = turno;
		const respuesta = await opciones.cliente.llamar(RUTA_MENOR, {
			idioma: lang,
			claveEnvio,
			...equipo!.acceso,
			tutor: {
				nombre: valores.tutor.nombre,
				dni: dni.valor,
				fechaNacimiento: fechaTutor.fecha,
				correo: valores.tutor.correo,
				telefono: valores.tutor.telefono,
				relacion: valores.tutor.relacion,
			},
			menor: { nombre: valores.menor.nombre, fechaNacimiento: fechaMenor.fecha },
			...(hayContacto2(valores) ? { contacto2: valores.contacto2 } : {}),
			...(Object.keys(valores.salud).length > 0 ? { salud: valores.salud } : {}),
			casillas: valores.casillas,
		});
		if (miTurno !== turno) {
			return;
		}
		if (respuesta.ok) {
			exito(respuesta, valores.tutor.correo);
			return;
		}
		switch (respuesta.error) {
			case 'inscripciones_cerradas':
				proteccion.marcarEnviado();
				opciones.bloquear('unirse-cerradas');
				return;
			case 'enlace_no_valido':
				proteccion.marcarEnviado();
				opciones.bloquear('unirse-enlace-no-valido');
				return;
			case 'equipo_completo':
				proteccion.marcarEnviado();
				opciones.completo();
				return;
			case 'jugador_duplicado':
				// Solo en el resumen (diseno.md S5): el nombre escrito no está mal.
				mostrarErroresEnResumen([{ campo: 'tutor-menor-nombre', texto: textoDeError(lang, respuesta) }]);
				return;
			case 'fuera_de_categoria':
			case 'sin_categoria':
				pintarCampos({ 'menor.fechaNacimiento': respuesta.error });
				return;
			case 'salud_sin_consentimiento':
				// La frase explica las dos salidas, no la genérica de casilla obligatoria (FR-040).
				pintarError('tutor-a4', textoDeError(lang, respuesta));
				mostrarErroresEnResumen([{ campo: 'tutor-a4', texto: textoDeError(lang, respuesta) }]);
				return;
			default:
				if (!pintarCampos(respuesta.campos ?? {})) {
					avisar(textoDeError(lang, respuesta, { formulario: 'formulario_tutor' }));
				}
		}
	}

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if (equipo !== null) {
			void ejecutarOcupado(boton, enviar);
		}
	});
	// El índice lleva el foco al título del tramo sin tocar la dirección, cuyo fragmento lleva el token.
	for (const enlace of formulario.querySelector('[data-indice]')?.querySelectorAll('a') ?? []) {
		enlace.addEventListener('click', (evento) => {
			evento.preventDefault();
			formulario.querySelector(`${enlace.getAttribute('href')}`)?.querySelector<HTMLElement>('[data-titulo-tramo]')?.focus();
		});
	}
	// Al salir de un campo, solo el formato (diseno.md §2).
	const alSalir = (id: string, revisar: () => void) => formulario.querySelector(`#${id}`)?.addEventListener('blur', revisar);
	const pintarCodigo = (ruta: string, codigo: string | null) =>
		pintarError(CAMPOS_DE_S5[ruta]!, codigo === null ? null : textoDeErrorDeS5(lang, ruta, codigo));
	alSalir('tutor-dni', () => {
		const campo = formulario.querySelector<HTMLInputElement>('#tutor-dni')!;
		campo.value = campo.value.toUpperCase();
		pintarCodigo('tutor.dni', campo.value.trim() === '' ? null : errorDeDni(campo.value));
	});
	alSalir('tutor-fecha-anyo', () => {
		// El año solo no dice si ya ha cumplido los 18.
		pintarCodigo('tutor.fechaNacimiento', errorAlSalirDelAnyo(leerFechaDe(formulario), hoy(), errorDeFechaTutor, () => null));
	});
	alSalir('tutor-correo', () => {
		const correo = valorDe(formulario, 'correo').trim();
		pintarCodigo('tutor.correo', correo === '' || esCorreoValido(correo) ? null : 'formato');
	});
	alSalir('tutor-menor-fecha-anyo', () => {
		pintarCodigo('menor.fechaNacimiento', errorAlSalirDelAnyo(leerFechaDe(formulario, 'menorFecha'), hoy(), errorDeFechaMenor, errorDeAnyoMenor));
	});

	return {
		preparar(nuevo: EquipoDeS5): void {
			turno += 1;
			if (JSON.stringify(nuevo.acceso) !== JSON.stringify(equipo?.acceso)) {
				// Otro equipo es otro envío; si antes había otro, el formulario empieza vacío.
				if (equipo !== null) {
					vaciar();
				} else {
					claveEnvio = crearClaveEnvio();
				}
			}
			equipo = nuevo;
			mostrar(formulario, true);
			mostrar(raiz, true);
		},
		ocultar(): void {
			turno += 1;
			mostrar(raiz, false);
		},
	};
}

// ---------------------------------------------------------------------------------------------
// S6 · Verificación del código del tutor (T134, diseno.md S6, FR-044 a FR-053, FR-104 y FR-107)
// ---------------------------------------------------------------------------------------------

const RUTA_ESTADO = '/api/inscripciones/menor/estado';
const RUTA_VERIFICAR = '/api/inscripciones/menor/verificar';
const RUTA_REENVIAR = '/api/inscripciones/menor/reenviar';
/** Como mucho un código nuevo por minuto (FR-047). */
const FRENO_DE_REENVIO_SEGUNDOS = 60;

type PantallaDeVerificacion = 'caducada' | 'completo' | 'enlace' | 'bloqueada' | 'exito';
const PANTALLAS_DE_VERIFICACION: readonly PantallaDeVerificacion[] = ['caducada', 'completo', 'enlace', 'bloqueada', 'exito'];

/** Los errores de `verificar` y `reenviar` tras los que ya no se puede seguir. */
const PANTALLA_DE_ERROR: Readonly<Record<string, PantallaDeVerificacion>> = {
	inscripcion_bloqueada: 'bloqueada',
	inscripcion_caducada: 'caducada',
	equipo_completo: 'completo',
	enlace_no_valido: 'enlace',
};

/** Hora de Madrid («18:42»), esté donde esté el navegador. `null` si no es un instante. */
function horaEnMadrid(instante: string | undefined): string | null {
	const fecha = new Date(instante ?? '');
	if (Number.isNaN(fecha.getTime())) {
		return null;
	}
	return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(fecha);
}

/** «dimarts 01/12 a les 18:12» (diseno.md S6). `null` si no es un instante. */
function fechaDelBorrado(lang: Idioma, instante: string | undefined): string | null {
	const hora = horaEnMadrid(instante);
	if (hora === null) {
		return null;
	}
	const fecha = new Date(instante!);
	return rellenar(diccionario(lang).verif_fecha_plazo, {
		dia: new Intl.DateTimeFormat(lang, { timeZone: 'Europe/Madrid', weekday: 'long' }).format(fecha),
		// «05/12» con los dos ceros: en `es-ES` el día sale sin el suyo.
		fecha: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit' }).format(fecha),
		hora,
	});
}

/** Lo que trae S5 y no da la consulta de estado. No sale de la memoria de la página. */
type DatosDeS5 = Pick<PasoAVerificacion, 'correo' | 'caduca' | 'avisoCorreo'> & { equipo: { nombre: string; categoria: string } };

export interface OpcionesVerificacion {
	cliente: ClienteApi;
}

/**
 * `PantallaVerificacion` (S6): `abrir` pregunta el estado del enlace y enseña lo que toque. `null` si la página no la
 * lleva. El código solo vive en su campo y en la petición: ni dirección, ni historial, ni almacenamiento, ni consola.
 */
function iniciarVerificacion(raiz: HTMLElement, opciones: OpcionesVerificacion & { lang: Idioma }) {
	const { lang } = opciones;
	const vista = raiz.querySelector<HTMLElement>('[data-verificacion]');
	const formulario = vista?.querySelector<HTMLFormElement>('form[data-formulario="verificacion"]');
	if (!vista || !formulario) {
		return null;
	}
	const uno = <T extends HTMLElement = HTMLElement>(selector: string) => vista.querySelector<T>(selector)!;
	const textos = diccionario(lang);
	const maximos = JSON.parse(raiz.dataset.maximos ?? '[]') as Array<{ id: string; maxJugadores: number }>;
	const cabecera = uno('[data-cabecera-verificacion]');
	const titulo = uno('[data-titulo-verificacion]');
	const carga = uno('[data-carga-verificacion]');
	const pendiente = uno('[data-pendiente]');
	const campo = uno<HTMLInputElement>('#verificacion-codigo');
	const verificar = uno<HTMLButtonElement>('#verificacion-verificar');
	const senal = uno<HTMLButtonElement>('[data-reenviar="senal"]');
	const principal = uno<HTMLButtonElement>('#verificacion-reenviar-principal');
	const anuncio = uno('[data-anuncio-reenvio]');
	const fraseCompleta = uno('[data-frase-equipo-lleno]');
	const fraseExito = uno('[data-frase-exito]');
	const plantillaCompleta = fraseCompleta.textContent ?? '';
	const plantillaExito = fraseExito.textContent ?? '';

	let token = '';
	let equipo: { nombre?: string; categoria?: string } = {};
	/** El código está anulado o caducado: hay que pedir otro. */
	let anulado = false;
	/** La línea de arriba dice que el correo no salió (`avisoCorreo` de S5). */
	let sinCorreo = false;
	let temporizador: ReturnType<typeof setTimeout> | undefined;
	/** Cambia con cada enlace que se abre: una respuesta anterior ya no se pinta. */
	let turno = 0;

	function aviso(marca: string, texto: string | null): void {
		const nodo = uno(`[${marca}]`);
		nodo.querySelector('[data-texto-aviso]')?.replaceChildren(texto ?? '');
		mostrar(nodo, texto !== null);
	}

	function linea(selector: string, texto: string | null): void {
		const nodo = uno(selector);
		nodo.replaceChildren(texto ?? '');
		mostrar(nodo, texto !== null);
	}

	function errorDelCodigo(texto: string | null): void {
		pintarErrorCampo(vista!, campo.id, texto);
		if (texto !== null) {
			campo.focus();
		}
	}

	/** Con el código anulado o caducado «Verificar» se desactiva y «Enviar un codi nou» pasa a ser la teja. */
	function pedirOtro(si: boolean): void {
		anulado = si;
		verificar.disabled = si;
		verificar.classList.toggle('secundario', si);
		mostrar(senal, !si);
		mostrar(uno('[data-reenviar-principal]'), si);
	}

	/** Los dos botones de reenvío van a la vez: solo se ve uno. */
	function frenarReenvio(frenado: boolean, conEspera: boolean): void {
		for (const boton of [senal, principal]) {
			boton.disabled = frenado;
			boton.querySelector('[data-texto-boton]')?.replaceChildren((conEspera ? boton.dataset.textoOcupado : boton.dataset.texto) ?? '');
		}
	}

	/** `quitarAviso`: el de «espere» caduca con el freno; el de que el correo no salió, no. */
	function soltarDentroDe(segundos: number, quitarAviso = false): void {
		clearTimeout(temporizador);
		temporizador = setTimeout(() => {
			frenarReenvio(false, false);
			if (quitarAviso) {
				aviso('data-aviso-reenvio', null);
			}
		}, segundos * 1000);
	}

	function reiniciar(): void {
		clearTimeout(temporizador);
		equipo = {};
		sinCorreo = false;
		campo.value = '';
		pintarErrorCampo(vista!, campo.id, null);
		pedirOtro(false);
		marcarBotonOcupado(verificar, false);
		frenarReenvio(false, false);
		anuncio.replaceChildren();
		for (const marca of ['data-aviso-carga', 'data-aviso-verificar', 'data-aviso-reenvio']) {
			aviso(marca, null);
		}
		for (const selector of ['[data-enviado-a]', '[data-valido-hasta]', '[data-aviso-plazo]']) {
			linea(selector, null);
		}
		mostrar(uno('[data-aviso-enlace]'), true);
	}

	function verParte(parte: 'carga' | 'pendiente' | 'solo-cabecera' | PantallaDeVerificacion): void {
		const esPantalla = (PANTALLAS_DE_VERIFICACION as readonly string[]).includes(parte);
		mostrar(cabecera, !esPantalla);
		mostrar(carga, parte === 'carga');
		mostrar(pendiente, parte === 'pendiente');
		for (const pantalla of PANTALLAS_DE_VERIFICACION) {
			mostrar(uno(`#verificacion-${pantalla}`), pantalla === parte);
		}
	}

	function verPantalla(pantalla: PantallaDeVerificacion): void {
		clearTimeout(temporizador);
		campo.value = '';
		if (pantalla === 'completo') {
			const max = maximoDeJugadores(maximos, equipo.categoria ?? '');
			const conDatos = equipo.nombre !== undefined && max !== null;
			// Sin el nombre o sin la cifra la frase se quita entera: mejor callar que inventar.
			fraseCompleta.replaceChildren(conDatos ? rellenar(plantillaCompleta, { equipo: equipo.nombre!, max: max! }) : '');
			mostrar(fraseCompleta, conDatos);
		}
		verParte(pantalla);
		uno(`#verificacion-${pantalla}-titulo`).focus();
	}

	/** `reciente`: se acaba de verificar aquí. Si ya estaba verificada, el pago puede haber cambiado: sin etiqueta. */
	function exito(reciente: boolean, avisoCorreo = false): void {
		fraseExito.replaceChildren(equipo.nombre === undefined ? '' : rellenar(plantillaExito, { equipo: equipo.nombre }));
		mostrar(uno('[data-exito-etiqueta]'), reciente);
		mostrar(uno('[data-exito-pago]'), !avisoCorreo);
		mostrar(uno('[data-exito-sin-correo]'), avisoCorreo);
		verPantalla('exito');
	}

	function verPendiente(): void {
		verParte('pendiente');
		titulo.focus();
	}

	/** Lo que solo se sabe viniendo de S5. Sin correo enviado no se dice que lo está. */
	function pintarDatosDeS5(datos: DatosDeS5): void {
		const hora = horaEnMadrid(datos.caduca?.codigoEn);
		const plazo = fechaDelBorrado(lang, datos.caduca?.inscripcionEn);
		sinCorreo = datos.avisoCorreo;
		linea('[data-enviado-a]', datos.avisoCorreo ? textos.verif_correo_no_enviado : rellenar(textos.verif_enviado_a, { correo: datos.correo }));
		linea('[data-valido-hasta]', datos.avisoCorreo || hora === null ? null : rellenar(textos.verif_valido_hasta, { hora }));
		linea('[data-aviso-plazo]', plazo === null ? null : rellenar(textos.verif_aviso_plazo, { fecha: plazo }));
		mostrar(uno('[data-aviso-enlace]'), !datos.avisoCorreo);
	}

	async function abrir(nuevo: string | undefined, datos?: DatosDeS5): Promise<void> {
		const miTurno = ++turno;
		reiniciar();
		verParte('carga');
		if (nuevo === undefined) {
			verPantalla('enlace');
			return;
		}
		token = nuevo;
		for (const enlace of vista!.querySelectorAll('a[data-volver-formulario]')) {
			enlace.setAttribute('href', `${lang === 'es' ? '/es' : ''}/inscripcio/equip/#r=${token}`);
		}
		if (datos !== undefined) {
			equipo = datos.equipo;
			pintarDatosDeS5(datos);
		}
		const respuesta = await opciones.cliente.llamar(RUTA_ESTADO, { tokenReanudacion: token });
		if (miTurno !== turno) {
			return;
		}
		if (!respuesta.ok) {
			if (respuesta.error === 'enlace_no_valido') {
				verPantalla('enlace');
			} else if (respuesta.error === 'limite_intentos') {
				verParte('solo-cabecera');
				aviso('data-aviso-carga', textoDeError(lang, respuesta));
				titulo.focus();
			} else {
				// Servicio caído: si el enlace ya no vale, se sabrá al verificar.
				verPendiente();
			}
			return;
		}
		equipo = (respuesta.equipo as typeof equipo | undefined) ?? equipo;
		switch (respuesta.estado) {
			case 'caducado':
				verPantalla('caducada');
				return;
			case 'sustituido':
				verPantalla('enlace');
				return;
			case 'bloqueado':
				verPantalla('bloqueada');
				return;
			case 'verificado':
				exito(false);
				return;
			default:
				verPendiente();
		}
	}

	async function comprobar(): Promise<void> {
		errorDelCodigo(null);
		aviso('data-aviso-verificar', null);
		const lectura = leerCodigoEscrito(campo.value);
		if (!lectura.ok) {
			errorDelCodigo(textos.codigo_error_formato);
			return;
		}
		const miTurno = turno;
		const respuesta = await opciones.cliente.llamar(RUTA_VERIFICAR, { tokenReanudacion: token, codigo: lectura.codigo });
		if (miTurno !== turno) {
			return;
		}
		if (respuesta.ok) {
			equipo = { ...equipo, ...(respuesta.equipo as typeof equipo | undefined) };
			exito(true, respuesta.avisoCorreo === true);
			return;
		}
		const pantalla = PANTALLA_DE_ERROR[respuesta.error];
		if (pantalla !== undefined) {
			verPantalla(pantalla);
			return;
		}
		switch (respuesta.error) {
			case 'codigo_incorrecto':
				errorDelCodigo(textoDeError(lang, respuesta));
				return;
			case 'codigo_anulado':
			case 'codigo_caducado':
				pedirOtro(true);
				errorDelCodigo(
					textoDeError(lang, respuesta, { huecos: { fallos: FALLOS_DE_UN_CODIGO, minutos: MINUTOS_DE_UN_CODIGO } }),
				);
				return;
			default:
				if (respuesta.campos?.codigo !== undefined) {
					errorDelCodigo(textos.codigo_error_formato);
					return;
				}
				aviso('data-aviso-verificar', textoDeError(lang, respuesta));
		}
	}

	async function reenviar(boton: HTMLButtonElement): Promise<void> {
		frenarReenvio(true, true);
		anuncio.replaceChildren();
		aviso('data-aviso-reenvio', null);
		const miTurno = turno;
		const respuesta = await opciones.cliente.llamar(RUTA_REENVIAR, { tokenReanudacion: token, idioma: lang });
		if (miTurno !== turno) {
			return;
		}
		if (respuesta.ok) {
			soltarDentroDe(FRENO_DE_REENVIO_SEGUNDOS);
			linea('[data-valido-hasta]', null);
			if (respuesta.avisoCorreo === true) {
				// Se dice una sola vez: la línea de arriba sobra, y «Hem enviat…» hablaba de un código que ya no vale.
				linea('[data-enviado-a]', null);
				aviso('data-aviso-reenvio', textos.verif_correo_no_enviado);
			} else {
				if (sinCorreo) {
					sinCorreo = false;
					linea('[data-enviado-a]', null);
				}
				pedirOtro(false);
				errorDelCodigo(null);
				campo.value = '';
				const hora = horaEnMadrid((respuesta.caduca as { codigoEn?: string } | undefined)?.codigoEn);
				linea('[data-valido-hasta]', hora === null ? null : rellenar(textos.verif_valido_hasta, { hora }));
				mostrar(uno('[data-aviso-enlace]'), true);
				// Una sola vez: el freno no cuenta atrás. La segunda frase repite para el lector lo que dice el botón.
				const frase = vista!.ownerDocument.createElement('p');
				frase.textContent = textos.verif_reenviado;
				const espera = vista!.ownerDocument.createElement('span');
				espera.className = 'solo-lectores';
				espera.textContent = textos.verif_reenviar_espera;
				anuncio.replaceChildren(frase, espera);
			}
			// El botón pulsado queda desactivado: el foco va a donde se escribe el código.
			campo.focus();
			return;
		}
		const pantalla = PANTALLA_DE_ERROR[respuesta.error];
		if (pantalla !== undefined) {
			verPantalla(pantalla);
			return;
		}
		aviso('data-aviso-reenvio', textoDeError(lang, respuesta));
		if (respuesta.error === 'reenvio_demasiado_pronto') {
			frenarReenvio(true, false);
			soltarDentroDe(respuesta.reintentarEnSegundos ?? FRENO_DE_REENVIO_SEGUNDOS, true);
			campo.focus();
			return;
		}
		frenarReenvio(false, false);
		boton.focus();
	}

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if (!verificar.disabled) {
			// `ejecutarOcupado` libera el botón al acabar; con el código anulado tiene que seguir desactivado.
			void ejecutarOcupado(verificar, comprobar).then(() => {
				verificar.disabled = anulado;
			});
		}
	});
	for (const boton of [senal, principal]) {
		boton.addEventListener('click', () => {
			if (!boton.disabled) {
				void reenviar(boton);
			}
		});
	}

	return {
		abrir,
		/** El título de lo que se está viendo: el de la cabecera o el de la pantalla de estado. */
		enfocar(): void {
			const pantalla = PANTALLAS_DE_VERIFICACION.find((id) => !uno(`#verificacion-${id}`).hidden);
			(pantalla === undefined ? titulo : uno(`#verificacion-${pantalla}-titulo`)).focus();
		},
		ver(visible: boolean): void {
			mostrar(vista, visible);
		},
	};
}

/**
 * `/inscripcio/verificar/#v=<token>` (y recarga de S6): no sabe ni el correo ni las horas. `raiz` es
 * `[data-pagina-verificar]`.
 */
export function iniciarPaginaVerificacion(raiz: HTMLElement, opciones: OpcionesVerificacion): void {
	const verificacion = iniciarVerificacion(raiz, { ...opciones, lang: raiz.dataset.idioma === 'es' ? 'es' : 'ca' });
	if (verificacion === null) {
		return;
	}
	let abierto = leerFragmento(window.location.hash).v;
	window.addEventListener('hashchange', () => {
		// Solo otro enlace: «Salta al contingut» no vuelve a preguntar.
		const nuevo = leerFragmento(window.location.hash).v;
		if (nuevo !== undefined && nuevo !== abierto) {
			abierto = nuevo;
			void verificacion.abrir(nuevo);
		}
	});
	void verificacion.abrir(abierto);
}

// ---------------------------------------------------------------------------------------------
// Página de unirse: entrar con el enlace (T085, US5)
// ---------------------------------------------------------------------------------------------

const RUTA_ACCESO = '/api/acceso';

/**
 * Lo que se manda a `POST /api/acceso` según la dirección de la página: el token de invitación (`#t=`) o, si no,
 * el de reanudación (`#r=`, FR-104). `null` si no hay ninguno con forma de token: es un enlace roto y no hace falta
 * preguntar. El código de equipo no sale nunca de la dirección (FR-028).
 */
export function cuerpoDeAcceso(hash: string): { token: string } | { tokenReanudacion: string } | null {
	const { t: invitacion, r: reanudacion } = leerFragmento(hash);
	if (invitacion !== undefined) {
		return { token: invitacion };
	}
	return reanudacion === undefined ? null : { tokenReanudacion: reanudacion };
}

/** Qué ve la persona al abrir un enlace (diseno.md S3, «Página de unirse»). */
export type PantallaUnirse =
	| { tipo: 'formulario'; formulario: 'adulto' | 'tutor'; nombre: string; categoria: string }
	| { tipo: 'cerradas' }
	| { tipo: 'completo'; nombre: string; categoria: string }
	| { tipo: 'enlace-no-valido' }
	| { tipo: 'servicio-caido' };

/**
 * La pantalla que corresponde a la respuesta de `/api/acceso`. Una respuesta que no tiene la forma del contrato
 * (o un error que la interfaz no conoce) es «servicio caído»: nunca una pantalla a medias.
 */
export function pantallaDeAcceso(respuesta: RespuestaApi): PantallaUnirse {
	if (!respuesta.ok) {
		return respuesta.error === 'enlace_no_valido' ? { tipo: 'enlace-no-valido' } : { tipo: 'servicio-caido' };
	}
	const { equipo, formulario, admite, motivo } = respuesta;
	const nombre = typeof equipo === 'object' && equipo !== null ? (equipo as Record<string, unknown>).nombre : undefined;
	const categoria = typeof equipo === 'object' && equipo !== null ? (equipo as Record<string, unknown>).categoria : undefined;
	if (typeof nombre !== 'string' || typeof categoria !== 'string' || typeof admite !== 'boolean') {
		return { tipo: 'servicio-caido' };
	}
	if (admite) {
		return formulario === 'adulto' || formulario === 'tutor'
			? { tipo: 'formulario', formulario, nombre, categoria }
			: { tipo: 'servicio-caido' };
	}
	if (motivo === 'inscripciones_cerradas') {
		return { tipo: 'cerradas' };
	}
	return motivo === 'equipo_completo' ? { tipo: 'completo', nombre, categoria } : { tipo: 'servicio-caido' };
}

/** El máximo de jugadores de una categoría, de los datos del evento; `null` si no está (no se inventa una cifra). */
export function maximoDeJugadores(categorias: ReadonlyArray<{ id: string; maxJugadores: number }>, id: string): number | null {
	return categorias.find((categoria) => categoria.id === id)?.maxJugadores ?? null;
}

export interface OpcionesUnirse {
	cliente: ClienteApi;
	/** Paso de S5 a S6. Por defecto, S6 en la misma página; si la página no la lleva, navega. */
	pasarAVerificacion?: (paso: PasoAVerificacion) => void;
	/** Solo para las pruebas. */
	ahora?: () => Date;
}

const PANTALLAS_DE_UNIRSE = ['unirse-enlace-no-valido', 'unirse-cerradas', 'unirse-completo', 'unirse-servicio-caido'] as const;

/**
 * Página `/inscripcio/equip/`: lee el token del fragmento, pregunta a `/api/acceso` y enseña el formulario de la
 * categoría (con el nombre del equipo) o la pantalla de estado que toque. `raiz` es `[data-pagina-unirse-equipo]`.
 *
 * El nombre del equipo se escribe como texto con la respuesta de la API: no está nunca en el HTML publicado
 * (FR-088). El hueco del formulario lleva `data-formulario="adulto|tutor"`: con `adulto` se enseña S4
 * (`iniciarFormularioAdulto`) y con `tutor`, S5 (`iniciarFormularioTutor`).
 * Si la dirección cambia de fragmento (el código canjeado desde esta misma página), se vuelve a resolver.
 */
export function iniciarUnirse(raiz: HTMLElement, opciones: OpcionesUnirse): void {
	const marco = raiz.querySelector<HTMLElement>('[data-pagina-unirse]');
	if (marco === null) {
		return;
	}
	const maximos = JSON.parse(raiz.dataset.maximos ?? '[]') as Array<{ id: string; maxJugadores: number }>;
	const cabecera = marco.querySelector<HTMLElement>('[data-cabecera-equipo]');
	const nombreEquipo = marco.querySelector<HTMLElement>('[data-equipo-nombre]');
	const carga = marco.querySelector<HTMLElement>('[data-estado-carga]');
	const hueco = marco.querySelector<HTMLElement>('[data-hueco-formulario]');
	const pantallas = PANTALLAS_DE_UNIRSE.map((id) => marco.querySelector<HTMLElement>(`#${id}`));
	const tituloCompleto = marco.querySelector<HTMLElement>('#unirse-completo-titulo');
	const fraseCompleto = marco.querySelector<HTMLElement>('[data-frase-completo]');
	// Las plantillas con sus huecos se guardan antes de rellenarlas: un segundo equipo no hereda el nombre del primero.
	const plantillaTitulo = tituloCompleto?.textContent ?? '';
	const plantillaFrase = fraseCompleto?.textContent ?? '';
	// El interior del `h1` tal como llega (barra y texto de carga, con sus estilos): se restaura al volver a cargar.
	const interiorDeCarga = Array.from(nombreEquipo?.childNodes ?? []).map((nodo) => nodo.cloneNode(true));
	let peticionEnCurso = 0;
	/** Lo que se preguntó para el equipo que se está viendo; `null` si no hay ninguno cargado. */
	let cargado: string | null = null;
	const adulto = iniciarFormularioAdulto(marco, {
		...opciones,
		lang: raiz.dataset.idioma === 'es' ? 'es' : 'ca',
		bloquear: (id) => verPantalla(id),
	});
	/** El equipo que se está viendo, para la pantalla de equipo lleno si pasa al enviar S5. */
	let equipoVisto = { nombre: '', categoria: '' };
	const verificacion = iniciarVerificacion(raiz, { ...opciones, lang: raiz.dataset.idioma === 'es' ? 'es' : 'ca' });
	/** Con S5 enviado, la página tiene dos caras: S6 y, al volver atrás, el formulario ya vacío. */
	let hayVerificacion = false;
	function verVerificacion(visible: boolean): void {
		verificacion?.ver(visible);
		mostrar(marco, !visible);
	}
	/** S6 sin recargar (diseno.md S6). La dirección pasa a la de su página, sin nada en el estado del historial. */
	function pasarEnLaPagina(paso: PasoAVerificacion): void {
		hayVerificacion = true;
		window.history.pushState(null, '', paso.url);
		verVerificacion(true);
		void verificacion?.abrir(paso.tokenReanudacion, { ...paso, equipo: equipoVisto });
	}
	if (verificacion !== null) {
		window.addEventListener('popstate', () => {
			if (!hayVerificacion) {
				return;
			}
			const enVerificacion = window.location.pathname.endsWith('/inscripcio/verificar/');
			// Solo si cambia de cara: «Salta al contingut» también dispara `popstate`.
			const cambia = marco.hidden !== enVerificacion;
			verVerificacion(enVerificacion);
			if (cambia && enVerificacion) {
				verificacion.enfocar();
			} else if (cambia) {
				nombreEquipo?.focus();
			}
		});
	}
	const tutor = iniciarFormularioTutor(marco, {
		...opciones,
		pasarAVerificacion: opciones.pasarAVerificacion ?? (verificacion === null ? undefined : pasarEnLaPagina),
		lang: raiz.dataset.idioma === 'es' ? 'es' : 'ca',
		bloquear: (id) => verPantalla(id),
		completo: () => pintar({ tipo: 'completo', ...equipoVisto }),
	});

	function verSoloCarga(): void {
		mostrar(cabecera, true);
		mostrar(carga, true);
		mostrar(hueco, false);
		adulto?.ocultar();
		tutor?.ocultar();
		for (const pantalla of pantallas) {
			mostrar(pantalla, false);
		}
		nombreEquipo?.replaceChildren(...interiorDeCarga.map((nodo) => nodo.cloneNode(true)));
	}

	function verPantalla(id: (typeof PANTALLAS_DE_UNIRSE)[number]): void {
		mostrar(cabecera, false);
		mostrar(carga, false);
		mostrar(hueco, false);
		for (const pantalla of pantallas) {
			mostrar(pantalla, pantalla?.id === id);
		}
		marco!.querySelector<HTMLElement>(`#${id}-titulo`)?.focus();
	}

	function pintar(pantalla: PantallaUnirse): void {
		switch (pantalla.tipo) {
			case 'formulario':
				nombreEquipo?.replaceChildren(pantalla.nombre);
				mostrar(carga, false);
				for (const otra of pantallas) {
					mostrar(otra, false);
				}
				if (hueco !== null) {
					hueco.dataset.formulario = pantalla.formulario;
					hueco.dataset.categoria = pantalla.categoria;
					mostrar(hueco, true);
				}
				equipoVisto = { nombre: pantalla.nombre, categoria: pantalla.categoria };
				if (pantalla.formulario === 'adulto') {
					const { t: token } = leerFragmento(window.location.hash);
					if (token !== undefined) {
						adulto?.preparar({ token, nombre: pantalla.nombre, max: maximoDeJugadores(maximos, pantalla.categoria) });
					}
				} else {
					const acceso = cuerpoDeAcceso(window.location.hash);
					if (acceso !== null) {
						tutor?.preparar({ acceso });
					}
				}
				nombreEquipo?.focus();
				return;
			case 'cerradas':
				verPantalla('unirse-cerradas');
				return;
			case 'completo': {
				const maximo = maximoDeJugadores(maximos, pantalla.categoria);
				tituloCompleto?.replaceChildren(rellenar(plantillaTitulo, { equipo: pantalla.nombre }));
				// Sin cifra conocida la frase se quita entera: mejor callar que decir un máximo inventado.
				fraseCompleto?.replaceChildren(maximo === null ? '' : rellenar(plantillaFrase, { max: maximo }));
				mostrar(fraseCompleto, maximo !== null);
				verPantalla('unirse-completo');
				return;
			}
			case 'enlace-no-valido':
				verPantalla('unirse-enlace-no-valido');
				return;
			case 'servicio-caido':
				verPantalla('unirse-servicio-caido');
		}
	}

	async function resolver(): Promise<void> {
		const numero = ++peticionEnCurso;
		cargado = null;
		verSoloCarga();
		const cuerpo = cuerpoDeAcceso(window.location.hash);
		const pantalla: PantallaUnirse =
			cuerpo === null ? { tipo: 'enlace-no-valido' } : pantallaDeAcceso(await opciones.cliente.llamar(RUTA_ACCESO, cuerpo));
		// Una respuesta vieja no pisa a una más nueva (el fragmento cambió mientras se esperaba).
		if (numero === peticionEnCurso) {
			pintar(pantalla);
			cargado = 'nombre' in pantalla ? JSON.stringify(cuerpo) : null;
		}
	}

	marco.querySelector('[data-reintentar]')?.addEventListener('click', () => {
		void resolver();
	});
	window.addEventListener('hashchange', () => {
		// Con un equipo a la vista, un fragmento sin enlace («Salta al contingut») o el mismo enlace al volver atrás no
		// lo descargan: se perdería lo escrito.
		const traeEnlace = /[#&][tr]=/.test(window.location.hash);
		if (cargado !== null && (!traeEnlace || JSON.stringify(cuerpoDeAcceso(window.location.hash)) === cargado)) {
			return;
		}
		void resolver();
	});
	void resolver();
}

// ---------------------------------------------------------------------------------------------
// Entrar con el código de equipo (T092, US6)
// ---------------------------------------------------------------------------------------------

const ESPACIOS_DEL_CODIGO = /\s/g;
const FORMATO_CODIGO = /^[0-9]{6}$/;

/**
 * El código que escribe la persona, sin espacios («123 456» vale) y siempre como texto: «004217» conserva sus
 * ceros. Las cifras son las ASCII: no se aceptan otras. Si no son exactamente 6, no se pregunta al servidor.
 */
export function leerCodigoEscrito(escrito: string): { ok: true; codigo: string } | { ok: false } {
	const codigo = escrito.replace(ESPACIOS_DEL_CODIGO, '');
	return FORMATO_CODIGO.test(codigo) ? { ok: true, codigo } : { ok: false };
}

/**
 * La dirección de la página de unirse con el token canjeado (`/inscripcio/equip/#t=<token>`, con `/es/` en
 * castellano). El código nunca va en la dirección (FR-028): solo el token, y solo si tiene forma de token.
 */
export function urlDeUnirse(lang: Idioma, token: string): string | null {
	if (!TOKEN.test(token)) {
		return null;
	}
	return `${lang === 'es' ? '/es' : ''}/inscripcio/equip/#t=${token}`;
}

/** Qué hace la pantalla del código con la respuesta de `/api/acceso` (diseno.md S3, tabla de estados). */
export type ResultadoEntrarConCodigo =
	| { tipo: 'navegar'; url: string }
	| { tipo: 'campo'; texto: string }
	| { tipo: 'limite'; texto: string; segundos: number }
	| { tipo: 'aviso'; texto: string };

export function resultadoDeEntrarConCodigo(lang: Idioma, respuesta: RespuestaApi): ResultadoEntrarConCodigo {
	if (respuesta.ok) {
		// Con el equipo completo o cerrado también se navega: la página de unirse enseña el motivo (FR-027).
		const url = typeof respuesta.token === 'string' ? urlDeUnirse(lang, respuesta.token) : null;
		return url === null ? { tipo: 'aviso', texto: textoDeError(lang, { ok: false, error: 'no_disponible' }) } : { tipo: 'navegar', url };
	}
	if (respuesta.error === 'codigo_no_valido') {
		return { tipo: 'campo', texto: textoDeError(lang, respuesta) };
	}
	if (respuesta.error === 'limite_intentos') {
		const segundos = Number.isFinite(respuesta.reintentarEnSegundos) && (respuesta.reintentarEnSegundos ?? 0) > 0 ? Math.ceil(respuesta.reintentarEnSegundos as number) : ESPERA_POR_DEFECTO_SEGUNDOS;
		return { tipo: 'limite', texto: textoDeError(lang, respuesta), segundos };
	}
	return { tipo: 'aviso', texto: textoDeError(lang, respuesta) };
}

/**
 * Deja el formulario del código como recién cargado: sin aviso de límite, con «Entrar» activo, sin error en el
 * campo y sin el código de antes. Solo toca lo que ya existe y no usa `HTMLElement`, para probarla sin DOM.
 */
export function limpiarEntradaConCodigo(formulario: ParentNode): void {
	const campo = formulario.querySelector<HTMLInputElement>('input[name="codigo"]');
	const boton = formulario.querySelector<HTMLButtonElement>('[data-boton-enviar]');
	const aviso = formulario.querySelector<HTMLElement>('[data-aviso-limite]');
	if (campo !== null) {
		campo.value = '';
		pintarErrorCampo(formulario, campo.id, null, `${campo.id}-error`);
	}
	if (boton !== null) {
		boton.disabled = false;
		boton.removeAttribute('aria-busy');
	}
	if (aviso !== null) {
		aviso.querySelector('[data-texto-aviso]')?.replaceChildren('');
		aviso.hidden = true;
	}
}

export interface OpcionesEntrarConCodigo {
	cliente: ClienteApi;
	lang: Idioma;
	/** Solo para las pruebas: por defecto, `window.location.assign`. */
	navegar?: (url: string) => void;
}

/**
 * `EntrarConCodigo` (`form[data-entrar-con-codigo]`, S3): valida las 6 cifras, llama a `/api/acceso`, y con el
 * token que devuelve navega a `/inscripcio/equip/#t=<token>`. Tras un freno por límite de intentos, el aviso
 * dice cuánto esperar y «Entrar» queda desactivado hasta entonces (sin decir si algún código existe).
 * Devuelve `reiniciar`: la página lo llama al cambiar el `#t=` sin recargar, para no arrastrar el aviso, el
 * botón desactivado ni el error de la entrada anterior.
 */
export function iniciarEntrarConCodigo(formulario: HTMLFormElement, opciones: OpcionesEntrarConCodigo): { reiniciar: () => void } {
	const { lang } = opciones;
	const navegar = opciones.navegar ?? ((url: string) => window.location.assign(url));
	const campo = formulario.querySelector<HTMLInputElement>('input[name="codigo"]');
	const boton = formulario.querySelector<HTMLElement>('[data-boton-enviar]');
	const aviso = formulario.querySelector<HTMLElement>('[data-aviso-limite]');
	if (campo === null || boton === null) {
		return { reiniciar: () => undefined };
	}
	const idError = `${campo.id}-error`;
	let temporizador: ReturnType<typeof setTimeout> | undefined;

	function mostrarAviso(texto: string | null): void {
		aviso?.querySelector('[data-texto-aviso]')?.replaceChildren(texto ?? '');
		mostrar(aviso, texto !== null);
	}

	function frenar(segundos: number): void {
		desactivarPorFreno(boton!, campo!);
		clearTimeout(temporizador);
		temporizador = setTimeout(() => {
			(boton as HTMLButtonElement).disabled = false;
			mostrarAviso(null);
		}, segundos * 1000);
	}

	/** Devuelve los segundos de freno si el servidor frenó este intento. */
	async function entrar(): Promise<number | undefined> {
		pintarErrorCampo(formulario, campo!.id, null, idError);
		mostrarAviso(null);
		const lectura = leerCodigoEscrito(campo!.value);
		if (!lectura.ok) {
			pintarErrorCampo(formulario, campo!.id, diccionario(lang).codigo_error_formato, idError);
			campo!.focus();
			return undefined;
		}
		const resultado = resultadoDeEntrarConCodigo(lang, await opciones.cliente.llamar(RUTA_ACCESO, { codigo: lectura.codigo }));
		switch (resultado.tipo) {
			case 'navegar':
				// El código se queda en el campo solo hasta que cambia la página: no se guarda en ningún sitio.
				navegar(resultado.url);
				return undefined;
			case 'campo':
				pintarErrorCampo(formulario, campo!.id, resultado.texto, idError);
				campo!.focus();
				return undefined;
			case 'limite':
				mostrarAviso(resultado.texto);
				return resultado.segundos;
			case 'aviso':
				mostrarAviso(resultado.texto);
				return undefined;
		}
	}

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if ((boton as HTMLButtonElement).disabled) {
			return;
		}
		void ejecutarOcupado(boton, entrar).then((freno) => {
			// `ejecutarOcupado` libera el botón al acabar; si hubo freno, vuelve a quedar desactivado.
			if (freno !== undefined) {
				frenar(freno);
			}
		});
	});

	return {
		reiniciar() {
			clearTimeout(temporizador);
			limpiarEntradaConCodigo(formulario);
		},
	};
}

// ---------------------------------------------------------------------------------------------
// Panel del capitán y recuperar su enlace (T192, US20)
// ---------------------------------------------------------------------------------------------

const RUTA_PANEL = '/api/gestion/panel';
const RUTA_RECUPERAR = '/api/gestion/recuperar';

type EstadoDeJugador = 'pagado' | 'inscrito_pendiente_pago' | 'pendiente_verificacion';
/** El orden del resumen (diseno.md S7) y la clave de cada recuento. */
const RESUMEN_DEL_PANEL: ReadonlyArray<[EstadoDeJugador, string]> = [
	['pagado', 'gestion_resumen_pagados'],
	['inscrito_pendiente_pago', 'gestion_resumen_pendientes_pago'],
	['pendiente_verificacion', 'gestion_resumen_pendientes_verificacion'],
];

/** La respuesta de `/api/gestion/panel` (contracts/api-publica.md). */
interface DatosDelPanel {
	equipo: { nombre: string; categoria: string; estado: string; codigo: string; enlaceInvitacion: string };
	cierreEfectivo: string;
	inscripcionesAbiertas: boolean;
	jugadores: Array<{ nombre: string; estado: EstadoDeJugador }>;
	minimo: number;
	maximo: number;
	faltanParaMinimo: number;
	plazasLibres: number;
}

/** `null` si la respuesta no tiene la forma del contrato: mejor «servicio caído» que un panel a medias. */
function leerPanel(respuesta: RespuestaApi): DatosDelPanel | null {
	if (!respuesta.ok) {
		return null;
	}
	const datos = respuesta as unknown as DatosDelPanel;
	const numeros = [datos.minimo, datos.maximo, datos.faltanParaMinimo, datos.plazasLibres];
	return typeof datos.equipo?.nombre === 'string' &&
		typeof datos.equipo.codigo === 'string' &&
		typeof datos.equipo.enlaceInvitacion === 'string' &&
		typeof datos.cierreEfectivo === 'string' &&
		Array.isArray(datos.jugadores) &&
		numeros.every((numero) => Number.isInteger(numero))
		? datos
		: null;
}

/** «1 pagat» o «2 pendents de pagament»: la variante `_uno` del diccionario para el singular. */
function contar(lang: Idioma, clave: string, n: number, huecos: Record<string, string | number> = {}): string {
	return rellenar(diccionario(lang)[n === 1 ? `${clave}_uno` : clave]!, { n, ...huecos });
}

export interface OpcionesPanelCapitan {
	cliente: ClienteApi;
	/** Solo para las pruebas: por defecto, `window`. */
	ventana?: { location: { hash: string; origin: string }; addEventListener(tipo: 'hashchange', funcion: () => void): void };
}

/**
 * Panel del capitán (S7): lee el token de `#g=`, pide el panel y lo pinta. `raiz` es `[data-panel-capitan]`.
 * El token solo viaja en el cuerpo de la petición: no se escribe en la página, en la consola, en el almacenamiento
 * ni en ninguna dirección. Los nombres se escriben como texto.
 */
export function iniciarPanelCapitan(raiz: HTMLElement, opciones: OpcionesPanelCapitan): void {
	const ventana = opciones.ventana ?? window;
	const lang: Idioma = raiz.dataset.idioma === 'es' ? 'es' : 'ca';
	const textos = diccionario(lang);
	const categorias = JSON.parse(raiz.dataset.categorias ?? '[]') as Array<{ id: string; nombre: string }>;
	const uno = (selector: string) => raiz.querySelector<HTMLElement>(selector);
	const nombreEquipo = uno('[data-equipo-nombre]');
	// El interior del `h1` tal como llega (barra y texto de carga): se restaura al volver a cargar.
	const interiorDeCarga = Array.from(nombreEquipo?.childNodes ?? []).map((nodo) => nodo.cloneNode(true));
	let peticionEnCurso = 0;
	/** El token del panel que se está viendo; `null` si no hay ninguno. */
	let cargado: string | null = null;

	const escribir = (selector: string, texto: string) => {
		uno(selector)?.replaceChildren(texto);
		mostrar(uno(selector), texto !== '');
	};

	function ver(parte: 'carga' | 'contenido' | 'gestion-enlace-no-valido' | 'gestion-servicio-caido'): void {
		mostrar(uno('[data-cabecera-equipo]'), parte === 'carga' || parte === 'contenido');
		mostrar(uno('[data-estado-carga]'), parte === 'carga');
		mostrar(uno('[data-panel-contenido]'), parte === 'contenido');
		mostrar(uno('#gestion-enlace-no-valido'), parte === 'gestion-enlace-no-valido');
		mostrar(uno('#gestion-servicio-caido'), parte === 'gestion-servicio-caido');
		if (parte === 'gestion-enlace-no-valido' || parte === 'gestion-servicio-caido') {
			uno(`#${parte}-titulo`)?.focus();
		}
	}

	/**
	 * Varios datos en una línea. El punto que los separa lo dibuja el CSS (Floating Dot Rule de DESIGN.md); para el
	 * lector de pantalla queda una coma oculta.
	 */
	function escribirDatos(selector: string, datos: string[]): void {
		const linea = uno(selector);
		if (linea === null) {
			return;
		}
		const nodo = (clase: string, texto: string) => {
			const hijo = linea.ownerDocument.createElement('span');
			hijo.setAttribute('class', clase);
			hijo.textContent = texto;
			return hijo;
		};
		linea.replaceChildren(
			...datos.flatMap((dato, i) => (i === 0 ? [nodo('dato', dato)] : [nodo('solo-lectores', ', '), nodo('dato', dato)])),
		);
		mostrar(linea, datos.length > 0);
	}

	function pintarInscripcion(datos: DatosDelPanel): void {
		const linea = uno('[data-estat]');
		if (linea === null) {
			return;
		}
		const estado = datos.inscripcionesAbiertas ? 'obertes' : 'tancades';
		const texto = datos.inscripcionesAbiertas
			? rellenar(linea.getAttribute('data-plantilla-obertes') ?? '', { fecha: diaMes(datos.cierreEfectivo) })
			: (linea.getAttribute('data-texto-tancades') ?? '');
		linea.setAttribute('data-estado', estado);
		linea.querySelector('[data-texto-estat]')?.replaceChildren(texto);
	}

	function pintarEquipo(datos: DatosDelPanel): void {
		const { equipo, minimo, maximo, plazasLibres, faltanParaMinimo } = datos;
		const cuentan = datos.jugadores.filter((jugador) => jugador.estado !== 'pendiente_verificacion').length;
		nombreEquipo?.replaceChildren(equipo.nombre);
		escribir('[data-equipo-categoria]', categorias.find((categoria) => categoria.id === equipo.categoria)?.nombre ?? '');
		pintarInscripcion(datos);
		if (equipo.estado === 'completo') {
			escribir('[data-estado-titulo]', textos.gestion_completo!);
			escribir('[data-estado-frase]', '');
		} else if (equipo.estado === 'inscrito') {
			escribir('[data-estado-titulo]', textos.gestion_inscrito!);
			escribir('[data-estado-frase]', contar(lang, 'gestion_quedan', plazasLibres, { max: maximo }));
		} else {
			escribir('[data-estado-titulo]', textos.conf_titulo!);
			escribir('[data-estado-frase]', contar(lang, 'gestion_faltan', faltanParaMinimo, { min: minimo }));
		}
		raiz.querySelectorAll<HTMLElement>('[data-marca]').forEach((marca, i) => {
			marca.hidden = i >= maximo;
			for (const [atributo, puesto] of [['data-ocupada', i < cuentan], ['data-minimo', i === minimo - 1]] as const) {
				if (puesto) {
					marca.setAttribute(atributo, '');
				} else {
					marca.removeAttribute(atributo);
				}
			}
		});
		escribirDatos('[data-marcador-texto]', rellenar(textos.gestion_marcador!, { n: cuentan, max: maximo, min: minimo }).split(' · '));
	}

	function pintarJugadores(datos: DatosDelPanel): void {
		const recuentos = RESUMEN_DEL_PANEL.map(([estado, clave]) => {
			const n = datos.jugadores.filter((jugador) => jugador.estado === estado).length;
			return n === 0 ? '' : contar(lang, clave, n);
		});
		escribirDatos('[data-resumen]', recuentos.filter((texto) => texto !== ''));
		const filas = datos.jugadores.flatMap((jugador) => {
			const plantilla = raiz.querySelector<HTMLTemplateElement>(`[data-plantilla-jugador="${jugador.estado}"]`);
			const fila = plantilla?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
			fila?.querySelector('[data-nombre]')?.replaceChildren(jugador.nombre);
			return fila === undefined ? [] : [fila];
		});
		uno('[data-lista-jugadores]')?.replaceChildren(...filas);
		mostrar(uno('[data-sin-jugadores]'), datos.jugadores.length === 0);
		mostrar(uno('[data-nota-pendiente]'), datos.jugadores.some((jugador) => jugador.estado === 'pendiente_verificacion'));
	}

	/** Cómo apuntarse, solo si todavía cabe alguien. El enlace de gestión no entra en este bloque (D3). */
	function pintarCompartir(datos: DatosDelPanel): void {
		const { equipo, inscripcionesAbiertas } = datos;
		const admite = inscripcionesAbiertas && equipo.estado !== 'completo';
		mostrar(uno('[data-seccion-compartir]'), admite);
		mostrar(uno('[data-sin-plazas]'), !inscripcionesAbiertas);
		const enlace = admite ? new URL(equipo.enlaceInvitacion, ventana.location.origin).href : '';
		uno('[data-enlace-invitacion]')?.replaceChildren(enlace);
		uno('[data-codigo-grupo="1"]')?.replaceChildren(admite ? equipo.codigo.slice(0, CIFRAS_POR_GRUPO_DEL_CODIGO) : '');
		uno('[data-codigo-grupo="2"]')?.replaceChildren(admite ? equipo.codigo.slice(CIFRAS_POR_GRUPO_DEL_CODIGO) : '');
		uno('[data-bloque-compartir]')?.setAttribute(
			'data-mensaje-compartir',
			admite ? mensajeCompartir(lang, { equipo: equipo.nombre, torneo: raiz.dataset.torneo ?? '', enlace, codigo: equipo.codigo }) : '',
		);
	}

	async function resolver(): Promise<void> {
		const numero = ++peticionEnCurso;
		const token = leerFragmento(ventana.location.hash).g ?? null;
		cargado = null;
		nombreEquipo?.replaceChildren(...interiorDeCarga.map((nodo) => nodo.cloneNode(true)));
		ver('carga');
		if (token === null) {
			ver('gestion-enlace-no-valido');
			return;
		}
		const respuesta = await opciones.cliente.llamar(RUTA_PANEL, { token, idioma: lang });
		// Una respuesta vieja no pisa a una más nueva (el fragmento cambió mientras se esperaba).
		if (numero !== peticionEnCurso) {
			return;
		}
		const datos = leerPanel(respuesta);
		if (datos === null) {
			ver(!respuesta.ok && respuesta.error === 'enlace_no_valido' ? 'gestion-enlace-no-valido' : 'gestion-servicio-caido');
			return;
		}
		cargado = token;
		pintarEquipo(datos);
		pintarJugadores(datos);
		pintarCompartir(datos);
		ver('contenido');
	}

	uno('[data-reintentar]')?.addEventListener('click', () => void resolver());
	ventana.addEventListener('hashchange', () => {
		// Con un panel a la vista, un ancla («Salta al contingut») o el mismo enlace no lo vuelven a cargar.
		const token = leerFragmento(ventana.location.hash).g;
		if (cargado !== null && (token === undefined || token === cargado)) {
			return;
		}
		void resolver();
	});
	void resolver();
}

/**
 * «He perdut l'enllaç del panell» (`form[data-recuperar-enlace]`, diseno.md P): valida el código y el correo y los
 * envía. La respuesta es siempre la misma, coincidan o no (FR-075).
 */
export function iniciarRecuperarEnlace(formulario: HTMLFormElement, opciones: { cliente: ClienteApi; lang: Idioma }): void {
	const { lang } = opciones;
	const textos = diccionario(lang);
	const codigo = formulario.querySelector<HTMLInputElement>('input[name="codigo"]');
	const correo = formulario.querySelector<HTMLInputElement>('input[name="correo"]');
	const boton = formulario.querySelector<HTMLElement>('[data-boton-enviar]');
	const respuesta = formulario.querySelector<HTMLElement>('[data-respuesta]');
	const aviso = formulario.querySelector<HTMLElement>('[data-aviso-envio]');
	if (codigo === null || correo === null || boton === null) {
		return;
	}

	function verAviso(texto: string | null): void {
		aviso?.querySelector('[data-texto-aviso]')?.replaceChildren(texto ?? '');
		mostrar(aviso, texto !== null);
	}

	/** Devuelve los segundos de freno si el servidor frenó este intento. */
	async function enviar(): Promise<number | undefined> {
		verAviso(null);
		mostrar(respuesta, false);
		const lectura = leerCodigoEscrito(codigo!.value);
		const escrito = correo!.value.trim();
		const errorCodigo = lectura.ok ? null : textos.codigo_error_formato!;
		const errorCorreo = esCorreoValido(escrito) ? null : textos.campo_correo!;
		pintarErrorCampo(formulario, codigo!.id, errorCodigo);
		pintarErrorCampo(formulario, correo!.id, errorCorreo);
		if (!lectura.ok || errorCorreo !== null) {
			(lectura.ok ? correo! : codigo!).focus();
			return undefined;
		}
		const resultado = await opciones.cliente.llamar(RUTA_RECUPERAR, { codigo: lectura.codigo, correo: escrito, idioma: lang });
		if (resultado.ok) {
			mostrar(respuesta, true);
			return undefined;
		}
		verAviso(textoDeError(lang, resultado));
		if (resultado.error !== 'limite_intentos') {
			return undefined;
		}
		return Math.max(1, Math.ceil(resultado.reintentarEnSegundos ?? ESPERA_POR_DEFECTO_SEGUNDOS));
	}

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if ((boton as HTMLButtonElement).disabled) {
			return;
		}
		void ejecutarOcupado(boton, enviar).then((freno) => {
			if (freno !== undefined) {
				desactivarPorFreno(boton, codigo);
				setTimeout(() => {
					(boton as HTMLButtonElement).disabled = false;
					verAviso(null);
				}, freno * 1000);
			}
		});
	});
}
