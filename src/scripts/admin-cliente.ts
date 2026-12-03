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
import { normalizarNombre } from '../lib/inscripciones/normalizar.ts';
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

// Las formas del listado (contracts/api-admin.md, «Lectura»). Sin DNI ni salud: eso solo sale por el detalle.
interface Jugador {
	id: string;
	nombre: string;
	estado: 'pagado' | 'inscrito_pendiente_pago' | 'pendiente_verificacion';
	pagado: boolean;
	esCapitan: boolean;
	confirmacionEnviada: boolean;
	contacto?: { correo: string; telefono: string; tutor: boolean };
}
interface Equipo {
	id: string;
	nombre: string;
	estado: 'creado' | 'inscrito' | 'completo';
	minimo: number;
	maximo: number;
	inscritos: number;
	pagados: number;
	destacado: boolean;
	jugadores: Jugador[];
}
interface Categoria {
	id: string;
	equipos: number;
	maxEquipos: number;
	equiposList: Equipo[];
}

const ESPERA_BUSQUEDA_MS = 300;

export interface OpcionesPanel {
	cliente: ClienteAdmin;
	/** Lo que se espera desde la última pulsación antes de buscar (para las pruebas). */
	esperaBusquedaMs?: number;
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
	const carga = uno('[data-carga-panel]');
	const pantallaError = uno('#panel-error-carga');
	const buscador = uno<HTMLInputElement>('#panel-buscar');
	const formularioFiltro = uno<HTMLFormElement>('[data-filtro-panel]');
	const listaCategorias = uno('[data-categorias]');
	const vacio = uno('[data-vacio]');
	const borrarBusqueda = uno<HTMLButtonElement>('[data-borrar-busqueda]');
	const sinImagenVer = uno<HTMLButtonElement>('[data-sin-imagen-ver]');
	const sinImagenLista = uno('[data-sin-imagen-lista]');
	const nombresCategorias = JSON.parse(raiz.dataset.nombresCategorias ?? '{}') as Record<string, string>;

	/** Lo que se ha elegido en el panel. Solo vive en memoria. */
	let filtro = 'todos';
	let busqueda = '';
	/** Equipos que la persona ha desplegado: se conservan al repintar. */
	const abiertos = new Set<string>();
	/** Cada consulta del listado lleva un número: la respuesta de una anterior se ignora. */
	let consulta = 0;
	let temporizador: ReturnType<typeof setTimeout> | undefined;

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
		vaciarPanel();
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
		vaciarPanel();
		limpiarAvisos();
		contenido.hidden = true;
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
		salirBoton.hidden = false;
		uno('[data-titulo-panel]').focus();
		void cargar();
	}

	/** Quita del DOM todo lo que trae nombres o contactos y olvida filtro y búsqueda. */
	function vaciarPanel(): void {
		consulta += 1;
		clearTimeout(temporizador);
		filtro = 'todos';
		busqueda = '';
		abiertos.clear();
		buscador.value = '';
		for (const radio of formularioFiltro.querySelectorAll<HTMLInputElement>('input[name="filtro"]')) {
			radio.checked = radio.value === 'todos';
		}
		listaCategorias.replaceChildren();
		vacio.hidden = true;
		uno('[data-texto-vacio]').textContent = '';
		uno('[data-sin-imagen-filas]').replaceChildren();
		uno('[data-sin-imagen-recuento]').textContent = '';
		desplegarSinImagen(false);
		carga.hidden = true;
		pantallaError.hidden = true;
	}

	/**
	 * Pide el listado con el filtro y la búsqueda y lo pinta. `inicial` es la consulta con la que, al abrir la
	 * página, se mira si ya hay sesión.
	 */
	async function cargar({ inicial = false } = {}): Promise<void> {
		consulta += 1;
		const numero = consulta;
		const pedido = { filtro, busqueda: busqueda.trim() };
		pantallaError.hidden = true;
		const primera = contenido.hidden;
		carga.hidden = !primera;
		const respuesta = await cliente.llamar('panel', pedido.busqueda === '' ? { filtro: pedido.filtro } : pedido);
		if (numero !== consulta) {
			return;
		}
		carga.hidden = true;
		if (respuesta.ok) {
			pintar(respuesta.categorias as Categoria[], pedido);
			if (primera) {
				acceso.hidden = true;
				contenido.hidden = false;
				salirBoton.hidden = false;
				await cargarSinImagen();
			}
		} else if (respuesta.error === 'sin_sesion') {
			pedirContrasena(inicial ? undefined : 'panel_error_sin_sesion');
		} else if (respuesta.error === 'mfa_requerida') {
			// Si ya tiene factor, el alta responde `mfa_ya_activa` y solo se pide el código.
			await darDeAlta();
		} else if (respuesta.error === 'no_autorizado') {
			pedirContrasena('panel_error_no_autorizado');
		} else {
			contenido.hidden = true;
			pantallaError.hidden = false;
			uno('h1', pantallaError).focus();
		}
	}

	// --- El listado --------------------------------------------------------------------------------

	const clonar = (nombre: string) => uno<HTMLTemplateElement>(`template[data-plantilla-${nombre}]`).content.firstElementChild!.cloneNode(true) as HTMLElement;

	/** Escribe `partes` separadas por el punto dibujado (Floating Dot Rule de DESIGN.md). */
	function conPuntos(nodo: HTMLElement, partes: string[]): void {
		nodo.replaceChildren(
			...partes.flatMap((parte, indice) => {
				const span = raiz.ownerDocument.createElement('span');
				span.textContent = parte;
				if (indice === 0) {
					return [span];
				}
				const punto = raiz.ownerDocument.createElement('span');
				punto.setAttribute('class', 'punto-dato');
				punto.setAttribute('aria-hidden', 'true');
				return [punto, span];
			}),
		);
	}

	/** De las etiquetas que trae la plantilla (una por estado), deja la del estado. */
	function soloEstado(hueco: HTMLElement, estado: string): void {
		for (const etiqueta of hueco.querySelectorAll<HTMLElement>('.etiqueta')) {
			if (etiqueta.getAttribute('data-estado') !== estado) {
				etiqueta.remove();
			}
		}
	}

	function pintar(categorias: Categoria[], pedido: { filtro: string; busqueda: string }): void {
		const acotado = pedido.filtro !== 'todos' || pedido.busqueda !== '';
		const visibles = acotado ? categorias.filter((categoria) => categoria.equiposList.length > 0) : categorias;
		listaCategorias.replaceChildren(...visibles.map((categoria) => seccionDe(categoria, pedido)));
		const nada = acotado && visibles.length === 0;
		vacio.hidden = !nada;
		borrarBusqueda.hidden = pedido.busqueda === '';
		uno('[data-texto-vacio]').textContent = !nada
			? ''
			: pedido.busqueda === ''
				? texto('panel_filtro_vacio')
				: texto('panel_busqueda_vacia', { busqueda: pedido.busqueda });
	}

	function seccionDe(categoria: Categoria, pedido: { filtro: string; busqueda: string }): HTMLElement {
		const seccion = clonar('categoria');
		const nombre = nombresCategorias[categoria.id] ?? categoria.id;
		conPuntos(
			uno('[data-titulo-categoria]', seccion),
			texto('panel_categoria_equipos', { categoria: nombre, n: categoria.equipos, max: categoria.maxEquipos }).split(' · '),
		);
		uno('[data-categoria-vacia]', seccion).hidden = categoria.equiposList.length > 0;
		uno('[data-lista-equipos]', seccion).append(...categoria.equiposList.map((equipo) => filaDeEquipo(equipo, pedido)));
		return seccion;
	}

	function filaDeEquipo(equipo: Equipo, pedido: { filtro: string; busqueda: string }): HTMLElement {
		const fila = clonar('equipo');
		fila.dataset.equipo = equipo.id;
		uno('[data-nombre-equipo]', fila).textContent = equipo.nombre;
		soloEstado(uno('[data-etiquetas-equipo]', fila), `equipo_${equipo.estado}`);
		uno('[data-n-jugadores]', fila).textContent = texto(equipo.inscritos === 1 ? 'panel_equipo_jugadores_uno' : 'panel_equipo_jugadores', {
			n: equipo.inscritos,
			minimo: equipo.minimo,
			maximo: equipo.maximo,
		});
		uno('[data-n-pagados]', fila).textContent = texto(equipo.pagados === 1 ? 'panel_equipo_pagados_uno' : 'panel_equipo_pagados', { n: equipo.pagados });
		uno('[data-destacado]', fila).hidden = !equipo.destacado;
		fila.classList.toggle('destacado', equipo.destacado);

		const boton = uno<HTMLButtonElement>('[data-desplegar]', fila);
		const cuerpo = uno('[data-cuerpo-equipo]', fila);
		cuerpo.id = `panel-equipo-${equipo.id}`;
		boton.setAttribute('aria-controls', cuerpo.id);
		const desplegar = (abierto: boolean) => {
			cuerpo.hidden = !abierto;
			boton.setAttribute('aria-expanded', String(abierto));
		};
		// Al buscar, los equipos que devuelve la API son los que coinciden: salen desplegados.
		desplegar(pedido.busqueda !== '' || abiertos.has(equipo.id));
		boton.addEventListener('click', () => {
			const abrir = cuerpo.hidden;
			desplegar(abrir);
			if (abrir) {
				abiertos.add(equipo.id);
			} else {
				abiertos.delete(equipo.id);
			}
		});

		uno('[data-lista-jugadores]', fila).append(...equipo.jugadores.map((jugador) => filaDeJugador(jugador, equipo, pedido)));
		return fila;
	}

	/** Si lo buscado señala a esta persona: su nombre o el concepto «equipo - nombre», no solo el equipo. */
	function coincide(jugador: Jugador, equipo: Equipo, buscado: string): boolean {
		const aguja = normalizarNombre(buscado);
		const nombreEquipo = normalizarNombre(equipo.nombre);
		return aguja !== '' && !nombreEquipo.includes(aguja) && `${nombreEquipo} - ${normalizarNombre(jugador.nombre)}`.includes(aguja);
	}

	function filaDeJugador(jugador: Jugador, equipo: Equipo, pedido: { filtro: string; busqueda: string }): HTMLElement {
		const fila = clonar('jugador');
		fila.dataset.jugador = jugador.id;
		fila.classList.toggle('resaltado', coincide(jugador, equipo, pedido.busqueda));
		uno('[data-nombre-jugador]', fila).textContent = jugador.nombre;
		uno('[data-capitan]', fila).hidden = !jugador.esCapitan;
		soloEstado(uno('[data-etiquetas-jugador]', fila), jugador.estado);

		const pago = uno('[data-pago]', fila);
		if (jugador.estado === 'pendiente_verificacion') {
			pago.remove();
		} else {
			const casilla = uno<HTMLInputElement>('[data-casilla-pago]', pago);
			casilla.id = `panel-pago-${jugador.id}`;
			casilla.checked = jugador.pagado;
			uno('[data-etiqueta-pago]', pago).setAttribute('for', casilla.id);
			uno('[data-pago-de]', pago).textContent = jugador.nombre;
		}
		uno('[data-no-verificado]', fila).hidden = jugador.estado !== 'pendiente_verificacion';

		// El contacto solo se enseña con el filtro de pago pendiente (FR-065), venga lo que venga.
		if (pedido.filtro === 'pendiente_pago' && jugador.contacto !== undefined) {
			pintarContacto(uno('[data-contacto]', fila), jugador.contacto);
		}
		return fila;
	}

	function pintarContacto(linea: HTMLElement, contacto: NonNullable<Jugador['contacto']>): void {
		const enlaces: Record<string, [string, string]> = {
			'{telefono}': [`tel:${contacto.telefono.replace(/\s/g, '')}`, contacto.telefono],
			// Codificado para que nada del correo pueda añadir asunto ni cuerpo al enlace.
			'{correo}': [`mailto:${encodeURIComponent(contacto.correo).replace(/%40/g, '@')}`, contacto.correo],
		};
		const plantilla = t(lang, contacto.tutor ? 'panel_contacto_tutor' : 'panel_contacto');
		linea.replaceChildren(
			...plantilla
				.split(/(\{telefono\}|\{correo\}| · )/)
				.filter((trozo) => trozo !== '')
				.map((trozo) => {
					const enlace = enlaces[trozo];
					const nodo = raiz.ownerDocument.createElement(enlace === undefined ? 'span' : 'a');
					if (enlace !== undefined) {
						nodo.setAttribute('href', enlace[0]);
						nodo.textContent = enlace[1];
					} else if (trozo === ' · ') {
						nodo.setAttribute('class', 'punto-dato');
						nodo.setAttribute('aria-hidden', 'true');
					} else {
						nodo.textContent = trozo.trim();
					}
					return nodo;
				}),
		);
		linea.hidden = false;
	}

	// --- «Sense permís d'imatge» (FR-108) ------------------------------------------------------------

	function desplegarSinImagen(abierta: boolean): void {
		sinImagenLista.hidden = !abierta;
		sinImagenVer.setAttribute('aria-expanded', String(abierta));
	}

	async function cargarSinImagen(): Promise<void> {
		const numero = consulta;
		const respuesta = await cliente.llamar('sin-imagen', {});
		// Si mientras tanto se ha salido o se ha pedido otra cosa, no se pintan nombres.
		if (numero !== consulta) {
			return;
		}
		const jugadores = respuesta.ok ? (respuesta.jugadores as Array<{ nombre: string; equipo: string }>) : [];
		uno('[data-sin-imagen-recuento]').textContent = !respuesta.ok
			? texto('panel_error_cargar')
			: jugadores.length === 0
				? texto('panel_sin_imagen_vacia')
				: texto(jugadores.length === 1 ? 'panel_sin_imagen_recuento_uno' : 'panel_sin_imagen_recuento', { n: jugadores.length });
		sinImagenVer.hidden = jugadores.length === 0;
		if (jugadores.length === 0) {
			desplegarSinImagen(false);
		}
		uno('[data-sin-imagen-filas]').replaceChildren(
			...jugadores.map((jugador) => {
				const fila = clonar('sin-imagen');
				uno('[data-celda-nombre]', fila).textContent = jugador.nombre;
				uno('[data-celda-equipo]', fila).textContent = jugador.equipo;
				return fila;
			}),
		);
	}

	sinImagenVer.addEventListener('click', () => desplegarSinImagen(sinImagenLista.hidden));

	// --- Filtro y búsqueda ---------------------------------------------------------------------------

	formularioFiltro.addEventListener('change', (evento) => {
		const control = evento.target as HTMLInputElement;
		if (control.getAttribute('name') === 'filtro') {
			filtro = control.value;
			void cargar();
		}
	});
	buscador.addEventListener('input', () => {
		clearTimeout(temporizador);
		temporizador = setTimeout(() => {
			busqueda = buscador.value;
			void cargar();
		}, opciones.esperaBusquedaMs ?? ESPERA_BUSQUEDA_MS);
	});
	formularioFiltro.addEventListener('submit', (evento) => {
		evento.preventDefault();
		clearTimeout(temporizador);
		busqueda = buscador.value;
		void cargar();
	});
	borrarBusqueda.addEventListener('click', () => {
		clearTimeout(temporizador);
		buscador.value = '';
		busqueda = '';
		buscador.focus();
		void cargar();
	});
	uno('[data-reintentar]').addEventListener('click', () => {
		uno('[data-titulo-panel]').focus();
		void cargar();
	});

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

	void cargar({ inicial: true });
}

/** La clave para escribirla a mano, del `otpauth://`. */
function claveDeUri(uri: unknown): string {
	try {
		return new URL(String(uri)).searchParams.get('secret') ?? '';
	} catch {
		return '';
	}
}
