/**
 * El script del panel de webmaster (T155 y T166, US14 y US17, diseno.md S8, contracts/api-admin.md):
 * `src/scripts/admin-cliente.ts`. Se prueba en Node con el DOM de `dom-falso.ts`, que reproduce los `id` y `data-*`
 * de los componentes de `src/components/inscripciones/panel/`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { t } from '../../components/inscripciones/textos-inscripciones.ts';
import { crearClienteAdmin, iniciarPanel, type ClienteAdmin } from '../../scripts/admin-cliente.ts';
import type { RespuestaApi } from '../../scripts/inscripciones-cliente.ts';
import { el, Nodo, tic } from './dom-falso.ts';

// --- La página falsa ---------------------------------------------------------------------------------

function campoFalso(id: string, name: string, tipo = 'text'): Nodo {
	const error = el('p', { id: `${id}-error` }, el('span', { 'data-texto-error': '' }));
	error.hidden = true;
	return el('div', { 'data-campo': '' }, error, el('input', { id, name, type: tipo }));
}

function oculto(nodo: Nodo): Nodo {
	nodo.hidden = true;
	return nodo;
}

function avisoFalso(atributo: string): Nodo {
	return oculto(el('div', { [atributo]: '' }, el('p', { 'data-texto-aviso': '' })));
}

function botonFalso(id: string, texto: string): Nodo {
	return el(
		'button',
		{ id, type: 'submit', 'data-boton-enviar': '', 'data-texto': texto, 'data-texto-ocupado': texto },
		el('span', { 'data-texto-boton': '' }, texto),
	);
}

function accesoFalso(): Nodo {
	const contrasena = el(
		'form',
		{ 'data-formulario': 'contrasena' },
		campoFalso('acceso-correo', 'correo', 'email'),
		campoFalso('acceso-contrasena', 'contrasena', 'password'),
		avisoFalso('data-aviso-contrasena'),
		botonFalso('acceso-entrar', 'Entrar'),
	);
	const alta = oculto(
		el(
			'section',
			{ 'data-alta': '' },
			el('h2', { 'data-titulo-alta': '' }, 'Cal activar la verificació en dos passos'),
			el('div', { 'data-hueco-qr': '' }),
			oculto(el('div', { 'data-clave': '' }, el('code', { 'data-texto-clave': '' }))),
		),
	);
	const codigo = oculto(
		el(
			'form',
			{ 'data-formulario': 'codigo' },
			campoFalso('acceso-codigo', 'codigo'),
			avisoFalso('data-aviso-codigo'),
			botonFalso('acceso-verificar', 'Verificar'),
		),
	);
	return oculto(el('div', { 'data-acceso': '' }, avisoFalso('data-aviso-sesion'), contrasena, alta, codigo));
}

const etiquetas = (...estados: string[]) => estados.map((estado) => el('span', { class: 'etiqueta', 'data-estado': estado }, estado));
const plantilla = (nombre: string, contenido: Nodo) => el('template', { [`data-plantilla-${nombre}`]: '' }, contenido);

/** Lo que hay dentro del panel: filtro, categorías, «Sense permís d'imatge» y las plantillas que clona el script. */
function contenidoFalso(): Nodo[] {
	const radios = ['todos', 'creado', 'inscrito', 'completo', 'pendiente_pago'].map((valor) =>
		el('input', { type: 'radio', name: 'filtro', value: valor }),
	);
	radios[0]!.checked = true;
	radios.forEach((radio) => (radio.value = radio.getAttribute('value')!));
	const contenido = el(
		'div',
		{ 'data-contenido-panel': '' },
		el('form', { 'data-filtro-panel': '' }, el('input', { id: 'panel-buscar', type: 'search' }), ...radios),
		el('div', { 'data-anuncio': '' }),
		oculto(el('div', { 'data-vacio': '' }, el('p', { 'data-texto-vacio': '' }), el('button', { 'data-borrar-busqueda': '' }, 'Esborrar la cerca'))),
		el('div', { 'data-categorias': '' }),
		el(
			'section',
			{ 'data-sin-imagen': '' },
			el('p', { 'data-sin-imagen-recuento': '' }),
			el('button', { 'data-sin-imagen-ver': '', 'aria-expanded': 'false' }, 'Veure la llista'),
			oculto(el('div', { 'data-sin-imagen-lista': '' }, el('table', {}, el('tbody', { 'data-sin-imagen-filas': '' })))),
		),
	);
	const carga = oculto(el('p', { 'data-carga-panel': '' }, 'Carregant les inscripcions…'));
	const error = oculto(el('section', { id: 'panel-error-carga' }, el('h1', {}, "No s'ha pogut carregar el panell"), el('button', { 'data-reintentar': '' }, 'Tornar a provar')));
	return [
		carga,
		error,
		oculto(contenido),
		plantilla('categoria', el('section', {}, el('h2', { 'data-titulo-categoria': '' }), oculto(el('p', { 'data-categoria-vacia': '' }, 'Encara no hi ha cap equip en aquesta categoria.')), el('ul', { 'data-lista-equipos': '' }))),
		plantilla(
			'equipo',
			el(
				'li',
				{ 'data-equipo': '' },
				el(
					'h3',
					{},
					el(
						'button',
						{ type: 'button', 'data-desplegar': '', 'aria-expanded': 'false' },
						el('span', { 'data-nombre-equipo': '' }),
						el('span', { 'data-etiquetas-equipo': '' }, ...etiquetas('equipo_creado', 'equipo_inscrito', 'equipo_completo')),
						el('span', {}, el('span', { 'data-n-jugadores': '' }), el('span', { 'data-n-pagados': '' })),
					),
				),
				oculto(el('p', { 'data-destacado': '' }, 'No arriba al mínim i les inscripcions estan tancades')),
				oculto(el('div', { 'data-cuerpo-equipo': '' }, el('ul', { 'data-lista-jugadores': '' }))),
			),
		),
		plantilla(
			'jugador',
			el(
				'li',
				{ 'data-jugador': '' },
				el('p', {}, el('span', { 'data-nombre-jugador': '' }), oculto(el('span', { 'data-capitan': '' }, 'capità/ana'))),
				el('span', { 'data-etiquetas-jugador': '' }, ...etiquetas('pagado', 'inscrito_pendiente_pago', 'pendiente_verificacion')),
				el('div', { 'data-pago': '' }, el('input', { type: 'checkbox', 'data-casilla-pago': '' }), el('label', { 'data-etiqueta-pago': '' }, el('span', {}, 'Pagat'), el('span', { 'data-pago-de': '' }))),
				oculto(el('p', { 'data-no-verificado': '' }, 'No es pot marcar fins que el tutor verifique.')),
				oculto(el('p', { 'data-contacto': '' })),
				el('button', { type: 'button', 'data-ver-datos': '' }, 'Veure dades'),
			),
		),
		plantilla('sin-imagen', el('tr', {}, el('td', { 'data-celda-nombre': '' }), el('td', { 'data-celda-equipo': '' }))),
	];
}

function paginaFalsa() {
	const salir = oculto(el('button', { type: 'button', 'data-salir': '' }, 'Eixir'));
	const raiz = el(
		'main',
		{ 'data-panel': '', 'data-idioma': 'ca', 'data-texto-qr': t('ca', 'panel_mfa_qr_alt'), 'data-nombres-categorias': JSON.stringify(CATEGORIAS) },
		el('header', {}, el('h1', { 'data-titulo-panel': '' }, 'Inscripcions · Torneig de Nadal'), salir),
		avisoFalso('data-aviso-salir'),
		accesoFalso(),
		...contenidoFalso(),
	);
	Nodo.raiz = raiz;
	Nodo.enfocado = null;
	return raiz;
}

interface Llamada {
	ruta: string;
	cuerpo: object | undefined;
	metodo: string;
}

/**
 * `respuestas` por ruta (`'sesion'`, `'DELETE sesion'`…), en orden; la última se repite. Sin `panel`, la primera
 * consulta dice que no hay sesión y las siguientes devuelven el panel de ejemplo.
 */
async function montar(respuestas: Record<string, Array<RespuestaApi | Promise<RespuestaApi>>> = {}) {
	const llamadas: Llamada[] = [];
	respuestas = { panel: [SIN_SESION, PANEL], 'sin-imagen': [SIN_IMAGEN], ...respuestas };
	const cliente: ClienteAdmin = {
		async llamar(ruta, cuerpo, metodo = 'POST') {
			llamadas.push({ ruta, cuerpo, metodo });
			const cola = respuestas[metodo === 'DELETE' ? `DELETE ${ruta}` : ruta] ?? [];
			return (cola.length > 1 ? cola.shift() : cola[0]) ?? { ok: true };
		},
	};
	const raiz = paginaFalsa();
	iniciarPanel(raiz as unknown as HTMLElement, { cliente, esperaBusquedaMs: 0 });
	await tic();
	// La consulta con la que el panel mira si ya hay sesión no cuenta en las pruebas de acceso.
	const inicial = llamadas.splice(0, llamadas.length);
	const uno = (selector: string) => raiz.querySelector(selector)!;
	const campo = (id: string) => uno(`#${id}`);
	const enviar = async (formulario: string) => {
		uno(`[data-formulario="${formulario}"]`).emitir('submit');
		await tic();
	};
	const entrar = async (correo = 'webmaster@local.test', contrasena = 'una-contrasena') => {
		campo('acceso-correo').value = correo;
		campo('acceso-contrasena').value = contrasena;
		await enviar('contrasena');
	};
	const verificar = async (codigo = '123456') => {
		campo('acceso-codigo').value = codigo;
		await enviar('codigo');
	};
	const salir = async () => {
		uno('[data-salir]').emitir('click');
		await tic();
	};
	const aviso = (selector: string) => (uno(selector).hidden ? null : uno(`${selector}`).textContent);
	const errorDe = (id: string) => (campo(`${id}-error`).hidden ? null : campo(`${id}-error`).textContent);
	const visible = (selector: string) => !uno(selector).hidden;
	const todos = (selector: string) => raiz.querySelectorAll(selector);
	const filtrar = async (valor: string) => {
		for (const radio of todos('input[name="filtro"]')) {
			radio.checked = radio.value === valor;
		}
		uno(`input[value="${valor}"]`).emitir('change');
		await tic();
	};
	const buscar = async (escrito: string) => {
		campo('panel-buscar').value = escrito;
		campo('panel-buscar').emitir('input');
		await new Promise((resolver) => setTimeout(resolver, 5));
	};
	const pulsar = async (nodo: Nodo) => {
		nodo.emitir('click');
		await tic();
	};
	const equipo = (nombre: string) => todos('li[data-equipo]').find((li) => li.querySelector('[data-nombre-equipo]')!.textContent === nombre)!;
	const jugador = (nombre: string) => todos('li[data-jugador]').find((li) => li.querySelector('[data-nombre-jugador]')!.textContent === nombre)!;
	return { inicial, todos, filtrar, buscar, pulsar, equipo, jugador, raiz, llamadas, uno, campo, entrar, verificar, salir, aviso, errorDe, visible };
}

const CLAVE = 'JBSWY3DPEHPK3PXP';
const URI = `otpauth://totp/Montca:webmaster@local.test?secret=${CLAVE}&issuer=Montca`;
const QR = 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E';
const VERIFICAR: RespuestaApi = { ok: true, mfa: 'verificar' };
const ALTA: RespuestaApi = { ok: true, mfa: 'alta' };
const FACTOR: RespuestaApi = { ok: true, factorId: 'f1', uri: URI, qr: QR };

// --- Las peticiones ------------------------------------------------------------------------------------

describe('crearClienteAdmin · las peticiones del panel', () => {
	const respuesta = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado });

	it('todas van a /api/admin/ con X-Montca-Panel y Content-Type, sin caché y con las cookies', async () => {
		const pedidas: Array<{ url: string; init: RequestInit }> = [];
		const cliente = crearClienteAdmin({
			peticion: async (url, init) => {
				pedidas.push({ url: String(url), init: init ?? {} });
				return respuesta({ ok: true });
			},
		});
		await cliente.llamar('sesion', { correo: 'a@b.test', contrasena: 'x' });
		await cliente.llamar('sesion', undefined, 'DELETE');
		for (const { url, init } of pedidas) {
			const cabeceras = new Headers(init.headers);
			assert.equal(url, '/api/admin/sesion');
			assert.equal(cabeceras.get('x-montca-panel'), '1');
			assert.equal(cabeceras.get('content-type'), 'application/json');
			assert.equal(cabeceras.get('authorization'), null, 'ningún token desde JavaScript: van en cookies HttpOnly');
			assert.equal(init.cache, 'no-store');
			assert.equal(init.credentials, 'same-origin');
		}
		assert.deepEqual(pedidas.map((p) => p.init.method), ['POST', 'DELETE']);
		assert.equal(pedidas[1].init.body, undefined);
	});

	it('un fallo de red o una respuesta que no es JSON es «no_disponible» y no lanza', async () => {
		for (const peticion of [async () => new Response('<html>'), async () => Promise.reject(new TypeError('sin red'))]) {
			assert.deepEqual(await crearClienteAdmin({ peticion }).llamar('panel', {}), { ok: false, error: 'no_disponible' });
		}
	});
});

// --- Entrar --------------------------------------------------------------------------------------------

describe('panel · entrar con contraseña', () => {
	it('al abrir sin sesión se ve el formulario de acceso y nada del panel ni «Eixir»', async () => {
		const p = await montar();
		assert.ok(p.visible('[data-acceso]'));
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.ok(!p.visible('[data-formulario="codigo"]'));
		assert.ok(!p.visible('[data-contenido-panel]'));
		assert.ok(!p.visible('[data-salir]'));
	});

	it('manda correo y contraseña y, con factor, pide el código y le da el foco; la contraseña se vacía', async () => {
		const p = await montar({ sesion: [VERIFICAR] });
		await p.entrar(' webmaster@local.test ', 'secreta');
		assert.deepEqual(p.llamadas, [{ ruta: 'sesion', cuerpo: { correo: 'webmaster@local.test', contrasena: 'secreta' }, metodo: 'POST' }]);
		assert.ok(!p.visible('[data-formulario="contrasena"]'));
		assert.ok(p.visible('[data-formulario="codigo"]'));
		assert.ok(!p.visible('[data-alta]'));
		assert.equal(Nodo.enfocado, p.campo('acceso-codigo'));
		assert.equal(p.campo('acceso-contrasena').value, '');
		assert.ok(p.visible('[data-salir]'));
	});

	it('credenciales malas: el mensaje único, sin decir cuál de las dos falla, y el correo se queda', async () => {
		const p = await montar({ sesion: [{ ok: false, error: 'credenciales' }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_credenciales'));
		assert.equal(p.errorDe('acceso-correo'), null);
		assert.equal(p.errorDe('acceso-contrasena'), null);
		assert.equal(p.campo('acceso-correo').value, 'webmaster@local.test');
		assert.equal(p.campo('acceso-contrasena').value, '');
		assert.equal(Nodo.enfocado, p.campo('acceso-contrasena'));
	});

	it('sin correo o sin contraseña no se pregunta al servidor: mismo mensaje y foco en el campo vacío', async () => {
		const p = await montar();
		await p.entrar('', 'x');
		assert.equal(p.llamadas.length, 0);
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_credenciales'));
		assert.equal(Nodo.enfocado, p.campo('acceso-correo'));
	});

	it('límite de intentos: «Cal esperar 8 minuts»', async () => {
		const p = await montar({ sesion: [{ ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), 'Massa intents seguits. Cal esperar 8 minuts.');
	});

	it('sin servicio: un aviso y sigue en el mismo paso', async () => {
		const p = await montar({ sesion: [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_cargar'));
		assert.ok(p.visible('[data-formulario="contrasena"]'));
	});

	it('un doble envío solo manda una petición', async () => {
		const p = await montar({ sesion: [VERIFICAR] });
		p.campo('acceso-correo').value = 'a@b.test';
		p.campo('acceso-contrasena').value = 'x';
		p.uno('[data-formulario="contrasena"]').emitir('submit');
		p.uno('[data-formulario="contrasena"]').emitir('submit');
		await tic();
		assert.equal(p.llamadas.length, 1);
	});
});

describe('panel · alta del segundo factor la primera vez', () => {
	it('pide el alta, pinta el QR en un <img> con su texto, la clave y el campo del código, y lleva el foco al título', async () => {
		const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
		await p.entrar();
		assert.deepEqual(p.llamadas.map((l) => l.ruta), ['sesion', 'sesion/mfa/alta']);
		assert.ok(p.visible('[data-alta]'));
		assert.ok(p.visible('[data-formulario="codigo"]'));
		const imagen = p.uno('[data-hueco-qr]').querySelector('img')!;
		assert.equal(imagen.getAttribute('src'), QR);
		assert.equal(imagen.getAttribute('alt'), t('ca', 'panel_mfa_qr_alt'));
		assert.ok(p.visible('[data-clave]'));
		assert.equal(p.uno('[data-texto-clave]').textContent, CLAVE);
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-alta]'));
	});

	it('sin qr, o con uno que no es un data URI de SVG, queda solo la clave', async () => {
		for (const qr of [undefined, 'https://x/qr.png', 'javascript:alert(1)']) {
			const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: true, factorId: 'f1', uri: URI, qr }] });
			await p.entrar();
			assert.equal(p.uno('[data-hueco-qr]').querySelector('img'), null, String(qr));
			assert.equal(p.uno('[data-texto-clave]').textContent, CLAVE);
		}
	});

	it('si el factor ya estaba (409 mfa_ya_activa), pide solo el código', async () => {
		const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: false, error: 'mfa_ya_activa' }] });
		await p.entrar();
		assert.ok(!p.visible('[data-alta]'));
		assert.ok(p.visible('[data-formulario="codigo"]'));
	});

	it('si el alta falla, vuelve al primer paso con un aviso', async () => {
		const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.ok(!p.visible('[data-formulario="codigo"]'));
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_cargar'));
	});

	it('al terminar el alta, el QR y la clave se quitan del DOM', async () => {
		const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
		await p.entrar();
		await p.verificar();
		assert.equal(p.uno('[data-hueco-qr]').querySelector('img'), null);
		assert.equal(p.uno('[data-texto-clave]').textContent, '');
		assert.ok(!p.visible('[data-clave]'));
		assert.ok(!p.raiz.volcado().includes(CLAVE));
		assert.ok(!p.raiz.volcado().includes(QR));
	});
});

describe('panel · código de la aplicación de autenticación', () => {
	const hastaElCodigo = async (respuestas: Record<string, RespuestaApi[]>) => {
		const p = await montar({ sesion: [VERIFICAR], ...respuestas });
		await p.entrar();
		return p;
	};

	it('manda el código y, si es bueno, entra: se ve el panel, se vacía el campo y el foco va al título', async () => {
		const p = await hastaElCodigo({});
		await p.verificar('123 456');
		assert.deepEqual(p.llamadas.find((l) => l.ruta === 'sesion/mfa'), { ruta: 'sesion/mfa', cuerpo: { codigo: '123 456' }, metodo: 'POST' });
		assert.ok(!p.visible('[data-acceso]'));
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.ok(p.visible('[data-salir]'));
		assert.equal(p.campo('acceso-codigo').value, '');
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-panel]'));
	});

	it('código malo: «El codi no és correcte» en el campo, con el foco', async () => {
		const p = await hastaElCodigo({ 'sesion/mfa': [{ ok: false, error: 'codigo_mfa' }] });
		await p.verificar('000000');
		assert.equal(p.errorDe('acceso-codigo'), t('ca', 'panel_error_codigo_mfa'));
		assert.equal(p.campo('acceso-codigo').getAttribute('aria-invalid'), 'true');
		assert.equal(Nodo.enfocado, p.campo('acceso-codigo'));
		assert.ok(!p.visible('[data-contenido-panel]'));
	});

	it('el campo vacío no gasta un intento', async () => {
		const p = await hastaElCodigo({});
		await p.verificar('  ');
		assert.equal(p.llamadas.length, 1);
		assert.equal(p.errorDe('acceso-codigo'), t('ca', 'panel_error_codigo_mfa'));
	});

	it('límite de intentos en el segundo paso', async () => {
		const p = await hastaElCodigo({ 'sesion/mfa': [{ ok: false, error: 'limite_intentos', reintentarEnSegundos: 40 }] });
		await p.verificar();
		assert.equal(p.aviso('[data-aviso-codigo]'), 'Massa intents seguits. Cal esperar 40 segons.');
	});

	it('sesión caducada o usuario sin permiso: vuelve al primer paso con su frase', async () => {
		for (const [error, clave] of [['sin_sesion', 'panel_error_sin_sesion'], ['no_autorizado', 'panel_error_no_autorizado']] as const) {
			const p = await hastaElCodigo({ 'sesion/mfa': [{ ok: false, error }] });
			await p.verificar();
			assert.ok(p.visible('[data-formulario="contrasena"]'), error);
			assert.ok(!p.visible('[data-formulario="codigo"]'), error);
			assert.ok(!p.visible('[data-salir]'), error);
			assert.equal(p.aviso('[data-aviso-sesion]'), t('ca', clave));
			assert.equal(Nodo.enfocado, p.campo('acceso-correo'));
		}
	});

	it('si ya no hay factor (mfa_sin_alta), vuelve a darlo de alta', async () => {
		const p = await hastaElCodigo({ 'sesion/mfa': [{ ok: false, error: 'mfa_sin_alta' }], 'sesion/mfa/alta': [FACTOR] });
		await p.verificar();
		assert.ok(p.visible('[data-alta]'));
	});
});

describe('panel · salir', () => {
	it('«Eixir» cierra la sesión en el servidor y vuelve al primer paso, sin nada del panel', async () => {
		const p = await montar({ sesion: [VERIFICAR] });
		await p.entrar();
		await p.verificar();
		await p.salir();
		assert.deepEqual(p.llamadas.at(-1), { ruta: 'sesion', cuerpo: undefined, metodo: 'DELETE' });
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.ok(!p.visible('[data-contenido-panel]'));
		assert.ok(!p.visible('[data-salir]'));
		assert.equal(p.aviso('[data-aviso-sesion]'), null);
		assert.equal(p.campo('acceso-correo').value, '');
		assert.equal(Nodo.enfocado, p.campo('acceso-correo'));
	});

	it('a medias del alta, «Eixir» quita el QR y la clave', async () => {
		const p = await montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
		await p.entrar();
		await p.salir();
		assert.ok(!p.raiz.volcado().includes(CLAVE));
		assert.ok(!p.raiz.volcado().includes(QR));
	});

	it('si no se puede cerrar, no se finge: sigue dentro con un aviso', async () => {
		const p = await montar({ sesion: [VERIFICAR], 'DELETE sesion': [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		await p.verificar();
		await p.salir();
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.equal(p.aviso('[data-aviso-salir]'), t('ca', 'panel_error_desar'));
	});
});

// --- Cargar ------------------------------------------------------------------------------------------

const jugadorDe = (id: string, nombre: string, estado: string, extra: object = {}) => ({
	id,
	nombre,
	estado,
	pagado: estado === 'pagado',
	esCapitan: false,
	confirmacionEnviada: estado === 'pagado',
	...extra,
});
const CONTACTO_TUTOR = { correo: 'tutora@local.test', telefono: '600 000 000', tutor: true };
const CONTACTO_PROPIO = { correo: 'pau@local.test', telefono: '611111111', tutor: false };
const RAYOS = {
	id: 'e1',
	nombre: 'Los Rayos',
	estado: 'inscrito',
	minimo: 5,
	maximo: 12,
	inscritos: 7,
	pagados: 1,
	destacado: false,
	jugadores: [
		jugadorDe('j1', 'Marta García', 'pagado', { esCapitan: true }),
		jugadorDe('j2', 'Pau Llinares', 'inscrito_pendiente_pago', { contacto: CONTACTO_PROPIO }),
		jugadorDe('j3', 'Laia Soler', 'pendiente_verificacion'),
	],
};
const CABRES = { id: 'e2', nombre: 'Les Cabres', estado: 'creado', minimo: 5, maximo: 10, inscritos: 1, pagados: 0, destacado: true, jugadores: [jugadorDe('j4', 'Nil Mas', 'inscrito_pendiente_pago', { contacto: CONTACTO_TUTOR })] };
const CATEGORIAS = { 'infantil-cadet': 'Infantil/Cadet', 'juvenil-senior': 'Juvenil/Sènior' };
const TORNEO = { nombre: 'Torneig de Nadal', inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T22:59:00Z', cerradaAMano: false, ibanConfigurado: true };
const panelCon = (infantil: object[], juvenil: object[]): RespuestaApi => ({
	ok: true,
	torneo: TORNEO,
	categorias: [
		{ id: 'infantil-cadet', equipos: infantil.length, maxEquipos: 8, equiposList: infantil },
		{ id: 'juvenil-senior', equipos: juvenil.length, maxEquipos: 6, equiposList: juvenil },
	],
	avisosBorrado: [],
	correosFallidos: 0,
});
const PANEL = panelCon([CABRES], [RAYOS]);
const SIN_SESION: RespuestaApi = { ok: false, error: 'sin_sesion' };
const SIN_IMAGEN: RespuestaApi = { ok: true, jugadores: [{ nombre: 'Nil Mas', equipo: 'Les Cabres' }, { nombre: 'Pau Llinares', equipo: 'Los Rayos' }] };

/** Con sesión desde el principio. */
const dentro = (respuestas: Record<string, Array<RespuestaApi | Promise<RespuestaApi>>> = {}) => montar({ panel: [PANEL], ...respuestas });

describe('panel · cargar', () => {
	it('con sesión entra directamente: pide el panel y la lista sin permiso de imagen', async () => {
		const p = await dentro();
		assert.deepEqual(p.inicial.map((l) => [l.ruta, l.cuerpo]), [['panel', { filtro: 'todos' }], ['sin-imagen', {}]]);
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.ok(!p.visible('[data-acceso]'));
		assert.ok(p.visible('[data-salir]'));
		assert.ok(!p.visible('[data-carga-panel]'));
	});

	it('sin sesión, el acceso sin decir que ha caducado', async () => {
		const p = await montar();
		assert.equal(p.aviso('[data-aviso-sesion]'), null);
	});

	it('mientras responde, «Carregant les inscripcions…» y nada más', async () => {
		const p = await montar({ panel: [new Promise<RespuestaApi>(() => {})] });
		assert.ok(p.visible('[data-carga-panel]'));
		assert.ok(!p.visible('[data-acceso]'));
		assert.ok(!p.visible('[data-contenido-panel]'));
	});

	it('con la sesión a medias (mfa_requerida) pide el segundo paso', async () => {
		const p = await montar({ panel: [{ ok: false, error: 'mfa_requerida' }], 'sesion/mfa/alta': [{ ok: false, error: 'mfa_ya_activa' }] });
		assert.ok(p.visible('[data-formulario="codigo"]'));
		assert.ok(!p.visible('[data-contenido-panel]'));
	});

	it('usuario sin permiso', async () => {
		const p = await montar({ panel: [{ ok: false, error: 'no_autorizado' }] });
		assert.equal(p.aviso('[data-aviso-sesion]'), t('ca', 'panel_error_no_autorizado'));
	});

	it('si no carga: pantalla de error con el foco en su título y «Tornar a provar»', async () => {
		const p = await montar({ panel: [{ ok: false, error: 'no_disponible' }, PANEL] });
		assert.ok(p.visible('#panel-error-carga'));
		assert.ok(!p.visible('[data-contenido-panel]'));
		assert.equal(Nodo.enfocado, p.uno('#panel-error-carga').querySelector('h1'));
		await p.pulsar(p.uno('[data-reintentar]'));
		assert.ok(!p.visible('#panel-error-carga'));
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-panel]'));
	});

	it('después del código, carga el panel', async () => {
		const p = await montar({ sesion: [VERIFICAR] });
		await p.entrar();
		await p.verificar();
		assert.ok(p.equipo('Los Rayos'));
	});
});

describe('panel · equipos y jugadores', () => {
	it('cada categoría con sus plazas usadas y cada equipo con su estado y recuentos', async () => {
		const p = await dentro();
		assert.deepEqual(p.todos('[data-titulo-categoria]').map((h) => h.querySelectorAll('span').map((x) => x.textContent).filter(Boolean)), [
			['Infantil/Cadet', '1 de 8 equips'],
			['Juvenil/Sènior', '1 de 6 equips'],
		]);
		const rayos = p.equipo('Los Rayos');
		assert.deepEqual(rayos.querySelectorAll('.etiqueta').filter((e) => e.getAttribute('data-estado')!.startsWith('equipo_')).map((e) => e.getAttribute('data-estado')), ['equipo_inscrito']);
		assert.equal(rayos.querySelector('[data-n-jugadores]')!.textContent, '7 jugadors (5–12)');
		assert.equal(rayos.querySelector('[data-n-pagados]')!.textContent, '1 pagat');
		assert.equal(p.equipo('Les Cabres').querySelector('[data-n-jugadores]')!.textContent, '1 jugador (5–10)');
		assert.equal(p.equipo('Les Cabres').querySelector('[data-n-pagados]')!.textContent, '0 pagats');
	});

	it('destaca solo los equipos que la API marca (creados con las inscripciones cerradas, FR-069)', async () => {
		const p = await dentro();
		assert.ok(!p.equipo('Les Cabres').querySelector('[data-destacado]')!.hidden);
		assert.ok(p.equipo('Les Cabres').classList.contains('destacado'));
		assert.ok(p.equipo('Los Rayos').querySelector('[data-destacado]')!.hidden);
		assert.ok(!p.equipo('Los Rayos').classList.contains('destacado'));
	});

	it('las filas salen plegadas y se despliegan con su botón', async () => {
		const p = await dentro();
		const rayos = p.equipo('Los Rayos');
		const boton = rayos.querySelector('[data-desplegar]')!;
		const cuerpo = rayos.querySelector('[data-cuerpo-equipo]')!;
		assert.equal(cuerpo.hidden, true);
		assert.equal(boton.getAttribute('aria-controls'), cuerpo.id);
		await p.pulsar(boton);
		assert.equal(cuerpo.hidden, false);
		assert.equal(boton.getAttribute('aria-expanded'), 'true');
		await p.pulsar(boton);
		assert.equal(cuerpo.hidden, true);
		assert.equal(boton.getAttribute('aria-expanded'), 'false');
	});

	it('cada jugador con su estado; casilla de pago salvo sin verificar', async () => {
		const p = await dentro();
		const marta = p.jugador('Marta García');
		const casilla = marta.querySelector('[data-casilla-pago]')!;
		assert.equal(casilla.checked, true);
		assert.equal(marta.querySelector('label')!.getAttribute('for'), casilla.id);
		assert.ok(marta.querySelector('[data-pago-de]')!.textContent.includes('Marta García'), 'la casilla dice de quién es');
		assert.ok(!marta.querySelector('[data-capitan]')!.hidden);
		assert.equal(p.jugador('Pau Llinares').querySelector('[data-casilla-pago]')!.checked, false);
		assert.ok(p.jugador('Pau Llinares').querySelector('[data-capitan]')!.hidden);
		const laia = p.jugador('Laia Soler');
		assert.equal(laia.querySelector('[data-casilla-pago]'), null, 'sin casilla en «pendent de verificació»');
		assert.ok(!laia.querySelector('[data-no-verificado]')!.hidden);
		assert.equal(laia.querySelector('.etiqueta')!.getAttribute('data-estado'), 'pendiente_verificacion');
	});

	it('los nombres se pintan como texto', async () => {
		const p = await dentro({ panel: [panelCon([], [{ ...RAYOS, nombre: '<img src=x onerror=alert(1)>' }])] });
		assert.ok(p.equipo('<img src=x onerror=alert(1)>'));
		assert.equal(p.uno('[data-categorias]').querySelector('img'), null);
	});

	it('una categoría sin equipos lo dice', async () => {
		const p = await dentro({ panel: [panelCon([], [RAYOS])] });
		const [infantil, juvenil] = p.todos('[data-categoria-vacia]');
		assert.equal(infantil!.hidden, false);
		assert.equal(juvenil!.hidden, true);
		assert.ok(!p.visible('[data-vacio]'));
	});
});

describe('panel · filtro único y contacto', () => {
	it('al cambiar de filtro pide el panel con ese filtro', async () => {
		const p = await dentro();
		await p.filtrar('creado');
		assert.deepEqual(p.llamadas.at(-1), { ruta: 'panel', cuerpo: { filtro: 'creado' }, metodo: 'POST' });
	});

	it('el contacto solo sale con «Pendents de pagament», aunque la respuesta lo traiga', async () => {
		const p = await dentro();
		assert.ok(p.todos('[data-contacto]').every((nodo) => nodo.hidden && nodo.textContent === ''));
		assert.ok(!p.raiz.volcado().includes('pau@local.test'));
	});

	it('con ese filtro: teléfono y correo con tel: y mailto:, y «Tutor:» si es menor', async () => {
		const p = await dentro();
		await p.filtrar('pendiente_pago');
		const enlaces = (nombre: string) => p.jugador(nombre).querySelector('[data-contacto]')!.querySelectorAll('a').map((a) => [a.getAttribute('href'), a.textContent]);
		assert.deepEqual(enlaces('Pau Llinares'), [['tel:611111111', '611111111'], ['mailto:pau@local.test', 'pau@local.test']]);
		assert.deepEqual(enlaces('Nil Mas'), [['tel:600000000', '600 000 000'], ['mailto:tutora@local.test', 'tutora@local.test']]);
		assert.ok(p.jugador('Nil Mas').querySelector('[data-contacto]')!.textContent.startsWith('Tutor:'));
		assert.ok(!p.jugador('Pau Llinares').querySelector('[data-contacto]')!.textContent.includes('Tutor'));
	});

	it('al volver a «Tots», el contacto desaparece del DOM', async () => {
		const p = await dentro();
		await p.filtrar('pendiente_pago');
		await p.filtrar('todos');
		assert.ok(!p.raiz.volcado().includes('pau@local.test'));
		assert.ok(!p.raiz.volcado().includes('600 000 000'));
	});

	it('un filtro sin resultados: «Cap equip en aquest estat.»', async () => {
		const p = await dentro({ panel: [PANEL, panelCon([], [])] });
		await p.filtrar('completo');
		assert.ok(p.visible('[data-vacio]'));
		assert.equal(p.uno('[data-texto-vacio]').textContent, t('ca', 'panel_filtro_vacio'));
		assert.ok(p.uno('[data-borrar-busqueda]').hidden);
		assert.equal(p.todos('[data-titulo-categoria]').length, 0);
	});

	it('si llega tarde la respuesta de un filtro anterior, se ignora', async () => {
		let soltar!: (r: RespuestaApi) => void;
		const lenta = new Promise<RespuestaApi>((resolver) => (soltar = resolver));
		const p = await dentro({ panel: [PANEL, lenta, panelCon([], [RAYOS])] });
		await p.filtrar('creado');
		await p.filtrar('inscrito');
		soltar(panelCon([CABRES], []));
		await tic();
		assert.ok(p.equipo('Los Rayos'));
		assert.equal(p.equipo('Les Cabres'), undefined);
	});

	it('si la sesión caduca, fuera: sin datos en el DOM y con la frase', async () => {
		const p = await dentro({ panel: [PANEL, SIN_SESION] });
		await p.filtrar('creado');
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.equal(p.aviso('[data-aviso-sesion]'), t('ca', 'panel_error_sin_sesion'));
		for (const dato of ['Los Rayos', 'Marta García', 'Nil Mas']) {
			assert.ok(!p.raiz.volcado().includes(dato), dato);
		}
	});
});

describe('panel · búsqueda por concepto', () => {
	const abiertos = (p: Awaited<ReturnType<typeof montar>>) => p.todos('[data-cuerpo-equipo]').map((cuerpo) => !cuerpo.hidden);

	it('manda la búsqueda con el filtro y despliega los equipos que devuelve, con el jugador resaltado', async () => {
		const p = await dentro({ panel: [PANEL, panelCon([], [RAYOS])] });
		await p.buscar('Los Rayos - Marta Garcia');
		assert.deepEqual(p.llamadas.at(-1), { ruta: 'panel', cuerpo: { filtro: 'todos', busqueda: 'Los Rayos - Marta Garcia' }, metodo: 'POST' });
		assert.deepEqual(abiertos(p), [true]);
		assert.ok(p.jugador('Marta García').classList.contains('resaltado'));
		assert.ok(!p.jugador('Pau Llinares').classList.contains('resaltado'));
		// Las categorías sin coincidencias no salen.
		assert.equal(p.todos('[data-titulo-categoria]').length, 1);
	});

	it('buscar por el equipo no resalta a nadie', async () => {
		const p = await dentro({ panel: [PANEL, panelCon([], [RAYOS])] });
		await p.buscar('rayos');
		assert.ok(!p.jugador('Marta García').classList.contains('resaltado'));
		assert.deepEqual(abiertos(p), [true]);
	});

	it('varias pulsaciones seguidas mandan una sola petición', async () => {
		const p = await dentro();
		p.campo('panel-buscar').value = 'mar';
		p.campo('panel-buscar').emitir('input');
		await p.buscar('marta');
		assert.equal(p.llamadas.length, 1);
	});

	it('sin resultados: la frase con lo buscado y «Esborrar la cerca», que vuelve a todo y plegado', async () => {
		const p = await dentro({ panel: [PANEL, panelCon([], []), PANEL] });
		await p.buscar('Rayo');
		assert.equal(p.uno('[data-texto-vacio]').textContent, 'Cap equip ni jugador coincideix amb «Rayo».');
		assert.ok(!p.uno('[data-borrar-busqueda]').hidden);
		await p.pulsar(p.uno('[data-borrar-busqueda]'));
		assert.deepEqual(p.llamadas.at(-1)!.cuerpo, { filtro: 'todos' });
		assert.equal(p.campo('panel-buscar').value, '');
		assert.equal(Nodo.enfocado, p.campo('panel-buscar'));
		assert.deepEqual(abiertos(p), [false, false]);
	});

	it('Enter en el buscador no recarga la página y busca al momento', async () => {
		const p = await dentro();
		p.campo('panel-buscar').value = 'marta';
		let evitado = false;
		p.uno('[data-filtro-panel]').emitir('submit', { preventDefault: () => (evitado = true) });
		await tic();
		assert.ok(evitado);
		assert.deepEqual(p.llamadas.at(-1)!.cuerpo, { filtro: 'todos', busqueda: 'marta' });
	});
});

describe("panel · «Sense permís d'imatge»", () => {
	it('recuento y lista desplegable de nombre y equipo, y nada más', async () => {
		const p = await dentro();
		assert.equal(p.uno('[data-sin-imagen-recuento]').textContent, '2 jugadors');
		assert.ok(!p.visible('[data-sin-imagen-lista]'));
		await p.pulsar(p.uno('[data-sin-imagen-ver]'));
		assert.ok(p.visible('[data-sin-imagen-lista]'));
		assert.equal(p.uno('[data-sin-imagen-ver]').getAttribute('aria-expanded'), 'true');
		assert.deepEqual(p.uno('[data-sin-imagen-filas]').querySelectorAll('tr').map((fila) => fila.querySelectorAll('td').map((td) => td.textContent)), [
			['Nil Mas', 'Les Cabres'],
			['Pau Llinares', 'Los Rayos'],
		]);
	});

	it('en singular, y sin nadie: la frase y sin botón', async () => {
		const uno = await dentro({ 'sin-imagen': [{ ok: true, jugadores: [{ nombre: 'Nil Mas', equipo: 'Les Cabres' }] }] });
		assert.equal(uno.uno('[data-sin-imagen-recuento]').textContent, '1 jugador');
		const nadie = await dentro({ 'sin-imagen': [{ ok: true, jugadores: [] }] });
		assert.equal(nadie.uno('[data-sin-imagen-recuento]').textContent, t('ca', 'panel_sin_imagen_vacia'));
		assert.ok(!nadie.visible('[data-sin-imagen-ver]'));
	});

	it('si su consulta falla, el resto del panel se ve y no se afirma que todos dieron permiso', async () => {
		const p = await dentro({ 'sin-imagen': [{ ok: false, error: 'no_disponible' }] });
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.equal(p.uno('[data-sin-imagen-recuento]').textContent, t('ca', 'panel_error_cargar'));
		assert.ok(!p.visible('[data-sin-imagen-ver]'));
	});
});

describe('panel · al salir no queda nada', () => {
	it('«Eixir» borra del DOM equipos, jugadores, contactos y la lista, y olvida filtro y búsqueda', async () => {
		const p = await dentro({ panel: [PANEL] });
		await p.filtrar('pendiente_pago');
		await p.buscar('marta');
		await p.pulsar(p.uno('[data-sin-imagen-ver]'));
		await p.salir();
		for (const dato of ['Los Rayos', 'Marta García', 'Nil Mas', 'pau@local.test', 'marta']) {
			assert.ok(!p.raiz.volcado().includes(dato), dato);
		}
		assert.equal(p.uno('input[value="todos"]').checked, true);
		assert.ok(!p.visible('[data-sin-imagen-lista]'));
	});
});

// --- Nada sensible fuera de la página ------------------------------------------------------------------

describe('admin-cliente.ts · nada sensible fuera de la página', () => {
	const codigo = readFileSync(join(import.meta.dirname, '..', '..', 'scripts', 'admin-cliente.ts'), 'utf8');

	it('no usa almacenamiento, consola, historial ni innerHTML', () => {
		for (const prohibido of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /caches\./, /serviceWorker/, /console\./, /innerHTML/, /insertAdjacentHTML/, /pushState/, /replaceState/, /location\.(hash|search|href)\s*=/, /authorization/i, /access_token/]) {
			assert.ok(!prohibido.test(codigo), `admin-cliente.ts no debe usar ${prohibido}`);
		}
	});
});
