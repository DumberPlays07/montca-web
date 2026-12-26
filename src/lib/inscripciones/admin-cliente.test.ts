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
		el(
			'section',
			{ 'data-estado-inscripciones': '' },
			oculto(el('span', { 'data-marca-estado': '' })),
			el('p', { 'data-linea-estado': '' }),
			el('button', { type: 'button', 'data-alternar': '' }),
			oculto(el('p', { 'data-aviso-iban': '' }, t('ca', 'panel_error_iban_no_configurado'))),
			oculto(el('p', { 'data-aviso-abrir': '' })),
			el('div', { 'data-hueco-estado': '' }),
			oculto(
				el(
					'form',
					{ 'data-formulario-abrir': '' },
					el(
						'fieldset',
						{ id: 'panel-cierre-fecha' },
						oculto(el('p', { id: 'panel-cierre-fecha-error' }, el('span', { 'data-texto-error': '' }))),
						el('input', { id: 'panel-cierre-fecha-dia' }),
						el('input', { id: 'panel-cierre-fecha-mes' }),
						el('input', { id: 'panel-cierre-fecha-anyo' }),
					),
					oculto(el('p', { id: 'panel-cierre-hora-error' }, el('span', { 'data-texto-error': '' }))),
					el('input', { id: 'panel-cierre-hora' }),
					el('button', { type: 'submit', 'data-abrir': '' }),
					el('button', { type: 'button', 'data-cancelar-abrir': '' }),
				),
			),
		),
		oculto(
			el(
				'section',
				{ 'data-correos': '' },
				el('p', { 'data-correos-recuento': '' }),
				el('button', { type: 'button', 'data-correos-revisar': '', 'aria-expanded': 'false' }, 'Revisar'),
				oculto(el('ul', { 'data-correos-lista': '' })),
			),
		),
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
		el('div', { 'data-borrado-arriba': '' }),
		el(
			'section',
			{ 'data-borrados': '' },
			el('div', { 'data-borrado-abajo': '' }, filaBorradoFalsa('inscripciones'), filaBorradoFalsa('registros')),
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
				oculto(
					el(
						'div',
						{ 'data-cuerpo-equipo': '' },
						el('ul', { 'data-lista-jugadores': '' }),
						el('button', { type: 'button', 'data-cambiar-nombre': '' }, 'Canviar el nom'),
						el('button', { type: 'button', 'data-borrar-equipo': '' }, "Esborrar l'equip"),
						oculto(
							el(
								'form',
								{ 'data-renombrar': '' },
								el('label', { 'data-etiqueta-nombre': '' }, "Nom de l'equip"),
								oculto(el('p', { 'data-error': '' }, el('span', { 'data-texto-error': '' }))),
								el('input', { 'data-nombre-nuevo': '' }),
								el('button', { type: 'submit', 'data-desar': '' }, 'Desar'),
								el('button', { type: 'button', 'data-cancelar-nombre': '' }, 'Cancel·lar'),
							),
						),
						el('div', { 'data-hueco-equipo': '' }),
					),
				),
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
				oculto(el('p', { 'data-error-pago': '' }, el('span', { 'data-texto-error-pago': '' }))),
				oculto(el('p', { 'data-no-verificado': '' }, 'No es pot marcar fins que el tutor verifique.')),
				oculto(el('p', { 'data-contacto': '' })),
				el('button', { type: 'button', 'data-ver-datos': '' }, 'Veure dades'),
				el('div', { 'data-hueco-confirmacion': '' }),
				oculto(el('p', { 'data-estado-fila': '' })),
			),
		),
		plantilla('sin-imagen', el('tr', {}, el('td', { 'data-celda-nombre': '' }), el('td', { 'data-celda-equipo': '' }))),
		plantilla(
			'borrado',
			el(
				'form',
				{ 'data-confirmacion-borrado': '' },
				el('p', { 'data-pregunta-borrado': '' }),
				el('p', { 'data-de': 'inscripciones' }, t('ca', 'panel_borrado_se_borra_inscripciones')),
				el('p', { 'data-de': 'inscripciones' }, t('ca', 'panel_borrado_se_conserva_inscripciones')),
				el('p', { 'data-de': 'registros' }, t('ca', 'panel_borrado_se_borra_registros')),
				el('p', { 'data-de': 'registros' }, t('ca', 'panel_borrado_se_conserva_registros')),
				el('label', { 'data-borrado-escribir': '' }),
				el('input', { 'data-borrado-nombre': '' }),
				el('button', { type: 'submit', 'data-borrado-si': '' }),
				el('button', { type: 'button', 'data-no': '' }, 'Cancel·lar'),
				oculto(el('p', { 'data-fallo': '' })),
			),
		),
		plantilla(
			'confirmacion',
			el(
				'div',
				{ 'data-confirmacion': '' },
				el('p', { 'data-pregunta': '' }),
				el('button', { type: 'button', 'data-si': '' }),
				el('button', { type: 'button', 'data-no': '' }, 'Cancel·lar'),
				oculto(el('p', { 'data-fallo': '' })),
			),
		),
		el(
			'dialog',
			{ 'data-dialogo': '' },
			el('h2', { 'data-dialogo-titulo': '' }),
			...['jugador', 'tutor', 'emergencia', 'salud'].map((cual) => oculto(el('section', { 'data-bloque': cual }, el('dl', { 'data-datos': '' })))),
			el('div', { 'data-hueco-confirmacion': '' }),
			el('button', { type: 'button', 'data-sacar': '' }, "Treure de l'equip"),
			el('button', { type: 'button', 'data-cerrar': '' }, 'Tancar'),
		),
		plantilla(
			'correo',
			el(
				'li',
				{ 'data-correo': '' },
				el('p', { 'data-correo-tipo': '' }),
				el('p', { 'data-correo-quien': '' }),
				el('p', { 'data-correo-fecha': '' }),
				el('button', { type: 'button', 'data-reenviar-correo': '' }, 'Reenviar'),
				oculto(el('p', { 'data-correo-nota': '' })),
			),
		),
	];
}

function filaBorradoFalsa(tipo: 'inscripciones' | 'registros'): Nodo {
	return oculto(
		el(
			'div',
			{ 'data-borrado': tipo },
			el('h3', { 'data-borrado-titulo': '' }, t('ca', `panel_borrado_titulo_${tipo}`)),
			el('p', { 'data-borrado-estado': '' }),
			el('button', { type: 'button', 'data-borrado-abrir': '' }, 'Esborrar…'),
			el('div', { 'data-borrado-hueco': '' }),
		),
	);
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
			// Una copia, como el JSON de la API real: lo que el panel cambie no pasa a la respuesta siguiente.
			return structuredClone(await ((cola.length > 1 ? cola.shift() : cola[0]) ?? { ok: true as const }));
		},
	};
	const raiz = paginaFalsa();
	iniciarPanel(raiz as unknown as HTMLElement, { cliente, esperaBusquedaMs: 0, ahora: () => new Date('2026-12-03T10:00:00Z') });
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
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_entrar'));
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
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_entrar'));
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
		assert.equal(p.aviso('[data-aviso-salir]'), t('ca', 'panel_error_salir'));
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
		assert.deepEqual(delListado(p).at(-1), { ruta: 'panel', cuerpo: { filtro: 'creado' }, metodo: 'POST' });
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
		assert.deepEqual(delListado(p).at(-1), { ruta: 'panel', cuerpo: { filtro: 'todos', busqueda: 'Los Rayos - Marta Garcia' }, metodo: 'POST' });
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
		assert.equal(delListado(p).length, 1);
	});

	it('sin resultados: la frase con lo buscado y «Esborrar la cerca», que vuelve a todo y plegado', async () => {
		const p = await dentro({ panel: [PANEL, panelCon([], []), PANEL] });
		await p.buscar('Rayo');
		assert.equal(p.uno('[data-texto-vacio]').textContent, 'Cap equip ni jugador coincideix amb «Rayo».');
		assert.ok(!p.uno('[data-borrar-busqueda]').hidden);
		await p.pulsar(p.uno('[data-borrar-busqueda]'));
		assert.deepEqual(delListado(p).at(-1)!.cuerpo, { filtro: 'todos' });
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
		assert.deepEqual(delListado(p).at(-1)!.cuerpo, { filtro: 'todos', busqueda: 'marta' });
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
		assert.equal(p.uno('[data-sin-imagen-recuento]').textContent, t('ca', 'panel_error_cargar_datos'));
		assert.ok(!p.visible('[data-sin-imagen-ver]'));
	});
});

describe("panel · «Sense permís d'imatge» no se queda atrasado", () => {
	const NADIE: RespuestaApi = { ok: true, jugadores: [] };
	const recuento = (p: Panel) => p.uno('[data-sin-imagen-recuento]').textContent;

	it('cada recarga del listado vuelve a pedir la lista', async () => {
		const p = await dentro({ 'sin-imagen': [SIN_IMAGEN, NADIE] });
		assert.equal(recuento(p), '2 jugadors');
		p.uno('[data-filtro-panel]').emitir('submit');
		await tic();
		assert.equal(recuento(p), t('ca', 'panel_sin_imagen_vacia'));
	});

	it('una recarga del listado todavía sin responder no descarta la lista que venía de camino', async () => {
		let responder!: (respuesta: RespuestaApi) => void;
		const lenta = new Promise<RespuestaApi>((resolver) => {
			responder = resolver;
		});
		// La recarga que viene después no llega a responder.
		const p = await dentro({ panel: [PANEL, PANEL, new Promise<RespuestaApi>(() => {})], 'sin-imagen': [SIN_IMAGEN, lenta] });
		p.uno('[data-filtro-panel]').emitir('submit');
		await tic();
		p.uno('[data-filtro-panel]').emitir('submit');
		await tic();
		responder(NADIE);
		await tic();
		assert.equal(recuento(p), t('ca', 'panel_sin_imagen_vacia'));
	});

	it('una respuesta antigua no pisa a una más nueva', async () => {
		let responder!: (respuesta: RespuestaApi) => void;
		const lenta = new Promise<RespuestaApi>((resolver) => {
			responder = resolver;
		});
		const p = await dentro({ 'sin-imagen': [SIN_IMAGEN, lenta, NADIE] });
		p.uno('[data-filtro-panel]').emitir('submit');
		await tic();
		p.uno('[data-filtro-panel]').emitir('submit');
		await tic();
		responder(SIN_IMAGEN);
		await tic();
		assert.equal(recuento(p), t('ca', 'panel_sin_imagen_vacia'));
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

// --- Cambiar -----------------------------------------------------------------------------------------

type Panel = Awaited<ReturnType<typeof montar>>;

const abrirRayos = async (respuestas: Parameters<typeof montar>[0] = {}) => {
	const p = await dentro(respuestas);
	await p.pulsar(p.equipo('Los Rayos').querySelector('[data-desplegar]')!);
	return p;
};
const casilla = (p: Panel, nombre: string) => p.jugador(nombre).querySelector('[data-casilla-pago]')!;
const marcar = async (p: Panel, nombre: string, pagado: boolean) => {
	casilla(p, nombre).checked = pagado;
	casilla(p, nombre).emitir('change');
	await tic();
};
const confirmacion = (p: Panel) => p.raiz.querySelector('[data-confirmacion]');
const pregunta = (p: Panel) => confirmacion(p)?.querySelector('[data-pregunta]')!.textContent;
const confirmar = (p: Panel) => p.pulsar(confirmacion(p)!.querySelector('[data-si]')!);
const cancelar = (p: Panel) => p.pulsar(confirmacion(p)!.querySelector('[data-no]')!);
const anuncio = (p: Panel) => p.uno('[data-anuncio]').textContent;
const escrituras = (p: Panel) => p.llamadas.filter((l) => !['panel', 'sin-imagen'].includes(l.ruta));
// Detrás de cada listado va la lista sin permiso de imagen.
const delListado = (p: Panel) => p.llamadas.filter((l) => l.ruta === 'panel');
const pagoOk = (pagado: boolean): RespuestaApi => ({
	ok: true,
	jugador: { id: 'j2', estado: pagado ? 'pagado' : 'inscrito_pendiente_pago', pagado, confirmacionEnviada: true },
});

describe('panel · marcar el pago (FR-066, O5)', () => {
	it('la primera vez pide confirmar en la fila y no manda nada hasta confirmar', async () => {
		const p = await abrirRayos({ pago: [pagoOk(true)] });
		await marcar(p, 'Pau Llinares', true);
		assert.equal(escrituras(p).length, 0);
		assert.equal(casilla(p, 'Pau Llinares').checked, false);
		assert.equal(pregunta(p), "Marcar el pagament de Pau Llinares? S'enviarà un correu de confirmació.");
		assert.equal(confirmacion(p)!.closest('li[data-jugador]'), p.jugador('Pau Llinares'));
		assert.equal(Nodo.enfocado, confirmacion(p)!.querySelector('[data-pregunta]'));
		await confirmar(p);
		assert.deepEqual(escrituras(p), [{ ruta: 'pago', cuerpo: { jugadorId: 'j2', pagado: true }, metodo: 'POST' }]);
		assert.equal(confirmacion(p), null);
		assert.equal(casilla(p, 'Pau Llinares').checked, true);
		assert.equal(p.jugador('Pau Llinares').querySelector('.etiqueta')!.getAttribute('data-estado'), 'pagado');
		assert.equal(p.equipo('Los Rayos').querySelector('[data-n-pagados]')!.textContent, '2 pagats');
		assert.equal(p.equipo('Los Rayos').querySelector('[data-cuerpo-equipo]')!.hidden, false, 'el equipo sigue desplegado');
		assert.equal(anuncio(p), t('ca', 'panel_pago_guardado'));
		assert.equal(Nodo.enfocado, casilla(p, 'Pau Llinares'));
	});

	it('«Cancel·lar» y Escape no mandan nada y devuelven el foco a la casilla', async () => {
		const p = await abrirRayos();
		await marcar(p, 'Pau Llinares', true);
		await cancelar(p);
		assert.equal(confirmacion(p), null);
		assert.equal(Nodo.enfocado, casilla(p, 'Pau Llinares'));
		await marcar(p, 'Pau Llinares', true);
		confirmacion(p)!.emitir('keydown', { key: 'Escape' });
		assert.equal(confirmacion(p), null);
		assert.equal(escrituras(p).length, 0);
	});

	it('si ya salió el correo, marcar y desmarcar es directo', async () => {
		const p = await abrirRayos({ pago: [{ ok: true, jugador: { id: 'j1', estado: 'inscrito_pendiente_pago', pagado: false, confirmacionEnviada: true } }] });
		await marcar(p, 'Marta García', false);
		assert.equal(confirmacion(p), null);
		assert.deepEqual(escrituras(p)[0]!.cuerpo, { jugadorId: 'j1', pagado: false });
		assert.equal(casilla(p, 'Marta García').checked, false);
		assert.equal(p.equipo('Los Rayos').querySelector('[data-n-pagados]')!.textContent, '0 pagats');
		await marcar(p, 'Marta García', true);
		assert.equal(confirmacion(p), null);
		assert.equal(escrituras(p).length, 2);
	});

	it('mientras guarda, «Desant…» y la casilla desactivada; si falla, vuelve como estaba y la fila lo dice', async () => {
		let soltar!: (r: RespuestaApi) => void;
		const p = await abrirRayos({ pago: [new Promise<RespuestaApi>((resolver) => (soltar = resolver))] });
		await marcar(p, 'Marta García', false);
		const linea = () => p.jugador('Marta García').querySelector('[data-estado-fila]')!;
		assert.equal(linea().textContent, t('ca', 'panel_desando'));
		assert.equal(casilla(p, 'Marta García').disabled, true);
		soltar({ ok: false, error: 'no_disponible' });
		await tic();
		assert.equal(casilla(p, 'Marta García').checked, true);
		assert.equal(casilla(p, 'Marta García').disabled, false);
		assert.equal(linea().hidden, true);
		const error = p.jugador('Marta García').querySelector('[data-error-pago]')!;
		assert.equal(error.textContent, t('ca', 'panel_error_desar'));
		assert.equal(error.hidden, false);
		assert.equal(anuncio(p), t('ca', 'panel_error_desar'));
	});

	it('el error de pago describe la casilla solo mientras está a la vista', async () => {
		const p = await abrirRayos({ pago: [{ ok: false, error: 'no_disponible' }, new Promise<RespuestaApi>(() => {})] });
		await marcar(p, 'Marta García', false);
		const error = p.jugador('Marta García').querySelector('[data-error-pago]')!;
		assert.ok(error.id !== '');
		assert.equal(casilla(p, 'Marta García').getAttribute('aria-describedby'), error.id);
		await marcar(p, 'Marta García', false);
		assert.equal(error.hidden, true);
		assert.equal(casilla(p, 'Marta García').getAttribute('aria-describedby'), null);
	});

	it('si la sesión caduca al guardar, fuera y sin datos', async () => {
		const p = await abrirRayos({ pago: [SIN_SESION] });
		await marcar(p, 'Marta García', false);
		assert.equal(p.aviso('[data-aviso-sesion]'), t('ca', 'panel_error_sin_sesion'));
		assert.ok(!p.raiz.volcado().includes('Marta García'));
	});

	it('el filtro de pago pendiente conserva el contacto al repintar', async () => {
		const p = await dentro({ pago: [pagoOk(true)] });
		await p.filtrar('pendiente_pago');
		await marcar(p, 'Pau Llinares', true);
		await confirmar(p);
		assert.ok(p.jugador('Pau Llinares').querySelector('[data-contacto]')!.textContent.includes('pau@local.test'));
	});
});

const renombrar = async (p: Panel, nombre: string, nuevo: string) => {
	const fila = p.equipo(nombre);
	await p.pulsar(fila.querySelector('[data-cambiar-nombre]')!);
	fila.querySelector('[data-nombre-nuevo]')!.value = nuevo;
	fila.querySelector('[data-renombrar]')!.emitir('submit');
	await tic();
};

describe('panel · cambiar el nombre (FR-067)', () => {
	it('abre el campo con el nombre actual y «Cancel·lar» lo cierra con el foco en su botón', async () => {
		const p = await abrirRayos();
		const rayos = p.equipo('Los Rayos');
		await p.pulsar(rayos.querySelector('[data-cambiar-nombre]')!);
		const campo = rayos.querySelector('[data-nombre-nuevo]')!;
		assert.equal(rayos.querySelector('[data-renombrar]')!.hidden, false);
		assert.equal(campo.value, 'Los Rayos');
		assert.equal(rayos.querySelector('[data-etiqueta-nombre]')!.getAttribute('for'), campo.id);
		assert.equal(Nodo.enfocado, campo);
		await p.pulsar(rayos.querySelector('[data-cancelar-nombre]')!);
		assert.equal(rayos.querySelector('[data-renombrar]')!.hidden, true);
		assert.equal(Nodo.enfocado, rayos.querySelector('[data-cambiar-nombre]'));
	});

	it('guarda, repinta con el equipo devuelto, lo anuncia y refresca la lista sin imagen', async () => {
		const p = await abrirRayos({ 'equipo/renombrar': [{ ok: true, equipo: { ...RAYOS, nombre: 'Els Llamps' } }] });
		await renombrar(p, 'Los Rayos', ' Els Llamps ');
		assert.deepEqual(escrituras(p)[0], { ruta: 'equipo/renombrar', cuerpo: { equipoId: 'e1', nombre: 'Els Llamps' }, metodo: 'POST' });
		const nuevo = p.equipo('Els Llamps');
		assert.equal(nuevo.querySelector('[data-cuerpo-equipo]')!.hidden, false);
		assert.equal(anuncio(p), t('ca', 'panel_nombre_cambiado'));
		assert.equal(Nodo.enfocado, nuevo.querySelector('[data-cambiar-nombre]'));
		assert.equal(p.llamadas.at(-1)!.ruta, 'sin-imagen');
	});

	it('nombre repetido u ofensivo: la frase en el campo, sin perder lo escrito', async () => {
		for (const [error, clave] of [['nombre_repetido', 'error_nombre_repetido'], ['nombre_ofensivo', 'error_nombre_ofensivo']] as const) {
			const p = await abrirRayos({ 'equipo/renombrar': [{ ok: false, error }] });
			await renombrar(p, 'Los Rayos', 'Les Cabres');
			const rayos = p.equipo('Los Rayos');
			assert.equal(rayos.querySelector('[data-texto-error]')!.textContent, t('ca', clave));
			assert.equal(rayos.querySelector('[data-nombre-nuevo]')!.getAttribute('aria-invalid'), 'true');
			assert.equal(rayos.querySelector('[data-nombre-nuevo]')!.value, 'Les Cabres');
			assert.equal(Nodo.enfocado, rayos.querySelector('[data-nombre-nuevo]'));
		}
	});

	it('vacío no se manda', async () => {
		const p = await abrirRayos();
		await renombrar(p, 'Los Rayos', '   ');
		assert.equal(escrituras(p).length, 0);
		assert.equal(p.equipo('Los Rayos').querySelector('[data-texto-error]')!.textContent, t('ca', 'campo_obligatorio'));
	});
});

describe('panel · borrar un equipo (FR-069)', () => {
	const BORRADO: RespuestaApi = { ok: true, equipoId: 'e1', categoria: { id: 'juvenil-senior', equipos: 0, maxEquipos: 6 } };

	it('pide confirmar diciendo qué se pierde; al confirmar desaparece y la categoría libera la plaza', async () => {
		const p = await abrirRayos({ 'equipo/borrar': [BORRADO] });
		await p.pulsar(p.equipo('Los Rayos').querySelector('[data-borrar-equipo]')!);
		assert.equal(escrituras(p).length, 0);
		assert.equal(pregunta(p), "Esborrar Los Rayos? S'esborraran els seus jugadors i les seues dades, i la plaça quedarà lliure. No es pot desfer.");
		assert.equal(confirmacion(p)!.querySelector('[data-si]')!.textContent, t('ca', 'panel_borrar_equipo'));
		await confirmar(p);
		assert.deepEqual(escrituras(p)[0]!.cuerpo, { equipoId: 'e1' });
		assert.equal(p.equipo('Los Rayos'), undefined);
		assert.ok(!p.raiz.volcado().includes('Marta García'));
		const juvenil = p.todos('[data-titulo-categoria]')[1]!;
		assert.ok(juvenil.textContent.includes('0 de 6 equips'));
		assert.equal(p.todos('[data-categoria-vacia]')[1]!.hidden, false);
		assert.equal(anuncio(p), "S'ha esborrat Los Rayos.");
		assert.equal(Nodo.enfocado, juvenil);
		assert.equal(p.llamadas.at(-1)!.ruta, 'sin-imagen');
	});

	it('si falla, la frase en la confirmación y el equipo sigue', async () => {
		const p = await abrirRayos({ 'equipo/borrar': [{ ok: false, error: 'no_disponible' }] });
		await p.pulsar(p.equipo('Los Rayos').querySelector('[data-borrar-equipo]')!);
		await confirmar(p);
		assert.equal(confirmacion(p)!.querySelector('[data-fallo]')!.textContent, t('ca', 'panel_error_desar'));
		assert.ok(p.equipo('Los Rayos'));
	});
});

const DETALLE_JUGADOR = { id: 'j4', nombre: 'Nil Mas', fechaNacimiento: '2012-05-03', estado: 'inscrito_pendiente_pago', esCapitan: false, equipo: 'Les Cabres', categoria: 'infantil-cadet', correo: null, telefono: null, contactoEmergencia: { nombre: 'Iaia Rosa', telefono: '622000000' }, imagenAceptada: false };
const DETALLE_MENOR: RespuestaApi = {
	ok: true,
	jugador: DETALLE_JUGADOR,
	tutor: { nombre: 'Maria Mas', dni: '00000000T', fechaNacimiento: '1980-01-09', correo: 'tutora@local.test', telefono: '600000000', relacion: 'madre', contacto2: { nombre: 'Joan Mas', telefono: '633000000', relacion: 'Oncle' } },
	salud: { alergias: 'Penicil·lina', lesiones: null, enfermedad: null, medicacion: 'Inhalador', observaciones: null },
};
const verDatos = (p: Panel, nombre: string) => p.pulsar(p.jugador(nombre).querySelector('[data-ver-datos]')!);
const bloque = (p: Panel, cual: string) => p.uno(`[data-bloque="${cual}"]`);
const datosDe = (p: Panel, cual: string) => {
	const lista = bloque(p, cual).querySelector('[data-datos]')!;
	const dd = lista.querySelectorAll('dd');
	return lista.querySelectorAll('dt').map((dt, i) => [dt.textContent, dd[i]!.textContent]);
};
const SENSIBLES = ['00000000T', 'Penicil·lina', 'Inhalador', 'Maria Mas', 'Iaia Rosa', 'Joan Mas', '622000000', '09/01/1980'];

describe('panel · ver los datos de un jugador (FR-089, FR-090)', () => {
	it('abre el diálogo con el jugador, el tutor, los contactos y la salud en su bloque', async () => {
		const p = await dentro({ jugador: [DETALLE_MENOR] });
		await verDatos(p, 'Nil Mas');
		assert.deepEqual(escrituras(p)[0], { ruta: 'jugador', cuerpo: { jugadorId: 'j4' }, metodo: 'POST' });
		assert.equal(p.uno('[data-dialogo]').open, true);
		assert.equal(p.uno('[data-dialogo-titulo]').textContent, 'Nil Mas');
		assert.equal(Nodo.enfocado, p.uno('[data-dialogo-titulo]'), 'el foco empieza en el nombre, no en «Treure»');
		assert.deepEqual(datosDe(p, 'jugador'), [
			['Nom i cognoms', 'Nil Mas'],
			['Data de naixement', '03/05/2012'],
			['Equip', 'Les Cabres'],
			['Categoria', 'Infantil/Cadet'],
		]);
		assert.deepEqual(datosDe(p, 'tutor'), [
			['Nom i cognoms', 'Maria Mas'],
			['DNI o NIE', '00000000T'],
			['Data de naixement', '09/01/1980'],
			['Correu electrònic', 'tutora@local.test'],
			['Telèfon', '600000000'],
			['Relació amb el menor', 'Mare'],
		]);
		assert.deepEqual(datosDe(p, 'emergencia'), [
			['Nom i cognoms', 'Iaia Rosa'],
			['Telèfon', '622000000'],
			['Nom i cognoms', 'Joan Mas'],
			['Telèfon', '633000000'],
			['Relació amb el menor', 'Oncle'],
		]);
		assert.deepEqual(datosDe(p, 'salud'), [
			['Al·lèrgies', 'Penicil·lina'],
			["Medicació d'emergència", 'Inhalador'],
		]);
		assert.equal(bloque(p, 'salud').hidden, false);
		assert.equal(p.uno('[data-dialogo]').querySelector('a'), null, 'enlaces de contacto solo con el filtro de pago pendiente');
	});

	it('un adulto no trae tutor ni salud: esos bloques no salen', async () => {
		const adulto = { ...DETALLE_JUGADOR, correo: 'pau@local.test', telefono: '611111111', contactoEmergencia: null };
		const p = await dentro({ jugador: [{ ok: true, jugador: adulto, tutor: null, salud: null }] });
		await verDatos(p, 'Pau Llinares');
		assert.equal(bloque(p, 'jugador').hidden, false);
		for (const vacio of ['tutor', 'emergencia', 'salud']) {
			assert.equal(bloque(p, vacio).hidden, true, vacio);
		}
		assert.ok(datosDe(p, 'jugador').some(([campo]) => campo === 'Correu electrònic'));
	});

	it('al cerrar (con «Tancar» o Escape) se borra todo del DOM y el foco vuelve a la fila', async () => {
		const p = await dentro({ jugador: [DETALLE_MENOR] });
		assert.ok(SENSIBLES.every((dato) => !p.raiz.volcado().includes(dato)), 'nada sensible antes de abrir');
		// Escape en un `<dialog>` modal acaba en `close`, igual que el botón.
		for (const cierre of [() => p.pulsar(p.uno('[data-cerrar]')), async () => p.uno('[data-dialogo]').close()]) {
			await verDatos(p, 'Nil Mas');
			assert.ok(p.raiz.volcado().includes('00000000T'));
			await cierre();
			assert.equal(p.uno('[data-dialogo]').open, false);
			for (const dato of SENSIBLES) {
				assert.ok(!p.raiz.volcado().includes(dato), dato);
			}
			assert.equal(Nodo.enfocado, p.jugador('Nil Mas').querySelector('[data-ver-datos]'));
		}
	});

	it('si no se puede cargar, no se abre y la fila lo dice', async () => {
		const p = await dentro({ jugador: [{ ok: false, error: 'no_disponible' }] });
		await verDatos(p, 'Nil Mas');
		assert.equal(p.uno('[data-dialogo]').open, false);
		assert.equal(p.jugador('Nil Mas').querySelector('[data-estado-fila]')!.textContent, t('ca', 'panel_error_cargar_datos'));
	});

	it('si la sesión caduca con el diálogo abierto, se cierra y no queda nada', async () => {
		const p = await dentro({ panel: [PANEL, SIN_SESION], jugador: [DETALLE_MENOR] });
		await verDatos(p, 'Nil Mas');
		await p.filtrar('creado');
		assert.equal(p.uno('[data-dialogo]').open, false);
		assert.ok(!p.raiz.volcado().includes('00000000T'));
		assert.equal(Nodo.enfocado, p.campo('acceso-correo'));
	});

	it('una respuesta que llega después de salir no pinta ni abre nada', async () => {
		let soltar!: (r: RespuestaApi) => void;
		const p = await dentro({ jugador: [new Promise<RespuestaApi>((resolver) => (soltar = resolver))] });
		await verDatos(p, 'Nil Mas');
		await p.salir();
		soltar(DETALLE_MENOR);
		await tic();
		assert.equal(p.uno('[data-dialogo]').open, false);
		assert.ok(!p.raiz.volcado().includes('00000000T'));
	});
});

describe('panel · sacar a un jugador (FR-068)', () => {
	const SACADO: RespuestaApi = { ok: true, jugadorId: 'j4', equipo: { ...CABRES, inscritos: 0, jugadores: [] } };

	it('desde el diálogo, con confirmación; al sacar se cierra, se repinta el equipo y se anuncia', async () => {
		const p = await dentro({ jugador: [DETALLE_MENOR], 'jugador/sacar': [SACADO] });
		await p.pulsar(p.equipo('Les Cabres').querySelector('[data-desplegar]')!);
		await verDatos(p, 'Nil Mas');
		await p.pulsar(p.uno('[data-sacar]'));
		assert.equal(pregunta(p), "Treure Nil Mas de Les Cabres? S'esborraran les seues dades i no es pot desfer.");
		assert.equal(confirmacion(p)!.closest('dialog'), p.uno('[data-dialogo]'));
		await confirmar(p);
		assert.deepEqual(escrituras(p).at(-1), { ruta: 'jugador/sacar', cuerpo: { jugadorId: 'j4' }, metodo: 'POST' });
		assert.equal(p.uno('[data-dialogo]').open, false);
		assert.equal(confirmacion(p), null);
		assert.equal(p.jugador('Nil Mas'), undefined);
		assert.ok(!p.raiz.volcado().includes('00000000T'));
		assert.equal(p.equipo('Les Cabres').querySelector('[data-n-jugadores]')!.textContent, '0 jugadors (5–10)');
		assert.equal(anuncio(p), "S'ha tret Nil Mas de Les Cabres.");
		assert.equal(Nodo.enfocado, p.equipo('Les Cabres').querySelector('[data-desplegar]'));
		assert.equal(p.llamadas.at(-1)!.ruta, 'sin-imagen');
	});

	it('cancelar deja el diálogo abierto; un fallo se dice en la confirmación', async () => {
		const p = await dentro({ jugador: [DETALLE_MENOR], 'jugador/sacar': [{ ok: false, error: 'no_disponible' }] });
		await verDatos(p, 'Nil Mas');
		await p.pulsar(p.uno('[data-sacar]'));
		await cancelar(p);
		assert.equal(confirmacion(p), null);
		assert.equal(p.uno('[data-dialogo]').open, true);
		assert.equal(Nodo.enfocado, p.uno('[data-sacar]'));
		await p.pulsar(p.uno('[data-sacar]'));
		await confirmar(p);
		assert.equal(confirmacion(p)!.querySelector('[data-fallo]')!.textContent, t('ca', 'panel_error_desar'));
		assert.ok(p.jugador('Nil Mas'));
	});
});

describe('panel · correos fallidos (FR-072)', () => {
	const CON_FALLOS: RespuestaApi = { ...PANEL, ok: true, correosFallidos: 2 };
	const LISTA: RespuestaApi = {
		ok: true,
		correos: [
			{ id: 'c1', tipo: 'C4', equipo: 'Los Rayos', jugador: 'Pau Llinares', creadoEn: '2026-12-03T17:12:00Z', reenviable: true },
			{ id: 'c2', tipo: 'C2', equipo: 'Les Cabres', jugador: 'Nil Mas', creadoEn: '2026-12-02T10:00:00Z', reenviable: false },
		],
	};

	it('sin fallidos no sale el aviso', async () => {
		const p = await dentro();
		assert.equal(p.uno('[data-correos]').hidden, true);
	});

	it('«Revisar» lista tipo, a quién y cuándo falló; C2 sin botón y con su explicación', async () => {
		const p = await dentro({ panel: [CON_FALLOS], correos: [LISTA] });
		assert.equal(p.uno('[data-correos]').hidden, false);
		assert.equal(p.uno('[data-correos-recuento]').textContent, "2 correus no s'han pogut enviar");
		await p.pulsar(p.uno('[data-correos-revisar]'));
		assert.deepEqual(escrituras(p)[0], { ruta: 'correos', cuerpo: { accion: 'listar' }, metodo: 'POST' });
		assert.equal(p.uno('[data-correos-revisar]').getAttribute('aria-expanded'), 'true');
		const [pago, codigo] = p.todos('li[data-correo]');
		assert.equal(pago!.querySelector('[data-correo-tipo]')!.textContent, t('ca', 'panel_correo_tipo_c4'));
		assert.ok(pago!.querySelector('[data-correo-quien]')!.textContent.includes('Pau Llinares'));
		assert.ok(pago!.querySelector('[data-correo-quien]')!.textContent.includes('Los Rayos'));
		assert.equal(pago!.querySelector('[data-correo-fecha]')!.textContent, 'Ha fallat el 03/12');
		assert.equal(codigo!.querySelector('[data-reenviar-correo]'), null);
		assert.equal(codigo!.querySelector('[data-correo-nota]')!.textContent, t('ca', 'panel_correo_no_reenviable'));
		await p.pulsar(p.uno('[data-correos-revisar]'));
		assert.equal(p.uno('[data-correos-lista]').hidden, true);
	});

	it('«Reenviar» lo manda a la cola, quita el botón, lo dice y descuenta', async () => {
		const p = await dentro({ panel: [CON_FALLOS], correos: [LISTA, { ok: true, correo: { id: 'c1', tipo: 'C4', estado: 'pendiente' } }] });
		await p.pulsar(p.uno('[data-correos-revisar]'));
		await p.pulsar(p.uno('[data-reenviar-correo]'));
		assert.deepEqual(escrituras(p)[1]!.cuerpo, { accion: 'reenviar', id: 'c1' });
		const [pago] = p.todos('li[data-correo]');
		assert.equal(pago!.querySelector('[data-reenviar-correo]'), null);
		assert.equal(pago!.querySelector('[data-correo-nota]')!.textContent, t('ca', 'panel_correo_reenviado'));
		assert.equal(anuncio(p), t('ca', 'panel_correo_reenviado'));
		assert.equal(Nodo.enfocado, pago!.querySelector('[data-correo-nota]'));
		assert.equal(p.uno('[data-correos-recuento]').textContent, "1 correu no s'ha pogut enviar");
	});

	it('si el reenvío falla, el botón sigue y la fila lo dice', async () => {
		const p = await dentro({ panel: [CON_FALLOS], correos: [LISTA, { ok: false, error: 'no_disponible' }] });
		await p.pulsar(p.uno('[data-correos-revisar]'));
		await p.pulsar(p.uno('[data-reenviar-correo]'));
		const [pago] = p.todos('li[data-correo]');
		assert.ok(pago!.querySelector('[data-reenviar-correo]'));
		assert.equal(pago!.querySelector('[data-correo-nota]')!.textContent, t('ca', 'panel_error_desar'));
	});

	it('al salir, la lista se borra', async () => {
		const p = await dentro({ panel: [CON_FALLOS], correos: [LISTA] });
		await p.pulsar(p.uno('[data-correos-revisar]'));
		await p.salir();
		assert.ok(!p.raiz.volcado().includes('Pau Llinares'));
		assert.equal(p.uno('[data-correos]').hidden, true);
	});
});

// --- Abrir y cerrar ----------------------------------------------------------------------------------

const conTorneo = (cambios: object): RespuestaApi => ({ ...PANEL, ok: true, torneo: { ...TORNEO, ...cambios } });
const CERRADAS_A_MANO = conTorneo({ inscripcionesAbiertas: false, cerradaAMano: true });
const PASADO = conTorneo({ inscripcionesAbiertas: false, cierreEfectivo: '2026-12-01T22:59:00Z' });
const torneoOk = (cambios: object): RespuestaApi => ({ ok: true, torneo: { inscripcionesAbiertas: true, cierreEfectivo: TORNEO.cierreEfectivo, cerradaAMano: false, ...cambios } });
const linea = (p: Panel) => p.uno('[data-linea-estado]').textContent;
const alternar = (p: Panel) => p.uno('[data-alternar]');
const abrirCon = async (p: Panel, dia: string, mes: string, anyo: string, hora: string) => {
	p.campo('panel-cierre-fecha-dia').value = dia;
	p.campo('panel-cierre-fecha-mes').value = mes;
	p.campo('panel-cierre-fecha-anyo').value = anyo;
	p.campo('panel-cierre-hora').value = hora;
	p.uno('[data-formulario-abrir]').emitir('submit');
	await tic();
};
const errorDe = (p: Panel, id: string) => (p.campo(`${id}-error`).hidden ? null : p.campo(`${id}-error`).querySelector('[data-texto-error]')!.textContent);

describe('panel · abrir y cerrar las inscripciones (FR-070, FR-060)', () => {
	it('abiertas: la línea dice hasta cuándo, en hora de Madrid, y el botón es cerrar', async () => {
		const p = await dentro();
		assert.equal(linea(p), 'Inscripcions obertes fins al 20 de desembre a les 23:59');
		assert.equal(alternar(p).textContent, t('ca', 'panel_cerrar_inscripciones'));
		assert.equal(alternar(p).disabled, false);
		assert.equal(p.uno('[data-aviso-iban]').hidden, true);
		assert.equal(p.uno('[data-marca-estado]').hidden, false);
	});

	it('cerrar pide confirmar; al confirmar repinta con lo que devuelve la API, lo anuncia y refresca la lista', async () => {
		const p = await dentro({ panel: [PANEL, CERRADAS_A_MANO], inscripciones: [torneoOk({ inscripcionesAbiertas: false, cerradaAMano: true })] });
		await p.pulsar(alternar(p));
		assert.equal(escrituras(p).length, 0);
		assert.equal(pregunta(p), t('ca', 'panel_cerrar_confirmar'));
		assert.equal(confirmacion(p)!.querySelector('[data-si]')!.textContent, t('ca', 'panel_tancar'));
		await confirmar(p);
		assert.deepEqual(escrituras(p), [{ ruta: 'inscripciones', cuerpo: { accion: 'cerrar' }, metodo: 'POST' }]);
		assert.equal(linea(p), t('ca', 'panel_inscripciones_cerradas_a_mano'));
		assert.equal(p.uno('[data-marca-estado]').hidden, true);
		assert.equal(alternar(p).textContent, t('ca', 'panel_abrir_inscripciones'));
		assert.equal(Nodo.enfocado, alternar(p));
		assert.equal(p.llamadas.slice(-2).map((l) => l.ruta).join(), 'panel,sin-imagen');
	});

	it('cancelar el cierre no manda nada; un fallo se dice en la confirmación', async () => {
		const p = await dentro({ inscripciones: [{ ok: false, error: 'no_disponible' }] });
		await p.pulsar(alternar(p));
		await cancelar(p);
		assert.equal(escrituras(p).length, 0);
		assert.equal(Nodo.enfocado, alternar(p));
		await p.pulsar(alternar(p));
		await confirmar(p);
		assert.equal(confirmacion(p)!.querySelector('[data-fallo]')!.textContent, t('ca', 'panel_error_desar'));
	});

	it('cerradas a mano y sin haber pasado el cierre: abrir pide confirmar diciendo hasta cuándo, y avisa', async () => {
		const p = await dentro({ panel: [CERRADAS_A_MANO, PANEL], inscripciones: [torneoOk({})] });
		await p.pulsar(alternar(p));
		assert.equal(escrituras(p).length, 0);
		assert.equal(pregunta(p), "Es podran crear equips i inscriure's fins al 20 de desembre.");
		assert.equal(confirmacion(p)!.querySelector('[data-si]')!.textContent, 'Obrir');
		await cancelar(p);
		assert.equal(escrituras(p).length, 0);
		assert.equal(Nodo.enfocado, alternar(p));
		await p.pulsar(alternar(p));
		await confirmar(p);
		assert.equal(confirmacion(p), null);
		assert.deepEqual(escrituras(p)[0]!.cuerpo, { accion: 'abrir' });
		assert.equal(linea(p), 'Inscripcions obertes fins al 20 de desembre a les 23:59');
		assert.equal(anuncio(p), t('ca', 'panel_aviso_inscripciones_abiertas'));
		assert.equal(p.uno('[data-formulario-abrir]').hidden, true);
	});

	it('sin IBAN, «Obrir» desactivado con el aviso que lo explica; cerrar sigue disponible', async () => {
		const cerradas = await dentro({ panel: [conTorneo({ inscripcionesAbiertas: false, ibanConfigurado: false })] });
		assert.equal(alternar(cerradas).disabled, true);
		assert.equal(cerradas.uno('[data-aviso-iban]').hidden, false);
		await cerradas.pulsar(alternar(cerradas));
		assert.equal(escrituras(cerradas).length, 0);
		const abiertas = await dentro({ panel: [conTorneo({ ibanConfigurado: false })] });
		assert.equal(alternar(abiertas).disabled, false);
		assert.equal(abiertas.uno('[data-aviso-iban]').hidden, true);
	});

	it('iban_no_configurado al abrir: la misma frase en la fila', async () => {
		const p = await dentro({ panel: [CERRADAS_A_MANO], inscripciones: [{ ok: false, error: 'iban_no_configurado' }] });
		await p.pulsar(alternar(p));
		await confirmar(p);
		assert.equal(p.uno('[data-aviso-abrir]').hidden, false);
		assert.equal(p.uno('[data-aviso-abrir]').textContent, t('ca', 'panel_error_iban_no_configurado'));
		assert.equal(linea(p), t('ca', 'panel_inscripciones_cerradas_a_mano'));
	});

	it('si ya pasó el cierre, abrir pide fecha y hora; se mandan como instante de Madrid', async () => {
		const p = await dentro({ panel: [PASADO, PANEL], inscripciones: [torneoOk({ cierreEfectivo: '2026-12-27T22:59:00Z' })] });
		assert.equal(linea(p), t('ca', 'panel_inscripciones_cerradas'));
		await p.pulsar(alternar(p));
		assert.equal(escrituras(p).length, 0);
		assert.equal(p.uno('[data-formulario-abrir]').hidden, false);
		assert.equal(Nodo.enfocado, p.campo('panel-cierre-fecha-dia'));
		await abrirCon(p, '27', '12', '2026', '23:59');
		assert.deepEqual(escrituras(p)[0]!.cuerpo, { accion: 'abrir', cierreEfectivo: '2026-12-27T22:59:00.000Z' });
		assert.equal(p.uno('[data-formulario-abrir]').hidden, true);
		assert.equal(anuncio(p), t('ca', 'panel_aviso_inscripciones_abiertas'));
		assert.equal(Nodo.enfocado, alternar(p));
	});

	it('en verano el desfase de Madrid es de dos horas', async () => {
		const p = await dentro({ panel: [PASADO], inscripciones: [torneoOk({})] });
		await p.pulsar(alternar(p));
		await abrirCon(p, '1', '7', '2027', '9:05');
		assert.deepEqual(escrituras(p)[0]!.cuerpo, { accion: 'abrir', cierreEfectivo: '2027-07-01T07:05:00.000Z' });
	});

	it('fecha u hora mal escritas, o ya pasadas, no se mandan', async () => {
		const p = await dentro({ panel: [PASADO] });
		await p.pulsar(alternar(p));
		await abrirCon(p, '31', '2', '2027', '23:59');
		assert.equal(errorDe(p, 'panel-cierre-fecha'), t('ca', 'campo_fecha'));
		await abrirCon(p, '27', '12', '2026', '25:00');
		assert.equal(errorDe(p, 'panel-cierre-fecha'), null);
		assert.equal(errorDe(p, 'panel-cierre-hora'), t('ca', 'campo_formato'));
		await abrirCon(p, '27', '12', '2026', '');
		assert.equal(errorDe(p, 'panel-cierre-hora'), t('ca', 'campo_obligatorio'));
		await abrirCon(p, '1', '12', '2026', '10:00');
		assert.equal(errorDe(p, 'panel-cierre-fecha'), t('ca', 'panel_error_cierre_en_el_pasado'));
		assert.equal(escrituras(p).length, 0);
	});

	it('cierre_en_el_pasado de la API: aparecen los campos con la frase en la fecha', async () => {
		const p = await dentro({ panel: [CERRADAS_A_MANO], inscripciones: [{ ok: false, error: 'cierre_en_el_pasado' }] });
		await p.pulsar(alternar(p));
		await confirmar(p);
		assert.equal(p.uno('[data-formulario-abrir]').hidden, false);
		assert.equal(errorDe(p, 'panel-cierre-fecha'), t('ca', 'panel_error_cierre_en_el_pasado'));
	});

	it('al salir, la fecha escrita se borra y el formulario se cierra', async () => {
		const p = await dentro({ panel: [PASADO] });
		await p.pulsar(alternar(p));
		p.campo('panel-cierre-hora').value = '23:59';
		await p.salir();
		assert.equal(p.uno('[data-formulario-abrir]').hidden, true);
		assert.equal(p.campo('panel-cierre-hora').value, '');
	});
});

// --- Borrado por plazos ------------------------------------------------------------------------------

describe('panel · borrado por plazos (T184, FR-081, FR-084)', () => {
	const aviso = (tipo: 'inscripciones' | 'registros', cambios: object) => ({
		tipo,
		fecha: tipo === 'inscripciones' ? '2027-04-02T22:00:00+00:00' : '2028-01-02T23:00:00+00:00',
		disponible: false,
		hecho: false,
		hechoEn: null,
		...cambios,
	});
	const conAvisos = (inscripciones: object = {}, registros: object = {}): RespuestaApi => ({
		...PANEL,
		ok: true,
		avisosBorrado: [aviso('inscripciones', inscripciones), aviso('registros', registros)],
	});
	const ANTES = conAvisos();
	const DISPONIBLE = conAvisos({ disponible: true });
	const HECHO = conAvisos({ disponible: true, hecho: true, hechoEn: '2027-04-05T10:00:00+00:00' });

	const fila = (p: Panel, tipo: string) => p.uno(`[data-borrado="${tipo}"]`);
	const estado = (p: Panel, tipo: string) => fila(p, tipo).querySelector('[data-borrado-estado]')!.textContent;
	const boton = (p: Panel, tipo: string) => fila(p, tipo).querySelector('[data-borrado-abrir]')!;
	const enHueco = (p: Panel, hueco: string) => p.uno(hueco).querySelectorAll('[data-borrado]').map((nodo) => nodo.dataset.borrado);
	const arriba = (p: Panel) => enHueco(p, '[data-borrado-arriba]');
	const abajo = (p: Panel) => enHueco(p, '[data-borrado-abajo]');
	const caja = (p: Panel) => p.raiz.querySelector('[data-confirmacion-borrado]');
	const campoNombre = (p: Panel) => caja(p)!.querySelector('[data-borrado-nombre]')!;
	const definitivo = (p: Panel) => caja(p)!.querySelector('[data-borrado-si]')!;
	const fallo = (p: Panel) => caja(p)!.querySelector('[data-fallo]')!;
	const escribir = (p: Panel, valor: string) => {
		campoNombre(p).value = valor;
		campoNombre(p).emitir('input');
	};
	const enviar = async (p: Panel) => {
		caja(p)!.emitir('submit');
		await tic();
	};
	const abrirBorrado = (p: Panel, tipo = 'inscripciones') => p.pulsar(boton(p, tipo));

	it('antes de su fecha: las dos filas abajo, con el botón desactivado y el motivo', async () => {
		const p = await dentro({ panel: [ANTES] });
		assert.deepEqual([arriba(p), abajo(p)], [[], ['inscripciones', 'registros']]);
		assert.equal(estado(p, 'inscripciones'), 'Disponible a partir del 03/04/2027.');
		assert.equal(estado(p, 'registros'), 'Disponible a partir del 03/01/2028.');
		for (const tipo of ['inscripciones', 'registros']) {
			assert.equal(fila(p, tipo).hidden, false);
			assert.equal(boton(p, tipo).disabled, true);
			assert.equal(fila(p, tipo).classList.contains('pendiente'), false);
			await abrirBorrado(p, tipo);
		}
		assert.equal(caja(p), null);
	});

	it('al llegar su fecha, la fila sube como aviso y el botón se activa', async () => {
		const p = await dentro({ panel: [DISPONIBLE] });
		assert.deepEqual([arriba(p), abajo(p)], [['inscripciones'], ['registros']]);
		assert.equal(boton(p, 'inscripciones').disabled, false);
		assert.equal(fila(p, 'inscripciones').classList.contains('pendiente'), true);
		// «Disponible a partir del…» solo mientras todavía no se puede borrar.
		assert.equal(estado(p, 'inscripciones'), '');
		assert.equal(estado(p, 'registros'), 'Disponible a partir del 03/01/2028.');
		assert.equal(boton(p, 'registros').disabled, true);
	});

	it('hecho: abajo, con su fecha, sin aviso y con el botón desactivado', async () => {
		const p = await dentro({ panel: [HECHO] });
		assert.deepEqual([arriba(p), abajo(p)], [[], ['inscripciones', 'registros']]);
		assert.equal(estado(p, 'inscripciones'), 'Fet el 05/04/2027.');
		assert.equal(boton(p, 'inscripciones').disabled, true);
		assert.equal(fila(p, 'inscripciones').classList.contains('pendiente'), false);
		const sinFecha = await dentro({ panel: [conAvisos({ disponible: true, hecho: true })] });
		assert.equal(estado(sinFecha, 'inscripciones'), 'Ja està fet.');
	});

	it('la confirmación dice qué se borra y qué se conserva, y solo la de su tipo', async () => {
		const p = await dentro({ panel: [conAvisos({ disponible: true }, { disponible: true })] });
		await abrirBorrado(p, 'registros');
		const texto = caja(p)!.textContent;
		assert.ok(texto.includes(t('ca', 'panel_borrado_se_borra_registros')));
		assert.ok(texto.includes(t('ca', 'panel_borrado_se_conserva_registros')));
		assert.ok(!texto.includes(t('ca', 'panel_borrado_se_borra_inscripciones')));
		assert.equal(caja(p)!.querySelector('[data-borrado-escribir]')!.textContent, 'Per a confirmar, cal escriure: Torneig de Nadal');
		assert.equal(Nodo.enfocado, caja(p)!.querySelector('[data-pregunta-borrado]'));
	});

	it('con la confirmación abierta no se repite el título ni queda «Esborrar…»; al cerrar vuelven', async () => {
		const p = await dentro({ panel: [DISPONIBLE, HECHO], borrado: [{ ok: true }] });
		const titulo = () => fila(p, 'inscripciones').querySelector('[data-borrado-titulo]')!;
		const aLaVista = () => [!titulo().hidden, !boton(p, 'inscripciones').hidden];
		await abrirBorrado(p);
		assert.deepEqual(aLaVista(), [false, false]);
		await p.pulsar(caja(p)!.querySelector('[data-no]')!);
		assert.deepEqual(aLaVista(), [true, true]);
		await abrirBorrado(p);
		escribir(p, 'Torneig de Nadal');
		await enviar(p);
		assert.deepEqual(aLaVista(), [true, true]);
	});

	it('«Esborrar definitivament» solo se activa si el nombre coincide exacto', async () => {
		const p = await dentro({ panel: [DISPONIBLE] });
		await abrirBorrado(p);
		assert.equal(definitivo(p).disabled, true);
		for (const valor of ['torneig de nadal', 'Torneig de Nadal ', ' Torneig de Nadal', 'Torneig']) {
			escribir(p, valor);
			assert.equal(definitivo(p).disabled, true, valor);
			await enviar(p);
		}
		assert.equal(escrituras(p).length, 0);
		escribir(p, 'Torneig de Nadal');
		assert.equal(definitivo(p).disabled, false);
	});

	it('al borrar manda el tipo y lo escrito, recarga, lo anuncia y la fila queda hecha', async () => {
		const p = await dentro({ panel: [DISPONIBLE, HECHO], borrado: [{ ok: true }], 'sin-imagen': [SIN_IMAGEN, { ok: true, jugadores: [] }] });
		await abrirBorrado(p);
		escribir(p, 'Torneig de Nadal');
		await enviar(p);
		assert.deepEqual(escrituras(p), [{ ruta: 'borrado', cuerpo: { tipo: 'inscripciones', confirmacion: 'Torneig de Nadal' }, metodo: 'POST' }]);
		assert.equal(caja(p), null);
		assert.equal(estado(p, 'inscripciones'), 'Fet el 05/04/2027.');
		assert.equal(anuncio(p), "S'han esborrat les dades d'inscripció.");
		assert.equal(Nodo.enfocado, fila(p, 'inscripciones').querySelector('[data-borrado-titulo]'));
		assert.equal(p.uno('[data-sin-imagen-recuento]').textContent, t('ca', 'panel_sin_imagen_vacia'));
	});

	for (const [error, extra, frase] of [
		['inscripciones_sin_borrar', {}, "Primer cal esborrar les dades d'inscripció."],
		['confirmacion_incorrecta', {}, "El nom no coincideix. Cal escriure'l tal com apareix."],
		['plazo_no_cumplido', { disponibleDesde: '2028-01-02T23:00:00+00:00' }, 'Encara no es pot esborrar. Disponible a partir del 03/01/2028.'],
		['no_disponible', {}, t('ca', 'panel_error_desar')],
	] as const) {
		it(`si falla (${error}), la frase en la confirmación`, async () => {
			const p = await dentro({ panel: [conAvisos({ disponible: true }, { disponible: true })], borrado: [{ ok: false, error, ...extra }] });
			await abrirBorrado(p, 'registros');
			escribir(p, 'Torneig de Nadal');
			await enviar(p);
			assert.equal(fallo(p).textContent, frase);
			assert.equal(fallo(p).hidden, false);
			assert.equal(definitivo(p).disabled, false);
		});
	}

	it('un doble envío manda una sola petición', async () => {
		const p = await dentro({ panel: [DISPONIBLE], borrado: [new Promise<RespuestaApi>(() => {})] });
		await abrirBorrado(p);
		escribir(p, 'Torneig de Nadal');
		await enviar(p);
		await enviar(p);
		assert.equal(escrituras(p).length, 1);
	});

	it('«Cancel·lar» y Escape cierran sin mandar nada y devuelven el foco', async () => {
		const p = await dentro({ panel: [DISPONIBLE] });
		await abrirBorrado(p);
		await p.pulsar(caja(p)!.querySelector('[data-no]')!);
		assert.equal(caja(p), null);
		assert.equal(Nodo.enfocado, boton(p, 'inscripciones'));
		await abrirBorrado(p);
		campoNombre(p).emitir('keydown', { key: 'Escape' });
		assert.equal(caja(p), null);
		assert.equal(escrituras(p).length, 0);
	});

	it('al salir se cierra la confirmación y las filas se esconden', async () => {
		const p = await dentro({ panel: [DISPONIBLE] });
		await abrirBorrado(p);
		await p.salir();
		assert.equal(caja(p), null);
		assert.equal(fila(p, 'inscripciones').hidden, true);
	});
});

describe('panel · el foco no se pierde cuando algo falla', () => {
	const FALLO: RespuestaApi = { ok: false, error: 'no_disponible' };

	it('al fallar un pago, vuelve a la casilla', async () => {
		const p = await abrirRayos({ pago: [FALLO] });
		Nodo.enfocado = null;
		await marcar(p, 'Marta García', false);
		assert.equal(Nodo.enfocado, casilla(p, 'Marta García'));
	});

	it('al fallar una acción confirmada, vuelve a su botón', async () => {
		const p = await abrirRayos({ 'equipo/borrar': [FALLO] });
		await p.pulsar(p.equipo('Los Rayos').querySelector('[data-borrar-equipo]')!);
		Nodo.enfocado = null;
		await confirmar(p);
		assert.equal(Nodo.enfocado, confirmacion(p)!.querySelector('[data-si]'));
	});

	it('al fallar «Veure dades», «Reenviar» u «Obrir», vuelve al botón pulsado', async () => {
		const p = await dentro({ panel: [{ ...CERRADAS_A_MANO, ok: true, correosFallidos: 1 }], jugador: [FALLO], inscripciones: [FALLO], correos: [{ ok: true, correos: [{ id: 'c1', tipo: 'C4', creadoEn: '2026-12-03T17:12:00Z', reenviable: true }] }, FALLO] });
		Nodo.enfocado = null;
		await verDatos(p, 'Nil Mas');
		assert.equal(Nodo.enfocado, p.jugador('Nil Mas').querySelector('[data-ver-datos]'));
		await p.pulsar(p.uno('[data-correos-revisar]'));
		Nodo.enfocado = null;
		await p.pulsar(p.uno('[data-reenviar-correo]'));
		assert.equal(Nodo.enfocado, p.uno('[data-reenviar-correo]'));
		Nodo.enfocado = null;
		await p.pulsar(alternar(p));
		await confirmar(p);
		assert.equal(Nodo.enfocado, alternar(p));
	});

	it('«Obrir» solo se describe con el aviso del IBAN cuando falta', async () => {
		const sin = await dentro({ panel: [conTorneo({ inscripcionesAbiertas: false, ibanConfigurado: false })] });
		assert.equal(alternar(sin).getAttribute('aria-describedby'), 'panel-aviso-iban');
		const con = await dentro();
		assert.equal(alternar(con).getAttribute('aria-describedby'), null);
		assert.equal(alternar(con).getAttribute('aria-expanded'), null);
	});
});

describe('panel · frases propias de cada fallo (diseno.md S8)', () => {
	const FRASES = {
		panel_entrando: ['Entrant…', 'Entrando…'],
		panel_error_entrar: ["No s'ha pogut entrar. Cal tornar-ho a provar.", 'No se ha podido entrar. Hay que volver a intentarlo.'],
		panel_error_salir: ["No s'ha pogut eixir. Cal tornar-ho a provar.", 'No se ha podido salir. Hay que volver a intentarlo.'],
		panel_error_cargar_datos: ["No s'han pogut carregar les dades. Cal tornar-ho a provar.", 'No se han podido cargar los datos. Hay que volver a intentarlo.'],
		panel_sin_javascript: ['Cal activar JavaScript per a usar el panell.', 'Hay que activar JavaScript para usar el panel.'],
	} as const;
	const componente = (nombre: string) => readFileSync(join(process.cwd(), 'src/components/inscripciones/panel', nombre), 'utf8');

	it('las cinco están en los dos idiomas', () => {
		for (const [clave, [ca, es]] of Object.entries(FRASES)) {
			assert.equal(t('ca', clave as keyof typeof FRASES), ca);
			assert.equal(t('es', clave as keyof typeof FRASES), es);
		}
	});

	it('«Entrar» dice «Entrant…» mientras envía', () => {
		assert.match(componente('PasoVerificacion.astro'), /textoOcupado=\{t\(lang, 'panel_entrando'\)\}/);
	});

	it('sin JavaScript, la página lo dice', () => {
		assert.match(componente('PaginaPanel.astro'), /<noscript>[\s\S]*panel_sin_javascript[\s\S]*<\/noscript>/);
	});

	it('si no cargan los correos fallidos, lo dice', async () => {
		const p = await dentro({ panel: [{ ...PANEL, ok: true, correosFallidos: 1 }], correos: [{ ok: false, error: 'no_disponible' }] });
		await p.pulsar(p.uno('[data-correos-revisar]'));
		assert.equal(anuncio(p), t('ca', 'panel_error_cargar_datos'));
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
