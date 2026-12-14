/**
 * El panel del capitán y «He perdut l'enllaç del panell» en el navegador (T192, US20, FR-073 a FR-075, diseno.md S7 y P),
 * con el DOM mínimo de `dom-falso.ts`.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { iniciarPanelCapitan, iniciarRecuperarEnlace, type RespuestaApi } from '../../scripts/inscripciones-cliente.ts';
import { Nodo, el, tic } from './dom-falso.ts';

const TOKEN = 'GestionPanelRayos00001';
const OTRO_TOKEN = 'GestionPanelRayos00002';

before(() => {
	(globalThis as Record<string, unknown>).HTMLElement = Nodo;
});

function respuestaPanel(cambios: Record<string, unknown> = {}): RespuestaApi {
	return {
		ok: true,
		equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior', estado: 'creado', codigo: '004217', enlaceInvitacion: 'https://montca.example/inscripcio/equip/#t=INV' },
		cierreEfectivo: '2026-12-20T22:59:00Z',
		inscripcionesAbiertas: true,
		jugadores: [
			{ nombre: 'Marta García', estado: 'pagado' },
			{ nombre: 'Pau Llinares', estado: 'inscrito_pendiente_pago' },
			{ nombre: '<b>Joan</b>', estado: 'inscrito_pendiente_pago' },
			{ nombre: 'Laia Soler', estado: 'pendiente_verificacion' },
		],
		minimo: 5,
		maximo: 12,
		faltanParaMinimo: 2,
		plazasLibres: 9,
		...cambios,
	};
}

/** Los datos de una línea: el punto que los separa lo pone el CSS (Floating Dot Rule), no el texto. */
function datos(linea: Nodo): string[] {
	assert.equal(linea.textContent.includes('·'), false);
	return linea.querySelectorAll('.dato').map((dato) => dato.textContent);
}

function panel() {
	const pantalla = (id: string, ...hijos: Nodo[]) => el('section', { id }, el('h1', { id: `${id}-titulo` }), ...hijos);
	const fila = (estado: string) =>
		el('template', { 'data-plantilla-jugador': estado }, el('li', {}, el('span', { 'data-nombre': '' }), el('span', {}, `estado:${estado}`)));
	const raiz = el(
		'div',
		{ 'data-panel-capitan': '', 'data-idioma': 'ca', 'data-torneo': 'Torneig', 'data-categorias': JSON.stringify([{ id: 'juvenil-senior', nombre: 'Juvenil/Sènior' }]) },
		el('header', { 'data-cabecera-equipo': '' }, el('h1', { 'data-equipo-nombre': '' }, 'Carregant')),
		el('div', { 'data-estado-carga': '' }),
		el(
			'div',
			{ 'data-panel-contenido': '' },
			el('p', { 'data-equipo-categoria': '' }),
			el('p', { 'data-estat': '', 'data-texto-tancades': 'Inscripcions tancades', 'data-plantilla-obertes': 'Obertes fins al {fecha}' }, el('span', { 'data-texto-estat': '' })),
			el('h2', { 'data-estado-titulo': '' }),
			el('p', { 'data-estado-frase': '' }),
			el('div', {}, ...Array.from({ length: 12 }, () => el('span', { 'data-marca': '' }))),
			el('p', { 'data-marcador-texto': '' }),
			el('p', { 'data-resumen': '' }),
			el('ul', { 'data-lista-jugadores': '' }),
			el('p', { 'data-sin-jugadores': '' }),
			el('p', { 'data-nota-pendiente': '' }),
			...['pagado', 'inscrito_pendiente_pago', 'pendiente_verificacion'].map(fila),
			el(
				'section',
				{ 'data-seccion-compartir': '' },
				el('div', { 'data-bloque-compartir': '', 'data-mensaje-compartir': '' }, el('p', { 'data-enlace-invitacion': '' }), el('span', { 'data-codigo-grupo': '1' }), el('span', { 'data-codigo-grupo': '2' })),
			),
			el('p', { 'data-sin-plazas': '' }),
		),
		pantalla('gestion-enlace-no-valido'),
		pantalla('gestion-servicio-caido', el('button', { 'data-reintentar': '' })),
	);
	Nodo.raiz = raiz;
	Nodo.enfocado = null;
	return raiz;
}

async function abrir(hash: string, ...respuestas: RespuestaApi[]) {
	const raiz = panel();
	const llamadas: Array<{ ruta: string; cuerpo: object }> = [];
	const escuchas: Array<() => void> = [];
	const ventana = {
		location: { hash, origin: 'https://montca.example' },
		addEventListener: (_: string, funcion: () => void) => void escuchas.push(funcion),
	};
	iniciarPanelCapitan(raiz as never, {
		cliente: {
			llamar: async (ruta, cuerpo) => {
				llamadas.push({ ruta, cuerpo });
				return respuestas[Math.min(llamadas.length, respuestas.length) - 1]!;
			},
		},
		ventana,
	});
	await tic();
	const uno = (selector: string) => raiz.querySelector(selector)!;
	const texto = (selector: string) => uno(selector).textContent;
	return { raiz, uno, texto, llamadas, ventana, cambiarHash: async (nuevo: string) => { ventana.location.hash = nuevo; escuchas.forEach((f) => f()); await tic(); } };
}

describe('panel del capitán', () => {
	it('pide el panel con el token de #g= y lo pinta', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel());
		assert.deepEqual(p.llamadas, [{ ruta: '/api/gestion/panel', cuerpo: { token: TOKEN, idioma: 'ca' } }]);
		assert.equal(p.uno('[data-panel-contenido]').hidden, false);
		assert.equal(p.uno('[data-estado-carga]').hidden, true);
		assert.equal(p.texto('[data-equipo-nombre]'), 'Los Rayos');
		assert.equal(p.texto('[data-equipo-categoria]'), 'Juvenil/Sènior');
		assert.equal(p.texto('[data-texto-estat]'), 'Obertes fins al 20/12');
		assert.equal(p.texto('[data-estado-titulo]'), 'Equip creat');
		assert.equal(p.texto('[data-estado-frase]'), 'Falten 2 jugadors per a arribar al mínim de 5.');
		assert.deepEqual(datos(p.uno('[data-marcador-texto]')), ['3 de 12', 'mínim 5']);
		assert.deepEqual(datos(p.uno('[data-resumen]')), ['1 pagat', '2 pendents de pagament', '1 pendent de verificació']);
		assert.equal(p.uno('[data-nota-pendiente]').hidden, false);
		assert.equal(p.uno('[data-sin-jugadores]').hidden, true);
		assert.equal(p.uno('[data-sin-plazas]').hidden, true);
		assert.equal(p.uno('[data-seccion-compartir]').hidden, false);
		const filas = p.uno('[data-lista-jugadores]').hijos;
		assert.deepEqual(filas.map((f) => f.textContent), [
			'Marta Garcíaestado:pagado',
			'Pau Llinaresestado:inscrito_pendiente_pago',
			'<b>Joan</b>estado:inscrito_pendiente_pago',
			'Laia Solerestado:pendiente_verificacion',
		]);
	});

	it('el marcador: una marca por plaza, rellenas las que cuentan y el mínimo señalado', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel({ maximo: 10 }));
		const marcas = p.raiz.querySelectorAll('[data-marca]');
		assert.equal(marcas.filter((m) => !m.hidden).length, 10);
		assert.deepEqual(marcas.map((m) => m.getAttribute('data-ocupada') !== null).slice(0, 4), [true, true, true, false]);
		assert.deepEqual(marcas.flatMap((m, i) => (m.getAttribute('data-minimo') !== null ? [i] : [])), [4]);
	});

	it('rellena el bloque de compartir sin el enlace de gestión (D3)', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel());
		assert.equal(p.texto('[data-enlace-invitacion]'), 'https://montca.example/inscripcio/equip/#t=INV');
		assert.equal(p.texto('[data-codigo-grupo="1"]'), '004');
		assert.equal(p.texto('[data-codigo-grupo="2"]'), '217');
		const mensaje = p.uno('[data-bloque-compartir]').getAttribute('data-mensaje-compartir')!;
		assert.match(mensaje, /Los Rayos/);
		assert.match(mensaje, /004217/);
		assert.equal(p.raiz.volcado().includes(TOKEN), false, 'el token de gestión no se escribe en la página');
	});

	it('inscrito: «Equip inscrit» y las plazas que quedan', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel({ equipo: { ...(respuestaPanel() as any).equipo, estado: 'inscrito' }, plazasLibres: 7 }));
		assert.equal(p.texto('[data-estado-titulo]'), 'Equip inscrit');
		assert.equal(p.texto('[data-estado-frase]'), 'Queden 7 places de 12');
		assert.equal(p.uno('[data-estado-frase]').hidden, false);
	});

	it('completo: «Equip complet» y sin bloque de compartir', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel({ equipo: { ...(respuestaPanel() as any).equipo, estado: 'completo' }, plazasLibres: 0 }));
		assert.equal(p.texto('[data-estado-titulo]'), 'Equip complet');
		assert.equal(p.uno('[data-seccion-compartir]').hidden, true);
		assert.equal(p.uno('[data-sin-plazas]').hidden, true);
	});

	it('cerradas: lo dice, quita el compartir y deja la lista', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel({ inscripcionesAbiertas: false }));
		assert.equal(p.texto('[data-texto-estat]'), 'Inscripcions tancades');
		assert.equal(p.uno('[data-seccion-compartir]').hidden, true);
		assert.equal(p.uno('[data-sin-plazas]').hidden, false);
		assert.equal(p.uno('[data-lista-jugadores]').hijos.length, 4);
	});

	it('sin jugadores: el aviso, sin resumen ni nota', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel({ jugadores: [], faltanParaMinimo: 5, plazasLibres: 12 }));
		assert.equal(p.uno('[data-sin-jugadores]').hidden, false);
		assert.equal(p.uno('[data-resumen]').hidden, true);
		assert.equal(p.uno('[data-nota-pendiente]').hidden, true);
		assert.deepEqual(datos(p.uno('[data-marcador-texto]')), ['0 de 12', 'mínim 5']);
	});

	it('sin token con forma: enlace no válido, sin preguntar', async () => {
		for (const hash of ['', '#g=corto', `#t=${TOKEN}`]) {
			const p = await abrir(hash, respuestaPanel());
			assert.equal(p.llamadas.length, 0, hash);
			assert.equal(p.uno('#gestion-enlace-no-valido').hidden, false);
			assert.equal(p.uno('[data-cabecera-equipo]').hidden, true);
			assert.equal(p.uno('[data-panel-contenido]').hidden, true);
		}
	});

	it('el servidor no conoce el token: enlace no válido', async () => {
		const p = await abrir(`#g=${TOKEN}`, { ok: false, error: 'enlace_no_valido' });
		assert.equal(p.uno('#gestion-enlace-no-valido').hidden, false);
		assert.equal(p.uno('#gestion-servicio-caido').hidden, true);
	});

	it('servicio caído o respuesta incompleta: «Tornar a provar» vuelve a pedirlo', async () => {
		for (const mala of [{ ok: false, error: 'no_disponible' }, { ok: true }] as RespuestaApi[]) {
			const p = await abrir(`#g=${TOKEN}`, mala, respuestaPanel());
			assert.equal(p.uno('#gestion-servicio-caido').hidden, false);
			p.uno('[data-reintentar]').emitir('click');
			await tic();
			assert.equal(p.uno('#gestion-servicio-caido').hidden, true);
			assert.equal(p.uno('[data-panel-contenido]').hidden, false);
		}
	});

	it('otro #g= carga otro panel; un ancla de la página no recarga', async () => {
		const p = await abrir(`#g=${TOKEN}`, respuestaPanel());
		await p.cambiarHash('#contingut');
		assert.equal(p.llamadas.length, 1);
		assert.equal(p.uno('[data-panel-contenido]').hidden, false);
		await p.cambiarHash(`#g=${OTRO_TOKEN}`);
		assert.equal(p.llamadas.length, 2);
		assert.equal(p.uno('[data-lista-jugadores]').hijos.length, 4, 'la lista no se acumula');
	});
});

describe('«He perdut l’enllaç del panell»', () => {
	function recuperar(...respuestas: RespuestaApi[]) {
		const campo = (nombre: string) => [
			el('input', { id: `r-${nombre}`, name: nombre }),
			el('p', { id: `r-${nombre}-error` }, el('span', { 'data-texto-error': '' })),
		];
		const formulario = el(
			'form',
			{ id: 'r' },
			...campo('codigo'),
			...campo('correo'),
			el('button', { 'data-boton-enviar': '', 'data-texto': 'Enviar', 'data-texto-ocupado': 'Enviant…' }),
			el('div', { 'data-respuesta': '' }, el('div', { 'data-aviso': 'informacion' })),
			el('div', { 'data-aviso-envio': '' }, el('div', { 'data-aviso': 'informacion' }, el('p', { 'data-texto-aviso': '' }))),
		);
		Nodo.raiz = formulario;
		const respuesta = formulario.querySelector('[data-respuesta]')!;
		const aviso = formulario.querySelector('[data-aviso-envio]')!;
		const dentro = respuesta.querySelector('[data-aviso]')!;
		respuesta.hidden = aviso.hidden = true;
		const llamadas: Array<{ ruta: string; cuerpo: object }> = [];
		iniciarRecuperarEnlace(formulario as never, {
			lang: 'es',
			cliente: {
				llamar: async (ruta, cuerpo) => {
					llamadas.push({ ruta, cuerpo });
					return respuestas[llamadas.length - 1]!;
				},
			},
		});
		const uno = (selector: string) => formulario.querySelector(selector)!;
		const enviar = async (codigo: string, correo: string) => {
			uno('#r-codigo').value = codigo;
			uno('#r-correo').value = correo;
			formulario.emitir('submit');
			await tic();
		};
		return { uno, enviar, llamadas, respuesta, aviso, dentro };
	}

	it('envía el código sin espacios, el correo y el idioma, y enseña la respuesta de siempre', async () => {
		const r = recuperar({ ok: true });
		await r.enviar('004 217', ' capitan@ejemplo.test ');
		assert.deepEqual(r.llamadas, [{ ruta: '/api/gestion/recuperar', cuerpo: { codigo: '004217', correo: 'capitan@ejemplo.test', idioma: 'es' } }]);
		assert.equal(r.respuesta.hidden, false);
		assert.equal(r.dentro.hidden, false, 'el aviso que lleva dentro la respuesta no se esconde');
		assert.equal(r.aviso.hidden, true);
	});

	it('con un campo mal escrito no pregunta: error en cada campo y foco en el primero', async () => {
		const r = recuperar({ ok: true });
		await r.enviar('12', 'no-es-correo');
		assert.equal(r.llamadas.length, 0);
		assert.equal(r.uno('#r-codigo').getAttribute('aria-invalid'), 'true');
		assert.equal(r.uno('#r-correo').getAttribute('aria-invalid'), 'true');
		assert.equal(Nodo.enfocado, r.uno('#r-codigo'));
		await r.enviar('', '');
		assert.notEqual(r.uno('#r-correo-error').textContent, '');
	});

	it('límite de intentos: aviso con la espera y el botón desactivado', async () => {
		const r = recuperar({ ok: false, error: 'limite_intentos', reintentarEnSegundos: 0.05 });
		await r.enviar('004217', 'a@ejemplo.test');
		assert.equal(r.aviso.hidden, false);
		assert.equal(r.respuesta.hidden, true);
		assert.equal(r.uno('[data-boton-enviar]').disabled, true);
		await new Promise((resolver) => setTimeout(resolver, 1100));
		assert.equal(r.uno('[data-boton-enviar]').disabled, false);
		assert.equal(r.aviso.hidden, true);
	});

	it('límite de intentos con el foco en el botón: pasa al código, que no se desactiva (T197)', async () => {
		const r = recuperar({ ok: false, error: 'limite_intentos', reintentarEnSegundos: 0.05 });
		Nodo.enfocado = r.uno('[data-boton-enviar]');
		await r.enviar('004217', 'a@ejemplo.test');
		assert.equal(Nodo.enfocado, r.uno('#r-codigo'));
		await new Promise((resolver) => setTimeout(resolver, 1100));
	});

	it('otro fallo: aviso, lo escrito sigue y se puede reintentar', async () => {
		const r = recuperar({ ok: false, error: 'no_disponible' }, { ok: true });
		await r.enviar('004217', 'a@ejemplo.test');
		assert.equal(r.aviso.hidden, false);
		assert.equal(r.uno('#r-correo').value, 'a@ejemplo.test');
		await r.enviar('004217', 'a@ejemplo.test');
		assert.equal(r.aviso.hidden, true);
		assert.equal(r.respuesta.hidden, false);
	});
});
