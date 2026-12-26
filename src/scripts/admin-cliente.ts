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
import { esFechaValida } from '../lib/inscripciones/validaciones.ts';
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
	/** El reloj, para saber si la fecha de cierre ya ha pasado (para las pruebas). */
	ahora?: () => Date;
}

interface AvisoBorrado {
	tipo: 'inscripciones' | 'registros';
	fecha: string;
	disponible: boolean;
	hecho: boolean;
	hechoEn: string | null;
}

interface Torneo {
	nombre: string;
	inscripcionesAbiertas: boolean;
	cierreEfectivo: string | null;
	cerradaAMano: boolean;
	ibanConfigurado: boolean;
}

/** Lo que adelanta el reloj de Madrid respecto a UTC en ese instante, en milisegundos. */
function desfaseDeMadrid(instante: number): number {
	const partes = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Madrid',
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
	}).formatToParts(new Date(instante));
	const de = (tipo: string) => Number(partes.find((parte) => parte.type === tipo)!.value);
	return Date.UTC(de('year'), de('month') - 1, de('day'), de('hour'), de('minute')) - instante;
}

/** El instante en el que en Madrid son las `hora:minuto` del día `fecha` (`AAAA-MM-DD`). */
function instanteDeMadrid(fecha: string, hora: number, minuto: number): Date {
	const [anyo, mes, dia] = fecha.split('-').map(Number);
	const enReloj = Date.UTC(anyo!, mes! - 1, dia!, hora, minuto);
	// Dos pasadas: el desfase que vale es el del instante resultante (cambios de hora).
	const aproximado = enReloj - desfaseDeMadrid(enReloj);
	return new Date(enReloj - desfaseDeMadrid(aproximado));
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
	let torneo: Torneo | null = null;
	const ahora = opciones.ahora ?? (() => new Date());
	const alternar = uno<HTMLButtonElement>('[data-alternar]');
	const avisoAbrir = uno('[data-aviso-abrir]');
	const formularioAbrir = uno<HTMLFormElement>('[data-formulario-abrir]');
	const enviarAbrir = uno<HTMLButtonElement>('[data-abrir]', formularioAbrir);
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
	let consultaSinImagen = 0;
	let temporizador: ReturnType<typeof setTimeout> | undefined;
	/** Cambia cada vez que se vacía el panel: lo que responda después ya no se pinta. */
	let generacion = 0;
	/** Lo que se está viendo: con qué filtro se pidió y los equipos pintados. */
	let pedidoPintado = { filtro: 'todos', busqueda: '' };
	const equipos = new Map<string, Equipo>();
	const dialogo = uno<HTMLDialogElement>('[data-dialogo]');
	/** El jugador del diálogo abierto, para devolver el foco a su fila al cerrarlo. */
	let enDialogo: { jugador: Jugador; equipo: Equipo } | null = null;
	let cerrarConfirmacion: (() => void) | null = null;
	let correosPendientes = 0;
	const correos = uno('[data-correos]');
	const correosLista = uno('[data-correos-lista]');
	const correosRevisar = uno<HTMLButtonElement>('[data-correos-revisar]');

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
		return texto('panel_error_entrar');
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
		torneo = null;
		cerrarFormularioAbrir();
		avisarAlAbrir(null);
		consulta += 1;
		generacion += 1;
		cerrarConfirmacion?.();
		cerrarDialogo();
		equipos.clear();
		pintarBorrados([]);
		anunciar('');
		correosPendientes = 0;
		correosLista.replaceChildren();
		desplegarCorreos(false);
		correos.hidden = true;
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
			pintarRecuentoCorreos(Number(respuesta.correosFallidos ?? 0));
			pintarEstado(respuesta.torneo as Torneo);
			pintarBorrados((respuesta.avisosBorrado ?? []) as AvisoBorrado[]);
			if (primera) {
				acceso.hidden = true;
				contenido.hidden = false;
				salirBoton.hidden = false;
			}
			// En cada recarga: la lista cambia con lo que se borra aquí o desde otro sitio.
			await cargarSinImagen();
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
		cerrarConfirmacion?.();
		anunciar('');
		pedidoPintado = pedido;
		equipos.clear();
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
		seccion.dataset.categoria = categoria.id;
		titularCategoria(seccion, categoria);
		uno('[data-categoria-vacia]', seccion).hidden = categoria.equiposList.length > 0;
		uno('[data-lista-equipos]', seccion).append(...categoria.equiposList.map((equipo) => filaDeEquipo(equipo, pedido)));
		return seccion;
	}

	function titularCategoria(seccion: HTMLElement, categoria: { id: string; equipos: number; maxEquipos: number }): void {
		const nombre = nombresCategorias[categoria.id] ?? categoria.id;
		conPuntos(
			uno('[data-titulo-categoria]', seccion),
			texto('panel_categoria_equipos', { categoria: nombre, n: categoria.equipos, max: categoria.maxEquipos }).split(' · '),
		);
	}

	function filaDeEquipo(equipo: Equipo, pedido: { filtro: string; busqueda: string }, abierta?: boolean): HTMLElement {
		equipos.set(equipo.id, equipo);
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
		desplegar(abierta ?? (pedido.busqueda !== '' || abiertos.has(equipo.id)));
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
		prepararRenombrado(fila, equipo);
		const borrar = uno<HTMLButtonElement>('[data-borrar-equipo]', fila);
		borrar.addEventListener('click', () => pedirBorrado(equipo, uno('[data-hueco-equipo]', fila), borrar));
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
			casilla.addEventListener('change', () => {
				const pagado = casilla.checked;
				// La primera vez sale un correo (C6 o C7): se confirma antes, y la casilla espera (diseno.md S8, O5).
				if (pagado && !jugador.confirmacionEnviada) {
					casilla.checked = false;
					confirmar({
						hueco: uno('[data-hueco-confirmacion]', fila),
						pregunta: texto('panel_pago_confirmar', { nombre: jugador.nombre }),
						boton: texto('panel_confirmar'),
						volverA: casilla,
						accion: async () => {
							void guardarPago(jugador, equipo, true);
							return null;
						},
					});
				} else {
					void guardarPago(jugador, equipo, pagado);
				}
			});
		}
		const verDatos = uno<HTMLButtonElement>('[data-ver-datos]', fila);
		verDatos.addEventListener('click', () => void abrirDialogo(jugador, equipo, verDatos));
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

	// --- Cambiar -------------------------------------------------------------------------------------

	function anunciar(mensaje: string): void {
		uno('[data-anuncio]').textContent = mensaje;
	}

	/** Una respuesta que echa fuera del panel (sesión, segundo paso o permiso). `true` si lo ha hecho. */
	function expulsado(fallo: Fallo): boolean {
		if (fallo.error === 'sin_sesion') {
			pedirContrasena('panel_error_sin_sesion');
		} else if (fallo.error === 'no_autorizado') {
			pedirContrasena('panel_error_no_autorizado');
		} else if (fallo.error === 'mfa_requerida') {
			void darDeAlta();
		} else {
			return false;
		}
		return true;
	}

	const filaPintada = (tipo: 'equipo' | 'jugador', id: string) => raiz.querySelector<HTMLElement>(`li[data-${tipo}="${id}"]`);

	function estadoDeFila(jugadorId: string, mensaje: string): void {
		const fila = filaPintada('jugador', jugadorId);
		if (fila !== null) {
			const linea = uno('[data-estado-fila]', fila);
			linea.textContent = mensaje;
			linea.hidden = mensaje === '';
		}
	}

	/** El error al guardar un pago va junto a la casilla, con su icono, y la describe; sin mensaje, se oculta. */
	function errorDePago(jugadorId: string, mensaje: string): void {
		const fila = filaPintada('jugador', jugadorId);
		if (fila !== null) {
			const linea = uno('[data-error-pago]', fila);
			uno('[data-texto-error-pago]', linea).textContent = mensaje;
			linea.hidden = mensaje === '';
			linea.id = `panel-pago-error-${jugadorId}`;
			// Un texto oculto también se lee como descripción: solo se enlaza mientras hay error.
			const casilla = fila.querySelector('[data-casilla-pago]');
			if (mensaje === '') {
				casilla?.removeAttribute('aria-describedby');
			} else {
				casilla?.setAttribute('aria-describedby', linea.id);
			}
		}
	}

	/** Cambia la fila de un equipo por otra con lo nuevo, sin plegarla. */
	function repintarEquipo(equipo: Equipo): HTMLElement | null {
		const vieja = filaPintada('equipo', equipo.id);
		if (vieja === null) {
			return null;
		}
		cerrarConfirmacion?.();
		const nueva = filaDeEquipo(equipo, pedidoPintado, !uno('[data-cuerpo-equipo]', vieja).hidden);
		vieja.replaceWith(nueva);
		return nueva;
	}

	/**
	 * El equipo que devuelve una escritura trae a todos sus jugadores y sin contacto. Con el filtro de pago pendiente
	 * se sigue viendo solo a los pendientes, con el contacto que ya se tenía.
	 */
	function segunElFiltro(nuevo: Equipo): Equipo {
		if (pedidoPintado.filtro !== 'pendiente_pago') {
			return nuevo;
		}
		const contactos = new Map(equipos.get(nuevo.id)?.jugadores.map((jugador) => [jugador.id, jugador.contacto]));
		return {
			...nuevo,
			jugadores: nuevo.jugadores
				.filter((jugador) => jugador.estado === 'inscrito_pendiente_pago')
				.map((jugador) => ({ ...jugador, contacto: contactos.get(jugador.id) })),
		};
	}

	/**
	 * Confirmación en línea (`ConfirmacionEnLinea`): una a la vez, con «Cancel·lar» y Escape, que devuelven el foco.
	 * `accion` devuelve `null` si ya está hecho o la frase del fallo, que se enseña aquí mismo.
	 */
	function confirmar(opcionesDe: { hueco: HTMLElement; pregunta: string; boton: string; volverA: HTMLElement; accion: () => Promise<string | null> }): void {
		cerrarConfirmacion?.();
		const caja = clonar('confirmacion');
		const pregunta = uno('[data-pregunta]', caja);
		const si = uno<HTMLButtonElement>('[data-si]', caja);
		const cerrar = () => {
			caja.remove();
			if (cerrarConfirmacion === cerrar) {
				cerrarConfirmacion = null;
			}
		};
		const cancelar = () => {
			cerrar();
			opcionesDe.volverA.focus();
		};
		pregunta.textContent = opcionesDe.pregunta;
		si.textContent = opcionesDe.boton;
		uno('[data-no]', caja).addEventListener('click', cancelar);
		caja.addEventListener('keydown', (evento) => {
			if ((evento as KeyboardEvent).key === 'Escape') {
				// Que Escape cierre la confirmación y no el diálogo que pueda tener debajo.
				evento.preventDefault();
				evento.stopPropagation();
				cancelar();
			}
		});
		si.addEventListener('click', () => {
			if (si.disabled) {
				return;
			}
			si.disabled = true;
			void opcionesDe.accion().then((fallo) => {
				if (fallo === null) {
					cerrar();
					return;
				}
				si.disabled = false;
				si.focus();
				const linea = uno('[data-fallo]', caja);
				linea.textContent = fallo;
				linea.hidden = false;
				anunciar(fallo);
			});
		});
		cerrarConfirmacion = cerrar;
		opcionesDe.hueco.append(caja);
		pregunta.focus();
	}

	async function guardarPago(jugador: Jugador, equipo: Equipo, pagado: boolean): Promise<void> {
		const casillaActual = () => {
			const fila = filaPintada('jugador', jugador.id);
			return fila === null ? null : fila.querySelector<HTMLInputElement>('[data-casilla-pago]');
		};
		const antes = casillaActual();
		if (antes !== null) {
			antes.checked = pagado;
			antes.disabled = true;
		}
		anunciar('');
		errorDePago(jugador.id, '');
		estadoDeFila(jugador.id, texto('panel_desando'));
		const sesion = generacion;
		const respuesta = await cliente.llamar('pago', { jugadorId: jugador.id, pagado });
		if (sesion !== generacion) {
			return;
		}
		if (!respuesta.ok) {
			if (expulsado(respuesta)) {
				return;
			}
			const casilla = casillaActual();
			if (casilla !== null) {
				casilla.checked = jugador.pagado;
				casilla.disabled = false;
				casilla.focus();
			}
			estadoDeFila(jugador.id, '');
			errorDePago(jugador.id, texto('panel_error_desar'));
			anunciar(texto('panel_error_desar'));
			return;
		}
		const nuevo = respuesta.jugador as Pick<Jugador, 'estado' | 'pagado' | 'confirmacionEnviada'>;
		const pintado = equipos.get(equipo.id);
		const afectado = pintado?.jugadores.find((otro) => otro.id === jugador.id);
		if (pintado === undefined || afectado === undefined) {
			return;
		}
		pintado.pagados += Number(nuevo.pagado) - Number(afectado.pagado);
		Object.assign(afectado, { estado: nuevo.estado, pagado: nuevo.pagado, confirmacionEnviada: nuevo.confirmacionEnviada });
		repintarEquipo(pintado);
		anunciar(texto('panel_pago_guardado'));
		casillaActual()?.focus();
	}

	function prepararRenombrado(fila: HTMLElement, equipo: Equipo): void {
		const abrir = uno<HTMLButtonElement>('[data-cambiar-nombre]', fila);
		const formulario = uno<HTMLFormElement>('[data-renombrar]', fila);
		const campo = uno<HTMLInputElement>('[data-nombre-nuevo]', formulario);
		campo.id = `panel-nombre-${equipo.id}`;
		uno('[data-etiqueta-nombre]', formulario).setAttribute('for', campo.id);
		const error = uno('[data-error]', formulario);
		error.id = `${campo.id}-error`;
		campo.setAttribute('aria-describedby', error.id);
		const fallar = (mensaje: string | null) => {
			pintarErrorCampo(fila, campo.id, mensaje);
			if (mensaje !== null) {
				campo.focus();
			}
		};
		const cerrar = () => {
			fallar(null);
			formulario.hidden = true;
		};
		abrir.addEventListener('click', () => {
			cerrarConfirmacion?.();
			formulario.hidden = false;
			campo.value = equipo.nombre;
			campo.focus();
		});
		uno('[data-cancelar-nombre]', formulario).addEventListener('click', () => {
			cerrar();
			abrir.focus();
		});
		formulario.addEventListener('keydown', (evento) => {
			if ((evento as KeyboardEvent).key === 'Escape') {
				cerrar();
				abrir.focus();
			}
		});
		const desar = uno<HTMLButtonElement>('[data-desar]', formulario);
		formulario.addEventListener('submit', (evento) => {
			evento.preventDefault();
			if (desar.disabled) {
				return;
			}
			const nombre = campo.value.trim();
			if (nombre === '') {
				fallar(texto('campo_obligatorio'));
				return;
			}
			void (async () => {
				fallar(null);
				desar.disabled = true;
				const sesion = generacion;
				const respuesta = await cliente.llamar('equipo/renombrar', { equipoId: equipo.id, nombre });
				desar.disabled = false;
				if (sesion !== generacion) {
					return;
				}
				if (!respuesta.ok) {
					if (!expulsado(respuesta)) {
						const conocido = respuesta.error === 'nombre_repetido' || respuesta.error === 'nombre_ofensivo';
						fallar(texto(conocido ? (`error_${respuesta.error}` as ClaveTextoInscripcion) : 'panel_error_desar'));
					}
					return;
				}
				const nueva = repintarEquipo(segunElFiltro(respuesta.equipo as Equipo));
				anunciar(texto('panel_nombre_cambiado'));
				if (nueva !== null) {
					uno('[data-cambiar-nombre]', nueva).focus();
				}
				await cargarSinImagen();
			})();
		});
	}

	function pedirBorrado(equipo: Equipo, hueco: HTMLElement, boton: HTMLElement): void {
		confirmar({
			hueco,
			pregunta: texto('panel_borrar_equipo_confirmar', { equipo: equipo.nombre }),
			boton: texto('panel_borrar_equipo'),
			volverA: boton,
			accion: async () => {
				const sesion = generacion;
				const respuesta = await cliente.llamar('equipo/borrar', { equipoId: equipo.id });
				if (sesion !== generacion) {
					return null;
				}
				if (!respuesta.ok) {
					return expulsado(respuesta) ? null : texto('panel_error_desar');
				}
				const categoria = respuesta.categoria as { id: string; equipos: number; maxEquipos: number };
				filaPintada('equipo', equipo.id)?.remove();
				equipos.delete(equipo.id);
				abiertos.delete(equipo.id);
				const seccion = listaCategorias.querySelector<HTMLElement>(`[data-categoria="${categoria.id}"]`);
				if (seccion !== null) {
					titularCategoria(seccion, categoria);
					uno('[data-categoria-vacia]', seccion).hidden = categoria.equipos > 0;
					uno('[data-titulo-categoria]', seccion).focus();
				}
				anunciar(texto('panel_equipo_borrado', { equipo: equipo.nombre }));
				void cargarSinImagen();
				return null;
			},
		});
	}

	// --- El diálogo de un jugador (FR-089, FR-090) ---------------------------------------------------

	/** El DNI y la salud solo están en el DOM mientras el diálogo está abierto. */
	function vaciarDialogo(): void {
		uno('[data-dialogo-titulo]', dialogo).textContent = '';
		for (const bloque of dialogo.querySelectorAll<HTMLElement>('[data-bloque]')) {
			uno('[data-datos]', bloque).replaceChildren();
			bloque.hidden = true;
		}
		uno('[data-hueco-confirmacion]', dialogo).replaceChildren();
	}

	/** Cierra sin devolver el foco a ninguna fila (la ha quitado la acción, o se sale del panel). */
	function cerrarDialogo(): void {
		enDialogo = null;
		vaciarDialogo();
		if (dialogo.open) {
			dialogo.close();
		}
	}

	// Aquí acaban «Tancar» y Escape.
	dialogo.addEventListener('close', () => {
		const abierto = enDialogo;
		enDialogo = null;
		cerrarConfirmacion?.();
		vaciarDialogo();
		if (abierto !== null) {
			const fila = filaPintada('jugador', abierto.jugador.id);
			if (fila !== null) {
				uno('[data-ver-datos]', fila).focus();
			}
		}
	});
	uno('[data-cerrar]', dialogo).addEventListener('click', () => dialogo.close());

	/** «2012-05-03» → «03/05/2012». */
	const fechaCorta = (iso: unknown) => String(iso ?? '').split('-').reverse().join('/');

	function pintarBloque(cual: string, datos: Array<[ClaveTextoInscripcion, unknown]>): void {
		const bloque = uno(`[data-bloque="${cual}"]`, dialogo);
		const conValor = datos.filter(([, valor]) => typeof valor === 'string' && valor !== '');
		uno('[data-datos]', bloque).replaceChildren(
			...conValor.flatMap(([clave, valor]) => {
				const termino = raiz.ownerDocument.createElement('dt');
				const definicion = raiz.ownerDocument.createElement('dd');
				termino.textContent = texto(clave);
				definicion.textContent = String(valor);
				return [termino, definicion];
			}),
		);
		bloque.hidden = conValor.length === 0;
	}

	async function abrirDialogo(jugador: Jugador, equipo: Equipo, boton: HTMLButtonElement): Promise<void> {
		if (boton.disabled) {
			return;
		}
		cerrarConfirmacion?.();
		estadoDeFila(jugador.id, '');
		boton.disabled = true;
		const sesion = generacion;
		const respuesta = await cliente.llamar('jugador', { jugadorId: jugador.id });
		boton.disabled = false;
		if (sesion !== generacion) {
			return;
		}
		if (!respuesta.ok) {
			if (!expulsado(respuesta)) {
				boton.focus();
				estadoDeFila(jugador.id, texto('panel_error_cargar_datos'));
				anunciar(texto('panel_error_cargar_datos'));
			}
			return;
		}
		type Datos = Record<string, any>;
		const detalle = respuesta.jugador as Datos;
		const tutor = (respuesta.tutor ?? null) as Datos | null;
		const salud = (respuesta.salud ?? null) as Datos | null;
		const emergencia = detalle.contactoEmergencia as Datos | null;
		const segundo = (tutor?.contacto2 ?? null) as Datos | null;
		vaciarDialogo();
		enDialogo = { jugador, equipo };
		uno('[data-dialogo-titulo]', dialogo).textContent = detalle.nombre;
		pintarBloque('jugador', [
			['crear_nombre_capitan', detalle.nombre],
			['crear_etiqueta_fecha', fechaCorta(detalle.fechaNacimiento)],
			['panel_columna_equipo', detalle.equipo],
			['crear_resumen_categoria', nombresCategorias[detalle.categoria] ?? detalle.categoria],
			['crear_correo_capitan', detalle.correo],
			['crear_telefono_capitan', detalle.telefono],
		]);
		pintarBloque(
			'tutor',
			tutor === null
				? []
				: [
						['crear_nombre_capitan', tutor.nombre],
						['tutor_dni', tutor.dni],
						['crear_etiqueta_fecha', fechaCorta(tutor.fechaNacimiento)],
						['crear_correo_capitan', tutor.correo],
						['crear_telefono_capitan', tutor.telefono],
						['tutor_relacion', texto(`tutor_relacion_${tutor.relacion}` as ClaveTextoInscripcion)],
					],
		);
		pintarBloque('emergencia', [
			['crear_nombre_capitan', emergencia?.nombre],
			['crear_telefono_capitan', emergencia?.telefono],
			['crear_nombre_capitan', segundo?.nombre],
			['crear_telefono_capitan', segundo?.telefono],
			['tutor_relacion', segundo?.relacion],
		]);
		pintarBloque('salud', [
			['tutor_salud_alergias', salud?.alergias],
			['tutor_salud_lesiones', salud?.lesiones],
			['tutor_salud_enfermedad', salud?.enfermedad],
			['tutor_salud_medicacion', salud?.medicacion],
			['tutor_salud_observaciones', salud?.observaciones],
		]);
		dialogo.showModal();
		// El foco empieza en el nombre, no en «Treure de l'equip».
		uno('[data-dialogo-titulo]', dialogo).focus();
	}

	const sacar = uno<HTMLButtonElement>('[data-sacar]', dialogo);
	sacar.addEventListener('click', () => {
		if (enDialogo === null) {
			return;
		}
		const { jugador, equipo } = enDialogo;
		confirmar({
			hueco: uno('[data-hueco-confirmacion]', dialogo),
			pregunta: texto('panel_sacar_confirmar', { nombre: jugador.nombre, equipo: equipo.nombre }),
			boton: texto('panel_sacar_boton'),
			volverA: sacar,
			accion: async () => {
				const sesion = generacion;
				const respuesta = await cliente.llamar('jugador/sacar', { jugadorId: jugador.id });
				if (sesion !== generacion) {
					return null;
				}
				if (!respuesta.ok) {
					return expulsado(respuesta) ? null : texto('panel_error_desar');
				}
				cerrarDialogo();
				const nueva = repintarEquipo(segunElFiltro(respuesta.equipo as Equipo));
				anunciar(texto('panel_jugador_sacado', { nombre: jugador.nombre, equipo: equipo.nombre }));
				if (nueva !== null) {
					uno('[data-desplegar]', nueva).focus();
				}
				void cargarSinImagen();
				return null;
			},
		});
	});

	// --- Correos que no han salido (FR-072) ----------------------------------------------------------

	function pintarRecuentoCorreos(pendientes: number): void {
		correosPendientes = pendientes;
		const recuento = uno('[data-correos-recuento]');
		recuento.textContent = texto(pendientes === 1 ? 'panel_correos_fallidos_uno' : 'panel_correos_fallidos', { n: pendientes });
		recuento.hidden = pendientes === 0;
		correosRevisar.hidden = pendientes === 0;
		// Con la lista abierta el bloque se queda, aunque ya no falte ninguno: ahí dice «Correu reenviat».
		correos.hidden = pendientes === 0 && correosLista.hidden;
	}

	function desplegarCorreos(abierta: boolean): void {
		correosLista.hidden = !abierta;
		correosRevisar.setAttribute('aria-expanded', String(abierta));
	}

	function filaDeCorreo(correo: Record<string, any>): HTMLElement {
		const fila = clonar('correo');
		uno('[data-correo-tipo]', fila).textContent = texto(`panel_correo_tipo_${String(correo.tipo).toLowerCase()}` as ClaveTextoInscripcion);
		conPuntos(uno('[data-correo-quien]', fila), [correo.jugador, correo.equipo].filter(Boolean));
		const fecha = new Date(correo.creadoEn);
		uno('[data-correo-fecha]', fila).textContent = Number.isNaN(fecha.getTime())
			? ''
			: texto('panel_correo_fallo', {
					fecha: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit' }).format(fecha),
				});
		const boton = uno<HTMLButtonElement>('[data-reenviar-correo]', fila);
		const nota = uno('[data-correo-nota]', fila);
		const anotar = (mensaje: string) => {
			nota.textContent = mensaje;
			nota.hidden = false;
		};
		if (!correo.reenviable) {
			boton.remove();
			anotar(texto('panel_correo_no_reenviable'));
			return fila;
		}
		boton.addEventListener('click', () => {
			if (boton.disabled) {
				return;
			}
			void (async () => {
				boton.disabled = true;
				const sesion = generacion;
				const respuesta = await cliente.llamar('correos', { accion: 'reenviar', id: correo.id });
				boton.disabled = false;
				if (sesion !== generacion) {
					return;
				}
				if (!respuesta.ok) {
					if (!expulsado(respuesta)) {
						const sinReenvio = respuesta.error === 'correo_no_reenviable';
						if (sinReenvio) {
							boton.remove();
						}
						anotar(texto(sinReenvio ? 'panel_correo_no_reenviable' : 'panel_error_desar'));
						(sinReenvio ? nota : boton).focus();
						anunciar(nota.textContent ?? '');
					}
					return;
				}
				boton.remove();
				anotar(texto('panel_correo_reenviado'));
				anunciar(texto('panel_correo_reenviado'));
				pintarRecuentoCorreos(Math.max(0, correosPendientes - 1));
				nota.focus();
			})();
		});
		return fila;
	}

	correosRevisar.addEventListener('click', () => {
		if (!correosLista.hidden) {
			desplegarCorreos(false);
			return;
		}
		void (async () => {
			const sesion = generacion;
			const respuesta = await cliente.llamar('correos', { accion: 'listar' });
			if (sesion !== generacion) {
				return;
			}
			if (!respuesta.ok) {
				if (!expulsado(respuesta)) {
					anunciar(texto('panel_error_cargar_datos'));
				}
				return;
			}
			correosLista.replaceChildren(...(respuesta.correos as Array<Record<string, any>>).map(filaDeCorreo));
			desplegarCorreos(true);
		})();
	});

	// --- Abrir y cerrar las inscripciones (FR-070, FR-060) -------------------------------------------

	function avisarAlAbrir(clave: ClaveTextoInscripcion | null): void {
		avisoAbrir.textContent = clave === null ? '' : texto(clave);
		avisoAbrir.hidden = clave === null;
	}

	function fallarCierre(fecha: ClaveTextoInscripcion | null, hora: ClaveTextoInscripcion | null = null): void {
		pintarErrorCampo(formularioAbrir, 'panel-cierre-fecha', fecha === null ? null : texto(fecha));
		for (const parte of ['dia', 'mes', 'anyo']) {
			const campo = uno(`#panel-cierre-fecha-${parte}`, formularioAbrir);
			if (fecha === null) {
				campo.removeAttribute('aria-invalid');
			} else {
				campo.setAttribute('aria-invalid', 'true');
			}
		}
		pintarErrorCampo(formularioAbrir, 'panel-cierre-hora', hora === null ? null : texto(hora));
		if (fecha !== null) {
			uno('#panel-cierre-fecha-dia', formularioAbrir).focus();
		} else if (hora !== null) {
			uno('#panel-cierre-hora', formularioAbrir).focus();
		}
	}

	function cerrarFormularioAbrir(): void {
		formularioAbrir.reset();
		fallarCierre(null);
		formularioAbrir.hidden = true;
		alternar.removeAttribute('aria-expanded');
	}

	function pedirFechaDeCierre(): void {
		formularioAbrir.hidden = false;
		alternar.setAttribute('aria-expanded', 'true');
		uno('#panel-cierre-fecha-dia', formularioAbrir).focus();
	}

	const cierrePasado = () => torneo?.cierreEfectivo == null || new Date(torneo.cierreEfectivo).getTime() <= ahora().getTime();

	function pintarEstado(nuevo: Torneo): void {
		torneo = nuevo;
		const lineaEstado = uno('[data-linea-estado]');
		uno('[data-marca-estado]').hidden = !nuevo.inscripcionesAbiertas;
		if (nuevo.inscripcionesAbiertas && nuevo.cierreEfectivo !== null) {
			const cierre = new Date(nuevo.cierreEfectivo);
			const formato = (opcionesFecha: Intl.DateTimeFormatOptions) =>
				new Intl.DateTimeFormat(lang, { timeZone: 'Europe/Madrid', ...opcionesFecha }).format(cierre);
			lineaEstado.textContent = texto('panel_inscripciones_abiertas', {
				fecha: formato({ day: 'numeric', month: 'long' }),
				hora: formato({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
			});
		} else {
			lineaEstado.textContent = texto(nuevo.cerradaAMano ? 'panel_inscripciones_cerradas_a_mano' : 'panel_inscripciones_cerradas');
		}
		alternar.textContent = texto(nuevo.inscripcionesAbiertas ? 'panel_cerrar_inscripciones' : 'panel_abrir_inscripciones');
		// Sin IBAN no se puede abrir; cerrar sigue disponible (diseno.md S8).
		const sinIban = !nuevo.inscripcionesAbiertas && !nuevo.ibanConfigurado;
		alternar.disabled = sinIban;
		uno('[data-aviso-iban]').hidden = !sinIban;
		// Un texto oculto también se lee como descripción: solo se enlaza cuando hace falta.
		if (sinIban) {
			alternar.setAttribute('aria-describedby', 'panel-aviso-iban');
		} else {
			alternar.removeAttribute('aria-describedby');
		}
	}

	/** Repinta con lo que devuelve la API y vuelve a pedir la lista: el destacado de los equipos depende de esto. */
	async function aplicarCambio(nuevo: Partial<Torneo>, mensaje: string): Promise<void> {
		cerrarFormularioAbrir();
		avisarAlAbrir(null);
		pintarEstado({ ...torneo!, ...nuevo });
		alternar.focus();
		await cargar();
		anunciar(mensaje);
	}

	async function abrirInscripciones(cierreEfectivo?: string): Promise<void> {
		avisarAlAbrir(null);
		alternar.disabled = true;
		enviarAbrir.disabled = true;
		const sesion = generacion;
		const respuesta = await cliente.llamar('inscripciones', cierreEfectivo === undefined ? { accion: 'abrir' } : { accion: 'abrir', cierreEfectivo });
		enviarAbrir.disabled = false;
		if (sesion !== generacion) {
			return;
		}
		alternar.disabled = false;
		if (respuesta.ok) {
			await aplicarCambio(respuesta.torneo as Partial<Torneo>, texto('panel_aviso_inscripciones_abiertas'));
		} else if (expulsado(respuesta)) {
			return;
		} else if (respuesta.error === 'cierre_en_el_pasado') {
			pedirFechaDeCierre();
			fallarCierre('panel_error_cierre_en_el_pasado');
		} else {
			avisarAlAbrir(respuesta.error === 'iban_no_configurado' ? 'panel_error_iban_no_configurado' : 'panel_error_desar');
			alternar.focus();
		}
	}

	alternar.addEventListener('click', () => {
		if (torneo === null || alternar.disabled) {
			return;
		}
		if (torneo.inscripcionesAbiertas) {
			confirmar({
				hueco: uno('[data-hueco-estado]'),
				pregunta: texto('panel_cerrar_confirmar'),
				boton: texto('panel_tancar'),
				volverA: alternar,
				accion: async () => {
					const sesion = generacion;
					const respuesta = await cliente.llamar('inscripciones', { accion: 'cerrar' });
					if (sesion !== generacion) {
						return null;
					}
					if (!respuesta.ok) {
						return expulsado(respuesta) ? null : texto('panel_error_desar');
					}
					const nuevo = respuesta.torneo as Partial<Torneo>;
					void aplicarCambio(nuevo, texto('panel_inscripciones_cerradas_a_mano'));
					return null;
				},
			});
		} else if (cierrePasado()) {
			pedirFechaDeCierre();
		} else {
			confirmar({
				hueco: uno('[data-hueco-estado]'),
				pregunta: texto('panel_abrir_confirmar', {
					fecha: new Intl.DateTimeFormat(lang, { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long' }).format(new Date(torneo.cierreEfectivo!)),
				}),
				boton: texto('panel_obrir'),
				volverA: alternar,
				accion: async () => {
					// Los fallos se dicen donde siempre: en la fila o en los campos de la fecha.
					void abrirInscripciones();
					return null;
				},
			});
		}
	});

	uno('[data-cancelar-abrir]', formularioAbrir).addEventListener('click', () => {
		cerrarFormularioAbrir();
		alternar.focus();
	});

	formularioAbrir.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if (enviarAbrir.disabled) {
			return;
		}
		const valor = (id: string) => uno<HTMLInputElement>(`#panel-cierre-${id}`, formularioAbrir).value.trim();
		const [dia, mes, anyo, hora] = [valor('fecha-dia'), valor('fecha-mes'), valor('fecha-anyo'), valor('hora')];
		const fecha = `${anyo}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
		const reloj = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(hora);
		const falloFecha = !dia || !mes || !anyo ? 'campo_obligatorio' : !/^\d{4}$/.test(anyo) || !esFechaValida(fecha) ? 'campo_fecha' : null;
		const falloHora = hora === '' ? 'campo_obligatorio' : reloj === null ? 'campo_formato' : null;
		fallarCierre(falloFecha, falloHora);
		if (falloFecha !== null || falloHora !== null) {
			return;
		}
		const instante = instanteDeMadrid(fecha, Number(reloj![1]), Number(reloj![2]));
		if (instante.getTime() <= ahora().getTime()) {
			fallarCierre('panel_error_cierre_en_el_pasado');
			return;
		}
		void abrirInscripciones(instante.toISOString());
	});

	// --- Borrado por plazos (FR-081 a FR-084) --------------------------------------------------------

	/** Como en el correo de aviso: dd/mm/aaaa, en el día de Madrid. */
	const diaDeMadrid = (instante: string) =>
		new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(instante));

	const TIPOS_DE_BORRADO = ['inscripciones', 'registros'] as const;
	const filaDeBorrado = (tipo: string) => uno(`[data-borrado="${tipo}"]`);

	/** Pone cada fila en su estado. La que ya se puede borrar y no está hecha va arriba, como aviso. */
	function pintarBorrados(avisos: AvisoBorrado[]): void {
		const arriba = uno('[data-borrado-arriba]');
		const abajo = uno('[data-borrado-abajo]');
		let quedanAbajo = false;
		for (const tipo of TIPOS_DE_BORRADO) {
			const fila = filaDeBorrado(tipo);
			const aviso = avisos.find((a) => a.tipo === tipo);
			fila.hidden = aviso === undefined;
			const pendiente = aviso !== undefined && aviso.disponible && !aviso.hecho;
			fila.classList.toggle('pendiente', pendiente);
			uno<HTMLButtonElement>('[data-borrado-abrir]', fila).disabled = !pendiente;
			uno('[data-borrado-estado]', fila).textContent =
				aviso === undefined || pendiente
					? ''
					: !aviso.hecho
						? texto('panel_borrado_disponible_desde', { fecha: diaDeMadrid(aviso.fecha) })
						: aviso.hechoEn === null
							? texto('panel_borrado_hecho_sin_fecha')
							: texto('panel_borrado_hecho', { fecha: diaDeMadrid(aviso.hechoEn) });
			(pendiente ? arriba : abajo).append(fila);
			quedanAbajo ||= aviso !== undefined && !pendiente;
		}
		uno('[data-borrados]').hidden = !quedanAbajo;
	}

	/** `ConfirmacionPorNombre`: qué se borra, qué se conserva y el nombre del torneo escrito igual (FR-084). */
	function pedirBorradoPorPlazo(tipo: (typeof TIPOS_DE_BORRADO)[number]): void {
		cerrarConfirmacion?.();
		const fila = filaDeBorrado(tipo);
		const boton = uno<HTMLButtonElement>('[data-borrado-abrir]', fila);
		const nombre = torneo!.nombre;
		const caja = clonar('borrado');
		for (const parrafo of caja.querySelectorAll<HTMLElement>('[data-de]')) {
			if (parrafo.getAttribute('data-de') !== tipo) {
				parrafo.remove();
			}
		}
		const titulo = uno('[data-pregunta-borrado]', caja);
		titulo.textContent = texto(`panel_borrado_titulo_${tipo}`);
		uno('[data-borrado-escribir]', caja).textContent = texto('panel_borrado_escribir', { nombre });
		const campo = uno<HTMLInputElement>('[data-borrado-nombre]', caja);
		const si = uno<HTMLButtonElement>('[data-borrado-si]', caja);
		const linea = uno('[data-fallo]', caja);
		si.textContent = texto('panel_borrado_definitivo');
		si.disabled = true;
		let enviando = false;
		const coincide = () => campo.value === nombre;
		// Abierta, la confirmación ocupa el sitio del título y del botón de la fila.
		const deLaFila = [uno('[data-borrado-titulo]', fila), boton];
		const cerrar = () => {
			caja.remove();
			deLaFila.forEach((nodo) => (nodo.hidden = false));
			if (cerrarConfirmacion === cerrar) {
				cerrarConfirmacion = null;
			}
		};
		const cancelar = () => {
			cerrar();
			boton.focus();
		};
		campo.addEventListener('input', () => {
			si.disabled = enviando || !coincide();
		});
		uno('[data-no]', caja).addEventListener('click', cancelar);
		caja.addEventListener('keydown', (evento) => {
			if ((evento as KeyboardEvent).key === 'Escape') {
				evento.preventDefault();
				cancelar();
			}
		});
		caja.addEventListener('submit', (evento) => {
			evento.preventDefault();
			if (enviando || !coincide()) {
				return;
			}
			enviando = true;
			si.disabled = true;
			linea.hidden = true;
			void (async () => {
				const sesion = generacion;
				const respuesta = await cliente.llamar('borrado', { tipo, confirmacion: campo.value });
				if (sesion !== generacion) {
					return;
				}
				enviando = false;
				if (respuesta.ok) {
					cerrar();
					await cargar();
					anunciar(texto(`panel_borrado_anuncio_${tipo}`));
					uno('[data-borrado-titulo]', filaDeBorrado(tipo)).focus();
					return;
				}
				if (expulsado(respuesta)) {
					return;
				}
				si.disabled = !coincide();
				linea.textContent =
					respuesta.error === 'plazo_no_cumplido'
						? texto('panel_error_plazo_no_cumplido', { fecha: diaDeMadrid(String(respuesta.disponibleDesde)) })
						: respuesta.error === 'inscripciones_sin_borrar'
							? texto('panel_error_inscripciones_sin_borrar')
							: respuesta.error === 'confirmacion_incorrecta'
								? texto('panel_error_confirmacion_incorrecta')
								: texto('panel_error_desar');
				linea.hidden = false;
				anunciar(linea.textContent ?? '');
			})();
		});
		cerrarConfirmacion = cerrar;
		uno('[data-borrado-hueco]', fila).append(caja);
		deLaFila.forEach((nodo) => (nodo.hidden = true));
		titulo.focus();
	}

	for (const tipo of TIPOS_DE_BORRADO) {
		const boton = uno<HTMLButtonElement>('[data-borrado-abrir]', filaDeBorrado(tipo));
		boton.addEventListener('click', () => {
			if (torneo !== null && !boton.disabled) {
				pedirBorradoPorPlazo(tipo);
			}
		});
	}

	// --- «Sense permís d'imatge» (FR-108) ------------------------------------------------------------

	function desplegarSinImagen(abierta: boolean): void {
		sinImagenLista.hidden = !abierta;
		sinImagenVer.setAttribute('aria-expanded', String(abierta));
	}

	async function cargarSinImagen(): Promise<void> {
		consultaSinImagen += 1;
		const numero = consultaSinImagen;
		const sesion = generacion;
		const respuesta = await cliente.llamar('sin-imagen', {});
		// Si mientras tanto se ha salido o hay una petición más nueva de esta lista, no se pintan nombres. Una recarga del
		// listado no la descarta por sí sola: es otra consulta.
		if (numero !== consultaSinImagen || sesion !== generacion) {
			return;
		}
		const jugadores = respuesta.ok ? (respuesta.jugadores as Array<{ nombre: string; equipo: string }>) : [];
		uno('[data-sin-imagen-recuento]').textContent = !respuesta.ok
			? texto('panel_error_cargar_datos')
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
				avisar('[data-aviso-salir]', texto('panel_error_salir'));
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
