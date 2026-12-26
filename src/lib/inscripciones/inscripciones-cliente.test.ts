/**
 * Tests del cliente base de las inscripciones (T041, diseno.md §2): `src/scripts/inscripciones-cliente.ts`.
 * El script no toca el DOM al cargarse, así que se prueba en Node con elementos falsos.
 *
 * Vive aquí porque `npm test` solo recoge `src/lib/` y `scripts/`.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
	clienteDelEntorno,
	crearClaveEnvio,
	crearClienteApi,
	ejecutarOcupado,
	formatearEspera,
	iniciarPaginaVerificacion,
	iniciarUnirse,
	inscripcionesCerradas,
	leerFragmento,
	marcarBotonOcupado,
	mostrarResumenErrores,
	ocultarResumenErrores,
	pintarErrorCampo,
	protegerDatosSinEnviar,
	textoDeError,
	tituloResumenErrores,
} from '../../scripts/inscripciones-cliente.ts';
import type { ClienteApi, RespuestaApi } from '../../scripts/inscripciones-cliente.ts';
import { t } from '../../components/inscripciones/textos-inscripciones.ts';

const TOKEN = 'Hk3pQ9xLmN2vB7cD4eF5gA'; // 22 caracteres base64url, como los de la base
const OTRO_TOKEN = 'aaaaaaaaaaaaaaaaaaaaaa';

// --- Elementos falsos ------------------------------------------------------------------------------

class Falso {
	hidden = false;
	disabled = false;
	textContent: string | null = '';
	dataset: Record<string, string | undefined> = {};
	atributos = new Map<string, string>();
	hijos: Falso[] = [];
	foco = 0;
	porSelector = new Map<string, Falso>();
	escuchas: Array<{ tipo: string; funcion: (evento: unknown) => void }> = [];
	ownerDocument = { createElement: (etiqueta: string) => new Falso(etiqueta), getElementById: () => null };

	etiqueta: string;

	constructor(etiqueta = 'div') {
		this.etiqueta = etiqueta;
	}

	setAttribute(nombre: string, valor: string): void {
		this.atributos.set(nombre, valor);
	}
	removeAttribute(nombre: string): void {
		this.atributos.delete(nombre);
	}
	getAttribute(nombre: string): string | null {
		return this.atributos.get(nombre) ?? null;
	}
	querySelector(selector: string): Falso | null {
		return this.porSelector.get(selector) ?? null;
	}
	focus(): void {
		this.foco += 1;
	}
	replaceChildren(...nodos: Falso[]): void {
		this.hijos = nodos;
	}
	append(...nodos: Falso[]): void {
		this.hijos.push(...nodos);
	}
	addEventListener(tipo: string, funcion: (evento: unknown) => void): void {
		this.escuchas.push({ tipo, funcion });
	}
	removeEventListener(tipo: string, funcion: (evento: unknown) => void): void {
		this.escuchas = this.escuchas.filter((e) => !(e.tipo === tipo && e.funcion === funcion));
	}
	emitir(tipo: string, evento: unknown = {}): void {
		for (const escucha of this.escuchas.filter((e) => e.tipo === tipo)) {
			escucha.funcion(evento);
		}
	}
}

function comoDom<T>(falso: Falso): T {
	return falso as unknown as T;
}

// --- Fragmento y clave de envío ------------------------------------------------------------------------

describe('leerFragmento', () => {
	it('lee cada tipo de token del fragmento: t, r, v y g', () => {
		for (const clave of ['t', 'r', 'v', 'g'] as const) {
			assert.deepEqual(leerFragmento(`#${clave}=${TOKEN}`), { [clave]: TOKEN });
		}
	});

	it('acepta el fragmento sin la almohadilla', () => {
		assert.deepEqual(leerFragmento(`t=${TOKEN}`), { t: TOKEN });
	});

	it('lee varios si vienen separados por &', () => {
		assert.deepEqual(leerFragmento(`#t=${TOKEN}&r=${OTRO_TOKEN}`), { t: TOKEN, r: OTRO_TOKEN });
	});

	it('sin fragmento, vacío o sin valor, no devuelve nada', () => {
		assert.deepEqual(leerFragmento(''), {});
		assert.deepEqual(leerFragmento('#'), {});
		assert.deepEqual(leerFragmento('#t='), {});
		assert.deepEqual(leerFragmento('#t'), {});
	});

	it('descarta un token con forma rara en vez de mandarlo al servidor', () => {
		for (const malo of ['corto', `${TOKEN}x`, 'Hk3pQ9xLmN2vB7cD4eF5g!', 'Hk3pQ9xLmN2vB7cD4e F5g', '<script>alert(1)</scr>']) {
			assert.deepEqual(leerFragmento(`#t=${malo}`), {}, malo);
		}
	});

	it('no existe #c=: unirse con código va por formulario y no por la dirección (FR-028)', () => {
		assert.deepEqual(leerFragmento(`#c=${TOKEN}`), {});
	});

	it('ignora los prefijos que no existen y no admite el código de equipo (FR-028)', () => {
		assert.deepEqual(leerFragmento(`#x=${TOKEN}&codigo=123456`), {});
	});

	it('con una clave repetida se queda con la primera', () => {
		assert.deepEqual(leerFragmento(`#t=${TOKEN}&t=${OTRO_TOKEN}`), { t: TOKEN });
	});
});

describe('crearClaveEnvio', () => {
	it('genera un UUID v4 distinto cada vez', () => {
		const a = crearClaveEnvio();
		const b = crearClaveEnvio();
		assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		assert.notEqual(a, b);
	});

	it('usa el generador que se le pase (para las pruebas)', () => {
		assert.equal(crearClaveEnvio(() => 'fija'), 'fija');
	});
});

// --- Llamadas a la API ----------------------------------------------------------------------------------

function respuestaJson(estado: number, cuerpo: unknown): Response {
	return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });
}

describe('crearClienteApi (modo real)', () => {
	it('hace POST de JSON a la ruta, sin guardar nada en caché, y devuelve el cuerpo', async () => {
		const llamadas: Array<{ url: string; init: RequestInit }> = [];
		const cliente = crearClienteApi({
			peticion: async (url, init) => {
				llamadas.push({ url: String(url), init: init ?? {} });
				return respuestaJson(200, { ok: true, equipo: { nombre: 'Los Rayos' } });
			},
		});

		const respuesta = await cliente.llamar('/api/equipos', { idioma: 'ca', claveEnvio: 'x' });

		assert.deepEqual(respuesta, { ok: true, equipo: { nombre: 'Los Rayos' } });
		assert.equal(llamadas.length, 1);
		assert.equal(llamadas[0].url, '/api/equipos');
		assert.equal(llamadas[0].init.method, 'POST');
		assert.equal(llamadas[0].init.cache, 'no-store');
		assert.equal(new Headers(llamadas[0].init.headers).get('content-type'), 'application/json');
		assert.deepEqual(JSON.parse(String(llamadas[0].init.body)), { idioma: 'ca', claveEnvio: 'x' });
	});

	it('devuelve tal cual un error de negocio (409) con sus extras', async () => {
		const cliente = crearClienteApi({
			peticion: async () => respuestaJson(429, { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }),
		});
		assert.deepEqual(await cliente.llamar('/api/acceso', { codigo: '123456' }), {
			ok: false,
			error: 'limite_intentos',
			reintentarEnSegundos: 480,
		});
	});

	it('devuelve los campos de un 400 para marcar cada uno sin perder lo escrito', async () => {
		const cliente = crearClienteApi({
			peticion: async () => respuestaJson(400, { ok: false, error: 'datos_no_validos', campos: { correo: 'correo_no_valido' } }),
		});
		const respuesta = await cliente.llamar('/api/equipos', {});
		assert.deepEqual(respuesta, { ok: false, error: 'datos_no_validos', campos: { correo: 'correo_no_valido' } });
	});

	it('un fallo de red es «no_disponible» y no lanza', async () => {
		const cliente = crearClienteApi({
			peticion: async () => {
				throw new TypeError('Failed to fetch');
			},
		});
		assert.deepEqual(await cliente.llamar('/api/equipos', {}), { ok: false, error: 'no_disponible' });
	});

	it('una respuesta que no es JSON (una página de error de Netlify) es «no_disponible»', async () => {
		const cliente = crearClienteApi({ peticion: async () => new Response('<html>502</html>', { status: 502 }) });
		assert.deepEqual(await cliente.llamar('/api/equipos', {}), { ok: false, error: 'no_disponible' });
	});

	it('un JSON sin la forma del contrato es «no_disponible»', async () => {
		for (const cuerpo of [null, [], 'texto', { equipo: 1 }, { ok: false }, { ok: false, error: '' }]) {
			const cliente = crearClienteApi({ peticion: async () => respuestaJson(200, cuerpo) });
			assert.deepEqual(await cliente.llamar('/api/equipos', {}), { ok: false, error: 'no_disponible' }, JSON.stringify(cuerpo));
		}
	});

	it('si el servidor tarda más del tiempo máximo, es «no_disponible» y no se queda esperando', async () => {
		const cliente = crearClienteApi({
			tiempoMaximoMs: 20,
			peticion: (_url, init) =>
				new Promise((_resolver, rechazar) => {
					init?.signal?.addEventListener('abort', () => rechazar(new DOMException('Tiempo agotado', 'TimeoutError')));
				}),
		});
		const inicio = Date.now();
		assert.deepEqual(await cliente.llamar('/api/equipos', {}), { ok: false, error: 'no_disponible' });
		assert.ok(Date.now() - inicio < 1000);
	});

	it('solo llama a rutas de /api/: otra ruta es un fallo del programador, no una petición', async () => {
		const cliente = crearClienteApi({ peticion: async () => respuestaJson(200, { ok: true }) });
		await assert.rejects(() => cliente.llamar('https://otro.sitio/api/equipos', {}), /\/api\//);
		await assert.rejects(() => cliente.llamar('/otra', {}), /\/api\//);
	});
});

describe('clienteDelEntorno', () => {
	it('en modo prueba responde con el simulador y no llama a la red', async () => {
		let hechas = 0;
		const cliente = await clienteDelEntorno('prueba', {
			peticion: async () => {
				hechas += 1;
				return respuestaJson(200, { ok: true });
			},
			retardoMs: 0,
		});
		const respuesta = await cliente.llamar('/api/acceso', { codigo: '123456' });
		assert.equal(respuesta.ok, true);
		assert.equal(hechas, 0);
	});

	it('sin modo, o en modo real, llama al servidor', async () => {
		for (const modo of [undefined, '', 'real']) {
			let hechas = 0;
			const cliente = await clienteDelEntorno(modo, {
				peticion: async () => {
					hechas += 1;
					return respuestaJson(200, { ok: true });
				},
			});
			await cliente.llamar('/api/acceso', { codigo: '123456' });
			assert.equal(hechas, 1, `modo ${String(modo)}`);
		}
	});
});

// --- Textos de error --------------------------------------------------------------------------------------

describe('formatearEspera', () => {
	it('menos de un minuto, en segundos', () => {
		assert.equal(formatearEspera('ca', 40), '40 segons');
		assert.equal(formatearEspera('es', 40), '40 segundos');
		assert.equal(formatearEspera('ca', 1), '1 segon');
		assert.equal(formatearEspera('es', 1), '1 segundo');
	});

	it('un minuto o más, en minutos redondeados hacia arriba (nunca promete menos de lo que falta)', () => {
		assert.equal(formatearEspera('ca', 60), '1 minut');
		assert.equal(formatearEspera('es', 61), '2 minutos');
		assert.equal(formatearEspera('ca', 480), '8 minuts');
		assert.equal(formatearEspera('es', 3600), '60 minutos');
	});

	it('un valor raro (0, negativo, decimal o ausente) no deja un texto absurdo', () => {
		assert.equal(formatearEspera('es', 0), '1 segundo');
		assert.equal(formatearEspera('es', -5), '1 segundo');
		assert.equal(formatearEspera('es', 40.2), '41 segundos');
		assert.equal(formatearEspera('es', undefined), '1 minuto');
	});
});

describe('textoDeError', () => {
	it('las frases literales de las historias salen tal cual en castellano', () => {
		assert.equal(textoDeError('es', { ok: false, error: 'nombre_repetido' }), 'Ya hay un equipo con este nombre');
		assert.equal(textoDeError('es', { ok: false, error: 'nombre_ofensivo' }), 'Este nombre no está permitido por ser ofensivo');
		assert.equal(textoDeError('es', { ok: false, error: 'codigo_no_valido' }), 'Código no válido');
		assert.equal(
			textoDeError('es', { ok: false, error: 'jugador_duplicado' }),
			'Este jugador ya está inscrito en otro equipo del torneo',
		);
	});

	it('traduce al idioma de la página', () => {
		assert.equal(textoDeError('ca', { ok: false, error: 'codigo_no_valido' }), 'Codi no vàlid');
	});

	it('el límite de intentos lleva la espera con su unidad', () => {
		assert.match(
			textoDeError('ca', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }),
			/d'ací a 8 minuts\.$/,
		);
		assert.match(textoDeError('es', { ok: false, error: 'limite_intentos', reintentarEnSegundos: 40 }), /dentro de 40 segundos\.$/);
	});

	it('el límite de intentos cambia de frase al crear equipos y al enviar el formulario del tutor (FR-106)', () => {
		const respuesta = { ok: false as const, error: 'limite_intentos', reintentarEnSegundos: 600 };
		assert.match(textoDeError('es', respuesta, { formulario: 'crear_equipo' }), /varios equipos/);
		assert.match(textoDeError('es', respuesta, { formulario: 'formulario_tutor' }), /muchos formularios/);
		assert.match(textoDeError('es', respuesta), /Demasiados intentos/);
	});

	it('un código incorrecto dice cuántos intentos quedan, y con uno solo usa el singular', () => {
		assert.match(textoDeError('es', { ok: false, error: 'codigo_incorrecto', intentosRestantes: 3 }), /Le quedan 3 intentos/);
		assert.match(textoDeError('es', { ok: false, error: 'codigo_incorrecto', intentosRestantes: 1 }), /Le queda 1 intento\./);
	});

	it('la categoría que corresponde y la pedida se escriben con lo que se les pase', () => {
		const texto = textoDeError(
			'es',
			{ ok: false, error: 'fuera_de_categoria', categoriaCorrecta: 'infantil-cadet' },
			{ huecos: { categoriaCorrecta: 'infantil/cadete', categoriaPedida: 'juvenil/sénior' } },
		);
		assert.equal(texto, 'Por el año de nacimiento, el equipo será infantil/cadete, no juvenil/sénior.');
	});

	it('fuera_de_categoria tiene dos variantes según quién lo recibe (S4 y S5)', () => {
		const respuesta = { ok: false as const, error: 'fuera_de_categoria' };
		assert.match(textoDeError('es', respuesta, { formulario: 'jugador_infantil' }), /tutor legal/);
		assert.match(
			textoDeError('es', respuesta, { formulario: 'equipo_infantil', huecos: { desde: 2011, hasta: 2014 } }),
			/nacidos de 2011 a 2014/,
		);
	});

	it('no_disponible al crear un equipo tiene su frase', () => {
		assert.match(textoDeError('es', { ok: false, error: 'no_disponible' }, { formulario: 'crear_equipo' }), /No se ha podido crear el equipo/);
		assert.match(textoDeError('es', { ok: false, error: 'no_disponible' }), /^No se ha podido enviar/);
	});

	it('un código que la interfaz no conoce o que solo sale del servidor se dice como «servicio caído»', () => {
		for (const error of ['no_implementado', 'cuerpo_demasiado_grande', 'cuerpo_no_valido', 'no_encontrado', 'metodo_no_permitido', 'inventado']) {
			assert.equal(
				textoDeError('es', { ok: false, error }),
				textoDeError('es', { ok: false, error: 'no_disponible' }),
				error,
			);
		}
	});

	it('nunca deja un hueco {…} sin rellenar a la vista', () => {
		assert.ok(!/[{}]/.test(textoDeError('es', { ok: false, error: 'equipo_completo' })));
		assert.ok(!/[{}]/.test(textoDeError('es', { ok: false, error: 'fuera_de_categoria' })));
		assert.ok(!/[{}]/.test(textoDeError('ca', { ok: false, error: 'limite_intentos' })));
	});

	it('el texto del servidor no se cuela: si trae un campo «mensaje», se ignora', () => {
		const texto = textoDeError('es', { ok: false, error: 'codigo_no_valido', mensaje: '<img src=x onerror=alert(1)>' });
		assert.equal(texto, 'Código no válido');
	});
});

describe('tituloResumenErrores', () => {
	it('dice cuántas cosas hay que corregir, con singular', () => {
		assert.equal(tituloResumenErrores('ca', 3), 'Hi ha 3 coses per corregir');
		assert.equal(tituloResumenErrores('es', 1), 'Hay 1 cosa que corregir');
		assert.equal(tituloResumenErrores('es', 2), 'Hay 2 cosas que corregir');
	});
});

// --- Botón ocupado y resumen de errores ----------------------------------------------------------------

function botonFalso(): Falso {
	const boton = new Falso('button');
	boton.dataset.texto = 'Crear l\'equip';
	boton.dataset.textoOcupado = 'Creant l\'equip…';
	const texto = new Falso('span');
	texto.textContent = boton.dataset.texto;
	boton.porSelector.set('[data-texto-boton]', texto);
	return boton;
}

describe('marcarBotonOcupado', () => {
	it('ocupado: se desactiva, lleva aria-busy y cambia el texto', () => {
		const boton = botonFalso();
		marcarBotonOcupado(comoDom(boton), true);
		assert.equal(boton.disabled, true);
		assert.equal(boton.getAttribute('aria-busy'), 'true');
		assert.equal(boton.querySelector('[data-texto-boton]')?.textContent, "Creant l'equip…");
	});

	it('libre: se reactiva, quita aria-busy y devuelve el texto', () => {
		const boton = botonFalso();
		marcarBotonOcupado(comoDom(boton), true);
		marcarBotonOcupado(comoDom(boton), false);
		assert.equal(boton.disabled, false);
		assert.equal(boton.getAttribute('aria-busy'), null);
		assert.equal(boton.querySelector('[data-texto-boton]')?.textContent, "Crear l'equip");
	});
});

describe('ejecutarOcupado', () => {
	it('marca el botón mientras dura la acción y lo libera al terminar', async () => {
		const boton = botonFalso();
		let ocupadoDurante: string | null = null;
		const resultado = await ejecutarOcupado(comoDom(boton), async () => {
			ocupadoDurante = boton.getAttribute('aria-busy');
			return 42;
		});
		assert.equal(resultado, 42);
		assert.equal(ocupadoDurante, 'true');
		assert.equal(boton.getAttribute('aria-busy'), null);
	});

	it('un segundo envío mientras el primero sigue (doble clic) no ejecuta nada', async () => {
		const boton = botonFalso();
		let ejecuciones = 0;
		let soltar: () => void = () => {};
		const primera = ejecutarOcupado(comoDom(boton), () => {
			ejecuciones += 1;
			return new Promise<void>((resolver) => {
				soltar = resolver;
			});
		});
		const segunda = await ejecutarOcupado(comoDom(boton), async () => {
			ejecuciones += 1;
		});
		assert.equal(segunda, undefined);
		assert.equal(ejecuciones, 1);
		soltar();
		await primera;
		assert.equal(boton.getAttribute('aria-busy'), null);
	});

	it('libera el botón aunque la acción lance', async () => {
		const boton = botonFalso();
		await assert.rejects(
			() =>
				ejecutarOcupado(comoDom(boton), async () => {
					throw new Error('fallo');
				}),
			/fallo/,
		);
		assert.equal(boton.disabled, false);
		assert.equal(boton.getAttribute('aria-busy'), null);
	});
});

describe('ejecutarOcupado · el foco (T197)', () => {
	/** Como el navegador: al desactivar el botón que tiene el foco, el foco cae en `body`. */
	function botonEnDocumento(conFoco = true) {
		const boton = botonFalso();
		const doc = { body: new Falso('body'), activeElement: null as Falso | null };
		doc.activeElement = conFoco ? boton : doc.body;
		boton.ownerDocument = doc as unknown as Falso['ownerDocument'];
		let desactivado = false;
		Object.defineProperty(boton, 'disabled', {
			get: () => desactivado,
			set: (valor: boolean) => {
				desactivado = valor;
				if (valor && doc.activeElement === boton) {
					doc.activeElement = doc.body;
				}
			},
		});
		boton.focus = () => {
			doc.activeElement = boton;
		};
		return { boton, doc };
	}

	it('si el botón tenía el foco, lo recupera al terminar', async () => {
		const { boton, doc } = botonEnDocumento();
		await ejecutarOcupado(comoDom(boton), async () => {});
		assert.equal(doc.activeElement, boton);
	});

	it('si la acción lleva el foco a otro sitio, no se lo quita', async () => {
		const { boton, doc } = botonEnDocumento();
		const campo = new Falso('input');
		await ejecutarOcupado(comoDom(boton), async () => {
			doc.activeElement = campo;
		});
		assert.equal(doc.activeElement, campo);
	});

	it('si el botón no tenía el foco, no lo coge', async () => {
		const { boton, doc } = botonEnDocumento(false);
		await ejecutarOcupado(comoDom(boton), async () => {});
		assert.equal(doc.activeElement, doc.body);
	});
});

function resumenFalso(): { resumen: Falso; titulo: Falso; lista: Falso } {
	const resumen = new Falso('section');
	resumen.hidden = true;
	const titulo = new Falso('span');
	const lista = new Falso('ul');
	resumen.porSelector.set('[data-titulo-resumen]', titulo);
	resumen.porSelector.set('[data-lista-errores]', lista);
	return { resumen, titulo, lista };
}

describe('mostrarResumenErrores', () => {
	it('escribe el título y un enlace por error, lo muestra y le da el foco', () => {
		const { resumen, titulo, lista } = resumenFalso();
		mostrarResumenErrores(comoDom(resumen), 'Hi ha 2 coses per corregir', [
			{ campo: 'crear-correo', texto: 'Escriga un correu vàlid' },
			{ campo: 'crear-equipo', texto: 'Ja hi ha un equip amb aquest nom' },
		]);

		assert.equal(resumen.hidden, false);
		assert.equal(resumen.foco, 1);
		assert.equal(titulo.textContent, 'Hi ha 2 coses per corregir');
		assert.equal(lista.hijos.length, 2);
		const enlace = lista.hijos[0].hijos[0];
		assert.equal(enlace.getAttribute('href'), '#crear-correo');
		assert.equal(enlace.textContent, 'Escriga un correu vàlid');
	});

	it('escribe el texto como texto, nunca como HTML', () => {
		const { resumen, lista } = resumenFalso();
		const peligroso = '<img src=x onerror=alert(1)>';
		mostrarResumenErrores(comoDom(resumen), 'Hi ha 1 cosa per corregir', [{ campo: 'a', texto: peligroso }]);
		assert.equal(lista.hijos[0].hijos[0].textContent, peligroso);
		assert.equal('innerHTML' in lista, false, 'el falso no tiene innerHTML: si el código lo usara, no habría dónde escribir');
	});

	it('con una lista vacía no enseña nada', () => {
		const { resumen } = resumenFalso();
		mostrarResumenErrores(comoDom(resumen), 'Hi ha 0 coses', []);
		assert.equal(resumen.hidden, true);
		assert.equal(resumen.foco, 0);
	});

	it('ocultarlo vacía la lista', () => {
		const { resumen, lista } = resumenFalso();
		mostrarResumenErrores(comoDom(resumen), 'Hi ha 1 cosa per corregir', [{ campo: 'a', texto: 'x' }]);
		ocultarResumenErrores(comoDom(resumen));
		assert.equal(resumen.hidden, true);
		assert.equal(lista.hijos.length, 0);
	});
});

describe('pintarErrorCampo', () => {
	function formularioFalso() {
		const raiz = new Falso('form');
		const control = new Falso('input');
		const error = new Falso('p');
		error.hidden = true;
		const texto = new Falso('span');
		error.porSelector.set('[data-texto-error]', texto);
		raiz.porSelector.set('#crear-correo', control);
		raiz.porSelector.set('#crear-correo-error', error);
		return { raiz, control, error, texto };
	}

	it('con texto: lo escribe, enseña el error y marca el campo como inválido', () => {
		const { raiz, control, error, texto } = formularioFalso();
		pintarErrorCampo(comoDom(raiz), 'crear-correo', 'Escriga un correu vàlid');
		assert.equal(error.hidden, false);
		assert.equal(texto.textContent, 'Escriga un correu vàlid');
		assert.equal(control.getAttribute('aria-invalid'), 'true');
	});

	it('sin texto: oculta el error y quita la marca', () => {
		const { raiz, control, error, texto } = formularioFalso();
		pintarErrorCampo(comoDom(raiz), 'crear-correo', 'x');
		pintarErrorCampo(comoDom(raiz), 'crear-correo', null);
		assert.equal(error.hidden, true);
		assert.equal(texto.textContent, '');
		assert.equal(control.getAttribute('aria-invalid'), null);
	});

	it('el error puede tener otro id (CampoFecha y GrupoOpciones lo comparten entre varios controles)', () => {
		const raiz = new Falso('form');
		const control = new Falso('input');
		const error = new Falso('p');
		raiz.porSelector.set('#crear-fecha-dia', control);
		raiz.porSelector.set('#crear-fecha-error', error);
		error.porSelector.set('[data-texto-error]', new Falso('span'));
		pintarErrorCampo(comoDom(raiz), 'crear-fecha-dia', 'Fecha no válida', 'crear-fecha-error');
		assert.equal(error.hidden, false);
		assert.equal(control.getAttribute('aria-invalid'), 'true');
	});

	it('si el campo no existe en la página, no lanza (un campo que una variante no tiene)', () => {
		assert.doesNotThrow(() => pintarErrorCampo(comoDom(new Falso('form')), 'no-existe', 'x'));
	});
});

// --- Aviso al salir con datos sin enviar -------------------------------------------------------------------

describe('protegerDatosSinEnviar', () => {
	function escenario() {
		const ventana = new Falso('window');
		const formulario = new Falso('form');
		const proteccion = protegerDatosSinEnviar(comoDom(ventana), [comoDom(formulario)]);
		const intentarSalir = () => {
			let evitado = false;
			const evento = { preventDefault: () => (evitado = true), returnValue: undefined as unknown };
			ventana.emitir('beforeunload', evento);
			return { evitado, evento };
		};
		return { ventana, formulario, proteccion, intentarSalir };
	}

	it('sin tocar nada, deja salir', () => {
		const { intentarSalir } = escenario();
		assert.equal(intentarSalir().evitado, false);
	});

	it('con algo escrito, pide confirmación al salir', () => {
		const { formulario, intentarSalir } = escenario();
		formulario.emitir('input');
		const { evitado, evento } = intentarSalir();
		assert.equal(evitado, true);
		assert.equal(evento.returnValue, '');
	});

	it('después de un envío correcto, deja salir sin avisar', () => {
		const { formulario, proteccion, intentarSalir } = escenario();
		formulario.emitir('input');
		proteccion.marcarEnviado();
		assert.equal(intentarSalir().evitado, false);
	});

	it('si se vuelve a escribir tras el envío fallido, vuelve a avisar', () => {
		const { formulario, proteccion, intentarSalir } = escenario();
		formulario.emitir('input');
		proteccion.marcarEnviado();
		formulario.emitir('input');
		assert.equal(intentarSalir().evitado, true);
	});

	it('quitar la protección deja de escuchar', () => {
		const { ventana, formulario, proteccion, intentarSalir } = escenario();
		formulario.emitir('input');
		proteccion.quitar();
		assert.equal(ventana.escuchas.length, 0);
		assert.equal(intentarSalir().evitado, false);
	});
});

// --- Nada en el navegador (FR-091, diseno.md §2) -------------------------------------------------------------

describe('inscripcionesCerradas (S1 al cargar)', () => {
	const CIERRE = '2026-12-20T23:59:00+01:00';
	const antes = new Date('2026-12-20T23:58:00+01:00');
	const despues = new Date('2026-12-21T00:00:00+01:00');

	it('abiertas en la base y antes del cierre: no', () => {
		assert.equal(inscripcionesCerradas({ inscripcionesAbiertas: true, cierreEfectivo: CIERRE }, antes), false);
	});

	it('cerradas a mano antes de su fecha: sí', () => {
		assert.equal(inscripcionesCerradas({ inscripcionesAbiertas: false, cierreEfectivo: CIERRE }, antes), true);
	});

	it('pasado el cierre efectivo: sí, aunque la respuesta diga abiertas', () => {
		assert.equal(inscripcionesCerradas({ inscripcionesAbiertas: true, cierreEfectivo: CIERRE }, despues), true);
	});
});

describe('datos personales fuera del navegador', () => {
	const ARCHIVOS = ['inscripciones-cliente.ts', 'inscripciones-prueba.ts'];
	const carpeta = join(import.meta.dirname, '..', '..', 'scripts');

	it('los scripts de inscripciones no usan ningún almacenamiento del navegador', () => {
		const presentes = readdirSync(carpeta);
		for (const archivo of ARCHIVOS) {
			assert.ok(presentes.includes(archivo), `${archivo} existe`);
			const codigo = readFileSync(join(carpeta, archivo), 'utf8');
			for (const prohibido of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /caches\./, /serviceWorker/]) {
				assert.ok(!prohibido.test(codigo), `${archivo} no debe usar ${prohibido}`);
			}
		}
	});

	it('no escriben en los registros del navegador (nada de console con datos del formulario)', () => {
		for (const archivo of ARCHIVOS) {
			const codigo = readFileSync(join(carpeta, archivo), 'utf8');
			assert.ok(!/console\.(log|info|debug)/.test(codigo), `${archivo} no debe llamar a console.log/info/debug`);
		}
	});
});

// --- S4 · inscripción juvenil/sénior (T104) ----------------------------------------------------------

/**
 * Árbol mínimo con los ids y `data-*` de `PaginaUnirse` y `FormularioAdulto`, para probar `iniciarUnirse` de
 * punta a punta en Node. Entiende los selectores que usa el script: `etiqueta`, `#id`, `.clase`,
 * `[atributo="valor"]` y listas separadas por comas.
 */
class Nodo {
	hidden = false;
	disabled = false;
	checked = false;
	value = '';
	hijos: Nodo[] = [];
	padre: Nodo | null = null;
	escuchas: Array<{ tipo: string; funcion: (evento: unknown) => void }> = [];
	dataset: Record<string, string | undefined> = {};
	atributos: Map<string, string>;
	etiqueta: string;
	private texto = '';
	static enfocado: Nodo | null = null;
	static raiz: Nodo;

	constructor(etiqueta: string, atributos: Record<string, string> = {}, hijos: Array<Nodo | string> = []) {
		this.etiqueta = etiqueta;
		this.atributos = new Map(Object.entries(atributos));
		for (const [nombre, valor] of this.atributos) {
			if (nombre.startsWith('data-')) {
				this.dataset[nombre.slice(5).replace(/-(\w)/g, (_, letra: string) => letra.toUpperCase())] = valor;
			}
		}
		this.replaceChildren(...hijos);
	}

	get id(): string {
		return this.atributos.get('id') ?? '';
	}
	get classList() {
		const clases = () => (this.atributos.get('class') ?? '').split(' ').filter(Boolean);
		return {
			contains: (clase: string) => clases().includes(clase),
			toggle: (clase: string, poner: boolean) => {
				const otras = clases().filter((otra) => otra !== clase);
				this.atributos.set('class', (poner ? [...otras, clase] : otras).join(' '));
			},
		};
	}
	get textContent(): string {
		return this.texto + this.hijos.map((hijo) => hijo.textContent).join('');
	}
	set textContent(valor: string) {
		this.hijos = [];
		this.texto = valor;
	}
	get childNodes(): Nodo[] {
		return this.hijos;
	}
	get ownerDocument() {
		return {
			createElement: (etiqueta: string) => new Nodo(etiqueta),
			getElementById: (id: string) => Nodo.raiz.querySelector(`#${id}`),
		};
	}
	cloneNode(): Nodo {
		return new Nodo(this.etiqueta, Object.fromEntries(this.atributos), [this.textContent]);
	}
	append(...nodos: Nodo[]): void {
		this.hijos.push(...nodos);
		nodos.forEach((nodo) => (nodo.padre = this));
	}
	replaceChildren(...nodos: Array<Nodo | string>): void {
		this.texto = nodos.filter((nodo) => typeof nodo === 'string').join('');
		this.hijos = nodos.filter((nodo) => typeof nodo !== 'string');
		this.hijos.forEach((hijo) => (hijo.padre = this));
	}
	setAttribute(nombre: string, valor: string): void {
		this.atributos.set(nombre, valor);
	}
	removeAttribute(nombre: string): void {
		this.atributos.delete(nombre);
	}
	getAttribute(nombre: string): string | null {
		return this.atributos.get(nombre) ?? null;
	}
	closest(selector: string): Nodo | null {
		return this.coincide(selector) ? this : (this.padre?.closest(selector) ?? null);
	}
	private coincide(lista: string): boolean {
		return lista.split(', ').some((selector) => this.coincideUno(selector));
	}
	private coincideUno(selector: string): boolean {
		const clase = /\.([\w-]+)/.exec(selector.replace(/\[[^\]]*\]/g, ''))?.[1];
		if (clase !== undefined && !(this.atributos.get('class') ?? '').split(' ').includes(clase)) {
			return false;
		}
		const etiqueta = /^[a-z0-9]+/.exec(selector)?.[0];
		if (etiqueta !== undefined && etiqueta !== this.etiqueta) {
			return false;
		}
		const id = /#([\w-]+)/.exec(selector)?.[1];
		if (id !== undefined && id !== this.id) {
			return false;
		}
		return [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, nombre, valor]) =>
			valor === undefined ? this.atributos.has(nombre!) : this.atributos.get(nombre!) === valor,
		);
	}
	querySelectorAll(selector: string): Nodo[] {
		return this.hijos.flatMap((hijo) => [...(hijo.coincide(selector) ? [hijo] : []), ...hijo.querySelectorAll(selector)]);
	}
	querySelector(selector: string): Nodo | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}
	focus(): void {
		Nodo.enfocado = this;
	}
	reset(): void {
		for (const control of this.querySelectorAll('input, textarea')) {
			// Como el `reset` real: un radio o una casilla conserva su `value` y solo se desmarca.
			if (!['radio', 'checkbox'].includes(control.getAttribute('type') ?? '')) {
				control.value = '';
			}
			control.checked = false;
		}
	}
	addEventListener(tipo: string, funcion: (evento: unknown) => void): void {
		this.escuchas.push({ tipo, funcion });
	}
	removeEventListener(): void {}
	emitir(tipo: string): void {
		for (const escucha of this.escuchas.filter((e) => e.tipo === tipo)) {
			escucha.funcion({ preventDefault() {} });
		}
	}
}

const el = (etiqueta: string, atributos: Record<string, string> = {}, ...hijos: Array<Nodo | string>) =>
	new Nodo(etiqueta, atributos, hijos);

function errorFalso(id: string): Nodo {
	const error = el('p', { id, 'data-error': '' }, el('span', { 'data-texto-error': '' }));
	error.hidden = true;
	return error;
}

function campoFalso(id: string, name: string, etiqueta: string, tipo = 'text', clase = 'campo-etiqueta'): Nodo {
	return el(
		'div',
		{ 'data-campo': '' },
		el('label', { class: clase, for: id }, etiqueta),
		errorFalso(`${id}-error`),
		el('input', { id, name, type: tipo }),
	);
}

const CASILLAS_S4 = [
	['normas', 'Normes i condicions'],
	['aptitud', "Declaració d'aptitud"],
	['proteccionDatos', 'Protecció de dades'],
	['imagen', "Drets d'imatge"],
	['infoActividades', 'Informació sobre futures activitats'],
] as const;

function ocultoDeInicio(nodo: Nodo): Nodo {
	nodo.hidden = true;
	return nodo;
}

function pantallaFalsa(id: string, titulo: string, ...hijos: Nodo[]): Nodo {
	const pantalla = el('section', { id }, el('h1', { id: `${id}-titulo` }, titulo), ...hijos);
	pantalla.hidden = true;
	return pantalla;
}

function paginaDeUnirse() {
	const aviso = el('div', { 'data-aviso-envio': '' }, el('p', { 'data-texto-aviso': '' }));
	aviso.hidden = true;
	const resumen = el(
		'section',
		{ id: 'adulto-errores', 'data-resumen-errores': '' },
		el('span', { 'data-titulo-resumen': '' }),
		el('ul', { 'data-lista-errores': '' }),
	);
	resumen.hidden = true;
	const boton = el(
		'button',
		{ id: 'adulto-enviar', 'data-boton-enviar': '', 'data-texto': 'Enviar la inscripció', 'data-texto-ocupado': 'Enviant…' },
		el('span', { 'data-texto-boton': '' }, 'Enviar la inscripció'),
	);
	const formulario = el(
		'form',
		{ id: 'adulto-formulario', 'data-formulario': 'adulto' },
		resumen,
		campoFalso('adulto-nombre', 'nombre', 'Nom i cognoms'),
		el(
			'fieldset',
			{ 'data-campo': '' },
			el('legend', { class: 'campo-etiqueta' }, 'Data de naixement'),
			errorFalso('adulto-fecha-error'),
			el('input', { id: 'adulto-fecha-dia', name: 'fecha-dia' }),
			el('input', { id: 'adulto-fecha-mes', name: 'fecha-mes' }),
			el('input', { id: 'adulto-fecha-anyo', name: 'fecha-anyo' }),
		),
		campoFalso('adulto-correo', 'correo', 'Correu electrònic', 'email'),
		campoFalso('adulto-telefono', 'telefono', 'Telèfon', 'tel'),
		campoFalso('adulto-emergencia-nombre', 'emergenciaNombre', 'Nom (opcional)'),
		campoFalso('adulto-emergencia-telefono', 'emergenciaTelefono', 'Telèfon (opcional)', 'tel'),
		...CASILLAS_S4.map(([nombre, titulo]) => campoFalso(`adulto-${nombre}`, nombre, titulo, 'checkbox', 'casilla-titulo')),
		aviso,
		boton,
	);
	const adulto = el(
		'div',
		{ 'data-formulario-adulto': '' },
		formulario,
		pantallaFalsa(
			'adulto-pantalla-completo',
			"L'equip s'ha completat mentre emplenava el formulari",
			el('p', { 'data-frase-equipo-lleno': '' }, '{equipo} ha arribat al màxim de {max} jugadors.'),
		),
		pantallaFalsa(
			'adulto-pantalla-exito',
			'Inscripció feta',
			el('p', { 'data-frase-exito': '' }, 'Ja forma part de {equipo}.'),
			el('p', { 'data-exito-pago': '' }, 'Li hem enviat un correu amb les instruccions per a pagar els 10 €.'),
			ocultoDeInicio(el('p', { 'data-exito-sin-correo': '' }, 'Ara mateix no hem pogut enviar el correu amb les instruccions de pagament.')),
		),
	);
	adulto.hidden = true;
	const cabecera = el('header', { 'data-cabecera-equipo': '' }, el('h1', { 'data-equipo-nombre': '' }));
	const hueco = el('div', { 'data-hueco-formulario': '' }, adulto);
	hueco.hidden = true;
	const marco = el(
		'div',
		{ 'data-pagina-unirse': '' },
		cabecera,
		el('div', { 'data-estado-carga': '' }),
		hueco,
		pantallaFalsa('unirse-enlace-no-valido', 'Aquest enllaç no funciona'),
		pantallaFalsa('unirse-cerradas', 'Les inscripcions estan tancades'),
		pantallaFalsa('unirse-completo', '{equipo} ja està complet', el('p', { 'data-frase-completo': '' })),
		pantallaFalsa('unirse-servicio-caido', 'Ara no es pot completar la inscripció'),
	);
	const raiz = el(
		'main',
		{ 'data-idioma': 'ca', 'data-maximos': JSON.stringify([{ id: 'juvenil-senior', maxJugadores: 12 }]) },
		marco,
	);
	Nodo.raiz = raiz;
	Nodo.enfocado = null;
	return { raiz, cabecera, hueco, adulto, formulario, resumen, aviso, boton };
}

const tic = () => new Promise((resolver) => setImmediate(resolver));

const EXITO_S4: RespuestaApi = { ok: true, jugador: { estado: 'inscrito_pendiente_pago' }, equipo: { nombre: 'Los Rayos' } };

/** Abre la página con `#t=…`; `respuestas` son las de `/api/jugadores/adulto`, en orden. */
async function abrirS4(...respuestas: RespuestaApi[]) {
	const pagina = paginaDeUnirse();
	const ventana = Object.assign(new Nodo('window'), { location: { hash: `#t=${TOKEN}` } });
	Object.assign(globalThis, { HTMLElement: Nodo, window: ventana });
	const envios: Array<Record<string, any>> = [];
	const cliente: ClienteApi = {
		async llamar(ruta, cuerpo) {
			if (ruta === '/api/acceso') {
				return { ok: true, equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' }, formulario: 'adulto', admite: true };
			}
			assert.equal(ruta, '/api/jugadores/adulto');
			envios.push(cuerpo as Record<string, any>);
			return respuestas.shift() ?? EXITO_S4;
		},
	};
	iniciarUnirse(pagina.raiz as unknown as HTMLElement, { cliente, ahora: () => new Date('2026-12-03T12:00:00Z') });
	await tic();

	const campo = (id: string) => pagina.raiz.querySelector(`#${id}`)!;
	const escribir = (valores: Record<string, string>) => {
		for (const [id, valor] of Object.entries(valores)) {
			campo(id).value = valor;
			pagina.formulario.emitir('input');
		}
	};
	const rellenarTodo = () => {
		escribir({
			'adulto-nombre': ' Pau Vilaplana ',
			'adulto-fecha-dia': '3',
			'adulto-fecha-mes': '5',
			'adulto-fecha-anyo': '2001',
			'adulto-correo': 'pau@example.org',
			'adulto-telefono': '600111222',
		});
		for (const casilla of ['normas', 'aptitud', 'proteccionDatos']) {
			campo(`adulto-${casilla}`).checked = true;
		}
	};
	const enviar = async () => {
		pagina.formulario.emitir('submit');
		await tic();
	};
	const errorDe = (id: string) => (campo(`${id}-error`).hidden ? null : campo(`${id}-error`).textContent);
	const enlacesDelResumen = () =>
		pagina.resumen.querySelectorAll('a').map((enlace) => [enlace.getAttribute('href'), enlace.textContent]);
	const alSalir = () => {
		let avisa = false;
		ventana.escuchas
			.filter((e) => e.tipo === 'beforeunload')
			.forEach((e) => e.funcion({ preventDefault: () => (avisa = true) }));
		return avisa;
	};
	return { ...pagina, ventana, envios, campo, escribir, rellenarTodo, enviar, errorDe, enlacesDelResumen, alSalir };
}

const FRASE_INFANTIL =
	"Pel seu any de naixement, la seua categoria és infantil/cadet: l'ha d'inscriure el seu tutor legal en un equip infantil/cadet.";
const FRASE_SIN_CATEGORIA = 'Per a aquesta edat no hi ha categoria en el torneig.';

describe('S4 · abrir el enlace de un equipo juvenil/sénior', () => {
	it('enseña el formulario con el nombre del equipo escrito en la cabecera y el foco en él', async () => {
		const p = await abrirS4();
		assert.equal(p.hueco.hidden, false);
		assert.equal(p.adulto.hidden, false);
		assert.equal(p.cabecera.textContent, 'Los Rayos');
		assert.equal(Nodo.enfocado?.getAttribute('data-equipo-nombre'), '');
	});
});

describe('S4 · envío', () => {
	it('manda el token del enlace, un claveEnvio y los campos del contrato; no manda código', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		p.campo('adulto-imagen').checked = true;
		await p.enviar();
		assert.equal(p.envios.length, 1);
		const { claveEnvio, ...resto } = p.envios[0]!;
		assert.match(claveEnvio, /^[0-9a-f-]{36}$/);
		assert.deepEqual(resto, {
			idioma: 'ca',
			token: TOKEN,
			jugador: { nombre: 'Pau Vilaplana', fechaNacimiento: '2001-05-03', correo: 'pau@example.org', telefono: '600111222' },
			casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: true, infoActividades: false },
		});
	});

	it('con contacto de emergencia lo manda; un reintento repite el mismo claveEnvio (FR-018)', async () => {
		const p = await abrirS4({ ok: false, error: 'no_disponible' });
		p.rellenarTodo();
		p.escribir({ 'adulto-emergencia-nombre': 'Anna', 'adulto-emergencia-telefono': '600333444' });
		await p.enviar();
		await p.enviar();
		assert.deepEqual(p.envios[0]!.jugador.contactoEmergencia, { nombre: 'Anna', telefono: '600333444' });
		assert.equal(p.envios[1]!.claveEnvio, p.envios[0]!.claveEnvio);
	});

	it('vacío: no llama al servidor y el resumen lleva cada campo en el orden de la pantalla y recibe el foco', async () => {
		const p = await abrirS4();
		await p.enviar();
		assert.equal(p.envios.length, 0);
		assert.equal(p.resumen.hidden, false);
		assert.equal(Nodo.enfocado, p.resumen);
		assert.deepEqual(
			p.enlacesDelResumen().map(([href]) => href),
			['#adulto-nombre', '#adulto-fecha-dia', '#adulto-correo', '#adulto-telefono', '#adulto-normas', '#adulto-aptitud', '#adulto-proteccionDatos'],
		);
		assert.equal(p.errorDe('adulto-fecha'), t('ca', 'campo_obligatorio'));
	});

	it('casilla obligatoria sin marcar: en el resumen y en su fila, sin perder lo escrito', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		p.campo('adulto-aptitud').checked = false;
		await p.enviar();
		assert.equal(p.envios.length, 0);
		const frase = t('ca', 'error_casilla_obligatoria');
		assert.deepEqual(p.enlacesDelResumen(), [['#adulto-aptitud', "Declaració d'aptitud: ha de marcar aquesta casella per a continuar"]]);
		assert.equal(p.errorDe('adulto-aptitud'), frase);
		assert.equal(p.campo('adulto-nombre').value, ' Pau Vilaplana ');
	});

	it('casilla_obligatoria del servidor: se pinta igual', async () => {
		const p = await abrirS4({ ok: false, error: 'casilla_obligatoria', campos: { 'casillas.normas': 'obligatoria' } });
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.errorDe('adulto-normas'), t('ca', 'error_casilla_obligatoria'));
		assert.equal(Nodo.enfocado, p.resumen);
	});
});

describe('S4 · año fuera de categoría', () => {
	for (const [anyo, frase] of [
		['2011', FRASE_INFANTIL],
		['2014', FRASE_INFANTIL],
		['2015', FRASE_SIN_CATEGORIA],
		['2020', FRASE_SIN_CATEGORIA],
	] as const) {
		it(`${anyo}: se dice al salir del campo del año y también al enviar, sin llamar al servidor`, async () => {
			const enResumen = `Data de naixement: ${frase[0]!.toLowerCase()}${frase.slice(1)}`;
			const p = await abrirS4();
			p.rellenarTodo();
			p.escribir({ 'adulto-fecha-anyo': anyo });
			p.campo('adulto-fecha-anyo').emitir('blur');
			assert.equal(p.errorDe('adulto-fecha'), frase);
			assert.equal(p.resumen.hidden, true, 'al salir del campo no sale el resumen');
			await p.enviar();
			assert.equal(p.envios.length, 0);
			assert.deepEqual(p.enlacesDelResumen(), [['#adulto-fecha-dia', enResumen]]);
		});
	}

	it('2010 vale, y corregir el año quita el error', async () => {
		const p = await abrirS4();
		p.escribir({ 'adulto-fecha-anyo': '2012' });
		p.campo('adulto-fecha-anyo').emitir('blur');
		p.escribir({ 'adulto-fecha-anyo': '2010' });
		p.campo('adulto-fecha-anyo').emitir('blur');
		assert.equal(p.errorDe('adulto-fecha'), null);
		assert.equal(p.campo('adulto-fecha-dia').getAttribute('aria-invalid'), null);
	});

	it('al salir del año a medio escribir o vacío no se marca nada', async () => {
		const p = await abrirS4();
		for (const anyo of ['', '20']) {
			p.escribir({ 'adulto-fecha-anyo': anyo });
			p.campo('adulto-fecha-anyo').emitir('blur');
			assert.equal(p.errorDe('adulto-fecha'), anyo === '' ? null : t('ca', 'campo_fecha'));
		}
	});

	for (const [error, extra, frase] of [
		['fuera_de_categoria', { categoriaCorrecta: 'infantil-cadet' }, FRASE_INFANTIL],
		['sin_categoria', {}, FRASE_SIN_CATEGORIA],
	] as const) {
		it(`${error} del servidor: en el campo de la fecha y en el resumen`, async () => {
			const p = await abrirS4({ ok: false, error, ...extra });
			p.rellenarTodo();
			await p.enviar();
			assert.equal(p.errorDe('adulto-fecha'), frase);
			assert.deepEqual(p.enlacesDelResumen(), [['#adulto-fecha-dia', `Data de naixement: ${frase[0]!.toLowerCase()}${frase.slice(1)}`]]);
		});
	}
});

describe('S4 · formato del correo al salir del campo (diseno.md §2)', () => {
	it('un correo mal escrito se dice al salir; vacío no', async () => {
		const p = await abrirS4();
		p.campo('adulto-correo').emitir('blur');
		assert.equal(p.errorDe('adulto-correo'), null);
		p.escribir({ 'adulto-correo': 'pau@' });
		p.campo('adulto-correo').emitir('blur');
		assert.equal(p.errorDe('adulto-correo'), t('ca', 'campo_correo'));
	});
});

describe('S4 · respuestas del servidor', () => {
	it('jugador ya inscrito: en el resumen, con el foco', async () => {
		const p = await abrirS4({ ok: false, error: 'jugador_duplicado' });
		p.rellenarTodo();
		await p.enviar();
		assert.deepEqual(p.enlacesDelResumen(), [['#adulto-nombre', 'Nom i cognoms: aquest jugador ja està inscrit en un altre equip del torneig']]);
		assert.equal(p.errorDe('adulto-nombre'), null, 'el nombre no está mal: solo el resumen');
		assert.equal(Nodo.enfocado, p.resumen);
	});

	it('servicio caído: aviso encima del botón, sin perder los datos y con el botón libre', async () => {
		const p = await abrirS4({ ok: false, error: 'no_disponible' });
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.aviso.hidden, false);
		assert.equal(p.aviso.textContent, t('ca', 'error_no_disponible'));
		assert.equal(p.formulario.hidden, false);
		assert.equal(p.campo('adulto-correo').value, 'pau@example.org');
		assert.equal(p.boton.disabled, false);
		assert.equal(p.alSalir(), true, 'sigue avisando al salir: no se ha enviado');
		await p.enviar();
		assert.equal(p.aviso.hidden, true, 'el aviso se quita al volver a enviar');
	});

	it('equipo lleno mientras rellena: pantalla de estado con el equipo y el máximo, y el foco en su título', async () => {
		const p = await abrirS4({ ok: false, error: 'equipo_completo' });
		p.rellenarTodo();
		await p.enviar();
		const pantalla = p.campo('adulto-pantalla-completo');
		assert.equal(pantalla.hidden, false);
		assert.equal(p.formulario.hidden, true);
		assert.equal(p.cabecera.hidden, true, 'un solo h1 a la vez');
		assert.equal(pantalla.querySelector('[data-frase-equipo-lleno]')!.textContent, 'Los Rayos ha arribat al màxim de 12 jugadors.');
		assert.equal(Nodo.enfocado, pantalla.querySelector('h1'));
		assert.equal(p.alSalir(), false);
	});

	it('éxito: pantalla de estado con el equipo y el foco en su título; ya no avisa al salir', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		await p.enviar();
		const pantalla = p.campo('adulto-pantalla-exito');
		assert.equal(pantalla.hidden, false);
		assert.equal(p.formulario.hidden, true);
		assert.equal(p.cabecera.hidden, true);
		assert.equal(pantalla.querySelector('[data-frase-exito]')!.textContent, 'Ja forma part de Los Rayos.');
		assert.equal(pantalla.querySelector('[data-exito-pago]')!.hidden, false);
		assert.equal(pantalla.querySelector('[data-exito-sin-correo]')!.hidden, true);
		assert.equal(Nodo.enfocado, pantalla.querySelector('h1'));
		assert.equal(p.alSalir(), false);
	});

	it('éxito sin correo enviado (avisoCorreo): se dice que no ha salido, no que se ha enviado', async () => {
		const p = await abrirS4({ ...EXITO_S4, avisoCorreo: true });
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.campo('adulto-pantalla-exito').querySelector('[data-exito-pago]')!.hidden, true);
		assert.equal(p.campo('adulto-pantalla-exito').querySelector('[data-exito-sin-correo]')!.hidden, false);
	});

	for (const [error, pantalla] of [
		['inscripciones_cerradas', 'unirse-cerradas'],
		['enlace_no_valido', 'unirse-enlace-no-valido'],
	] as const) {
		it(`${error}: la pantalla de la página de unirse, con el foco en su título`, async () => {
			const p = await abrirS4({ ok: false, error });
			p.rellenarTodo();
			await p.enviar();
			assert.equal(p.campo(pantalla).hidden, false);
			assert.equal(p.hueco.hidden, true);
			assert.equal(Nodo.enfocado, p.campo(`${pantalla}-titulo`));
		});
	}

	it('otro enlace después de inscribirse: formulario limpio y otro claveEnvio', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		await p.enviar();
		p.ventana.location.hash = `#t=${OTRO_TOKEN}`;
		p.ventana.emitir('hashchange');
		await tic();
		assert.equal(p.formulario.hidden, false);
		assert.equal(p.campo('adulto-pantalla-exito').hidden, true);
		assert.equal(p.campo('adulto-nombre').value, '');
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.envios[1]!.token, OTRO_TOKEN);
		assert.notEqual(p.envios[1]!.claveEnvio, p.envios[0]!.claveEnvio);
	});
});

describe('página de unirse · cambios de fragmento con el equipo ya cargado', () => {
	async function irA(p: Awaited<ReturnType<typeof abrirS4>>, hash: string) {
		p.ventana.location.hash = hash;
		p.ventana.emitir('hashchange');
		await tic();
	}

	it('«Salta al contingut» (#contenido) no descarga el equipo ni dice que el enlace no vale', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		await irA(p, '#contenido');
		assert.equal(p.campo('unirse-enlace-no-valido').hidden, true);
		assert.equal(p.hueco.hidden, false);
		assert.equal(p.adulto.hidden, false);
		assert.equal(p.cabecera.textContent, 'Los Rayos');
		await p.enviar();
		assert.equal(p.envios[0]!.token, TOKEN, 'se sigue enviando con el token del enlace');
	});

	it('volver atrás al mismo enlace tampoco recarga: la pantalla de éxito se queda', async () => {
		const p = await abrirS4();
		p.rellenarTodo();
		await p.enviar();
		await irA(p, '#contenido');
		await irA(p, `#t=${TOKEN}`);
		assert.equal(p.campo('adulto-pantalla-exito').hidden, false);
		assert.equal(p.formulario.hidden, true);
	});

	it('otro #t= sí vuelve a resolver', async () => {
		const p = await abrirS4();
		await irA(p, `#t=${OTRO_TOKEN}`);
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.envios[0]!.token, OTRO_TOKEN);
	});

	it('un #t= mal formado trae t=: se resuelve y dice que el enlace no vale', async () => {
		const p = await abrirS4();
		await irA(p, `#t=roto`);
		assert.equal(p.campo('unirse-enlace-no-valido').hidden, false, 'no se queda el equipo anterior');
	});
});

describe('resumen de errores · cada línea dice qué campo es (WCAG 3.3.1)', () => {
	it('lleva la etiqueta del campo delante; el error del campo se queda igual', async () => {
		const p = await abrirS4();
		await p.enviar();
		assert.deepEqual(
			p.enlacesDelResumen().map(([, texto]) => texto),
			[
				'Nom i cognoms: aquest camp és obligatori',
				'Data de naixement: aquest camp és obligatori',
				'Correu electrònic: aquest camp és obligatori',
				'Telèfon: aquest camp és obligatori',
				'Normes i condicions: ha de marcar aquesta casella per a continuar',
				"Declaració d'aptitud: ha de marcar aquesta casella per a continuar",
				'Protecció de dades: ha de marcar aquesta casella per a continuar',
			],
		);
		assert.equal(p.errorDe('adulto-nombre'), 'Aquest camp és obligatori');
	});

	it('una sigla al principio del mensaje no se pasa a minúscula, y sin etiqueta el texto va tal cual', () => {
		const resumen = el('section', {}, el('ul', { 'data-lista-errores': '' }));
		Nodo.raiz = el('div', {}, campoFalso('x', 'x', 'Document'), resumen);
		mostrarResumenErrores(comoDom(resumen), 'Hi ha 2 coses per corregir', [
			{ campo: 'x', texto: 'DNI no vàlid' },
			{ campo: 'sin-campo', texto: 'Aquest camp és obligatori' },
		]);
		assert.deepEqual(
			resumen.querySelectorAll('a').map((enlace) => enlace.textContent),
			['Document: DNI no vàlid', 'Aquest camp és obligatori'],
		);
	});
});

describe('contacto de emergencia a medias en S4', () => {
	for (const [escrito, valor, vacio, linea, error] of [
		['adulto-emergencia-nombre', 'Anna', 'adulto-emergencia-telefono', "Telèfon: escriga també el telèfon del contacte d'emergència, o esborre'n el nom.", "Escriga també el telèfon del contacte d'emergència, o esborre'n el nom."],
		['adulto-emergencia-telefono', '600333444', 'adulto-emergencia-nombre', "Nom: escriga també el nom del contacte d'emergència, o esborre'n el telèfon.", "Escriga també el nom del contacte d'emergència, o esborre'n el telèfon."],
	] as const) {
		it(`solo ${escrito}: no se envía; el campo que falta lo dice y el resumen no dice «(opcional)»`, async () => {
			const p = await abrirS4();
			p.rellenarTodo();
			p.escribir({ [escrito]: valor });
			await p.enviar();
			assert.equal(p.envios.length, 0);
			assert.equal(p.errorDe(vacio), error);
			assert.deepEqual(p.enlacesDelResumen(), [[`#${vacio}`, linea]]);
		});
	}
});

// --- S5 · formulario del tutor (T114) -----------------------------------------------------------------

const CAMPOS_DE_SALUD = ['alergias', 'lesiones', 'enfermedad', 'medicacion', 'observaciones'];

/** El desplegable de salud: cinco áreas de texto y «Esborrar», como `DesplegableOpcional` en el tramo 4. */
function desplegableDeSaludFalso(): Nodo {
	const desplegable = desplegableFalso(
		'tutor-salud',
		{
			'data-texto-anadir': 'Afegir informació de salut',
			'data-texto-resumen': 'Informació de salut ({n} camps emplenats)',
			'data-texto-resumen-uno': 'Informació de salut (1 camp emplenat)',
		},
		...CAMPOS_DE_SALUD.map((name) =>
			el('div', { 'data-campo': '' }, el('textarea', { id: `tutor-salud-${name}`, name })),
		),
		el('button', { id: 'tutor-salud-borrar', 'data-borrar-desplegable': '' }, 'Esborrar la informació de salut'),
	);
	return desplegable;
}

/** Un `DesplegableOpcional` con los ids y `data-*` del componente. */
function desplegableFalso(id: string, textos: Record<string, string>, ...hijos: Nodo[]): Nodo {
	const boton = el('button', { id: `${id}-boton`, 'data-boton-desplegable': '', 'aria-expanded': 'false', ...textos }, textos['data-texto-anadir']!);
	const contenido = el('div', { id: `${id}-contenido`, 'data-contenido-desplegable': '' }, ...hijos);
	contenido.hidden = true;
	return el('div', { id, 'data-desplegable': '' }, boton, contenido);
}

function fechaFalsa(id: string, name: string): Nodo {
	return el(
		'fieldset',
		{ 'data-campo': '' },
		el('legend', { class: 'campo-etiqueta' }, 'Data de naixement'),
		errorFalso(`${id}-error`),
		...['dia', 'mes', 'anyo'].map((parte) => el('input', { id: `${id}-${parte}`, name: `${name}-${parte}` })),
	);
}

const CASILLAS_S5 = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'];

function formularioDelTutorFalso() {
	const aviso = el('div', { 'data-aviso-envio': '' }, el('p', { 'data-texto-aviso': '' }));
	aviso.hidden = true;
	const resumen = el(
		'section',
		{ id: 'tutor-errores', 'data-resumen-errores': '' },
		el('span', { 'data-titulo-resumen': '' }),
		el('ul', { 'data-lista-errores': '' }),
	);
	resumen.hidden = true;
	const radios = ['padre', 'madre', 'tutor_legal'].map((valor, indice) => {
		const radio = el('input', { id: `tutor-relacion-${indice + 1}`, name: 'relacion', type: 'radio' });
		radio.value = valor;
		return radio;
	});
	const indice = el('nav', { 'data-indice': '' }, el('a', { href: '#tutor-tramo-2' }, 'Dades del menor'));
	const formulario = el(
		'form',
		{ id: 'tutor-formulario', 'data-formulario': 'tutor' },
		indice,
		resumen,
		campoFalso('tutor-nombre', 'nombre', 'Nom i cognoms'),
		campoFalso('tutor-dni', 'dni', 'DNI o NIE'),
		fechaFalsa('tutor-fecha', 'fecha'),
		campoFalso('tutor-correo', 'correo', 'Correu electrònic', 'email'),
		campoFalso('tutor-telefono', 'telefono', 'Telèfon', 'tel'),
		el('fieldset', { 'data-campo': '' }, el('legend', { class: 'campo-etiqueta' }, 'Relació amb el menor'), errorFalso('tutor-relacion-error'), ...radios),
		el(
			'fieldset',
			{ id: 'tutor-tramo-2' },
			el('span', { 'data-titulo-tramo': '' }, 'Dades del menor'),
			campoFalso('tutor-menor-nombre', 'menorNombre', 'Nom i cognoms'),
			fechaFalsa('tutor-menor-fecha', 'menorFecha'),
		),
		desplegableFalso(
			'tutor-contacto2',
			{ 'data-texto-anadir': 'Afegir un segon contacte', 'data-texto-quitar': 'Llevar el segon contacte' },
			campoFalso('tutor-contacto2-nombre', 'contacto2Nombre', 'Nom i cognoms'),
			campoFalso('tutor-contacto2-telefono', 'contacto2Telefono', 'Telèfon', 'tel'),
			campoFalso('tutor-contacto2-relacion', 'contacto2Relacion', 'Relació amb el menor'),
		),
		desplegableDeSaludFalso(),
		el('p', { id: 'aviso-a4', 'data-aviso-a4': '' }, 'Com ha emplenat dades de salut, en les autoritzacions apareix la casella A4, que és obligatòria.'),
		...CASILLAS_S5.map((nombre) => {
			const casilla = campoFalso(`tutor-${nombre}`, nombre, nombre.toUpperCase(), 'checkbox', 'casilla-titulo');
			return nombre === 'a4' ? ocultoDeInicio(el('div', { id: 'fila-a4', 'data-casilla-salud': '' }, casilla)) : casilla;
		}),
		aviso,
		el('button', { id: 'tutor-enviar', 'data-boton-enviar': '', 'data-texto': 'Enviar i rebre el codi', 'data-texto-ocupado': 'Enviant…' }, el('span', { 'data-texto-boton': '' })),
	);
	formulario.querySelector('#aviso-a4')!.hidden = true;
	const tutor = el('div', { 'data-formulario-tutor': '' }, formulario);
	tutor.hidden = true;
	return { tutor, formulario, resumen, aviso, indice };
}

const EXITO_S5: RespuestaApi = {
	ok: true,
	tokenReanudacion: OTRO_TOKEN,
	caduca: { codigoEn: '2026-12-03T12:30:00Z', inscripcionEn: '2026-12-05T12:00:00Z' },
	reutilizado: false,
	sustituida: false,
};

/** Abre la página de un equipo infantil/cadete con `#t=` (o el fragmento que se pase). */
async function abrirS5(opciones: { hash?: string; respuestas?: RespuestaApi[]; sinInyectarPaso?: boolean } = {}) {
	const pagina = paginaDeUnirse();
	const s5 = formularioDelTutorFalso();
	pagina.hueco.append(s5.tutor);
	pagina.raiz.setAttribute('data-maximos', '[]');
	pagina.raiz.dataset.maximos = JSON.stringify([{ id: 'infantil-cadet', maxJugadores: 10 }]);
	const navegaciones: string[] = [];
	const ventana = Object.assign(new Nodo('window'), {
		location: { hash: opciones.hash ?? `#t=${TOKEN}`, assign: (url: string) => navegaciones.push(url) },
	});
	Object.assign(globalThis, { HTMLElement: Nodo, window: ventana });
	const envios: Array<Record<string, any>> = [];
	const accesos: object[] = [];
	const pasos: Array<Record<string, any>> = [];
	const respuestas = opciones.respuestas ?? [];
	const cliente: ClienteApi = {
		async llamar(ruta, cuerpo) {
			if (ruta === '/api/acceso') {
				accesos.push(cuerpo);
				return { ok: true, equipo: { nombre: 'Les Llúdrigues', categoria: 'infantil-cadet' }, formulario: 'tutor', admite: true };
			}
			assert.equal(ruta, '/api/inscripciones/menor');
			envios.push(cuerpo as Record<string, any>);
			return respuestas.shift() ?? EXITO_S5;
		},
	};
	iniciarUnirse(pagina.raiz as unknown as HTMLElement, {
		cliente,
		ahora: () => new Date('2026-12-03T12:00:00Z'),
		...(opciones.sinInyectarPaso ? {} : { pasarAVerificacion: (datos: object) => pasos.push(datos as Record<string, any>) }),
	});
	await tic();

	const campo = (id: string) => pagina.raiz.querySelector(`#${id}`)!;
	const escribir = (valores: Record<string, string>) => {
		for (const [id, valor] of Object.entries(valores)) {
			campo(id).value = valor;
			s5.formulario.emitir('input');
		}
	};
	const marcar = (...ids: string[]) => ids.forEach((id) => (campo(id).checked = true));
	const rellenarTodo = () => {
		escribir({
			'tutor-nombre': ' Maria Garcia ',
			'tutor-dni': ' 12345678-z ',
			'tutor-fecha-dia': '3',
			'tutor-fecha-mes': '5',
			'tutor-fecha-anyo': '1985',
			'tutor-correo': 'maria@example.org',
			'tutor-telefono': '600111222',
			'tutor-menor-nombre': 'Pau Garcia',
			'tutor-menor-fecha-dia': '1',
			'tutor-menor-fecha-mes': '2',
			'tutor-menor-fecha-anyo': '2012',
		});
		marcar('tutor-relacion-2', 'tutor-a1', 'tutor-a2', 'tutor-a3', 'tutor-a5');
	};
	const enviar = async () => {
		s5.formulario.emitir('submit');
		await tic();
	};
	const salir = (id: string) => campo(id).emitir('blur');
	const pulsar = (id: string) => campo(id).emitir('click');
	const errorDe = (id: string) => (campo(`${id}-error`).hidden ? null : campo(`${id}-error`).textContent);
	const enlacesDelResumen = () =>
		s5.resumen.querySelectorAll('a').map((enlace) => [enlace.getAttribute('href'), enlace.textContent]);
	const alSalir = () => {
		let avisa = false;
		ventana.escuchas.filter((e) => e.tipo === 'beforeunload').forEach((e) => e.funcion({ preventDefault: () => (avisa = true) }));
		return avisa;
	};
	return { ...pagina, ...s5, adultoRaiz: pagina.adulto, ventana, envios, accesos, pasos, navegaciones, campo, escribir, marcar, rellenarTodo, enviar, salir, pulsar, errorDe, enlacesDelResumen, alSalir };
}

describe('S5 · abrir el enlace de un equipo infantil/cadete', () => {
	it('enseña el formulario del tutor y no el de adulto', async () => {
		const p = await abrirS5();
		assert.equal(p.tutor.hidden, false);
		assert.equal(p.adultoRaiz.hidden, true);
		assert.equal(p.cabecera.textContent, 'Les Llúdrigues');
	});

	it('el índice lleva el foco al título del tramo sin cambiar la dirección, que lleva el token', async () => {
		const p = await abrirS5();
		let evitado = false;
		for (const escucha of p.indice.querySelector('a')!.escuchas) {
			escucha.funcion({ preventDefault: () => (evitado = true) });
		}
		assert.equal(evitado, true);
		assert.equal(Nodo.enfocado?.textContent, 'Dades del menor');
	});
});

describe('S5 · al salir de cada campo', () => {
	it('el DNI pasa a mayúsculas y se comprueba la letra de control', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-dni': '12345678a' });
		p.salir('tutor-dni');
		assert.equal(p.campo('tutor-dni').value, '12345678A');
		assert.equal(p.errorDe('tutor-dni'), t('ca', 'error_dni_no_valido'));
		p.escribir({ 'tutor-dni': 'x-1234567 l' });
		p.salir('tutor-dni');
		assert.equal(p.errorDe('tutor-dni'), null);
		p.escribir({ 'tutor-dni': '' });
		p.salir('tutor-dni');
		assert.equal(p.errorDe('tutor-dni'), null);
	});

	it('tutor que cumple 18 mañana: error en su fecha; hoy: vale', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-fecha-dia': '4', 'tutor-fecha-mes': '12', 'tutor-fecha-anyo': '2008' });
		p.salir('tutor-fecha-anyo');
		assert.equal(p.errorDe('tutor-fecha'), t('ca', 'error_tutor_menor_de_edad'));
		p.escribir({ 'tutor-fecha-dia': '3' });
		p.salir('tutor-fecha-anyo');
		assert.equal(p.errorDe('tutor-fecha'), null);
	});

	it('año del menor fuera de 2011-2014: la frase con los años, también sin día ni mes', async () => {
		const p = await abrirS5();
		const frase = 'En aquest equip només es poden inscriure nascuts del 2011 al 2014.';
		for (const anyo of ['2010', '2015']) {
			p.escribir({ 'tutor-menor-fecha-anyo': anyo });
			p.salir('tutor-menor-fecha-anyo');
			assert.equal(p.errorDe('tutor-menor-fecha'), frase, anyo);
		}
		for (const anyo of ['2011', '2014']) {
			p.escribir({ 'tutor-menor-fecha-anyo': anyo });
			p.salir('tutor-menor-fecha-anyo');
			assert.equal(p.errorDe('tutor-menor-fecha'), null, anyo);
		}
	});

	it('correo mal escrito', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-correo': 'maria@' });
		p.salir('tutor-correo');
		assert.equal(p.errorDe('tutor-correo'), t('ca', 'campo_correo'));
	});
});

describe('S5 · segundo contacto', () => {
	it('«Afegir» despliega y «Llevar» vacía los tres campos, quita sus errores y pliega', async () => {
		const p = await abrirS5();
		const boton = p.campo('tutor-contacto2-boton');
		p.pulsar('tutor-contacto2-boton');
		assert.equal(p.campo('tutor-contacto2-contenido').hidden, false);
		assert.equal(boton.getAttribute('aria-expanded'), 'true');
		assert.equal(boton.textContent, 'Llevar el segon contacte');
		p.rellenarTodo();
		p.escribir({ 'tutor-contacto2-nombre': 'Joan' });
		await p.enviar();
		p.pulsar('tutor-contacto2-boton');
		assert.equal(p.campo('tutor-contacto2-contenido').hidden, true);
		assert.equal(boton.getAttribute('aria-expanded'), 'false');
		assert.equal(boton.textContent, 'Afegir un segon contacte');
		assert.equal(p.campo('tutor-contacto2-nombre').value, '');
		assert.equal(p.errorDe('tutor-contacto2-telefono'), null);
		await p.enviar();
		assert.equal(p.envios.length, 1);
		assert.equal('contacto2' in p.envios[0]!, false);
	});

	it('a medias no se envía: cada dato que falta se marca, con su etiqueta delante en el resumen', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		p.escribir({ 'tutor-contacto2-nombre': 'Joan' });
		await p.enviar();
		assert.equal(p.envios.length, 0);
		assert.deepEqual(p.enlacesDelResumen(), [
			['#tutor-contacto2-telefono', "Telèfon del segon contacte: escriga també el telèfon del segon contacte, o lleve'l."],
			['#tutor-contacto2-relacion', "Relació del segon contacte amb el menor: escriga també la relació del segon contacte amb el menor, o lleve'l."],
		]);
		// Al costat del camp, la frase sense l'etiqueta del resum.
		assert.equal(p.errorDe('tutor-contacto2-telefono'), "Escriga també el telèfon del segon contacte, o lleve'l.");
	});

	it('sin el nombre, con su frase', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		p.escribir({ 'tutor-contacto2-telefono': '600333444', 'tutor-contacto2-relacion': 'Iaio' });
		await p.enviar();
		assert.deepEqual(p.enlacesDelResumen(), [
			['#tutor-contacto2-nombre', "Nom i cognoms del segon contacte: escriga també el nom del segon contacte, o lleve'l."],
		]);
	});

	it('en castellano, las tres frases', () => {
		for (const [clave, frase] of [
			['campo_contacto2_falta_nombre', 'Escriba también el nombre del segundo contacto, o quítelo.'],
			['campo_contacto2_falta_telefono', 'Escriba también el teléfono del segundo contacto, o quítelo.'],
			['campo_contacto2_falta_relacion', 'Escriba también la relación del segundo contacto con el menor, o quítelo.'],
		] as const) {
			assert.equal(t('es', clave), frase);
		}
	});

	it('completo va en `contacto2`', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		p.escribir({ 'tutor-contacto2-nombre': ' Joan ', 'tutor-contacto2-telefono': '600333444', 'tutor-contacto2-relacion': 'Iaio' });
		await p.enviar();
		assert.deepEqual(p.envios[0]!.contacto2, { nombre: 'Joan', telefono: '600333444', relacion: 'Iaio' });
	});
});

describe('S5 · envío', () => {
	it('manda el token, un claveEnvio y los campos del contrato, con el DNI limpio', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		await p.enviar();
		const { claveEnvio, ...resto } = p.envios[0]!;
		assert.match(claveEnvio, /^[0-9a-f-]{36}$/);
		assert.deepEqual(resto, {
			idioma: 'ca',
			token: TOKEN,
			tutor: { nombre: 'Maria Garcia', dni: '12345678Z', fechaNacimiento: '1985-05-03', correo: 'maria@example.org', telefono: '600111222', relacion: 'madre' },
			menor: { nombre: 'Pau Garcia', fechaNacimiento: '2012-02-01' },
			casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false },
		});
	});

	it('entrando con #r= manda tokenReanudacion y no token (FR-104)', async () => {
		const p = await abrirS5({ hash: `#r=${OTRO_TOKEN}` });
		assert.deepEqual(p.accesos, [{ tokenReanudacion: OTRO_TOKEN }]);
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.envios[0]!.tokenReanudacion, OTRO_TOKEN);
		assert.equal('token' in p.envios[0]!, false);
	});

	it('vacío: no llama al servidor y el resumen va en el orden de la pantalla y recibe el foco', async () => {
		const p = await abrirS5();
		await p.enviar();
		assert.equal(p.envios.length, 0);
		assert.equal(Nodo.enfocado, p.resumen);
		assert.deepEqual(
			p.enlacesDelResumen().map(([href]) => href),
			['nombre', 'dni', 'fecha-dia', 'correo', 'telefono', 'relacion-1', 'menor-nombre', 'menor-fecha-dia', 'a1', 'a2', 'a3', 'a5'].map((id) => `#tutor-${id}`),
		);
		assert.equal(p.errorDe('tutor-relacion'), t('ca', 'campo_obligatorio'));
		assert.equal(p.errorDe('tutor-dni'), t('ca', 'campo_obligatorio'));
	});

	it('éxito: pasa a S6 con #v=, el correo escrito y las horas; el formulario queda vacío y no avisa al salir', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		await p.enviar();
		assert.deepEqual(p.pasos, [
			{
				url: `/inscripcio/verificar/#v=${OTRO_TOKEN}`,
				tokenReanudacion: OTRO_TOKEN,
				correo: 'maria@example.org',
				caduca: { codigoEn: '2026-12-03T12:30:00Z', inscripcionEn: '2026-12-05T12:00:00Z' },
				avisoCorreo: false,
			},
		]);
		assert.ok(!p.pasos[0]!.url.includes('maria'), 'el correo no va en la dirección');
		assert.equal(p.campo('tutor-dni').value, '');
		assert.equal(p.alSalir(), false);
	});

	it('volver atrás y enviar otra vez es otro envío: claveEnvio nuevo', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		await p.enviar();
		p.rellenarTodo();
		await p.enviar();
		assert.notEqual(p.envios[1]!.claveEnvio, p.envios[0]!.claveEnvio);
	});

	it('sin nadie que recoja el paso, navega a la página de verificación', async () => {
		const p = await abrirS5({ sinInyectarPaso: true });
		p.rellenarTodo();
		await p.enviar();
		assert.deepEqual(p.navegaciones, [`/inscripcio/verificar/#v=${OTRO_TOKEN}`]);
	});

	it('un éxito sin un token válido no navega: avisa y conserva los datos', async () => {
		const p = await abrirS5({ respuestas: [{ ok: true, tokenReanudacion: '<x>' }] });
		p.rellenarTodo();
		await p.enviar();
		assert.equal(p.pasos.length, 0);
		assert.equal(p.aviso.textContent, t('ca', 'error_no_disponible'));
		assert.equal(p.campo('tutor-nombre').value, ' Maria Garcia ');
	});
});

describe('S5 · respuestas del servidor', () => {
	async function enviarY(respuesta: RespuestaApi) {
		const p = await abrirS5({ respuestas: [respuesta] });
		p.rellenarTodo();
		await p.enviar();
		return p;
	}

	it('servicio caído: aviso y nada se pierde; el reintento repite el claveEnvio', async () => {
		const p = await enviarY({ ok: false, error: 'no_disponible' });
		assert.equal(p.aviso.hidden, false);
		assert.equal(p.aviso.textContent, t('ca', 'error_no_disponible'));
		assert.equal(p.campo('tutor-dni').value.trim(), '12345678-z');
		assert.equal(p.alSalir(), true);
		await p.enviar();
		assert.equal(p.envios[1]!.claveEnvio, p.envios[0]!.claveEnvio);
	});

	it('límite de formularios: la frase de FR-106 con la espera', async () => {
		const p = await enviarY({ ok: false, error: 'limite_intentos', reintentarEnSegundos: 2400 });
		assert.equal(p.aviso.textContent, "Des d'aquesta connexió s'han enviat molts formularis en poc de temps. Torne-ho a provar d'ací a 40 minuts.");
	});

	it('equipo lleno: la pantalla de estado de la página, con el nombre y el máximo', async () => {
		const p = await enviarY({ ok: false, error: 'equipo_completo' });
		const pantalla = p.raiz.querySelector('#unirse-completo')!;
		assert.equal(pantalla.hidden, false);
		assert.equal(p.hueco.hidden, true);
		assert.match(pantalla.textContent, /Les Llúdrigues ja està complet/);
		assert.equal(Nodo.enfocado, p.raiz.querySelector('#unirse-completo-titulo'));
		assert.equal(p.alSalir(), false);
	});

	for (const [error, pantalla] of [['inscripciones_cerradas', 'unirse-cerradas'], ['enlace_no_valido', 'unirse-enlace-no-valido']] as const) {
		it(`${error}: pantalla de estado`, async () => {
			const p = await enviarY({ ok: false, error });
			assert.equal(p.raiz.querySelector(`#${pantalla}`)!.hidden, false);
			assert.equal(p.hueco.hidden, true);
		});
	}

	it('jugador_duplicado: solo en el resumen', async () => {
		const p = await enviarY({ ok: false, error: 'jugador_duplicado' });
		assert.deepEqual(p.enlacesDelResumen().map(([href]) => href), ['#tutor-menor-nombre']);
		assert.equal(p.errorDe('tutor-menor-nombre'), null);
	});

	for (const error of ['fuera_de_categoria', 'sin_categoria']) {
		it(`${error}: en la fecha del menor`, async () => {
			const p = await enviarY({ ok: false, error });
			assert.equal(p.errorDe('tutor-menor-fecha'), 'En aquest equip només es poden inscriure nascuts del 2011 al 2014.');
		});
	}

	it('campos del servidor: DNI y tutor menor de edad, cada uno en su sitio', async () => {
		const p = await enviarY({ ok: false, error: 'datos_no_validos', campos: { 'tutor.dni': 'dni_no_valido', 'tutor.fechaNacimiento': 'tutor_menor_de_edad' } });
		assert.equal(p.errorDe('tutor-dni'), t('ca', 'error_dni_no_valido'));
		assert.equal(p.errorDe('tutor-fecha'), t('ca', 'error_tutor_menor_de_edad'));
	});

	it('salud_sin_consentimiento: en la casilla A4, con las dos salidas', async () => {
		const p = await enviarY({ ok: false, error: 'salud_sin_consentimiento', campos: { 'casillas.a4': 'obligatoria' } });
		assert.equal(p.errorDe('tutor-a4'), t('ca', 'error_salud_sin_consentimiento'));
		assert.deepEqual(p.enlacesDelResumen().map(([href]) => href), ['#tutor-a4']);
	});
});

describe('S5 · salud y casilla A4 (T121)', () => {
	const a4 = (p: Awaited<ReturnType<typeof abrirS5>>) => ({
		fila: !p.campo('fila-a4').hidden,
		aviso: !p.campo('aviso-a4').hidden,
		marcada: p.campo('tutor-a4').checked,
	});

	it('sin datos de salud, A4 no se ve y la petición no lleva `salud`', async () => {
		const p = await abrirS5();
		assert.deepEqual(a4(p), { fila: false, aviso: false, marcada: false });
		p.rellenarTodo();
		await p.enviar();
		assert.equal('salud' in p.envios[0]!, false);
		assert.equal(p.envios[0]!.casillas.a4, false);
	});

	it('A4 aparece y se anuncia con el primer dato de salud', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-salud-lesiones': 'Turmell' });
		assert.deepEqual(a4(p), { fila: true, aviso: true, marcada: false });
	});

	it('solo espacios y saltos de línea cuenta como vacío', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-salud-alergias': '  \n\t ' });
		assert.deepEqual(a4(p), { fila: false, aviso: false, marcada: false });
		assert.equal(p.campo('tutor-salud-boton').textContent, 'Afegir informació de salut');
		p.rellenarTodo();
		await p.enviar();
		assert.equal('salud' in p.envios[0]!, false);
	});

	it('al vaciar todos los datos, A4 se oculta y se DESMARCA', async () => {
		const p = await abrirS5();
		p.escribir({ 'tutor-salud-alergias': 'Pol·len', 'tutor-salud-medicacion': 'Inhalador' });
		p.marcar('tutor-a4');
		p.escribir({ 'tutor-salud-alergias': '' });
		assert.deepEqual(a4(p), { fila: true, aviso: true, marcada: true });
		p.escribir({ 'tutor-salud-medicacion': ' ' });
		assert.deepEqual(a4(p), { fila: false, aviso: false, marcada: false });
		p.escribir({ 'tutor-salud-medicacion': 'Inhalador' });
		assert.equal(p.campo('tutor-a4').checked, false, 'al volver sale sin marcar');
	});

	it('plegar el tramo no borra: el botón cuenta los campos y A4 sigue en su sitio', async () => {
		const p = await abrirS5();
		const boton = p.campo('tutor-salud-boton');
		p.pulsar('tutor-salud-boton');
		assert.equal(p.campo('tutor-salud-contenido').hidden, false);
		assert.equal(boton.getAttribute('aria-expanded'), 'true');
		p.escribir({ 'tutor-salud-alergias': 'Pol·len' });
		assert.equal(boton.textContent, 'Informació de salut (1 camp emplenat)');
		p.escribir({ 'tutor-salud-observaciones': 'Ulleres' });
		p.marcar('tutor-a4');
		p.pulsar('tutor-salud-boton');
		assert.equal(p.campo('tutor-salud-contenido').hidden, true);
		assert.equal(boton.getAttribute('aria-expanded'), 'false');
		assert.equal(boton.textContent, 'Informació de salut (2 camps emplenats)');
		assert.equal(p.campo('tutor-salud-alergias').value, 'Pol·len');
		assert.deepEqual(a4(p), { fila: true, aviso: true, marcada: true });
	});

	it('«Esborrar la informació de salut» vacía los cinco, desmarca A4 y la oculta', async () => {
		const p = await abrirS5();
		p.pulsar('tutor-salud-boton');
		p.escribir(Object.fromEntries(CAMPOS_DE_SALUD.map((campo) => [`tutor-salud-${campo}`, 'x'])));
		p.marcar('tutor-a4');
		p.pulsar('tutor-salud-borrar');
		assert.deepEqual(CAMPOS_DE_SALUD.map((campo) => p.campo(`tutor-salud-${campo}`).value), ['', '', '', '', '']);
		assert.deepEqual(a4(p), { fila: false, aviso: false, marcada: false });
		assert.equal(p.campo('tutor-salud-boton').textContent, 'Afegir informació de salut');
		assert.equal(p.campo('tutor-salud-contenido').hidden, false, 'borrar no pliega');
	});

	it('con salud y sin A4 no se envía: el error explica las dos salidas, en su fila y en el resumen en su orden', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		p.campo('tutor-a3').checked = false;
		p.campo('tutor-a5').checked = false;
		p.escribir({ 'tutor-salud-alergias': 'Pol·len' });
		await p.enviar();
		assert.equal(p.envios.length, 0);
		assert.equal(p.errorDe('tutor-a4'), t('ca', 'error_salud_sin_consentimiento'));
		assert.deepEqual(p.enlacesDelResumen().map(([href]) => href), ['#tutor-a3', '#tutor-a4', '#tutor-a5']);
		p.escribir({ 'tutor-salud-alergias': '' });
		assert.equal(p.errorDe('tutor-a4'), null, 'sin datos, el error de A4 se va con la casilla');
	});

	it('con salud y A4 se envían solo los campos escritos, sin los espacios de los extremos', async () => {
		const p = await abrirS5();
		p.rellenarTodo();
		p.escribir({ 'tutor-salud-alergias': '  Pol·len\n', 'tutor-salud-lesiones': '   ' });
		p.marcar('tutor-a4');
		await p.enviar();
		assert.deepEqual(p.envios[0]!.salud, { alergias: 'Pol·len' });
		assert.equal(p.envios[0]!.casillas.a4, true);
	});

	it('si el envío falla, los datos de salud siguen; tras el éxito no queda ninguno', async () => {
		const p = await abrirS5({ respuestas: [{ ok: false, error: 'no_disponible' }] });
		p.rellenarTodo();
		p.pulsar('tutor-salud-boton');
		p.escribir({ 'tutor-salud-enfermedad': 'Asma' });
		p.marcar('tutor-a4');
		await p.enviar();
		assert.equal(p.campo('tutor-salud-enfermedad').value, 'Asma');
		await p.enviar();
		assert.equal(p.campo('tutor-salud-enfermedad').value, '');
		assert.equal(p.campo('tutor-salud-contenido').hidden, true);
		assert.equal(p.campo('tutor-salud-boton').textContent, 'Afegir informació de salut');
		assert.deepEqual(a4(p), { fila: false, aviso: false, marcada: false });
		assert.ok(!JSON.stringify(p.pasos).includes('Asma'), 'la salud no pasa a S6');
	});
});

describe('S5 · el resumen dice de quién es cada dato', () => {
	it('tutor y menor, con la etiqueta propia del resumen', async () => {
		const p = await abrirS5();
		await p.enviar();
		const textos = Object.fromEntries(p.enlacesDelResumen().map(([href, texto]) => [href, texto!.split(':')[0]]));
		assert.equal(textos['#tutor-nombre'], 'Nom i cognoms del tutor');
		assert.equal(textos['#tutor-fecha-dia'], 'Data de naixement del tutor');
		assert.equal(textos['#tutor-telefono'], 'Telèfon del tutor');
		assert.equal(textos['#tutor-menor-nombre'], 'Nom i cognoms del menor');
		assert.equal(textos['#tutor-menor-fecha-dia'], 'Data de naixement del menor');
		assert.equal(textos['#tutor-relacion-1'], 'Relació del tutor amb el menor');
		assert.equal(textos['#tutor-dni'], 'DNI o NIE');
	});

	it('en castellano, las nueve etiquetas', () => {
		for (const [clave, etiqueta] of [
			['tutor_resumen_nombre_tutor', 'Nombre y apellidos del tutor'],
			['tutor_resumen_nombre_menor', 'Nombre y apellidos del menor'],
			['tutor_resumen_nombre_contacto2', 'Nombre y apellidos del segundo contacto'],
			['tutor_resumen_fecha_tutor', 'Fecha de nacimiento del tutor'],
			['tutor_resumen_fecha_menor', 'Fecha de nacimiento del menor'],
			['tutor_resumen_telefono_tutor', 'Teléfono del tutor'],
			['tutor_resumen_telefono_contacto2', 'Teléfono del segundo contacto'],
			['tutor_resumen_relacion_tutor', 'Relación del tutor con el menor'],
			['tutor_resumen_relacion_contacto2', 'Relación del segundo contacto con el menor'],
		] as const) {
			assert.equal(t('es', clave), etiqueta);
		}
	});
});

// --- S6 · verificación del código del tutor (T134) ------------------------------------------------

/** Los mismos ids y `data-*` que `PantallaVerificacion.astro`. */
function pantallaDeVerificacionFalsa() {
	const oculto = (etiqueta: string, atributos: Record<string, string>, ...hijos: Array<Nodo | string>) =>
		ocultoDeInicio(el(etiqueta, atributos, ...hijos));
	const aviso = (marca: string) => oculto('div', { [marca]: '' }, el('p', { 'data-texto-aviso': '' }));
	const boton = (id: string, texto: string, ocupado: string, extra: Record<string, string> = {}) =>
		el(
			'button',
			{ id, 'data-texto': texto, 'data-texto-ocupado': ocupado, ...extra },
			el('span', { 'data-texto-boton': '' }, texto),
		);
	const reenviar = [t('ca', 'verif_reenviar'), t('ca', 'verif_reenviar_espera')] as const;
	const formulario = el(
		'form',
		{ 'data-formulario': 'verificacion' },
		campoFalso('verificacion-codigo', 'codigo', 'Codi de verificació'),
		aviso('data-aviso-verificar'),
		boton('verificacion-verificar', t('ca', 'verif_boton'), t('ca', 'verif_verificando'), { 'data-boton-enviar': '' }),
		oculto('p', { 'data-valido-hasta': '' }),
	);
	const pendiente = oculto(
		'div',
		{ 'data-pendiente': '' },
		oculto('p', { 'data-enviado-a': '' }),
		formulario,
		boton('reenviar-senal', ...reenviar, { 'data-reenviar': 'senal' }),
		oculto('div', { 'data-reenviar-principal': '' }, boton('verificacion-reenviar-principal', ...reenviar)),
		el('div', { 'data-anuncio-reenvio': '' }),
		aviso('data-aviso-reenvio'),
		el('a', { id: 'volver-pendiente', 'data-volver-formulario': '' }, 'Torne a emplenar el formulari'),
		el('p', { 'data-aviso-enlace': '' }, t('ca', 'verif_aviso_texto')),
		oculto('p', { 'data-aviso-plazo': '' }),
	);
	return oculto(
		'div',
		{ 'data-verificacion': '' },
		el('header', { 'data-cabecera-verificacion': '' }, el('h1', { 'data-titulo-verificacion': '' }, 'Verifique el seu correu')),
		el('div', { 'data-carga-verificacion': '' }, "Carregant l'equip…"),
		aviso('data-aviso-carga'),
		pendiente,
		pantallaFalsa('verificacion-caducada', 'La inscripció ha caducat'),
		pantallaFalsa('verificacion-completo', "L'equip s'ha completat", el('p', { 'data-frase-equipo-lleno': '' }, t('ca', 'verif_completo_frase'))),
		pantallaFalsa('verificacion-enlace', 'Aquest enllaç ja no funciona'),
		pantallaFalsa('verificacion-bloqueada', "S'han fet massa intents", el('a', { id: 'volver-bloqueada', 'data-volver-formulario': '' })),
		pantallaFalsa(
			'verificacion-exito',
			'Inscripció completada',
			el('p', { 'data-frase-exito': '' }, t('ca', 'verif_exito_frase')),
			el('p', { 'data-exito-etiqueta': '' }, 'inscrit, pendent de pagament'),
			el('p', { 'data-exito-pago': '' }, 'Li hem enviat un correu amb les instruccions per a pagar els 10 €.'),
			ocultoDeInicio(el('p', { 'data-exito-sin-correo': '' }, t('ca', 'adulto_exito_sin_correo'))),
		),
	);
}

const MAXIMOS_S6 = JSON.stringify([{ id: 'infantil-cadet', maxJugadores: 10 }]);
const EQUIPO_S6 = { nombre: 'Les Llúdrigues', categoria: 'infantil-cadet' };
const estadoS6 = (estado: string): RespuestaApi => ({ ok: true, estado, equipo: EQUIPO_S6 });
const VERIFICADO: RespuestaApi = { ok: true, jugador: { estado: 'inscrito_pendiente_pago' }, equipo: { nombre: 'Les Llúdrigues' } };
const REENVIADO: RespuestaApi = { ok: true, caduca: { codigoEn: '2026-12-03T13:00:00Z' } };

function ayudasS6(vista: Nodo) {
	const uno = (selector: string) => vista.querySelector(selector)!;
	const visible = (nodo: Nodo): boolean => !nodo.hidden && (nodo.padre === null || nodo === vista || visible(nodo.padre));
	const pantalla = () =>
		['caducada', 'completo', 'enlace', 'bloqueada', 'exito'].filter((id) => !uno(`#verificacion-${id}`).hidden).join();
	const codigo = () => uno('#verificacion-codigo');
	const verificar = uno('#verificacion-verificar');
	const senal = uno('#reenviar-senal');
	const principal = uno('#verificacion-reenviar-principal');
	const pulsarVerificar = async (escrito: string) => {
		codigo().value = escrito;
		uno('[data-formulario="verificacion"]').emitir('submit');
		await tic();
	};
	const pulsarReenviar = async (boton: Nodo = senal) => {
		boton.emitir('click');
		await tic();
	};
	const errorDelCodigo = () => (uno('#verificacion-codigo-error').hidden ? null : uno('#verificacion-codigo-error').textContent);
	const textoDe = (selector: string) => (visible(uno(selector)) ? uno(selector).textContent : null);
	return { vista, uno, visible, pantalla, codigo, verificar, senal, principal, pulsarVerificar, pulsarReenviar, errorDelCodigo, textoDe };
}

/** Abre `/inscripcio/verificar/#v=…`. `estado` es lo que responde `/estado`; `respuestas`, lo demás, en orden. */
async function abrirS6(opciones: { hash?: string; estado?: RespuestaApi | Promise<RespuestaApi>; respuestas?: RespuestaApi[] } = {}) {
	const vista = pantallaDeVerificacionFalsa();
	vista.hidden = false;
	const raiz = el('main', { 'data-idioma': 'ca', 'data-maximos': MAXIMOS_S6 }, vista);
	raiz.dataset.maximos = MAXIMOS_S6;
	Nodo.raiz = raiz;
	Nodo.enfocado = null;
	const ventana = Object.assign(new Nodo('window'), { location: { hash: opciones.hash ?? `#v=${OTRO_TOKEN}` } });
	Object.assign(globalThis, { HTMLElement: Nodo, window: ventana });
	const llamadas: Array<[string, Record<string, any>]> = [];
	const respuestas = opciones.respuestas ?? [];
	const cliente: ClienteApi = {
		async llamar(ruta, cuerpo) {
			llamadas.push([ruta, cuerpo as Record<string, any>]);
			if (ruta === '/api/inscripciones/menor/estado') {
				return opciones.estado ?? estadoS6('pendiente');
			}
			return respuestas.shift()!;
		},
	};
	iniciarPaginaVerificacion(raiz as unknown as HTMLElement, { cliente });
	await tic();
	return { ...ayudasS6(vista), raiz, ventana, llamadas };
}

describe('S6 · al cargar con #v= (FR-104)', () => {
	it('mientras pregunta, «Carregant l\'equip…» y sin campo de código', async () => {
		const p = await abrirS6({ estado: new Promise<RespuestaApi>(() => {}) });
		assert.equal(p.uno('[data-carga-verificacion]').hidden, false);
		assert.equal(p.uno('[data-pendiente]').hidden, true);
		assert.deepEqual(p.llamadas, [['/api/inscripciones/menor/estado', { tokenReanudacion: OTRO_TOKEN }]]);
	});

	it('pendiente: el formulario, sin correo ni horas, con el enlace a S5 y el foco en el título', async () => {
		const p = await abrirS6();
		assert.equal(p.uno('[data-pendiente]').hidden, false);
		assert.equal(p.uno('[data-carga-verificacion]').hidden, true);
		for (const selector of ['[data-enviado-a]', '[data-valido-hasta]', '[data-aviso-plazo]']) {
			assert.equal(p.uno(selector).hidden, true, selector);
		}
		assert.equal(p.textoDe('[data-aviso-enlace]'), t('ca', 'verif_aviso_texto'));
		assert.equal(p.uno('#volver-pendiente').getAttribute('href'), `/inscripcio/equip/#r=${OTRO_TOKEN}`);
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-verificacion]'));
	});

	for (const [estado, pantalla] of [['caducado', 'caducada'], ['sustituido', 'enlace'], ['bloqueado', 'bloqueada'], ['verificado', 'exito']] as const) {
		it(`${estado}: pantalla de estado sin pasar por el campo del código`, async () => {
			const p = await abrirS6({ estado: estadoS6(estado) });
			assert.equal(p.pantalla(), pantalla);
			assert.equal(p.uno('[data-pendiente]').hidden, true);
			assert.equal(p.uno('[data-cabecera-verificacion]').hidden, true, 'un solo h1');
			assert.equal(Nodo.enfocado, p.uno(`#verificacion-${pantalla}-titulo`));
		});
	}

	it('verificado: con el equipo de la consulta y sin la etiqueta de estado', async () => {
		const p = await abrirS6({ estado: estadoS6('verificado') });
		assert.equal(p.uno('[data-frase-exito]').textContent, 'El menor ja està inscrit a Les Llúdrigues.');
		assert.equal(p.uno('[data-exito-etiqueta]').hidden, true);
	});

	it('bloqueado: el enlace de la pantalla lleva a S5 con #r=', async () => {
		const p = await abrirS6({ estado: estadoS6('bloqueado') });
		assert.equal(p.uno('#volver-bloqueada').getAttribute('href'), `/inscripcio/equip/#r=${OTRO_TOKEN}`);
	});

	it('enlace_no_valido, o sin token en la dirección (entonces ni pregunta)', async () => {
		assert.equal((await abrirS6({ estado: { ok: false, error: 'enlace_no_valido' } })).pantalla(), 'enlace');
		const sinToken = await abrirS6({ hash: '#v=roto' });
		assert.equal(sinToken.pantalla(), 'enlace');
		assert.deepEqual(sinToken.llamadas, []);
	});

	it('límite de intentos: el aviso de S3, sin campo de código', async () => {
		const p = await abrirS6({ estado: { ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 } });
		assert.equal(p.textoDe('[data-aviso-carga]'), "Massa intents seguits. Torne-ho a provar d'ací a 8 minuts.");
		assert.equal(p.uno('[data-pendiente]').hidden, true);
		assert.equal(p.uno('[data-carga-verificacion]').hidden, true);
	});

	it('servicio caído: la pantalla de siempre con el campo del código', async () => {
		const p = await abrirS6({ estado: { ok: false, error: 'no_disponible' } });
		assert.equal(p.uno('[data-pendiente]').hidden, false);
	});

	it('otro #v= se vuelve a preguntar; el ancla de «Salta al contingut», no', async () => {
		const p = await abrirS6();
		p.ventana.location.hash = '#contenido';
		p.ventana.emitir('hashchange');
		await tic();
		assert.equal(p.llamadas.length, 1);
		p.ventana.location.hash = `#v=${TOKEN}`;
		p.ventana.emitir('hashchange');
		await tic();
		assert.deepEqual(p.llamadas[1], ['/api/inscripciones/menor/estado', { tokenReanudacion: TOKEN }]);
	});
});

describe('S6 · verificar', () => {
	it('manda el token y las 6 cifras sin espacios; éxito con la etiqueta y el campo vacío', async () => {
		const p = await abrirS6({ respuestas: [VERIFICADO] });
		await p.pulsarVerificar('048 213');
		assert.deepEqual(p.llamadas[1], ['/api/inscripciones/menor/verificar', { tokenReanudacion: OTRO_TOKEN, codigo: '048213' }]);
		assert.equal(p.pantalla(), 'exito');
		assert.equal(p.uno('[data-frase-exito]').textContent, 'El menor ja està inscrit a Les Llúdrigues.');
		assert.equal(p.uno('[data-exito-etiqueta]').hidden, false);
		assert.equal(p.uno('[data-exito-pago]').hidden, false);
		assert.equal(p.uno('[data-exito-sin-correo]').hidden, true);
		assert.equal(p.codigo().value, '');
		assert.equal(Nodo.enfocado, p.uno('#verificacion-exito-titulo'));
	});

	it('éxito sin correo (avisoCorreo): no dice que se ha enviado', async () => {
		const p = await abrirS6({ respuestas: [{ ...VERIFICADO, avisoCorreo: true }] });
		await p.pulsarVerificar('048213');
		assert.equal(p.uno('[data-exito-pago]').hidden, true);
		assert.equal(p.uno('[data-exito-sin-correo]').hidden, false);
	});

	it('menos de 6 cifras: no pregunta', async () => {
		const p = await abrirS6();
		await p.pulsarVerificar('12345');
		assert.equal(p.llamadas.length, 1);
		assert.equal(p.errorDelCodigo(), t('ca', 'codigo_error_formato'));
		assert.equal(Nodo.enfocado, p.codigo());
	});

	it('código incorrecto: en el campo, con los intentos que quedan', async () => {
		const p = await abrirS6({ respuestas: [{ ok: false, error: 'codigo_incorrecto', intentosRestantes: 3 }] });
		await p.pulsarVerificar('000000');
		assert.equal(p.errorDelCodigo(), 'El codi no és correcte. Li queden 3 intents.');
		assert.equal(Nodo.enfocado, p.codigo());
		assert.equal(p.verificar.disabled, false);
		assert.equal(p.visible(p.senal), true);
		assert.equal(p.visible(p.principal), false);
	});

	for (const [error, frase] of [
		['codigo_anulado', "Ha fallat 5 vegades i aquest codi s'ha anul·lat. Demane'n un de nou."],
		['codigo_caducado', "El codi ha caducat: dura 30 minuts. Demane'n un de nou."],
	] as const) {
		it(`${error}: «Verificar» se desactiva y «Enviar un codi nou» pasa a ser la teja`, async () => {
			const p = await abrirS6({ respuestas: [{ ok: false, error }] });
			await p.pulsarVerificar('000000');
			assert.equal(p.errorDelCodigo(), frase);
			assert.equal(p.verificar.disabled, true);
			assert.equal(p.verificar.classList.contains('secundario'), true);
			assert.equal(p.visible(p.senal), false);
			assert.equal(p.visible(p.principal), true);
			await p.pulsarVerificar('111111');
			assert.equal(p.llamadas.length, 2, 'desactivado: tampoco con Intro');
		});
	}

	for (const [error, pantalla] of [
		['inscripcion_bloqueada', 'bloqueada'],
		['inscripcion_caducada', 'caducada'],
		['equipo_completo', 'completo'],
		['enlace_no_valido', 'enlace'],
	] as const) {
		it(`${error}: pantalla de estado`, async () => {
			const p = await abrirS6({ respuestas: [{ ok: false, error }] });
			await p.pulsarVerificar('000000');
			assert.equal(p.pantalla(), pantalla);
			assert.equal(p.uno('[data-pendiente]').hidden, true);
			assert.equal(p.codigo().value, '');
			assert.equal(Nodo.enfocado, p.uno(`#verificacion-${pantalla}-titulo`));
		});
	}

	it('equipo completo: con su nombre y el máximo de la categoría', async () => {
		const p = await abrirS6({ respuestas: [{ ok: false, error: 'equipo_completo' }] });
		await p.pulsarVerificar('000000');
		assert.equal(
			p.uno('[data-frase-equipo-lleno]').textContent,
			'Les Llúdrigues ha arribat al màxim de 10 jugadors abans de la verificació. Hem esborrat les dades del menor.',
		);
	});

	for (const [respuesta, texto] of [
		[{ ok: false, error: 'limite_intentos', reintentarEnSegundos: 480 }, "Massa intents seguits. Torne-ho a provar d'ací a 8 minuts."],
		[{ ok: false, error: 'no_disponible' }, t('ca', 'error_no_disponible')],
	] as const) {
		it(`${respuesta.error}: aviso encima del botón y el código sigue ahí`, async () => {
			const p = await abrirS6({ respuestas: [respuesta] });
			await p.pulsarVerificar('048213');
			assert.equal(p.textoDe('[data-aviso-verificar]'), texto);
			assert.equal(p.codigo().value, '048213');
		});
	}
});

describe('S6 · «Enviar un codi nou» (FR-047)', () => {
	it('freno de 1 minuto, anunciado una sola vez y sin cuenta atrás', async (contexto) => {
		contexto.mock.timers.enable({ apis: ['setTimeout'] });
		const p = await abrirS6({ respuestas: [REENVIADO] });
		let escrituras = 0;
		const anuncio = p.uno('[data-anuncio-reenvio]');
		const original = anuncio.replaceChildren.bind(anuncio);
		anuncio.replaceChildren = (...nodos: Array<Nodo | string>) => {
			if (nodos.length > 0) {
				escrituras += 1;
			}
			original(...nodos);
		};
		await p.pulsarReenviar();
		assert.deepEqual(p.llamadas[1], ['/api/inscripciones/menor/reenviar', { tokenReanudacion: OTRO_TOKEN, idioma: 'ca' }]);
		assert.equal(p.senal.disabled, true);
		assert.equal(p.senal.textContent, t('ca', 'verif_reenviar_espera'));
		assert.ok(anuncio.textContent.includes(t('ca', 'verif_reenviado')));
		assert.ok(anuncio.textContent.includes(t('ca', 'verif_reenviar_espera')));
		assert.equal(p.textoDe('[data-valido-hasta]'), 'El codi és vàlid fins a les 14:00.');
		assert.equal(Nodo.enfocado, p.codigo());
		await p.pulsarReenviar();
		assert.equal(p.llamadas.length, 2);
		contexto.mock.timers.tick(59_000);
		assert.equal(p.senal.disabled, true);
		contexto.mock.timers.tick(1_000);
		assert.equal(p.senal.disabled, false);
		assert.equal(p.senal.textContent, t('ca', 'verif_reenviar'));
		assert.equal(escrituras, 1);
	});

	it('tras un código anulado vuelve «Verificar» como teja y se borran el error y lo escrito', async (contexto) => {
		contexto.mock.timers.enable({ apis: ['setTimeout'] });
		const p = await abrirS6({ respuestas: [{ ok: false, error: 'codigo_anulado' }, REENVIADO] });
		await p.pulsarVerificar('000000');
		await p.pulsarReenviar(p.principal);
		assert.equal(p.verificar.disabled, false);
		assert.equal(p.verificar.classList.contains('secundario'), false);
		assert.equal(p.visible(p.senal), true);
		assert.equal(p.visible(p.principal), false);
		assert.equal(p.errorDelCodigo(), null);
		assert.equal(p.codigo().value, '');
	});

	it('con avisoCorreo dice que no ha salido, sin hora, y la frase sigue al soltarse el botón', async (contexto) => {
		contexto.mock.timers.enable({ apis: ['setTimeout'] });
		const p = await abrirS6({ respuestas: [{ ...REENVIADO, avisoCorreo: true }] });
		await p.pulsarReenviar();
		assert.equal(p.uno('[data-anuncio-reenvio]').textContent, '');
		assert.equal(p.uno('[data-valido-hasta]').hidden, true);
		assert.equal(p.senal.disabled, true);
		assert.equal(p.textoDe('[data-aviso-reenvio]'), t('ca', 'verif_correo_no_enviado'));
		contexto.mock.timers.tick(60_000);
		assert.equal(p.senal.disabled, false);
		assert.equal(p.textoDe('[data-aviso-reenvio]'), t('ca', 'verif_correo_no_enviado'));
	});

	it('demasiado pronto: dice cuánto falta y espera eso', async (contexto) => {
		contexto.mock.timers.enable({ apis: ['setTimeout'] });
		const p = await abrirS6({ respuestas: [{ ok: false, error: 'reenvio_demasiado_pronto', reintentarEnSegundos: 40 }] });
		await p.pulsarReenviar();
		assert.equal(p.textoDe('[data-aviso-reenvio]'), "Espere un moment: podrà demanar un codi nou d'ací a 40 segons.");
		assert.equal(p.senal.textContent, t('ca', 'verif_reenviar'));
		assert.equal(p.senal.disabled, true);
		contexto.mock.timers.tick(40_000);
		assert.equal(p.senal.disabled, false);
		assert.equal(p.uno('[data-aviso-reenvio]').hidden, true);
	});

	it('bloqueada al reenviar: su pantalla; sin servicio: aviso y el botón vuelve', async () => {
		const bloqueada = await abrirS6({ respuestas: [{ ok: false, error: 'inscripcion_bloqueada' }] });
		await bloqueada.pulsarReenviar();
		assert.equal(bloqueada.pantalla(), 'bloqueada');
		const caido = await abrirS6({ respuestas: [{ ok: false, error: 'no_disponible' }] });
		await caido.pulsarReenviar();
		assert.equal(caido.textoDe('[data-aviso-reenvio]'), t('ca', 'error_no_disponible'));
		assert.equal(caido.senal.disabled, false);
		assert.equal(Nodo.enfocado, caido.senal);
	});
});

/** S5 → S6 sin recargar: la página de unirse con las dos piezas y sin inyectar el paso. */
async function enviarS5YPasar(exito: RespuestaApi = EXITO_S5, reenvio?: RespuestaApi) {
	const pagina = paginaDeUnirse();
	const s5 = formularioDelTutorFalso();
	pagina.hueco.append(s5.tutor);
	const vista = pantallaDeVerificacionFalsa();
	pagina.raiz.append(vista);
	pagina.raiz.dataset.maximos = MAXIMOS_S6;
	const navegaciones: string[] = [];
	const historial: Array<[unknown, string]> = [];
	const location = { hash: `#t=${TOKEN}`, pathname: '/inscripcio/equip/', assign: (url: string) => navegaciones.push(url) };
	const ir = (url: string) => {
		const [pathname = '', hash = ''] = url.split('#');
		Object.assign(location, { pathname, hash: `#${hash}` });
	};
	const ventana = Object.assign(new Nodo('window'), {
		location,
		history: {
			pushState: (estado: unknown, _titulo: string, url: string) => {
				historial.push([estado, url]);
				ir(url);
			},
		},
	});
	Object.assign(globalThis, { HTMLElement: Nodo, window: ventana });
	const llamadas: string[] = [];
	const cliente: ClienteApi = {
		async llamar(ruta) {
			llamadas.push(ruta);
			if (ruta === '/api/acceso') {
				return { ok: true, equipo: EQUIPO_S6, formulario: 'tutor', admite: true };
			}
			if (ruta === '/api/inscripciones/menor/reenviar') {
				return reenvio!;
			}
			return ruta === '/api/inscripciones/menor' ? exito : estadoS6('pendiente');
		},
	};
	iniciarUnirse(pagina.raiz as unknown as HTMLElement, { cliente, ahora: () => new Date('2026-12-03T12:00:00Z') });
	await tic();
	for (const [id, valor] of Object.entries({
		'tutor-nombre': 'Maria Garcia',
		'tutor-dni': '12345678Z',
		'tutor-fecha-dia': '3',
		'tutor-fecha-mes': '5',
		'tutor-fecha-anyo': '1985',
		'tutor-correo': 'maria@example.org',
		'tutor-telefono': '600111222',
		'tutor-menor-nombre': 'Pau Garcia',
		'tutor-menor-fecha-dia': '1',
		'tutor-menor-fecha-mes': '2',
		'tutor-menor-fecha-anyo': '2012',
	})) {
		pagina.raiz.querySelector(`#${id}`)!.value = valor;
	}
	for (const id of ['tutor-relacion-2', 'tutor-a1', 'tutor-a2', 'tutor-a3', 'tutor-a5']) {
		pagina.raiz.querySelector(`#${id}`)!.checked = true;
	}
	s5.formulario.emitir('submit');
	await tic();
	const marco = pagina.raiz.querySelector('[data-pagina-unirse]')!;
	const volver = async (url: string) => {
		ir(url);
		ventana.emitir('popstate');
		ventana.emitir('hashchange');
		await tic();
	};
	return { ...ayudasS6(vista), marco, historial, navegaciones, llamadas, volver, pagina };
}

describe('S5 → S6 en la misma página (diseno.md S6)', () => {
	it('la página de unirse oculta de verdad su parte: su `display: flex` no puede ganar a `hidden`', () => {
		const pagina = readFileSync(new URL('../../components/inscripciones/PaginaUnirseEquipo.astro', import.meta.url), 'utf8');
		assert.match(pagina, /#unirse\[hidden\]\)\s*\{\s*display: none;/);
	});

	it('sin recargar: S6 con el correo y las horas de la respuesta, y el foco en su título', async () => {
		const p = await enviarS5YPasar();
		assert.deepEqual(p.navegaciones, []);
		assert.equal(p.vista.hidden, false);
		assert.equal(p.marco.hidden, true);
		assert.equal(p.textoDe('[data-enviado-a]'), 'Hem enviat un codi de 6 xifres a maria@example.org.');
		assert.equal(p.textoDe('[data-valido-hasta]'), 'El codi és vàlid fins a les 13:30.');
		assert.equal(p.textoDe('[data-aviso-plazo]'), 'Si no verifica abans del dissabte 05/12 a les 13:00, esborrarem la inscripció i les dades.');
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-verificacion]'));
		assert.deepEqual(p.llamadas, ['/api/acceso', '/api/inscripciones/menor', '/api/inscripciones/menor/estado']);
	});

	it('la dirección pasa a #v= sin nada en el estado del historial ni el correo', async () => {
		const p = await enviarS5YPasar();
		assert.deepEqual(p.historial, [[null, `/inscripcio/verificar/#v=${OTRO_TOKEN}`]]);
	});

	it('con avisoCorreo dice que el correo no ha salido, en lugar de «Hem enviat…»', async () => {
		const p = await enviarS5YPasar({ ...EXITO_S5, avisoCorreo: true });
		assert.equal(p.textoDe('[data-enviado-a]'), t('ca', 'verif_correo_no_enviado'));
		assert.equal(p.uno('[data-aviso-enlace]').hidden, true);
		assert.equal(p.uno('[data-pendiente]').hidden, false);
	});

	it('un reenvío que sí sale quita la frase de que no había salido', async (contexto) => {
		contexto.mock.timers.enable({ apis: ['setTimeout'] });
		const p = await enviarS5YPasar({ ...EXITO_S5, avisoCorreo: true }, REENVIADO);
		await p.pulsarReenviar();
		assert.equal(p.uno('[data-enviado-a]').hidden, true);
		assert.ok(p.uno('[data-anuncio-reenvio]').textContent.includes(t('ca', 'verif_reenviado')));
	});

	it('atrás vuelve al formulario vacío sin recargar el equipo; adelante, a S6', async () => {
		const p = await enviarS5YPasar();
		await p.volver(`/inscripcio/equip/#t=${TOKEN}`);
		assert.equal(p.vista.hidden, true);
		assert.equal(p.marco.hidden, false);
		assert.equal(p.pagina.raiz.querySelector('#tutor-dni')!.value, '');
		assert.equal(Nodo.enfocado, p.pagina.raiz.querySelector('[data-equipo-nombre]'));
		await p.volver(`/inscripcio/verificar/#v=${OTRO_TOKEN}`);
		assert.equal(p.vista.hidden, false);
		assert.equal(p.marco.hidden, true);
		assert.equal(Nodo.enfocado, p.uno('[data-titulo-verificacion]'));
		assert.equal(p.llamadas.length, 3);
	});
});
