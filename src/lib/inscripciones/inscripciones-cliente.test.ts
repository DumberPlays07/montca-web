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
	iniciarUnirse,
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
		for (const control of this.querySelectorAll('input')) {
			control.value = '';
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
