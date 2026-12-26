/**
 * Tests de `src/scripts/mapa-mariola-cliente.ts`: abrir y cerrar la viñeta de un destino y la ficha de un pico, el foco y que
 * ni el panel ni la barra inferior tapen lo elegido. Dónde se coloca la tarjeta se prueba en `mapa.test.ts`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Nodo, el } from './inscripciones/dom-falso.ts';

const ALTO_VENTANA = 375;
const ALTO_BARRA = 64;
const ALTO_CABECERA = 56;

type Medidas = { left?: number; top?: number; width?: number; height?: number };

/** Al `Nodo` de las pruebas le faltan las medidas, `style` y `contains`, que solo usa el mapa. */
function medir(nodo: Nodo, medidas: Medidas = {}): Nodo {
	const { left = 0, top = 0, width = 0, height = 0 } = medidas;
	const estilos = new Map<string, string>();
	return Object.assign(nodo, {
		offsetWidth: width,
		offsetHeight: height,
		getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }),
		style: { setProperty: (nombre: string, valor: string) => estilos.set(nombre, valor), getPropertyValue: (nombre: string) => estilos.get(nombre) ?? '' },
		contains: (otro: Nodo) => otro === nodo || nodo.querySelectorAll(otro.etiqueta).includes(otro),
	});
}

const panel = (atributo: string, id: string, alto: number, ...hijos: Nodo[]) => {
	const nodo = medir(el('div', { id, [atributo]: '' }, ...hijos, el('button', { 'data-cerrar': '' })), { width: 288, height: alto });
	nodo.hidden = true;
	return nodo;
};

let ejecucion = 0;

/**
 * Pone el mapa en la página y ejecuta el script. Con `tarjeta` la viñeta va junto al punto (escritorio y móvil apaisado);
 * sin ella es el panel fijo del móvil. `topBoton` y `topCaja` son la altura del botón y del mapa en la ventana.
 */
async function abrirMapa({ tarjeta = true, topBoton = 100, topCaja = 0, altoPanel = 250, barra = ALTO_BARRA, desliza = false } = {}) {
	const zona = { left: 300, top: topBoton, width: 44, height: 44 };
	const datos = { 'data-lugar': 'Montcabrer', 'data-altura': '1.390 m', 'data-titulo': 'Repte 5 Cims', 'data-frase': 'Cinc cims.', 'data-destino': 'repte' };
	const boton = medir(el('a', { class: 'boton', href: '/repte-5-cims/', ...datos }), zona);
	const otro = medir(el('a', { class: 'boton', href: '/qui-som/', 'data-lugar': 'Cocentaina', 'data-titulo': 'Qui som', 'data-destino': 'quiSom' }), zona);
	const pico = medir(el('span', { class: 'pico', 'data-nombre': 'Alt de la Reja', 'data-altura': '1.128 m' }), zona);
	const enlace = el('a', { 'data-vineta-enlace': '', 'data-conector': 'a', href: '/' }, el('span', { 'data-vineta-solo-lector': '' }));
	const vineta = panel(
		'data-vineta',
		'vineta-mapa',
		altoPanel,
		el('span', { 'data-vineta-lugar': '' }),
		el('span', { 'data-vineta-con-altura': '' }, el('span', { 'data-vineta-altura': '' })),
		el('span', { 'data-vineta-titulo': '' }),
		el('p', { 'data-vineta-frase': '' }),
		enlace,
	);
	const ficha = panel('data-ficha', 'ficha-mapa', altoPanel, el('span', { 'data-ficha-nombre': '' }), el('span', { class: 'con-altura' }, el('span', { 'data-ficha-altura': '' })));
	const pista = el('p', { 'data-pista': '' });
	pista.hidden = true;
	const marco = Object.assign(el('div', { 'data-marco': '', 'data-centro-x': '76' }, boton, otro, pico), {
		scrollLeft: 0,
		clientWidth: 375,
		scrollWidth: desliza ? 1000 : 375,
	});
	const caja = medir(el('div', { 'data-caja': '' }, marco, pista, vineta, ficha), { top: topCaja, width: 896, height: 500 });
	const barraInferior = medir(el('nav', { class: 'barra-inferior' }), { height: barra });
	const pagina = el('body', {}, el('div', { 'data-mapa-mariola': '', class: 'mapa' }, caja), barraInferior);
	const subidas: number[] = [];
	// `href` no está en el `Nodo`.
	Object.defineProperty(enlace, 'href', { get: () => enlace.getAttribute('href'), set: (valor: string) => enlace.setAttribute('href', valor) });
	Object.assign(globalThis, {
		Node: Nodo,
		document: pagina,
		getComputedStyle: () => ({ bottom: `${ALTO_BARRA}px`, display: '' }),
		window: {
			innerHeight: ALTO_VENTANA,
			matchMedia: () => ({ matches: tarjeta, addEventListener() {} }),
			addEventListener() {},
			scrollBy: ({ top }: { top: number }) => subidas.push(top),
		},
	});
	Nodo.enfocado = null;
	ejecucion += 1;
	await import(`../scripts/mapa-mariola-cliente.ts?ejecucion=${ejecucion}`);
	return { pagina, caja, marco, pista, boton, otro, pico, vineta, ficha, enlace, subidas, texto: (selector: string) => caja.querySelector(selector)!.textContent };
}

/** Un clic, y si el script ha anulado que el navegador siga el enlace. */
function pulsar(nodo: Nodo, extra: Record<string, unknown> = {}): boolean {
	let anulado = false;
	nodo.emitir('click', { ...extra, preventDefault: () => (anulado = true) });
	return anulado;
}

describe('mapa de Mariola · viñeta de un destino', () => {
	it('al pulsar un destino abre la viñeta con sus datos, su enlace y el foco', async () => {
		const p = await abrirMapa();
		assert.equal(pulsar(p.boton), true, 'el clic no sigue el enlace');
		assert.equal(p.vineta.hidden, false);
		assert.equal(p.texto('[data-vineta-lugar]'), 'Montcabrer');
		assert.equal(p.texto('[data-vineta-altura]'), '1.390 m');
		assert.equal(p.texto('[data-vineta-frase]'), 'Cinc cims.');
		assert.equal(p.enlace.getAttribute('href'), '/repte-5-cims/');
		assert.equal(p.texto('[data-vineta-solo-lector]').trim(), 'a Repte 5 Cims');
		assert.equal(p.boton.getAttribute('aria-expanded'), 'true');
		assert.equal(Nodo.enfocado, p.vineta);
	});

	it('con Ctrl, Cmd, Mayús o Alt deja que el navegador abra el enlace', async () => {
		const p = await abrirMapa();
		for (const tecla of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) {
			assert.equal(pulsar(p.boton, { [tecla]: true }), false, tecla);
		}
		assert.equal(p.vineta.hidden, true);
	});

	it('al pasar a otro destino cambia los datos y solo queda uno abierto', async () => {
		const p = await abrirMapa();
		pulsar(p.boton);
		pulsar(p.otro);
		assert.equal(p.texto('[data-vineta-lugar]'), 'Cocentaina');
		assert.equal(p.caja.querySelector('[data-vineta-con-altura]')!.hidden, true, 'sin altura no se enseña el hueco');
		assert.equal(p.boton.getAttribute('aria-expanded'), 'false');
		assert.equal(p.otro.getAttribute('aria-expanded'), 'true');
	});

	it('se cierra con la X, con Escape, con otro clic en el punto y con un clic fuera; el foco vuelve al punto', async () => {
		const p = await abrirMapa();
		const cierres: Record<string, () => void> = {
			x: () => pulsar(p.vineta.querySelector('[data-cerrar]')!),
			escape: () => p.pagina.emitir('keydown', { key: 'Escape' }),
			punto: () => pulsar(p.boton),
			fuera: () => pulsar(p.marco),
		};
		for (const [nombre, cerrar] of Object.entries(cierres)) {
			pulsar(p.boton);
			assert.equal(p.vineta.hidden, false, nombre);
			cerrar();
			assert.equal(p.vineta.hidden, true, nombre);
			assert.equal(Nodo.enfocado, p.boton, nombre);
			assert.equal(p.boton.getAttribute('aria-expanded'), 'false', nombre);
		}
	});

	it('un clic dentro de la viñeta no la cierra', async () => {
		const p = await abrirMapa();
		pulsar(p.boton);
		pulsar(p.vineta.querySelector('p')!);
		assert.equal(p.vineta.hidden, false);
	});
});

describe('mapa de Mariola · ficha de un pico', () => {
	it('el pico pasa a ser un botón con nombre y se abre con Intro y con la barra espaciadora', async () => {
		const p = await abrirMapa();
		assert.equal(p.pico.getAttribute('role'), 'button');
		assert.equal(p.pico.getAttribute('tabindex'), '0');
		assert.equal(p.pico.getAttribute('aria-label'), 'Alt de la Reja, 1.128 m');
		for (const key of ['Enter', ' ']) {
			p.pico.emitir('keydown', { key });
			assert.equal(p.ficha.hidden, false, key);
			assert.equal(p.vineta.hidden, true, key);
			assert.equal(p.texto('[data-ficha-nombre]'), 'Alt de la Reja');
			p.pagina.emitir('keydown', { key: 'Escape' });
		}
	});
});

describe('mapa de Mariola · un solo panel', () => {
	it('al pasar de un destino a un pico, y al revés, nunca quedan los dos a la vista', async () => {
		const p = await abrirMapa();
		pulsar(p.boton);
		pulsar(p.pico);
		assert.deepEqual([p.vineta.hidden, p.ficha.hidden], [true, false]);
		pulsar(p.boton);
		assert.deepEqual([p.vineta.hidden, p.ficha.hidden], [false, true]);
	});
});

/** Aire que puede quedar entre la tarjeta y la cabecera o la barra inferior. */
const AIRE_MAXIMO = 4;

/** Dónde se ve la tarjeta en la ventana al acabar, tanto si se ha colocado ahí como si ha subido la página. */
function tarjetaEnPantalla(p: Awaited<ReturnType<typeof abrirMapa>>): { arriba: number; abajo: number } {
	const estilo = (p.vineta as unknown as HTMLElement).style.getPropertyValue('--vineta-arriba');
	const subido = p.subidas.reduce((total, subida) => total + subida, 0);
	const arriba = (p.caja as unknown as HTMLElement).getBoundingClientRect().top + Number.parseFloat(estilo) - subido;
	return { arriba, abajo: arriba + (p.vineta as unknown as HTMLElement).offsetHeight };
}

describe('mapa de Mariola · que nada tape lo elegido', () => {
	it('móvil apaisado: si la barra inferior tapa la tarjeta, la deja entera justo encima de la barra', async () => {
		// El botón está cerca del borde de arriba del mapa: la tarjeta empieza en ese borde, a 200 px.
		const p = await abrirMapa({ topCaja: 200, topBoton: 250 });
		pulsar(p.boton);
		const { arriba, abajo } = tarjetaEnPantalla(p);
		const barra = ALTO_VENTANA - ALTO_BARRA;
		assert.ok(abajo <= barra && abajo >= barra - AIRE_MAXIMO, `abajo: ${abajo}`);
		assert.ok(arriba >= ALTO_CABECERA, `arriba: ${arriba}`);
	});

	it('si la tarjeta no cabe entera, llega solo hasta la cabecera: la X no queda tapada', async () => {
		const p = await abrirMapa({ topCaja: 100, topBoton: 150, altoPanel: 300 });
		pulsar(p.boton);
		const { arriba } = tarjetaEnPantalla(p);
		assert.ok(arriba >= ALTO_CABECERA && arriba <= ALTO_CABECERA + AIRE_MAXIMO, `arriba: ${arriba}`);
	});

	it('si la tarjeta cabe, la página no se mueve', async () => {
		const p = await abrirMapa({ topBoton: 100 });
		pulsar(p.boton);
		assert.deepEqual(p.subidas, []);
	});

	it('móvil en vertical: si el panel fijo tapa el punto, sube la página para dejarlo a la vista', async () => {
		const p = await abrirMapa({ tarjeta: false, topBoton: 150 });
		pulsar(p.boton);
		assert.equal(p.subidas.length, 1);
		assert.ok(p.subidas[0]! > 0);
	});
});

describe('mapa de Mariola · deslizar en el móvil', () => {
	it('si no cabe, empieza centrado con el aviso, que se quita al deslizar', async () => {
		const p = await abrirMapa({ desliza: true });
		assert.equal(p.marco.scrollLeft, 0.76 * 1000 - 375 / 2);
		assert.equal(p.pista.hidden, false);
		p.marco.scrollLeft -= 100;
		p.marco.emitir('scroll');
		assert.equal(p.pista.hidden, true);
	});

	it('si cabe entero, no enseña el aviso', async () => {
		const p = await abrirMapa();
		assert.equal(p.pista.hidden, true);
	});
});
