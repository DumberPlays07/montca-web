/**
 * Tests de `src/scripts/eventos-cliente.ts`: lo que cambia en la página de un evento, en sus tarjetas y en la franja de la
 * portada según la hora y lo que responda la fuente. Qué estado toca se prueba en `estado.test.ts`; aquí, que se pinte.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, describe, it, mock } from 'node:test';
import { Nodo, el, tic } from '../inscripciones/dom-falso.ts';

/**
 * El script está escrito para Vite: importa sin extensión y lee `import.meta.env`. Aquí se le da lo mismo en Node: la
 * extensión `.ts` a las rutas relativas y la fuente `prueba`, que lee los datos de la propia página.
 */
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
		return { ...modulo, source: String(modulo.source).replaceAll('import.meta.env', "({ PUBLIC_FUENTE_PLAZAS: 'prueba' })") };
	},
});

const EVENTO = 'torneig-prova';
const ABIERTAS = '2026-12-10T12:00:00+01:00';
const MINUTO = 60_000;

const datos = (infantil: number, juvenil: number, inscripcionesAbiertas = true, cierreEfectivo = '2026-12-20T23:59:59+01:00') => ({
	plazas: [
		{ categoria: 'infantil-cadet', equiposActuales: infantil },
		{ categoria: 'juvenil-senior', equiposActuales: juvenil },
	],
	estado: { inscripcionesAbiertas, cierreEfectivo },
});

const fechas = { 'data-apertura': '2026-11-25', 'data-cierre': '2026-12-20', 'data-cerrada-a-mano': 'false' };
const lineaEstado = () =>
	el(
		'p',
		{
			'data-estat': '',
			'data-estado': 'obertes',
			'data-texto-proximament': 'Obrin el 25/11',
			'data-texto-obertes': 'Obertes fins al 20/12',
			'data-texto-completes': 'Completes',
			'data-texto-tancades': 'Tancades',
			'data-plantilla-obertes': 'Obertes fins al {fecha}',
		},
		el('span', { 'data-texto-estat': '' }, 'Obertes fins al 20/12'),
	);
const categoria = (id: string, maximo: number) =>
	el(
		'section',
		{ 'data-categoria': id, 'data-max-equipos': String(maximo) },
		el('p', { 'data-plazas': '' }),
		el('a', { 'data-boto-categoria': '', href: '/crear-equip/' }),
	);

let ejecucion = 0;

/** Abre a la hora `ahora` una página con ficha, tarjeta y franja del mismo evento. `respuesta` es el JSON de la fuente. */
async function abrir(ahora: string, respuesta: unknown) {
	const bloque = el(
		'div',
		{ 'data-plazas-evento': '', 'data-evento-id': EVENTO },
		el('div', { 'data-textos': '', 'data-texto-ocupados': '{n} de {max} equips', 'data-texto-completa': 'Completa', 'data-texto-error': 'No es poden vore les places' }),
		el('p', { 'data-error': '', role: 'status' }),
		categoria('infantil-cadet', 6),
		categoria('juvenil-senior', 8),
	);
	const ficha = el('main', { 'data-evento': '', ...fechas }, lineaEstado(), el('a', { 'data-boto-inscripcio': '' }), el('section', { 'data-seccion-codigo': '' }), bloque);
	const franja = el(
		'a',
		{ 'data-franja-evento': '', 'data-evento-id': EVENTO, ...fechas },
		el('span', { 'data-plantilla-cierre': 'Fins al {fecha}' }, 'Fins al 20/12'),
		el('span', { 'data-categoria': 'infantil-cadet', 'data-max-equipos': '6' }),
		el('span', { 'data-categoria': 'juvenil-senior', 'data-max-equipos': '8' }),
	);
	const json = typeof respuesta === 'string' ? respuesta : JSON.stringify(respuesta);
	const fuente = respuesta === undefined ? [] : [el('script', { 'data-plazas-publicas': EVENTO }, json)];
	mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(ahora) });
	Object.assign(globalThis, {
		document: el('body', {}, ficha, franja, ...fuente),
		window: { setInterval: (funcion: () => void, ms: number) => setInterval(funcion, ms) },
	});
	ejecucion += 1;
	await import(`../../scripts/eventos-cliente.ts?ejecucion=${ejecucion}`);
	await tic();
	return {
		ficha,
		franja,
		estado: () => ficha.querySelector('[data-texto-estat]')!.textContent,
		plazas: () => ficha.querySelectorAll('[data-plazas]').map((nodo) => nodo.textContent),
		error: () => ficha.querySelector('[data-error]')!.textContent,
		oculto: (atributo: string) => ficha.querySelector(`[${atributo}]`)!.hidden,
		botonesDeCategoria: () => ficha.querySelectorAll('[data-boto-categoria]').filter((boton) => !boton.hidden).length,
	};
}

afterEach(() => mock.timers.reset());

describe('eventos en el navegador · con la fuente de plazas', () => {
	it('abiertas: pinta los equipos de cada categoría, los botones y la franja', async () => {
		const p = await abrir(ABIERTAS, datos(5, 2));
		assert.deepEqual(p.plazas(), ['5 de 6 equips', '2 de 8 equips']);
		assert.equal(p.estado(), 'Obertes fins al 20/12');
		assert.equal(p.oculto('data-boto-inscripcio'), false);
		assert.equal(p.botonesDeCategoria(), 2);
		assert.equal(p.franja.hidden, false);
		assert.equal(p.error(), '');
	});

	it('con una categoría completa quita solo su botón', async () => {
		const p = await abrir(ABIERTAS, datos(6, 2));
		assert.deepEqual(p.plazas(), ['Completa', '2 de 8 equips']);
		assert.equal(p.botonesDeCategoria(), 1);
		assert.equal(p.oculto('data-boto-inscripcio'), false);
	});

	it('con todas completas no se puede crear equipo, pero sí entrar con código', async () => {
		const p = await abrir(ABIERTAS, datos(6, 8));
		assert.equal(p.estado(), 'Completes');
		assert.equal(p.oculto('data-boto-inscripcio'), true);
		assert.equal(p.oculto('data-seccion-codigo'), false);
		assert.equal(p.franja.hidden, true);
	});

	it('cerradas desde el panel antes de la fecha: sin botones, sin código y sin franja', async () => {
		const p = await abrir(ABIERTAS, datos(5, 2, false));
		assert.equal(p.estado(), 'Tancades');
		assert.equal(p.oculto('data-boto-inscripcio'), true);
		assert.equal(p.oculto('data-seccion-codigo'), true);
		assert.equal(p.franja.hidden, true);
	});

	it('reabiertas con otro cierre: el estado y la franja nombran la fecha de la base, no la del YAML', async () => {
		const p = await abrir('2026-12-22T12:00:00+01:00', datos(5, 2, true, '2026-12-23T23:59:59+01:00'));
		assert.equal(p.estado(), 'Obertes fins al 23/12');
		assert.equal(p.franja.hidden, false);
		assert.equal(p.franja.querySelector('[data-plantilla-cierre]')!.textContent, 'Fins al 23/12');
	});
});

describe('eventos en el navegador · si la fuente falla o no hay', () => {
	for (const [caso, respuesta] of [
		['un JSON roto', '{'],
		['falta una categoría', { ...datos(5, 2), plazas: datos(5, 2).plazas.slice(0, 1) }],
	] as const) {
		it(`con ${caso} avisa, no inventa números y el estado sale de las fechas`, async () => {
			const p = await abrir(ABIERTAS, respuesta);
			assert.equal(p.error(), 'No es poden vore les places');
			assert.deepEqual(p.plazas(), ['', '']);
			assert.equal(p.estado(), 'Obertes fins al 20/12');
			assert.equal(p.oculto('data-boto-inscripcio'), false);
		});
	}

	it('sin fuente quita el bloque de plazas y deja lo demás', async () => {
		const p = await abrir(ABIERTAS, undefined);
		assert.equal(p.ficha.querySelector('[data-plazas-evento]'), null);
		assert.equal(p.estado(), 'Obertes fins al 20/12');
	});
});

describe('eventos en el navegador · con el paso del tiempo', () => {
	it('con la página abierta, a medianoche del cierre pasan a cerradas sin recargar', async () => {
		const p = await abrir('2026-12-20T23:59:30+01:00', datos(5, 2));
		assert.equal(p.estado(), 'Obertes fins al 20/12');
		mock.timers.tick(MINUTO);
		assert.equal(p.estado(), 'Tancades');
		assert.equal(p.oculto('data-boto-inscripcio'), true);
		assert.equal(p.franja.hidden, true);
	});

	it('antes de abrir dice cuándo abren y no enseña el botón', async () => {
		const p = await abrir('2026-11-20T12:00:00+01:00', undefined);
		assert.equal(p.estado(), 'Obrin el 25/11');
		assert.equal(p.oculto('data-boto-inscripcio'), true);
	});
});
