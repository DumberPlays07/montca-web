/**
 * E4 (T106, plan §4, US8): un adulto se une a un equipo juvenil/sénior contra la base local, llamando al handler real
 * de `netlify/functions/api-publica.mts` con una `Request`. Sin navegador.
 *
 * Comprueba el alta (`inscrito_pendiente_pago`), la prueba de las cinco casillas con su versión y su texto, las filas
 * que sobreviven al torneo (imagen y actividades) solo si se marcaron, C4 enviado (con el concepto exacto y el importe), que con 16 y 17 años no hace
 * falta tutor (FR-011) y que las peticiones manipuladas no guardan nada (FR-028, FR-030).
 *
 * Con el handler real C4 sale al momento; su contenido se lee con el mismo caso de uso y un proveedor en memoria.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoInscribirAdulto } from '../../src/lib/inscripciones/casos-de-uso/inscribir-adulto.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales, renderizarCasilla } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, proveedorMemoria, reiniciarBase } from '../utilidades.ts';

const TEXTOS = leerTextosLegales(textosLegalesGenerados);
const SIN_OPCIONALES = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
/** `codigo` de cada casilla en la base, en orden alfabético, y si es obligatoria. */
const CASILLAS_GUARDADAS = [
	{ codigo: 'aptitud', obligatoria: true },
	{ codigo: 'imagen', obligatoria: false },
	{ codigo: 'info_actividades', obligatoria: false },
	{ codigo: 'normas', obligatoria: true },
	{ codigo: 'proteccion_datos', obligatoria: true },
];

let variablesGuardadas: Record<string, string | undefined> = {};

interface Equipo {
	codigo: string;
	token: string;
}

let juvenil: Equipo;
let otroJuvenil: Equipo;
let infantil: Equipo;

async function llamar(ruta: string, cuerpo: object, ip: string): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta = await apiPublica(crearPeticion(ruta, cuerpo), { ip } as Context);
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

async function crearEquipo(cuerpo: object, ip: string): Promise<Equipo> {
	const { estado, datos } = await llamar('/api/equipos', { claveEnvio: randomUUID(), ...cuerpo }, ip);
	assert.equal(estado, 200, JSON.stringify(datos));
	const token = /#t=([\w-]{22})$/.exec(datos.enlaceInvitacion)?.[1];
	assert.ok(token, datos.enlaceInvitacion);
	return { codigo: datos.codigo, token };
}

function equipoJuvenil(nombre: string, capitan: string, correo: string, ip: string): Promise<Equipo> {
	return crearEquipo(
		{
			idioma: 'es',
			categoria: 'juvenil-senior',
			equipo: { nombre },
			capitan: { nombre: capitan, fechaNacimiento: '1995-05-17', correo, telefono: '600123456' },
			casillas: SIN_OPCIONALES,
		},
		ip,
	);
}

/** Una petición de `POST /api/jugadores/adulto` como la del formulario S4. */
function alta(token: string, nombre: string, fechaNacimiento: string, correo: string, cambios: Record<string, unknown> = {}) {
	return {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token,
		jugador: { nombre, fechaNacimiento, correo, telefono: '600222333' },
		casillas: SIN_OPCIONALES,
		...cambios,
	};
}

function unirse(cuerpo: object, ip: string): Promise<{ estado: number; datos: Record<string, any> }> {
	return llamar('/api/jugadores/adulto', cuerpo, ip);
}

/** La fila del jugador y a qué equipo pertenece. */
function jugador(correo: string): string {
	return ejecutarSql(
		`select e.nombre || ',' || j.estado || ',' || j.es_capitan || ',' || j.imagen_aceptada
		   from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where j.correo_norm = :'correo'`,
		{ correo },
	);
}

function consentimientos(correo: string): Array<Record<string, any>> {
	return JSON.parse(
		ejecutarSql(
			`select coalesce(json_agg(c order by c.codigo), '[]') from (
			   select c.codigo, c.id_texto, c.idioma, c.texto, c.sha256, c.obligatoria, c.aceptada
			     from inscripciones.jugador_consentimiento c join inscripciones.jugador j on j.id = c.jugador_id
			    where j.correo_norm = :'correo') c`,
			{ correo },
		),
	);
}

/** Cuántas filas de imagen y de la lista de actividades hay con ese correo: `imagen,actividades`. */
function filasDeD(correo: string): string {
	return ejecutarSql(
		`select (select count(*) from inscripciones.consentimiento_imagen where contacto_correo = :'correo') || ',' ||
		        (select count(*) from inscripciones.lista_futuras_actividades where correo = :'correo')`,
		{ correo },
	);
}

function correosEnCola(correo: string): string {
	return ejecutarSql(
		`select coalesce(string_agg(c.tipo || ':' || c.estado, ',' order by c.tipo), '')
		   from inscripciones.correo_pendiente c join inscripciones.jugador j on j.id = c.jugador_id where j.correo_norm = :'correo'`,
		{ correo },
	);
}

/** Cuántas filas hay en cada tabla en la que escribe un alta: una petición rechazada no mueve ninguna. */
function totales(): string {
	return ejecutarSql(
		`select concat_ws(',',
		   (select count(*) from inscripciones.jugador),
		   (select count(*) from inscripciones.tutor),
		   (select count(*) from inscripciones.jugador_consentimiento),
		   (select count(*) from inscripciones.consentimiento_imagen),
		   (select count(*) from inscripciones.lista_futuras_actividades),
		   (select count(*) from inscripciones.correo_pendiente))`,
	);
}

async function rechazaSinGuardar(cuerpo: object, estadoEsperado: number, datosEsperados: object): Promise<void> {
	const antes = totales();
	const { estado, datos } = await unirse(cuerpo, '203.0.113.130');
	assert.equal(estado, estadoEsperado, JSON.stringify(datos));
	assert.deepEqual(datos, datosEsperados);
	assert.equal(totales(), antes, 'no se guarda nada');
}

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
	juvenil = await equipoJuvenil('Los Cometas E4', 'Ana Capitana Prueba', 'capitana.e4@example.test', '203.0.113.121');
	otroJuvenil = await equipoJuvenil('Los Planetas E4', 'Luis Capitan Prueba', 'capitan2.e4@example.test', '203.0.113.122');
	infantil = await crearEquipo(
		{
			idioma: 'ca',
			categoria: 'infantil-cadet',
			fechaNacimientoCapitan: '2012-03-14',
			equipo: { nombre: 'Els Menuts E4' },
			contacto: { correo: 'tutor.e4@example.test', telefono: '600111222' },
			privacidadLeida: true,
		},
		'203.0.113.123',
	);
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

describe('E4 · un adulto se une a un equipo (US8)', () => {
	const IP = '203.0.113.124';

	it('queda inscrito y pendiente de pago en el equipo del enlace, con C4 enviado', async () => {
		const correo = 'bea.e4@example.test';
		const { estado, datos } = await unirse(alta(juvenil.token, 'Bea Jugadora Prueba', '2000-02-02', correo), IP);
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.deepEqual(datos, {
			ok: true,
			jugador: { estado: 'inscrito_pendiente_pago' },
			equipo: { nombre: 'Los Cometas E4' },
			reutilizado: false,
		});
		assert.equal(jugador(correo), 'Los Cometas E4,inscrito_pendiente_pago,false,false');
		assert.equal(correosEnCola(correo), 'C4:enviado');
	});

	it('C4 llega al jugador con el concepto exacto, el importe del torneo y el IBAN de la configuración (T143, US13)', async () => {
		const proveedor = proveedorMemoria();
		const caso = casoInscribirAdulto({ textosLegales: TEXTOS, torneo: TORNEO_ACTUAL, origen: 'https://montca.test', proveedor });
		const respuesta = await manejarApiPublica(
			crearPeticion('/api/jugadores/adulto', alta(juvenil.token, 'Marta García Prueba', '2001-03-03', 'marta.c4.e4@example.test')),
			{ ip: IP },
			{ entorno: process.env, casos: { 'jugadores/adulto': caso } },
		);
		assert.equal(respuesta.status, 200);
		assert.equal(proveedor.enviados.length, 1);
		const [c4] = proveedor.enviados;
		assert.equal(c4.para, 'marta.c4.e4@example.test');
		assert.equal(c4.asunto, 'Cómo pagar la inscripción');
		const centimos = Number(ejecutarSql("select importe_centimos from inscripciones.torneo where id = :'torneo'", { torneo: TORNEO_ACTUAL }));
		const lineas = c4.texto.split('\n');
		for (const dato of ['Concepto: Los Cometas E4 - Marta García Prueba', `Importe: ${centimos / 100} €`, 'IBAN: IBAN-DE-PRUEBA']) {
			assert.ok(lineas.includes(dato), dato);
		}
		assert.equal(correosEnCola('marta.c4.e4@example.test'), 'C4:enviado');
	});

	for (const idioma of ['ca', 'es'] as const) {
		it(`guarda las cinco casillas con la versión y el texto que se mostraron, marcadas o no · ${idioma}`, async () => {
			const correo = `casillas.${idioma}.e4@example.test`;
			const { estado } = await unirse(alta(juvenil.token, `Casillas ${idioma} Prueba`, '1999-09-09', correo, { idioma }), IP);
			assert.equal(estado, 200);

			const guardadas = consentimientos(correo);
			assert.deepEqual(
				guardadas.map(({ codigo, obligatoria }) => ({ codigo, obligatoria })),
				CASILLAS_GUARDADAS,
			);
			for (const fila of guardadas) {
				const casilla = Object.values(TEXTOS.casillas).find((c) => c.codigo === fila.codigo && c.formulario === 'adulto');
				assert.ok(casilla, fila.codigo);
				const esperada = renderizarCasilla(casilla, TEXTOS.datosEvento[TORNEO_ACTUAL], idioma);
				assert.equal(fila.id_texto, esperada.idTexto, fila.codigo);
				assert.equal(fila.texto, esperada.texto, fila.codigo);
				assert.equal(fila.idioma, idioma, fila.codigo);
				assert.equal(fila.sha256, createHash('sha256').update(fila.texto, 'utf8').digest('hex'), fila.codigo);
				assert.equal(fila.aceptada, fila.obligatoria, `${fila.codigo}: solo las obligatorias se marcaron`);
			}
		});
	}

	it('imagen y actividades solo dejan fila si se marcaron, cada una por su lado', async () => {
		const casos = [
			{ correo: 'ninguna.e4@example.test', imagen: false, infoActividades: false, filas: '0,0' },
			{ correo: 'imagen.e4@example.test', imagen: true, infoActividades: false, filas: '1,0' },
			{ correo: 'info.e4@example.test', imagen: false, infoActividades: true, filas: '0,1' },
		];
		for (const [indice, caso] of casos.entries()) {
			const casillas = { ...SIN_OPCIONALES, imagen: caso.imagen, infoActividades: caso.infoActividades };
			const { estado } = await unirse(alta(otroJuvenil.token, `Opcionales ${indice} Prueba`, '1998-08-08', caso.correo, { casillas }), IP);
			assert.equal(estado, 200, caso.correo);
			assert.equal(filasDeD(caso.correo), caso.filas, caso.correo);
			assert.equal(jugador(caso.correo), `Los Planetas E4,inscrito_pendiente_pago,false,${caso.imagen}`);
		}
	});

	// Edades en las fechas del torneo (diciembre de 2026): 2010 es el último año de juvenil/sénior.
	for (const [edad, fecha] of [
		[16, '2010-06-15'],
		[17, '2009-06-15'],
	] as const) {
		it(`con ${edad} años se inscribe sin tutor (FR-011, US7 crit. 4)`, async () => {
			const correo = `edad${edad}.e4@example.test`;
			const { estado, datos } = await unirse(alta(juvenil.token, `Edad ${edad} Prueba`, fecha, correo), IP);
			assert.equal(estado, 200, JSON.stringify(datos));
			assert.equal(datos.jugador.estado, 'inscrito_pendiente_pago');
			assert.equal(
				ejecutarSql(
					`select count(*) from inscripciones.tutor t join inscripciones.jugador j on j.id = t.jugador_id where j.correo_norm = :'correo'`,
					{ correo },
				),
				'0',
			);
		});
	}
});

describe('E4 · peticiones manipuladas: no se guarda nada (FR-028, FR-030)', () => {
	it('un año de otra categoría: 2012 es infantil/cadete y 2015 no tiene categoría', async () => {
		await rechazaSinGuardar(alta(juvenil.token, 'Peque Prueba', '2012-04-04', 'peque.e4@example.test'), 409, {
			ok: false,
			error: 'fuera_de_categoria',
			categoriaCorrecta: 'infantil-cadet',
		});
		await rechazaSinGuardar(alta(juvenil.token, 'Mini Prueba', '2015-04-04', 'mini.e4@example.test'), 409, {
			ok: false,
			error: 'sin_categoria',
		});
	});

	it('un jugador ya inscrito en otro equipo: por nombre y fecha, y por correo', async () => {
		// La capitana de Los Cometas intenta unirse a Los Planetas.
		await rechazaSinGuardar(alta(otroJuvenil.token, 'Ana Capitana Prueba', '1995-05-17', 'otro.e4@example.test'), 409, {
			ok: false,
			error: 'jugador_duplicado',
		});
		await rechazaSinGuardar(alta(otroJuvenil.token, 'Nombre Distinto Prueba', '1990-01-01', 'capitana.e4@example.test'), 409, {
			ok: false,
			error: 'jugador_duplicado',
		});
	});

	it('el código del equipo no vale en lugar del token, ni junto a él', async () => {
		const sinToken = alta(juvenil.token, 'Codigo Prueba', '1997-07-07', 'codigo.e4@example.test', { token: undefined, codigo: juvenil.codigo });
		const conLosDos = alta(juvenil.token, 'Codigo Prueba', '1997-07-07', 'codigo.e4@example.test', { codigo: juvenil.codigo });
		for (const cuerpo of [sinToken, conLosDos]) {
			await rechazaSinGuardar(cuerpo, 400, { ok: false, error: 'datos_no_validos', campos: { codigo: 'formato' } });
		}
		await rechazaSinGuardar(alta(juvenil.codigo, 'Codigo Prueba', '1997-07-07', 'codigo.e4@example.test'), 409, {
			ok: false,
			error: 'enlace_no_valido',
		});
	});

	it('el token de un equipo infantil/cadete no admite a un adulto', async () => {
		await rechazaSinGuardar(alta(infantil.token, 'Colado Prueba', '1996-06-06', 'colado.e4@example.test'), 409, {
			ok: false,
			error: 'fuera_de_categoria',
			categoriaCorrecta: 'juvenil-senior',
		});
	});
});
