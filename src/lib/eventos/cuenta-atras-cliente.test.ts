/**
 * Tests de `src/scripts/cuenta-atras-cliente.ts`: lo que cambia en la portada mientras está abierta. El cálculo y los
 * textos se prueban en `cuenta-atras.test.ts`; aquí, que se pinten, cada cuánto y que la cuenta se pare al acabar el evento.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { t } from '../../components/textos-portada.ts';
import { Nodo, el } from '../inscripciones/dom-falso.ts';

const SEGUNDO = 1_000;
const MINUTO = 60 * SEGUNDO;
const CASILLAS = ['dias', 'horas', 'minutos', 'segundos'];

let ejecucion = 0;

/** Abre la portada a la hora `ahora` y ejecuta el script; cada importación lleva otra dirección para que arranque de cero. */
async function abrirPortada(ahora: string, opciones: { sinEvento?: boolean; movimientoReducido?: boolean } = {}) {
	const fechas = { 'data-inicio': '2026-12-27', 'data-fin': '2027-01-03' };
	const pieza = el(
		'a',
		{ 'data-cuenta-atras': '', 'data-lang': 'ca', href: '/esdeveniments/', ...(opciones.sinEvento ? {} : fechas) },
		el('span', { 'data-marca': '' }, 'Montca Sports'),
		el('span', { 'data-nombre-evento': '' }, 'Torneig'),
		el('span', { 'data-frase': '' }),
		el('span', { 'data-valor': '' }),
		...CASILLAS.map((clave) => el('span', { 'data-casilla': clave }, '--')),
		el('span', { 'data-detalle': '' }, 'del build'),
	);
	const pagina = el('body', {}, pieza) as Nodo & { hidden: boolean };
	const ajuste = { matches: opciones.movimientoReducido ?? false, avisar: () => {}, addEventListener: (_: string, f: () => void) => (ajuste.avisar = f) };
	mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(ahora) });
	Object.assign(globalThis, {
		document: pagina,
		window: {
			matchMedia: () => ajuste,
			setInterval: (funcion: () => void, ms: number) => setInterval(funcion, ms),
			clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
		},
	});
	ejecucion += 1;
	await import(`../../scripts/cuenta-atras-cliente.ts?ejecucion=${ejecucion}`);
	return {
		pagina,
		pieza,
		ajuste,
		texto: (nombre: string) => pieza.querySelector(`[data-${nombre}]`)!.textContent,
		casillas: () => CASILLAS.map((clave) => pieza.querySelector(`[data-casilla="${clave}"]`)!.textContent).join(':'),
	};
}

afterEach(() => mock.timers.reset());

describe('cuenta atrás de la portada en el navegador', () => {
	it('al abrir pinta la cuenta de ese momento, no la del día en que se construyó la web', async () => {
		// 26/12 a las 22:58:30 en Madrid: falta 1 h, 1 min y 30 s para el 27/12.
		const p = await abrirPortada('2026-12-26T21:58:30Z');
		assert.equal(p.pieza.dataset.tipo, 'cuenta');
		assert.equal(p.casillas(), '00:01:01:30');
		assert.equal(p.texto('frase'), t('ca', 'cuentaFaltaMenysDUnDia'));
		assert.ok(p.texto('detalle').includes('27/12'));
	});

	it('baja cada segundo y al llegar a cero dice que es hoy', async () => {
		const p = await abrirPortada('2026-12-26T22:59:58Z');
		assert.equal(p.casillas(), '00:00:00:02');
		mock.timers.tick(SEGUNDO);
		assert.equal(p.casillas(), '00:00:00:01');
		mock.timers.tick(SEGUNDO);
		assert.equal(p.pieza.dataset.tipo, 'hoy');
		assert.equal(p.texto('valor'), t('ca', 'cuentaHui'));
	});

	it('con movimiento reducido solo se actualiza cada minuto', async () => {
		const p = await abrirPortada('2026-12-26T21:58:30Z', { movimientoReducido: true });
		mock.timers.tick(MINUTO - SEGUNDO);
		assert.equal(p.casillas(), '00:01:01:30');
		mock.timers.tick(SEGUNDO);
		assert.equal(p.casillas(), '00:01:00:30');
	});

	it('si se activa el movimiento reducido con la página abierta, cambia el ritmo', async () => {
		const p = await abrirPortada('2026-12-26T21:58:30Z');
		p.ajuste.matches = true;
		p.ajuste.avisar();
		mock.timers.tick(10 * SEGUNDO);
		assert.equal(p.casillas(), '00:01:01:30');
	});

	it('al volver a la pestaña se pone al día sin esperar al siguiente aviso', async () => {
		const p = await abrirPortada('2026-12-26T21:58:30Z', { movimientoReducido: true });
		mock.timers.tick(20 * SEGUNDO);
		p.pagina.hidden = true;
		p.pagina.emitir('visibilitychange');
		assert.equal(p.casillas(), '00:01:01:30', 'escondida no hace nada');
		p.pagina.hidden = false;
		p.pagina.emitir('visibilitychange');
		assert.equal(p.casillas(), '00:01:01:10');
	});

	it('entre las dos jornadas sigue en marcha', async () => {
		const p = await abrirPortada('2026-12-30T10:00:00Z');
		assert.equal(p.pieza.dataset.tipo, 'en-curso');
		assert.equal(p.texto('valor'), t('ca', 'cuentaEnMarxa'));
		assert.equal(p.pieza.getAttribute('href'), '/esdeveniments/');
	});

	it('cuando termina el evento quita el nombre y el enlace, y se para', async () => {
		// 3/1 a las 23:59:59 en Madrid, el último segundo de la última jornada.
		const p = await abrirPortada('2027-01-03T22:59:59Z');
		assert.equal(p.pieza.dataset.tipo, 'en-curso');
		mock.timers.tick(SEGUNDO);
		assert.equal(p.texto('valor'), t('ca', 'cuentaProperament'));
		assert.equal(p.texto('marca'), t('ca', 'cuentaMarcaFija'));
		assert.equal(p.pieza.querySelector('[data-nombre-evento]'), null);
		assert.equal(p.pieza.getAttribute('href'), null);
		p.pieza.querySelector('[data-valor]')!.textContent = 'parada';
		mock.timers.tick(MINUTO);
		assert.equal(p.texto('valor'), 'parada', 'ya no hay nada que recalcular');
	});

	it('sin evento deja lo que trae la página', async () => {
		const p = await abrirPortada('2026-12-26T21:58:30Z', { sinEvento: true });
		assert.equal(p.texto('detalle'), 'del build');
		assert.equal(p.pieza.dataset.tipo, undefined);
	});
});
