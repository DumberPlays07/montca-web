/**
 * Script de la página de un evento, de la sección Eventos y de la franja de la portada (C-04). La web es estática:
 * la página trae el estado del día en que se construyó, y este script lo vuelve a calcular
 * con la hora del momento para que cambie en su fecha sin volver a publicar (FR-012, research R1).
 *
 * Además pide los datos a la fuente elegida (`FuentePlazas`), una vez por evento: en la página del
 * evento rellena las plazas de cada categoría (HU-19) y en todas, también las tarjetas y la franja,
 * usa si las inscripciones están abiertas y cuándo cierran (US18): con eso, el estado ya no depende
 * del cierre del YAML. Los textos salen del HTML, no de aquí. La parte pública solo conoce números,
 * nunca equipos ni jugadores.
 */
import {
	type EquiposPorCategoria,
	type EstadoInscripcion,
	type EventoParaCalcularEstado,
	calcularEstado,
	plazasCategoria,
} from '../lib/eventos/estado';
import { diaMes } from '../lib/eventos/fechas';
import { categoriasDeEvento } from '../lib/eventos/categorias';
import { type ResultadoPlazas, elegirFuente } from '../lib/eventos/fuente-plazas';
import { type DatosFuente, datosDeFuente } from '../lib/eventos/datos-fuente';
import { rellenar } from '../components/textos-eventos';
import { pintarFrasesDeCierre } from './frases-cierre';

/** Cada minuto basta para que el estado cambie a su hora si la página se queda abierta. */
const INTERVALO_COMPROBACION_MS = 60_000;

/** Sin lista de espera, solo se puede apuntar un equipo con las inscripciones abiertas. */
const ESTADOS_CON_BOTON: EstadoInscripcion[] = ['obertes'];

/** Variables públicas que dejó el build en el navegador. Una por una, para que Vite las sustituya. */
const ENTORNO_FUENTE = {
	PUBLIC_FUENTE_PLAZAS: import.meta.env.PUBLIC_FUENTE_PLAZAS,
	PUBLIC_SUPABASE_URL: import.meta.env.PUBLIC_SUPABASE_URL,
	PUBLIC_SUPABASE_ANON_KEY: import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
};

function leerEvento(raiz: HTMLElement): EventoParaCalcularEstado | null {
	const { apertura, cierre, cerradaAMano, fin } = raiz.dataset;
	if (apertura === undefined || cierre === undefined) {
		return null;
	}
	return {
		categorias: categoriasDeEvento(raiz),
		inscripcion: { apertura, cierre, cerradaAMano: cerradaAMano === 'true' },
		jornadas: fin === undefined ? undefined : [{ fecha: fin }],
	};
}

function pintarEstado(raiz: HTMLElement, estado: EstadoInscripcion): void {
	raiz.querySelectorAll<HTMLElement>('[data-estat]').forEach((linea) => {
		const texto = linea.querySelector<HTMLElement>('[data-texto-estat]');
		// Los textos los deja la página en `data-texto-<estado>`, en su idioma.
		const nuevoTexto = linea.getAttribute(`data-texto-${estado}`);
		// También cambia con el mismo estado, cuando llega otra fecha de cierre.
		if (texto !== null && nuevoTexto !== null && (linea.dataset.estado !== estado || texto.textContent !== nuevoTexto)) {
			linea.dataset.estado = estado;
			texto.textContent = nuevoTexto;
		}
	});
	raiz.querySelectorAll<HTMLElement>('[data-boto-inscripcio]').forEach((boton) => {
		boton.hidden = !ESTADOS_CON_BOTON.includes(estado);
	});
	raiz.querySelectorAll<HTMLElement>('[data-boto-categoria]').forEach((boton) => {
		boton.hidden = !ESTADOS_CON_BOTON.includes(estado);
	});
	// En el portal, entrar con código sigue con las categorías completas; se quita cerrado, antes de abrir o terminado.
	raiz.querySelectorAll<HTMLElement>('[data-seccion-codigo]').forEach((seccion) => {
		seccion.hidden = estado !== 'obertes' && estado !== 'completes';
	});
	// Los menús: terminado el evento ya no se pueden reservar.
	raiz.querySelectorAll<HTMLElement>('[data-oculto-al-finalizar]').forEach((seccion) => {
		seccion.hidden = estado === 'finalitzat';
	});
	const tarjeta = raiz.closest<HTMLElement>('[data-tarjeta-evento]');
	if (tarjeta !== null) {
		tarjeta.hidden = estado === 'finalitzat';
		pintarLista();
	}
}

/** Sección Eventos: sin ninguna tarjeta a la vista, el mensaje de que no hay eventos (FR-003 y FR-004). */
function pintarLista(): void {
	const lista = document.querySelector<HTMLElement>('[data-lista-eventos]');
	const sinEventos = document.querySelector<HTMLElement>('[data-sin-eventos]');
	if (lista === null || sinEventos === null) {
		return;
	}
	const quedan = Array.from(lista.querySelectorAll<HTMLElement>('[data-tarjeta-evento]')).some((tarjeta) => !tarjeta.hidden);
	lista.hidden = !quedan;
	sinEventos.hidden = quedan;
}

/** Pone el cierre que dice la base en las frases que lo nombran; las plantillas las deja la página. */
function pintarCierre(raiz: HTMLElement, cierreEfectivo: string): void {
	const huecos = { fecha: diaMes(cierreEfectivo) };
	raiz.querySelectorAll<HTMLElement>('[data-estat]').forEach((linea) => {
		const plantilla = linea.getAttribute('data-plantilla-obertes');
		if (plantilla !== null) {
			linea.setAttribute('data-texto-obertes', rellenar(plantilla, huecos));
		}
	});
	pintarFrasesDeCierre(raiz, cierreEfectivo);
}

/** La franja de la portada solo se ve con las inscripciones abiertas (FR-029). */
function pintarFranja(franja: HTMLElement, estado: EstadoInscripcion): void {
	franja.hidden = estado !== 'obertes';
}

/**
 * Recalcula el estado de `raiz` ahora y cada minuto, y lo pinta con `pintar`.
 * `obtenerDatos` da lo que ha llegado de la fuente de plazas, cuando ya se conoce.
 * @returns la función que vuelve a calcular y pintar, para llamarla cuando llegue el recuento.
 */
function vigilarEstado(
	raiz: HTMLElement,
	pintar: (raiz: HTMLElement, estado: EstadoInscripcion) => void,
	obtenerDatos: () => DatosFuente = () => ({}),
): (() => void) | null {
	const evento = leerEvento(raiz);
	if (evento === null) {
		return null;
	}
	const actualizar = () => {
		const { recuento, estado } = obtenerDatos();
		pintar(raiz, calcularEstado(evento, new Date(), recuento, estado));
	};
	actualizar();
	window.setInterval(actualizar, INTERVALO_COMPROBACION_MS);
	return actualizar;
}

/** Un elemento que la página tiene que traer; si falta, es un fallo de la página, no del usuario. */
function elemento<T extends Element>(raiz: ParentNode, selector: string): T {
	const encontrado = raiz.querySelector<T>(selector);
	if (encontrado === null) {
		throw new Error(`Falta ${selector} en la página del evento.`);
	}
	return encontrado;
}

/** Escribe "N de M equips" o "Completa" en cada categoría. */
function pintarPlazas(bloque: HTMLElement, recuento: EquiposPorCategoria): void {
	const { textoOcupados = '', textoCompleta = '' } = elemento<HTMLElement>(bloque, '[data-textos]').dataset;

	bloque.querySelectorAll<HTMLElement>('[data-categoria]').forEach((bloqueCategoria) => {
		const id = bloqueCategoria.dataset.categoria ?? '';
		const maxEquipos = Number(bloqueCategoria.dataset.maxEquipos);
		const plazasCategoriaActual = plazasCategoria({ id, maxEquipos }, recuento[id]);
		elemento(bloqueCategoria, '[data-plazas]').textContent = plazasCategoriaActual.completa
			? textoCompleta
			: rellenar(textoOcupados, { n: recuento[id], max: maxEquipos });
		if (plazasCategoriaActual.completa) {
			// Categoría completa: sin botón de crear equipo (FR-078).
			bloqueCategoria.querySelector('[data-boto-categoria]')?.remove();
		}
	});
}

/**
 * Una línea de aviso en lugar de los números; el resto de la página sigue (FR-028). El aviso es una
 * región `role="status"` que ya estaba en la página, vacía: al rellenarla, los lectores de pantalla la anuncian.
 */
function pintarError(bloque: HTMLElement): void {
	const { textoError = '' } = elemento<HTMLElement>(bloque, '[data-textos]').dataset;
	elemento(bloque, '[data-error]').textContent = textoError;
}

/** Pide los datos de un evento a la fuente elegida. No lanza: un fallo vuelve como `error`. */
async function pedirPlazas(eventoId: string): Promise<ResultadoPlazas> {
	try {
		return await elegirFuente(ENTORNO_FUENTE, document).obtenerPlazas(eventoId);
	} catch (error) {
		// La fuente no lanza por contrato; si algo falla igualmente, la página sigue como estaba.
		console.error('No se han podido pedir las plazas.', error);
		return { tipo: 'error' };
	}
}

/**
 * Rellena el bloque de plazas de la página del evento. Si falta el recuento de alguna categoría,
 * no inventa un número: enseña el aviso de error.
 */
function pintarBloque(
	bloque: HTMLElement,
	evento: EventoParaCalcularEstado,
	resultado: ResultadoPlazas,
	datos: DatosFuente,
): void {
	if (resultado.tipo === 'sin-fuente') {
		// Sin fuente no sale nada, ni el segundo Inscriure's (FR-015). En el portal quedan los botones.
		if (!bloque.hasAttribute('data-conservar-sin-fuente')) {
			bloque.remove();
		}
		return;
	}
	if (resultado.tipo === 'ok') {
		const ids = evento.categorias.map((categoria) => categoria.id);
		if (import.meta.env.DEV && resultado.plazas.some((fila) => !ids.includes(fila.categoria))) {
			// Contrato de FuentePlazas: una categoría desconocida se ignora y se avisa en desarrollo.
			console.warn('Plazas con una categoría que el evento no tiene; se han ignorado.');
		}
	}
	if (datos.recuento === undefined) {
		pintarError(bloque);
		return;
	}
	pintarPlazas(bloque, datos.recuento);
}

/**
 * Pinta el estado de `raiz` (página del evento, tarjeta de la lista o franja de la portada) con las
 * fechas del YAML y, cuando responde la fuente de plazas, con lo que diga la base.
 */
function iniciar(raiz: HTMLElement, pintar: (raiz: HTMLElement, estado: EstadoInscripcion) => void): void {
	let datos: DatosFuente = {};
	const actualizar = vigilarEstado(raiz, pintar, () => datos);
	const evento = leerEvento(raiz);
	const bloque = raiz.querySelector<HTMLElement>('[data-plazas-evento]');
	// En la página del evento el `id` lo lleva el bloque de plazas; en la tarjeta y la franja, la raíz.
	const eventoId = bloque?.dataset.eventoId ?? raiz.dataset.eventoId;
	if (actualizar === null || evento === null || eventoId === undefined) {
		return;
	}
	void pedirPlazas(eventoId).then((resultado) => {
		const ids = evento.categorias.map((categoria) => categoria.id);
		datos = datosDeFuente(resultado, ids);
		if (bloque !== null) {
			pintarBloque(bloque, evento, resultado, datos);
		}
		if (datos.estado !== undefined) {
			pintarCierre(raiz, datos.estado.cierreEfectivo);
		}
		// Con todas las categorías llenas, el estado pasa a "completes" (FR-014).
		actualizar();
	});
}

// Una página de evento o, en la sección Eventos, una tarjeta por evento.
document.querySelectorAll<HTMLElement>('[data-evento]').forEach((raiz) => iniciar(raiz, pintarEstado));

const franja = document.querySelector<HTMLElement>('[data-franja-evento]');
if (franja) {
	iniciar(franja, pintarFranja);
}
