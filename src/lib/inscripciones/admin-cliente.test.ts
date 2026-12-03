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

function paginaFalsa() {
	const salir = oculto(el('button', { type: 'button', 'data-salir': '' }, 'Eixir'));
	const raiz = el(
		'main',
		{ 'data-panel': '', 'data-idioma': 'ca', 'data-texto-qr': t('ca', 'panel_mfa_qr_alt') },
		el('header', {}, el('h1', { 'data-titulo-panel': '' }, 'Inscripcions · Torneig de Nadal'), salir),
		avisoFalso('data-aviso-salir'),
		accesoFalso(),
		oculto(el('div', { 'data-contenido-panel': '' })),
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

/** `respuestas` por ruta (`'sesion'`, `'DELETE sesion'`…), en orden; la última se repite. */
function montar(respuestas: Record<string, RespuestaApi[]> = {}) {
	const llamadas: Llamada[] = [];
	const cliente: ClienteAdmin = {
		async llamar(ruta, cuerpo, metodo = 'POST') {
			llamadas.push({ ruta, cuerpo, metodo });
			const cola = respuestas[metodo === 'DELETE' ? `DELETE ${ruta}` : ruta] ?? [];
			return (cola.length > 1 ? cola.shift() : cola[0]) ?? { ok: true };
		},
	};
	const raiz = paginaFalsa();
	iniciarPanel(raiz as unknown as HTMLElement, { cliente });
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
	return { raiz, llamadas, uno, campo, entrar, verificar, salir, aviso, errorDe, visible };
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
	it('al abrir se ve el formulario de acceso y nada del panel ni «Eixir»', () => {
		const p = montar();
		assert.ok(p.visible('[data-acceso]'));
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.ok(!p.visible('[data-formulario="codigo"]'));
		assert.ok(!p.visible('[data-contenido-panel]'));
		assert.ok(!p.visible('[data-salir]'));
	});

	it('manda correo y contraseña y, con factor, pide el código y le da el foco; la contraseña se vacía', async () => {
		const p = montar({ sesion: [VERIFICAR] });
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
		const p = montar({ sesion: [{ ok: false, error: 'credenciales' }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_credenciales'));
		assert.equal(p.errorDe('acceso-correo'), null);
		assert.equal(p.errorDe('acceso-contrasena'), null);
		assert.equal(p.campo('acceso-correo').value, 'webmaster@local.test');
		assert.equal(p.campo('acceso-contrasena').value, '');
		assert.equal(Nodo.enfocado, p.campo('acceso-contrasena'));
	});

	it('sin correo o sin contraseña no se pregunta al servidor: mismo mensaje y foco en el campo vacío', async () => {
		const p = montar();
		await p.entrar('', 'x');
		assert.equal(p.llamadas.length, 0);
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_credenciales'));
		assert.equal(Nodo.enfocado, p.campo('acceso-correo'));
	});

	it('límite de intentos: «Cal esperar 8 minuts»', async () => {
		const p = montar({ sesion: [{ ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), 'Massa intents seguits. Cal esperar 8 minuts.');
	});

	it('sin servicio: un aviso y sigue en el mismo paso', async () => {
		const p = montar({ sesion: [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_cargar'));
		assert.ok(p.visible('[data-formulario="contrasena"]'));
	});

	it('un doble envío solo manda una petición', async () => {
		const p = montar({ sesion: [VERIFICAR] });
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
		const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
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
			const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: true, factorId: 'f1', uri: URI, qr }] });
			await p.entrar();
			assert.equal(p.uno('[data-hueco-qr]').querySelector('img'), null, String(qr));
			assert.equal(p.uno('[data-texto-clave]').textContent, CLAVE);
		}
	});

	it('si el factor ya estaba (409 mfa_ya_activa), pide solo el código', async () => {
		const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: false, error: 'mfa_ya_activa' }] });
		await p.entrar();
		assert.ok(!p.visible('[data-alta]'));
		assert.ok(p.visible('[data-formulario="codigo"]'));
	});

	it('si el alta falla, vuelve al primer paso con un aviso', async () => {
		const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		assert.ok(p.visible('[data-formulario="contrasena"]'));
		assert.ok(!p.visible('[data-formulario="codigo"]'));
		assert.equal(p.aviso('[data-aviso-contrasena]'), t('ca', 'panel_error_cargar'));
	});

	it('al terminar el alta, el QR y la clave se quitan del DOM', async () => {
		const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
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
		const p = montar({ sesion: [VERIFICAR], ...respuestas });
		await p.entrar();
		return p;
	};

	it('manda el código y, si es bueno, entra: se ve el panel, se vacía el campo y el foco va al título', async () => {
		const p = await hastaElCodigo({});
		await p.verificar('123 456');
		assert.deepEqual(p.llamadas.at(-1), { ruta: 'sesion/mfa', cuerpo: { codigo: '123 456' }, metodo: 'POST' });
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
		const p = montar({ sesion: [VERIFICAR] });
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
		const p = montar({ sesion: [ALTA], 'sesion/mfa/alta': [FACTOR] });
		await p.entrar();
		await p.salir();
		assert.ok(!p.raiz.volcado().includes(CLAVE));
		assert.ok(!p.raiz.volcado().includes(QR));
	});

	it('si no se puede cerrar, no se finge: sigue dentro con un aviso', async () => {
		const p = montar({ sesion: [VERIFICAR], 'DELETE sesion': [{ ok: false, error: 'no_disponible' }] });
		await p.entrar();
		await p.verificar();
		await p.salir();
		assert.ok(p.visible('[data-contenido-panel]'));
		assert.equal(p.aviso('[data-aviso-salir]'), t('ca', 'panel_error_desar'));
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
