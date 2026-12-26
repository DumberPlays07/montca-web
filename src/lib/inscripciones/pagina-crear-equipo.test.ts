/**
 * Tests de la página «crear equipo» (S1 y S2): `iniciarCrearEquipo` de `src/scripts/inscripciones-cliente.ts`.
 * Las funciones puras que usa (validar, construir la petición, textos) se prueban en `crear-equipo-cliente.test.ts`; aquí,
 * lo que ve quien la usa: el paso de la fecha, las dos variantes, el envío y las pantallas de estado.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { t } from '../../components/inscripciones/textos-inscripciones.ts';
import { iniciarCrearEquipo } from '../../scripts/inscripciones-cliente.ts';
import type { ClienteApi, RespuestaApi } from '../../scripts/inscripciones-cliente.ts';
import type { ResultadoPlazas } from '../eventos/fuente-plazas.ts';
import { Nodo, el, tic } from './dom-falso.ts';

const TORNEO = 'torneig-nadal-2026';
const JUVENIL = 'juvenil-senior';
const INFANTIL = 'infantil-cadet';
const CASILLAS = ['normas', 'aptitud', 'proteccionDatos', 'imagen', 'infoActividades'];
const AHORA = new Date('2026-12-03T10:00:00Z');
const CREADO: RespuestaApi = {
	ok: true,
	equipo: { nombre: 'Los Rayos', categoria: JUVENIL },
	codigo: '048213',
	enlaceInvitacion: '/inscripcio/equip/#t=INVITACION',
	enlaceGestion: '/inscripcio/gestio/#g=GESTION',
	avisoCorreo: false,
};

// --- La página, con lo que el script necesita de `PaginaCrearEquipo` -----------------------------------

const oculto = (nodo: Nodo): Nodo => {
	nodo.hidden = true;
	return nodo;
};
const mensajeDeError = (id: string) => oculto(el('p', { id, 'data-error': '' }, el('span', { 'data-texto-error': '' })));
const campo = (id: string, name: string, etiqueta: string) =>
	el('div', { 'data-campo': '' }, el('label', { class: 'campo-etiqueta' }, etiqueta), el('input', { id, name }), mensajeDeError(`${id}-error`));
const casilla = (id: string, name: string) =>
	el('div', { 'data-campo': '' }, el('span', { class: 'casilla-titulo' }, name), el('input', { id, name, type: 'checkbox' }), mensajeDeError(`${id}-error`));
const aviso = (atributo: string, texto = '') => oculto(el('div', { [atributo]: '' }, el('p', { 'data-texto-aviso': '' }, texto)));
const botonEnviar = () =>
	el('button', { 'data-boton-enviar': '', 'data-texto': 'Enviar', 'data-texto-ocupado': 'Enviant…' }, el('span', { 'data-texto-boton': '' }, 'Enviar'));
const pantalla = (id: string, titulo: string, ...hijos: Nodo[]) => oculto(el('section', { id }, el('h1', { id: `${id}-titulo` }, titulo), ...hijos));
/** Una frase que nombra el cierre, con el del build (20/12) y la plantilla para poner el de la vista pública. */
const fraseCierre = (plantilla: string, otros: Record<string, string> = {}) =>
	el('p', { 'data-plantilla-cierre': plantilla, ...otros }, plantilla.replace('{fecha}', '20/12'));
const SIN_FECHA = t('ca', 'crear_cerradas_sin_fecha');

function variante(id: string, nombreCategoria: string, prefijo: string, propios: Nodo[]): Nodo {
	return oculto(
		el(
			'form',
			{ id: prefijo, 'data-formulario': id, 'data-nombre-categoria': nombreCategoria },
			oculto(el('section', { 'data-resumen-errores': '' }, el('span', { 'data-titulo-resumen': '' }), el('ul', { 'data-lista-errores': '' }))),
			el('legend', { 'data-titulo-tramo': '' }, 'Dades'),
			campo(`${prefijo}-correo`, 'correo', 'Correu electrònic'),
			campo(`${prefijo}-telefono`, 'telefono', 'Telèfon'),
			campo(`${prefijo}-nombre-equipo`, 'equipo', "Nom de l'equip"),
			...propios,
			aviso('data-aviso-envio'),
			botonEnviar(),
		),
	);
}

function construirPagina(): Nodo {
	const juvenil = `crear-${JUVENIL}`;
	const infantil = `crear-${INFANTIL}`;
	return el(
		'main',
		{
			'data-idioma': 'ca',
			'data-torneo': TORNEO,
			'data-nombre-evento': 'Torneig de Nadal',
			'data-categorias': JSON.stringify([{ id: INFANTIL, maxEquipos: 6 }, { id: JUVENIL, maxEquipos: 8 }]),
		},
		el('h1', { 'data-titulo-pagina': '' }, 'Crear un equip'),
		el(
			'div',
			{ 'data-zona-formulario': '' },
			el('div', { id: 'crear-explicacion' }, fraseCierre('Les inscripcions tanquen el {fecha}.')),
			el(
				'div',
				{ 'data-crear-equipo': '' },
				el(
					'form',
					{ id: 'crear-fecha-formulario', 'data-formulario': 'fecha' },
					el(
						'fieldset',
						{ id: 'crear-fecha-tramo' },
						...['dia', 'mes', 'anyo'].map((parte) => el('input', { id: `crear-fecha-${parte}`, name: `fecha-${parte}` })),
						mensajeDeError('crear-fecha-error'),
						aviso('data-aviso-sin-categoria', 'Nascuts després del {anyo}: sense categoria.'),
						botonEnviar(),
					),
				),
				oculto(
					el('div', { 'data-resumen-fecha': '' }, el('span', { 'data-valor-fecha': '' }), el('span', { 'data-valor-categoria': '' }), el('button', { 'data-cambiar': '' })),
				),
				el('p', { 'data-anuncio-categoria': '' }),
				aviso('data-aviso-pista', 'Li toca {categoriaCorrecta} i no {categoriaPedida}.'),
				oculto(el('p', { 'data-comprobando-plazas': '' })),
				variante(JUVENIL, 'Juvenil/Sènior', juvenil, [
					campo(`${juvenil}-nombre`, 'nombre', 'Nom i cognoms'),
					campo(`${juvenil}-emergencia-nombre`, 'emergenciaNombre', 'Nom (opcional)'),
					campo(`${juvenil}-emergencia-telefono`, 'emergenciaTelefono', 'Telèfon (opcional)'),
					...CASILLAS.map((nombre) => casilla(`${juvenil}-${nombre}`, nombre)),
				]),
				variante(INFANTIL, 'Infantil/Cadet', infantil, [casilla(`${infantil}-privacidad-leida`, 'privacidadLeida')]),
				pantalla('crear-pantalla-cerradas', 'Les inscripcions estan tancades', fraseCierre('Es van tancar el {fecha}.', { 'data-frase-sin-fecha': SIN_FECHA })),
				pantalla('crear-pantalla-categoria-completa', 'La categoria {categoria} està completa'),
			),
		),
		oculto(
			el(
				'section',
				{ id: 'crear-confirmacion' },
				el('h1', {}, 'Equip creat'),
				aviso('data-aviso-correo'),
				el('span', { 'data-equipo-nombre': '' }),
				el('span', { 'data-equipo-categoria': '' }),
				el('ul', { 'data-que-pasa': JUVENIL }),
				el('ul', { 'data-que-pasa': INFANTIL }),
				el('a', { 'data-enlace-gestion': '', href: '#' }),
				el('div', { 'data-bloque-compartir': '' }, el('p', { 'data-enlace-invitacion': '' }), el('span', { 'data-codigo-grupo': '1' }), el('span', { 'data-codigo-grupo': '2' })),
			),
		),
	);
}

// --- Montar y usar la página ---------------------------------------------------------------------------

const ABIERTAS = { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T23:59:00+01:00' };
const conPlazas = (infantil = 0, juvenil = 0, estado = ABIERTAS): ResultadoPlazas => ({
	tipo: 'ok',
	plazas: [{ categoria: INFANTIL, equiposActuales: infantil }, { categoria: JUVENIL, equiposActuales: juvenil }],
	estado,
});

interface Montaje {
	plazas?: ResultadoPlazas;
	respuestas?: Array<RespuestaApi | Promise<RespuestaApi>>;
	busqueda?: string;
}

async function montar({ plazas = conPlazas(), respuestas = [], busqueda = '' }: Montaje = {}) {
	const alSalir: Array<(evento: unknown) => void> = [];
	const ventana = {
		location: { origin: 'https://montca.example', search: busqueda },
		addEventListener: (tipo: string, funcion: (evento: unknown) => void) => void (tipo === 'beforeunload' && alSalir.push(funcion)),
		removeEventListener() {},
	};
	Object.assign(globalThis, { HTMLElement: Nodo, window: ventana });
	const raiz = construirPagina();
	Nodo.raiz = raiz;
	Nodo.enfocado = null;
	let consultasDePlazas = 0;
	const llamadas: Array<{ ruta: string; cuerpo: Record<string, any> }> = [];
	const cliente: ClienteApi = {
		llamar: async (ruta, cuerpo) => {
			llamadas.push({ ruta, cuerpo: cuerpo as Record<string, any> });
			return respuestas[llamadas.length - 1] ?? { ok: false, error: 'no_disponible' };
		},
	};
	iniciarCrearEquipo(raiz as unknown as HTMLElement, { cliente, plazas: { obtenerPlazas: async () => (consultasDePlazas++, plazas) }, ahora: () => AHORA });
	await tic();

	const uno = (selector: string) => raiz.querySelector(selector)!;
	const formulario = (id: string) => uno(`form[data-formulario="${id}"]`);
	const enviar = async (id: string) => {
		formulario(id).emitir('submit');
		await tic();
	};
	const escribir = (id: string, valores: Record<string, string>) => {
		for (const [nombre, valor] of Object.entries(valores)) {
			formulario(id).querySelector(`[name="${nombre}"]`)!.value = valor;
		}
	};
	return {
		raiz,
		uno,
		formulario,
		enviar,
		escribir,
		llamadas,
		consultasDePlazas: () => consultasDePlazas,
		marcar: (id: string, ...nombres: string[]) => nombres.forEach((nombre) => (formulario(id).querySelector(`[name="${nombre}"]`)!.checked = true)),
		fecha: async (dia: string, mes: string, anyo: string) => {
			escribir('fecha', { 'fecha-dia': dia, 'fecha-mes': mes, 'fecha-anyo': anyo });
			await enviar('fecha');
		},
		errorDe: (id: string) => (uno(`#${id}-error`).hidden ? null : uno(`#${id}-error`).textContent),
		resumen: (id: string) => formulario(id).querySelector('[data-resumen-errores]')!,
		/** Si al cerrar la página el navegador pediría confirmación. */
		pideConfirmarAlSalir: () => {
			let pide = false;
			alSalir.forEach((funcion) => funcion({ preventDefault: () => (pide = true) }));
			return pide;
		},
	};
}

type Pagina = Awaited<ReturnType<typeof montar>>;

async function rellenarJuvenil(p: Pagina): Promise<void> {
	await p.fecha('1', '2', '2000');
	p.escribir(JUVENIL, { nombre: 'Marta Prova', correo: 'marta@local.test', telefono: '600000000', equipo: 'Los Rayos' });
	p.marcar(JUVENIL, 'normas', 'aptitud', 'proteccionDatos');
}

async function rellenarInfantil(p: Pagina): Promise<void> {
	await p.fecha('1', '2', '2012');
	p.escribir(INFANTIL, { correo: 'tutora@local.test', telefono: '600000000', equipo: 'Els Cadets' });
	p.marcar(INFANTIL, 'privacidadLeida');
}

// --- Pruebas -------------------------------------------------------------------------------------------

describe('crear equipo · al cargar', () => {
	it('con las inscripciones abiertas, solo el paso de la fecha', async () => {
		const p = await montar();
		assert.equal(p.uno('#crear-fecha-formulario').hidden, false);
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, true);
		assert.equal(p.formulario(JUVENIL).hidden, true);
		assert.equal(p.formulario(INFANTIL).hidden, true);
	});

	for (const [caso, estado] of [
		['cerradas a mano', { ...ABIERTAS, inscripcionesAbiertas: false }],
		['pasado el cierre', { ...ABIERTAS, cierreEfectivo: '2026-12-01T00:00:00+01:00' }],
	] as const) {
		it(`${caso}: la pantalla de cerradas con el foco, sin explicación ni formulario`, async () => {
			const p = await montar({ plazas: conPlazas(0, 0, estado) });
			assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
			assert.equal(Nodo.enfocado, p.uno('#crear-pantalla-cerradas-titulo'));
			assert.equal(p.uno('#crear-fecha-formulario').hidden, true);
			assert.equal(p.uno('#crear-explicacion').hidden, true);
			assert.equal(p.uno('[data-titulo-pagina]').hidden, true, 'un solo h1 a la vez');
		});
	}

	for (const tipo of ['error', 'sin-fuente'] as const) {
		it(`si la fuente responde «${tipo}», el formulario sigue: decide el servidor`, async () => {
			const p = await montar({ plazas: { tipo } });
			assert.equal(p.uno('#crear-pantalla-cerradas').hidden, true);
			await p.fecha('1', '2', '2000');
			assert.equal(p.formulario(JUVENIL).hidden, false);
		});
	}

	it('cerradas tras una reapertura: dice la fecha de la vista pública y no la del build (FR-080)', async () => {
		const p = await montar({ plazas: conPlazas(0, 0, { inscripcionesAbiertas: false, cierreEfectivo: '2026-12-02T23:59:00+01:00' }) });
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
		assert.equal(p.uno('#crear-pantalla-cerradas p').textContent, 'Es van tancar el 02/12.');
	});

	it('abiertas con otro cierre: la explicación dice la fecha de la vista pública, con una sola consulta', async () => {
		const p = await montar({ plazas: conPlazas(0, 0, { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-23T23:59:00+01:00' }) });
		assert.equal(p.uno('#crear-explicacion p').textContent, 'Les inscripcions tanquen el 23/12.');
		assert.equal(p.consultasDePlazas(), 1);
	});

	it('si la vista no responde, se queda la fecha del build', async () => {
		const p = await montar({ plazas: { tipo: 'error' } });
		assert.equal(p.uno('#crear-explicacion p').textContent, 'Les inscripcions tanquen el 20/12.');
	});
});

describe('crear equipo · qué fecha dice la pantalla de cerradas', () => {
	const fraseDe = (p: Pagina) => p.uno('#crear-pantalla-cerradas p').textContent;

	it('cierre a mano antes de la fecha prevista: cerradas, sin ninguna fecha', async () => {
		const p = await montar({ plazas: conPlazas(0, 0, { ...ABIERTAS, inscripcionesAbiertas: false }) });
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
		assert.equal(fraseDe(p), SIN_FECHA);
	});

	it('cierre por fecha: dice el día en que se cerraron', async () => {
		const p = await montar({ plazas: conPlazas(0, 0, { inscripcionesAbiertas: false, cierreEfectivo: '2026-12-01T23:59:00+01:00' }) });
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
		assert.equal(fraseDe(p), 'Es van tancar el 01/12.');
	});

	it('reapertura: no sale la pantalla de cerradas y la explicación dice la fecha nueva', async () => {
		const p = await montar({ plazas: conPlazas(0, 0, { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-23T23:59:00+01:00' }) });
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, true);
		assert.equal(p.uno('#crear-fecha-formulario').hidden, false);
		assert.equal(p.uno('#crear-explicacion p').textContent, 'Les inscripcions tanquen el 23/12.');
	});

	for (const [caso, plazas] of [
		['a mano con el formulario abierto', conPlazas()],
		['sin respuesta de la vista', { tipo: 'error' }],
	] as const) {
		it(`rechazo del servidor ${caso}: cerradas, sin fecha`, async () => {
			const p = await montar({ plazas, respuestas: [{ ok: false, error: 'inscripciones_cerradas' }] });
			await rellenarJuvenil(p);
			await p.enviar(JUVENIL);
			assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
			assert.equal(fraseDe(p), SIN_FECHA);
		});
	}

	it('la frase sin fecha existe en castellano, de usted', () => {
		assert.equal(t('es', 'crear_cerradas_sin_fecha'), 'Ahora mismo no puede crear ningún equipo.');
	});
});

describe('crear equipo · la fecha del capitán', () => {
	for (const [caso, partes, texto] of [
		['vacía', ['', '', ''], t('ca', 'campo_obligatorio')],
		['imposible', ['31', '2', '2000'], t('ca', 'campo_fecha')],
		['futura', ['1', '1', '2030'], t('ca', 'campo_fecha_futura')],
	] as const) {
		it(`${caso}: el error en el campo, el foco en el día y no avanza`, async () => {
			const p = await montar();
			const [dia, mes, anyo] = partes;
			await p.fecha(dia, mes, anyo);
			assert.equal(p.errorDe('crear-fecha'), texto);
			assert.equal(Nodo.enfocado, p.uno('#crear-fecha-dia'));
			assert.equal(p.formulario(JUVENIL).hidden, true);
		});
	}

	it('juvenil/sénior: su formulario, el resumen de la fecha y el foco en el primer tramo', async () => {
		const p = await montar();
		await p.fecha('1', '2', '2000');
		assert.equal(p.formulario(JUVENIL).hidden, false);
		assert.equal(p.formulario(INFANTIL).hidden, true);
		assert.equal(p.uno('[data-valor-fecha]').textContent, '01/02/2000');
		assert.equal(p.uno('[data-valor-categoria]').textContent, 'Juvenil/Sènior');
		assert.equal(p.uno('#crear-fecha-tramo').hidden, true);
		assert.equal(Nodo.enfocado, p.formulario(JUVENIL).querySelector('[data-titulo-tramo]'));
	});

	it('los años del límite: 2010 es juvenil, 2011 y 2014 infantil', async () => {
		for (const [anyo, esperada] of [['2010', JUVENIL], ['2011', INFANTIL], ['2014', INFANTIL]] as const) {
			const p = await montar();
			await p.fecha('31', '12', anyo);
			assert.equal(p.formulario(esperada).hidden, false, anyo);
		}
	});

	it('2015: sin categoría, con el aviso y sin formulario', async () => {
		const p = await montar();
		await p.fecha('1', '1', '2015');
		assert.equal(p.uno('[data-aviso-sin-categoria]').hidden, false);
		assert.match(p.uno('[data-aviso-sin-categoria]').textContent, /2014/);
		assert.equal(p.formulario(INFANTIL).hidden, true);
	});

	it('categoría completa: su pantalla con el nombre, sin formulario', async () => {
		const p = await montar({ plazas: conPlazas(0, 8) });
		await p.fecha('1', '2', '2000');
		assert.equal(p.uno('#crear-pantalla-categoria-completa').hidden, false);
		assert.equal(p.uno('#crear-pantalla-categoria-completa-titulo').textContent, 'La categoria juvenil/sènior està completa');
		assert.equal(p.formulario(JUVENIL).hidden, true);
	});

	it('con una plaza libre todavía se puede', async () => {
		const p = await montar({ plazas: conPlazas(0, 7) });
		await p.fecha('1', '2', '2000');
		assert.equal(p.formulario(JUVENIL).hidden, false);
	});

	it('la pista ?categoria= solo informa: manda la fecha', async () => {
		const p = await montar({ busqueda: `?categoria=${INFANTIL}` });
		await p.fecha('1', '2', '2000');
		assert.equal(p.formulario(JUVENIL).hidden, false);
		assert.equal(p.uno('[data-aviso-pista]').textContent, 'Li toca juvenil/sènior i no infantil/cadet.');
		assert.equal(p.uno('[data-aviso-pista]').hidden, false);
	});

	it('«Canviar» vuelve a la fecha y conserva el nombre del equipo en la otra categoría', async () => {
		const p = await montar();
		await p.fecha('1', '2', '2000');
		p.escribir(JUVENIL, { equipo: 'Los Rayos' });
		p.uno('[data-cambiar]').emitir('click');
		assert.equal(p.uno('#crear-fecha-tramo').hidden, false);
		assert.equal(p.formulario(JUVENIL).hidden, true);
		assert.equal(Nodo.enfocado, p.uno('#crear-fecha-dia'));
		await p.fecha('1', '2', '2012');
		assert.equal(p.formulario(INFANTIL).querySelector('[name="equipo"]')!.value, 'Los Rayos');
	});
});

describe('crear equipo · envío', () => {
	it('vacío: un error por campo, el resumen con el foco y ninguna petición', async () => {
		const p = await montar();
		await p.fecha('1', '2', '2000');
		await p.enviar(JUVENIL);
		assert.deepEqual(p.llamadas, []);
		assert.equal(p.errorDe(`crear-${JUVENIL}-nombre`), t('ca', 'campo_obligatorio'));
		assert.equal(p.errorDe(`crear-${JUVENIL}-normas`), t('ca', 'error_casilla_obligatoria'));
		assert.equal(p.errorDe(`crear-${JUVENIL}-imagen`), null, 'la de la imagen es opcional');
		assert.equal(p.resumen(JUVENIL).hidden, false);
		assert.equal(p.resumen(JUVENIL).querySelectorAll('li').length, 7);
		assert.equal(Nodo.enfocado, p.resumen(JUVENIL));
	});

	it('juvenil/sénior: manda los datos del capitán y sus casillas', async () => {
		const p = await montar({ respuestas: [CREADO] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		const { claveEnvio, ...cuerpo } = p.llamadas[0]!.cuerpo;
		assert.equal(p.llamadas[0]!.ruta, '/api/equipos');
		assert.ok(claveEnvio.length > 0);
		assert.deepEqual(cuerpo, {
			idioma: 'ca',
			categoria: JUVENIL,
			equipo: { nombre: 'Los Rayos' },
			capitan: { nombre: 'Marta Prova', fechaNacimiento: '2000-02-01', correo: 'marta@local.test', telefono: '600000000' },
			casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false },
		});
	});

	it('infantil/cadete: manda el contacto del tutor y ningún dato del menor salvo la fecha', async () => {
		const p = await montar({ respuestas: [{ ...CREADO, equipo: { nombre: 'Els Cadets', categoria: INFANTIL } }] });
		await rellenarInfantil(p);
		await p.enviar(INFANTIL);
		const { claveEnvio: _, ...cuerpo } = p.llamadas[0]!.cuerpo;
		assert.deepEqual(cuerpo, {
			idioma: 'ca',
			categoria: INFANTIL,
			equipo: { nombre: 'Els Cadets' },
			fechaNacimientoCapitan: '2012-02-01',
			contacto: { correo: 'tutora@local.test', telefono: '600000000' },
			privacidadLeida: true,
		});
		assert.deepEqual(p.raiz.querySelectorAll('[data-que-pasa]').map((lista) => lista.hidden), [true, false]);
	});

	it('la confirmación: nombre, código en dos grupos, enlaces absolutos y el foco en su título', async () => {
		const p = await montar({ respuestas: [CREADO] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		const confirmacion = p.uno('#crear-confirmacion');
		assert.equal(confirmacion.hidden, false);
		assert.equal(p.uno('[data-zona-formulario]').hidden, true);
		assert.equal(p.uno('[data-equipo-nombre]').textContent, 'Los Rayos');
		assert.equal(p.uno('[data-codigo-grupo="1"]').textContent + p.uno('[data-codigo-grupo="2"]').textContent, '048213');
		assert.equal(p.uno('[data-enlace-invitacion]').textContent, 'https://montca.example/inscripcio/equip/#t=INVITACION');
		assert.equal(p.uno('[data-enlace-gestion]').getAttribute('href'), 'https://montca.example/inscripcio/gestio/#g=GESTION');
		assert.equal(p.uno('[data-aviso-correo]').hidden, true);
		assert.equal(Nodo.enfocado, confirmacion.querySelector('h1'));
	});

	it('el enlace privado del panel no entra en lo que se comparte (D3)', async () => {
		const p = await montar({ respuestas: [CREADO] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		const compartir = p.uno('[data-bloque-compartir]');
		assert.match(compartir.getAttribute('data-mensaje-compartir')!, /INVITACION/);
		assert.equal(compartir.volcado().includes('GESTION'), false);
	});

	it('si el correo no salió, la confirmación lo dice', async () => {
		const p = await montar({ respuestas: [{ ...CREADO, avisoCorreo: true }] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		assert.equal(p.uno('[data-aviso-correo]').hidden, false);
	});

	it('un nombre de equipo con HTML se escribe como texto', async () => {
		const p = await montar({ respuestas: [{ ...CREADO, equipo: { nombre: '<b>Rayos</b>', categoria: JUVENIL } }] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		assert.equal(p.uno('[data-equipo-nombre]').textContent, '<b>Rayos</b>');
		assert.equal(p.uno('[data-equipo-nombre]').hijos.length, 0);
	});

	it('doble envío: una sola petición, con el botón ocupado mientras tanto', async () => {
		let responder!: (respuesta: RespuestaApi) => void;
		const p = await montar({ respuestas: [new Promise<RespuestaApi>((resolver) => (responder = resolver))] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		await p.enviar(JUVENIL);
		const boton = p.formulario(JUVENIL).querySelector('[data-boton-enviar]')!;
		assert.equal(p.llamadas.length, 1);
		assert.equal(boton.getAttribute('aria-busy'), 'true');
		responder(CREADO);
		await tic();
		assert.equal(boton.getAttribute('aria-busy'), null);
	});

	it('al reintentar tras un fallo, la misma clave de envío: el servidor no crea dos equipos', async () => {
		const p = await montar({ respuestas: [{ ok: false, error: 'no_disponible' }, CREADO] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		await p.enviar(JUVENIL);
		assert.equal(p.llamadas[0]!.cuerpo.claveEnvio, p.llamadas[1]!.cuerpo.claveEnvio);
		assert.equal(p.uno('#crear-confirmacion').hidden, false);
	});
});

describe('crear equipo · respuestas del servidor', () => {
	const enviarCon = async (respuesta: RespuestaApi) => {
		const p = await montar({ respuestas: [respuesta] });
		await rellenarJuvenil(p);
		await p.enviar(JUVENIL);
		return p;
	};

	for (const error of ['nombre_repetido', 'nombre_ofensivo'] as const) {
		it(`${error}: en el campo del nombre y en el resumen, sin perder lo escrito`, async () => {
			const p = await enviarCon({ ok: false, error });
			assert.equal(p.errorDe(`crear-${JUVENIL}-nombre-equipo`), t('ca', `error_${error}`));
			assert.equal(p.resumen(JUVENIL).querySelectorAll('li').length, 1);
			assert.equal(p.formulario(JUVENIL).querySelector('[name="equipo"]')!.value, 'Los Rayos');
		});
	}

	it('jugador_duplicado: en el resumen, con el enlace al nombre del capitán', async () => {
		const p = await enviarCon({ ok: false, error: 'jugador_duplicado' });
		assert.equal(p.resumen(JUVENIL).hidden, false);
		assert.equal(p.resumen(JUVENIL).querySelector('a')!.getAttribute('href'), `#crear-${JUVENIL}-nombre`);
	});

	it('campos que no pasan en el servidor: cada uno en su sitio', async () => {
		const p = await enviarCon({ ok: false, error: 'datos_no_validos', campos: { 'capitan.correo': 'formato' } });
		assert.equal(p.errorDe(`crear-${JUVENIL}-correo`), t('ca', 'campo_correo'));
	});

	it('inscripciones_cerradas al enviar: la pantalla de cerradas', async () => {
		const p = await enviarCon({ ok: false, error: 'inscripciones_cerradas' });
		assert.equal(p.uno('#crear-pantalla-cerradas').hidden, false);
		assert.equal(p.formulario(JUVENIL).hidden, true);
	});

	it('categoria_completa al enviar: la pantalla de completa con su nombre', async () => {
		const p = await enviarCon({ ok: false, error: 'categoria_completa' });
		assert.equal(p.uno('#crear-pantalla-categoria-completa').hidden, false);
		assert.match(p.uno('#crear-pantalla-categoria-completa-titulo').textContent, /juvenil\/sènior/);
	});

	it('sin servicio: el aviso junto al botón, los datos siguen y al salir se pide confirmación', async () => {
		const p = await montar({ respuestas: [{ ok: false, error: 'no_disponible' }] });
		await rellenarJuvenil(p);
		p.formulario(JUVENIL).emitir('input');
		await p.enviar(JUVENIL);
		const avisoEnvio = p.formulario(JUVENIL).querySelector('[data-aviso-envio]')!;
		assert.equal(avisoEnvio.hidden, false);
		assert.equal(avisoEnvio.textContent, t('ca', 'error_no_disponible_crear_equipo'));
		assert.equal(p.formulario(JUVENIL).querySelector('[name="correo"]')!.value, 'marta@local.test');
		assert.equal(p.pideConfirmarAlSalir(), true);
	});

	it('con el equipo creado ya no se pide confirmación al salir', async () => {
		const p = await montar({ respuestas: [CREADO] });
		await rellenarJuvenil(p);
		p.formulario(JUVENIL).emitir('input');
		await p.enviar(JUVENIL);
		assert.equal(p.pideConfirmarAlSalir(), false);
	});
});
