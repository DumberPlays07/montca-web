/**
 * Evento terminado en el navegador (FR-004): a las 00:00 de Madrid del día siguiente a la última jornada, la ficha pasa a
 * «Finalitzat» sin menús ni botones y la tarjeta sale de la lista, sin volver a publicar. El cálculo, en `estado.test.ts`.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, describe, it, mock } from 'node:test';
import { type Nodo, el, tic } from '../inscripciones/dom-falso.ts';

// El script está escrito para Vite: importa sin extensión y lee `import.meta.env`. Aquí, sin fuente de plazas.
registerHooks({
	resolve(ruta, contexto, siguiente) {
		const sinExtension = ruta.startsWith('.') && !/\.\w+(\?.*)?$/.test(ruta);
		return siguiente(sinExtension ? `${ruta}.ts` : ruta, contexto);
	},
	load(url, contexto, siguiente) {
		const modulo = siguiente(url, contexto);
		if (!url.includes('/scripts/eventos-cliente.ts')) {
			return modulo;
		}
		return { ...modulo, source: String(modulo.source).replaceAll('import.meta.env', "({ PUBLIC_FUENTE_PLAZAS: 'ninguna' })") };
	},
});

const MINUTO = 60_000;
const FIN_TORNEO = '2027-01-03';

const fechas = (fin: string) => ({
	'data-evento': '',
	'data-apertura': '2026-11-25T00:00:00+01:00',
	'data-cierre': '2026-12-23T23:59:00+01:00',
	'data-cerrada-a-mano': 'false',
	'data-fin': fin,
});
const lineaEstado = () =>
	el(
		'p',
		{ 'data-estat': '', 'data-estado': 'tancades', 'data-texto-obertes': 'Obertes', 'data-texto-tancades': 'Tancades', 'data-texto-finalitzat': 'Finalitzat' },
		el('span', { 'data-texto-estat': '' }, 'Tancades'),
	);
const tarjeta = (fin: string) => el('li', { 'data-tarjeta-evento': '' }, el('article', fechas(fin), lineaEstado()));

let ejecucion = 0;

/** Abre a la hora `ahora` una ficha y una lista con una tarjeta por cada última jornada de `finales`. */
async function abrir(ahora: string, finales = [FIN_TORNEO]) {
	const menus = el('section', { 'data-oculto-al-finalizar': '' });
	const boton = el('div', { 'data-boto-inscripcio': '' });
	const codigo = el('section', { 'data-seccion-codigo': '' });
	const ficha = el('main', fechas(FIN_TORNEO), lineaEstado(), boton, menus, codigo);
	const tarjetas = finales.map(tarjeta);
	const lista = el('ul', { 'data-lista-eventos': '' }, ...tarjetas);
	const sinEventos = el('div', { 'data-sin-eventos': '' });
	sinEventos.hidden = true;
	mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(ahora) });
	Object.assign(globalThis, {
		document: el('body', {}, ficha, lista, sinEventos),
		window: { setInterval: (funcion: () => void, ms: number) => setInterval(funcion, ms) },
	});
	ejecucion += 1;
	await import(`../../scripts/eventos-cliente.ts?terminado=${ejecucion}`);
	await tic();
	const estado = (nodo: Nodo) => nodo.querySelector('[data-texto-estat]')!.textContent;
	return { estado: () => estado(ficha), menus, boton, codigo, tarjetas, lista, sinEventos };
}

afterEach(() => mock.timers.reset());

describe('evento terminado en el navegador', () => {
	for (const ahora of ['2026-12-26T12:00:00+01:00', '2026-12-27T11:00:00+01:00', '2026-12-30T12:00:00+01:00', '2027-01-03T23:59:00+01:00']) {
		it(`${ahora}: todavía no; cerradas, con menús y en la lista`, async () => {
			const p = await abrir(ahora);
			assert.equal(p.estado(), 'Tancades');
			assert.equal(p.menus.hidden, false);
			assert.equal(p.tarjetas[0]!.hidden, false);
			assert.equal(p.lista.hidden, false);
			assert.equal(p.sinEventos.hidden, true);
		});
	}

	it('a las 00:01 del 4/1: finalizado, sin menús, sin inscripción y con el mensaje de sin eventos', async () => {
		const p = await abrir('2027-01-04T00:01:00+01:00');
		assert.equal(p.estado(), 'Finalitzat');
		assert.equal(p.menus.hidden, true);
		assert.equal(p.boton.hidden, true);
		assert.equal(p.codigo.hidden, true);
		assert.equal(p.tarjetas[0]!.hidden, true);
		assert.equal(p.lista.hidden, true);
		assert.equal(p.sinEventos.hidden, false);
	});

	it('con la página abierta cambia sola al pasar la medianoche', async () => {
		const p = await abrir('2027-01-03T23:59:30+01:00');
		assert.equal(p.estado(), 'Tancades');
		mock.timers.tick(MINUTO);
		assert.equal(p.estado(), 'Finalitzat');
		assert.equal(p.menus.hidden, true);
		assert.equal(p.sinEventos.hidden, false);
	});

	it('si queda otro evento, solo sale el terminado y no hay mensaje', async () => {
		const p = await abrir('2027-01-04T00:01:00+01:00', [FIN_TORNEO, '2027-03-20']);
		assert.deepEqual(p.tarjetas.map((nodo) => nodo.hidden), [true, false]);
		assert.equal(p.lista.hidden, false);
		assert.equal(p.sinEventos.hidden, true);
	});
});
