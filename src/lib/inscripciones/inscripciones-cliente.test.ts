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
	leerFragmento,
	marcarBotonOcupado,
	mostrarResumenErrores,
	ocultarResumenErrores,
	pintarErrorCampo,
	protegerDatosSinEnviar,
	textoDeError,
	tituloResumenErrores,
} from '../../scripts/inscripciones-cliente.ts';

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
	ownerDocument = { createElement: (etiqueta: string) => new Falso(etiqueta) };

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
