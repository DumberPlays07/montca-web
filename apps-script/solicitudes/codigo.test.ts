/**
 * Prueba de humo de `Codigo.js` con servicios de Google falsos (spec 003). No sustituye a la prueba a mano de la
 * guía: comprueba el orden de `doPost` (secreto → límite → validar → fila → correos → columna R), que `onEdit`
 * pone y quita la fecha de cierre, que `revisarPlazos` avisa sin borrar y que `prepararHoja` no lanza.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const CARPETA = import.meta.dirname;
const SECRETO = 'secreto-de-prueba-0123456789';
const HASH = 'b'.repeat(64);

/** Hoja falsa: una matriz de filas (la 1 es la cabecera). */
function crearHoja(nombre: string, id: number) {
	const filas: unknown[][] = [];
	const celda = (fila: number, columna: number) => ({
		getValue: () => filas[fila - 1]?.[columna - 1] ?? '',
		setValue: (valor: unknown) => {
			filas[fila - 1] ??= [];
			filas[fila - 1][columna - 1] = valor;
		},
	});
	const rangoQueTodoLoAcepta: Record<string, unknown> = {};
	for (const metodo of ['setNumberFormat', 'setWrap', 'setDataValidation', 'clearDataValidations', 'setFontWeight']) {
		rangoQueTodoLoAcepta[metodo] = () => rangoQueTodoLoAcepta;
	}
	const hoja = {
		filas,
		getName: () => nombre,
		getSheetId: () => id,
		appendRow: (valores: unknown[]) => filas.push([...valores]),
		getLastRow: () => filas.length,
		getMaxRows: () => 1000,
		getMaxColumns: () => 26,
		hideColumns: () => {},
		setFrozenRows: () => {},
		setConditionalFormatRules: (reglas: unknown[]) => {
			hoja.reglas = reglas;
		},
		reglas: [] as unknown[],
		clear: () => {
			filas.length = 0;
		},
		autoResizeColumn: () => {},
		getRange: (a: number | string, b?: number, numFilas?: number, numColumnas?: number) => {
			if (typeof a === 'string') {
				return rangoQueTodoLoAcepta;
			}
			if (numFilas === undefined) {
				return { ...celda(a, b!), ...rangoQueTodoLoAcepta };
			}
			// Como en Google, `setValues` devuelve el rango para encadenar.
			const rango: Record<string, unknown> = {
				...rangoQueTodoLoAcepta,
				getValues: () => filas.slice(a - 1, a - 1 + numFilas).map((fila) => Array.from({ length: numColumnas! }, (_, i) => fila[b! - 1 + i] ?? '')),
				setValues: (valores: unknown[][]) => {
					valores.forEach((fila, i) => (filas[a - 1 + i] = [...fila]));
					return rango;
				},
			};
			return rango;
		},
	};
	return hoja;
}

/**
 * Lo que hace Google con una hoja en España: la coma es el decimal, así que como separador rompe la fórmula. Las comas
 * de dentro de un texto entre comillas o del nombre de una pestaña no cuentan.
 */
function exigirFormulaValida(formula: string) {
	const sinTextos = formula.replace(/"[^"]*"|'[^']*'/g, '');
	if (/[,{}\\]|\d\.\d/.test(sinTextos)) {
		throw new Error(`La fórmula depende de la configuración regional: ${formula}`);
	}
}

function cargar(propiedades: Record<string, string>, opciones: { cuota?: number; mailFalla?: boolean; conSheets?: boolean } = {}) {
	const formulas: string[] = [];
	const vistas: Array<{ title: string }> = [];
	const leerFormula = (formula: string) => {
		exigirFormulaValida(formula);
		formulas.push(formula);
	};
	const correos: Array<Record<string, string>> = [];
	const cache = new Map<string, string>();
	const solicitudes = crearHoja('Sol·licituds', 11);
	solicitudes.filas.push(['Data']);
	const hojas: Record<string, ReturnType<typeof crearHoja>> = { 'Sol·licituds': solicitudes };
	const constructorRegla = () => {
		const c: Record<string, unknown> = {};
		for (const m of ['setBackground', 'setRanges', 'setFontColor', 'requireValueInList', 'setAllowInvalid']) {
			c[m] = () => c;
		}
		c.whenFormulaSatisfied = (formula: string) => {
			leerFormula(formula);
			return c;
		};
		c.build = () => ({});
		return c;
	};
	const servicioSheets = {
		Spreadsheets: {
			get: () => ({ sheets: [{ properties: { sheetId: 11 }, filterViews: vistas }] }),
			batchUpdate: ({ requests }: { requests: any[] }) => {
				for (const { addFilterView } of requests) {
					for (const { filterCriteria } of addFilterView.filter.filterSpecs) {
						if (filterCriteria.condition.type === 'CUSTOM_FORMULA') {
							leerFormula(filterCriteria.condition.values[0].userEnteredValue);
						}
					}
					vistas.push(addFilterView.filter);
				}
			},
		},
	};
	const google = {
		...(opciones.conSheets ? { Sheets: servicioSheets } : {}),
		console: { error: () => {}, warn: () => {}, log: () => {} },
		PropertiesService: { getScriptProperties: () => ({ getProperty: (nombre: string) => propiedades[nombre] ?? null }) },
		CacheService: { getScriptCache: () => ({ get: (clave: string) => cache.get(clave) ?? null, put: (clave: string, valor: string) => cache.set(clave, valor) }) },
		LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
		MailApp: {
			getRemainingDailyQuota: () => opciones.cuota ?? 100,
			sendEmail: (correo: Record<string, string>) => {
				if (opciones.mailFalla) {
					throw new Error('cuota');
				}
				correos.push(correo);
			},
		},
		ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (texto: string) => ({ texto, setMimeType: function () { return this; } }) },
		SpreadsheetApp: {
			getActiveSpreadsheet: () => ({
				getUrl: () => 'https://docs.example/d/ID/edit',
				getId: () => 'ID',
				getSheetByName: (nombre: string) => hojas[nombre] ?? null,
				insertSheet: (nombre: string) => (hojas[nombre] = crearHoja(nombre, 22)),
			}),
			newDataValidation: constructorRegla,
			newConditionalFormatRule: constructorRegla,
		},
	};
	const contexto = createContext(google);
	for (const archivo of ['Codigo.js', 'Logica.js', 'Textos.js']) {
		// Codigo.js primero, a propósito: Apps Script no garantiza el orden de carga.
		runInContext(readFileSync(join(CARPETA, archivo), 'utf8'), contexto, { filename: archivo });
	}
	return { contexto: contexto as Record<string, (...argumentos: unknown[]) => unknown>, correos, solicitudes, hojas, formulas, vistas };
}

const SOLICITUD = {
	tipo: 'grup',
	tipoNombre: "Grup d'amics o família",
	nombre: 'Maria',
	correo: 'maria@example.test',
	telefono: '',
	entidad: '',
	personas: 12,
	edades: '',
	fecha: 'juny',
	actividad: 'rutes',
	actividadNombre: 'Montca Rutes',
	mensaje: 'Hola',
	idioma: 'es',
	versionPrivacidad: 'privacidad-v1',
};

function post(contexto: Record<string, (...argumentos: unknown[]) => unknown>, cuerpo: unknown) {
	const salida = contexto.doPost({ postData: { contents: JSON.stringify(cuerpo) } }) as { texto: string };
	return JSON.parse(salida.texto);
}

describe('doPost', () => {
	let propiedades: Record<string, string>;
	beforeEach(() => {
		propiedades = { SECRETO, CORREOS_AVISO: 'a@example.test, b@example.test' };
	});

	it('guarda la fila, avisa a Montca con responder-a y contesta en el idioma', () => {
		const { contexto, correos, solicitudes } = cargar(propiedades);
		assert.deepEqual(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }), { ok: true, fila: 2, avisoNoEnviado: '' });
		assert.equal(solicitudes.filas[1][2], 'Maria');
		assert.equal(solicitudes.filas[1][13], 'nova');
		assert.equal(correos.length, 2);
		assert.equal(correos[0].to, 'a@example.test,b@example.test');
		assert.equal(correos[0].replyTo, 'maria@example.test');
		assert.match(correos[0].htmlBody, /#gid=11&amp;range=A2/);
		assert.equal(correos[1].to, 'maria@example.test');
		assert.equal(correos[1].subject, 'Hemos recibido su solicitud · Montca Actiu');
		assert.ok(!correos[1].body.includes('Hola'), 'la respuesta no repite el mensaje');
	});

	it('con otro secreto, o sin SECRETO, no guarda nada', () => {
		const { contexto, solicitudes, correos } = cargar(propiedades);
		assert.equal(post(contexto, { secreto: 'otro', ipHash: HASH, solicitud: SOLICITUD }).error, 'no_autorizado');
		const sinSecreto = cargar({ CORREOS_AVISO: 'a@example.test' });
		assert.equal(post(sinSecreto.contexto, { secreto: '', ipHash: HASH, solicitud: SOLICITUD }).error, 'no_autorizado');
		assert.equal(solicitudes.filas.length, 1);
		assert.equal(correos.length, 0);
	});

	it('sin hash válido o con datos mal formados no guarda', () => {
		const { contexto, solicitudes } = cargar(propiedades);
		assert.equal(post(contexto, { secreto: SECRETO, ipHash: 'x', solicitud: SOLICITUD }).error, 'datos_no_validos');
		const respuesta = post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: { ...SOLICITUD, correo: 'x' } });
		assert.equal(respuesta.error, 'datos_no_validos');
		assert.equal(respuesta.campos.correo, 'formato');
		assert.equal(solicitudes.filas.length, 1);
		const roto = contexto.doPost({ postData: { contents: '{roto' } }) as { texto: string };
		assert.equal(JSON.parse(roto.texto).error, 'datos_no_validos');
	});

	it('la sexta de la misma IP en la hora se rechaza', () => {
		const { contexto, solicitudes } = cargar(propiedades);
		for (let i = 0; i < 5; i++) {
			assert.equal(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }).ok, true);
		}
		assert.equal(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }).error, 'limite_intentos');
		assert.equal(post(contexto, { secreto: SECRETO, ipHash: 'c'.repeat(64), solicitud: SOLICITUD }).ok, true);
		assert.equal(solicitudes.filas.length, 7);
	});

	it('si los correos fallan, la fila queda guardada y marcada en la columna R', () => {
		const { contexto, solicitudes } = cargar(propiedades, { mailFalla: true });
		assert.deepEqual(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }), { ok: true, fila: 2, avisoNoEnviado: 'avís i resposta' });
		assert.equal(solicitudes.filas[1][17], 'avís i resposta');
	});

	it('sin CORREOS_AVISO falla el aviso pero sale la respuesta', () => {
		const { contexto, correos } = cargar({ SECRETO });
		assert.equal(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }).avisoNoEnviado, 'avís');
		assert.equal(correos.length, 1);
	});

	it('con cuota para uno solo, sale el aviso y falla la respuesta', () => {
		const { contexto } = cargar({ SECRETO, CORREOS_AVISO: 'a@example.test' }, { cuota: 1 });
		assert.equal(post(contexto, { secreto: SECRETO, ipHash: HASH, solicitud: SOLICITUD }).avisoNoEnviado, 'resposta');
	});
});

describe('onEdit', () => {
	const edicion = (hoja: ReturnType<typeof crearHoja>, fila: number, columna: number, valor: string, anterior?: string) => ({
		range: { getSheet: () => hoja, getColumn: () => columna, getLastColumn: () => columna, getRow: () => fila, getLastRow: () => fila, getNumRows: () => 1, getNumColumns: () => 1 },
		value: valor,
		oldValue: anterior,
	});

	it('pone la fecha de cierre al pasar a tancada y la quita al reabrir', () => {
		const { contexto, solicitudes } = cargar({ SECRETO });
		solicitudes.filas.push(new Array(18).fill(''));
		solicitudes.filas[1][13] = 'tancada';
		contexto.onEdit(edicion(solicitudes, 2, 14, 'tancada', 'en curs'));
		assert.equal(Object.prototype.toString.call(solicitudes.filas[1][16]), '[object Date]');
		solicitudes.filas[1][13] = 'en curs';
		contexto.onEdit(edicion(solicitudes, 2, 14, 'en curs', 'tancada'));
		assert.equal(solicitudes.filas[1][16], '');
	});

	it('no toca nada fuera de la columna Estat', () => {
		const { contexto, solicitudes } = cargar({ SECRETO });
		solicitudes.filas.push(new Array(18).fill(''));
		contexto.onEdit(edicion(solicitudes, 2, 16, 'una nota'));
		assert.equal(solicitudes.filas[1][16], '');
	});
});

describe('revisarPlazos y prepararHoja', () => {
	it('revisarPlazos avisa de las caducadas y no borra ninguna fila', () => {
		const { contexto, solicitudes, correos } = cargar({ SECRETO, CORREOS_AVISO: 'a@example.test' });
		const vieja = new Array(18).fill('');
		vieja[13] = 'tancada';
		vieja[16] = new Date(Date.now() - 400 * 24 * 3600 * 1000);
		solicitudes.filas.push(vieja);
		contexto.revisarPlazos();
		assert.equal(correos.length, 1);
		assert.equal(correos[0].subject, 'Sol·licituds per esborrar: 1');
		assert.equal(solicitudes.filas.length, 2);
	});

	it('revisarPlazos no envía nada si no hay caducadas', () => {
		const { contexto, correos } = cargar({ SECRETO, CORREOS_AVISO: 'a@example.test' });
		contexto.revisarPlazos();
		assert.equal(correos.length, 0);
	});

	it('prepararHoja pone la cabecera, seis reglas de color y la pestaña Resum, sin el servicio Sheets', () => {
		const { contexto, solicitudes, hojas } = cargar({ SECRETO });
		contexto.prepararHoja();
		contexto.prepararHoja();
		assert.equal(solicitudes.filas[0][0], 'Data');
		assert.equal(solicitudes.filas[0][17], 'Avís no enviat');
		assert.equal(solicitudes.reglas.length, 6);
		const resum = hojas.Resum.filas;
		assert.equal(resum[0][0], 'Per estat');
		assert.match(String(resum[1][1]), /^=COUNTIF\('Sol·licituds'!N:N;"nova"\)$/);
		assert.match(String(resum.at(-1)![1]), /COUNTIFS/);
	});

	it('prepararHoja escribe todas las fórmulas con «;»: colores, vistas de filtro y Resum', () => {
		const { contexto, hojas, formulas, vistas } = cargar({ SECRETO }, { conSheets: true });
		contexto.prepararHoja();
		assert.equal(vistas.length, 5);
		assert.equal(formulas.length, 9, 'seis colores y tres vistas por tipo');
		assert.ok(formulas.includes('=AND($N2="tancada";$Q2<>"";$Q2<=EDATE(TODAY();-12))'));
		assert.equal(formulas.filter((formula) => /^=OR\(\$B2="[^"]+";\$B2="[^"]+"\)$/.test(formula)).length, 2);
		const delResum = hojas.Resum.filas.map((fila) => String(fila[1])).filter((valor) => valor.startsWith('='));
		assert.ok(delResum.length >= 7);
		delResum.forEach(exigirFormulaValida);
	});

	it('prepararHoja lanzada otra vez no duplica las vistas de filtro', () => {
		const { contexto, vistas } = cargar({ SECRETO }, { conSheets: true });
		contexto.prepararHoja();
		contexto.prepararHoja();
		assert.equal(vistas.length, 5);
	});

	it('la hoja falsa rechaza la coma como separador, pero no dentro de un texto', () => {
		assert.throws(() => exigirFormulaValida('=COUNTIF(N:N,"nova")'));
		assert.throws(() => exigirFormulaValida('=OR($B2="a",$B2="b")'));
		assert.doesNotThrow(() => exigirFormulaValida('=COUNTIF(N:N;"una, dos")'));
	});
});
