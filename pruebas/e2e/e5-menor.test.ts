/**
 * E5, parte del formulario (T115 y T122, plan §4, US9 y US10): un tutor inscribe a un menor contra la base local.
 * Sin navegador. La segunda parte es la matriz de salud y A4: sin A4 no se guarda salud, y mientras la inscripción está
 * pendiente no hay ninguna fila en `datos_salud` (FR-040, FR-089, FR-105).
 *
 * El handler real de `netlify/functions/api-publica.mts` monta un proveedor de correo nuevo en cada petición, que la
 * prueba no puede leer: el alta va por el mismo reparto (`manejarApiPublica`) y el mismo caso de uso con un proveedor
 * en memoria, para leer C2. Una prueba pasa por el handler real para comprobar que la ruta está enchufada.
 *
 * La tercera es la verificación (T136, US11): el código, la sustitución, el reenvío, el estado del enlace y C5
 * (T143), que no sale nunca antes de verificar.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoEstadoVerificacion } from '../../src/lib/inscripciones/casos-de-uso/estado-verificacion.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import { casoReenviar } from '../../src/lib/inscripciones/casos-de-uso/reenviar.ts';
import { casoVerificar } from '../../src/lib/inscripciones/casos-de-uso/verificar.ts';
import { hashearCodigoVerificacion } from '../../src/lib/inscripciones/codigos.ts';
import type { CorreoSaliente } from '../../src/lib/inscripciones/correo/proveedor.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, proveedorMemoria, reiniciarBase } from '../utilidades.ts';

const RUTA = '/api/inscripciones/menor';
const CASILLAS = { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false };

let variablesGuardadas: Record<string, string | undefined> = {};

interface Equipo {
	nombre: string;
	token: string;
}

let menuts: Equipo;
let altres: Equipo;

async function crearEquipo(nombre: string, ip: string): Promise<Equipo> {
	const cuerpo = {
		idioma: 'ca',
		claveEnvio: randomUUID(),
		categoria: 'infantil-cadet',
		fechaNacimientoCapitan: '2012-03-14',
		equipo: { nombre },
		contacto: { correo: 'contacte.e5@example.test', telefono: '600111222' },
		privacidadLeida: true,
	};
	const respuesta = await apiPublica(crearPeticion('/api/equipos', cuerpo), { ip } as Context);
	const datos = (await respuesta.json()) as Record<string, any>;
	assert.equal(respuesta.status, 200, JSON.stringify(datos));
	const token = /#t=([\w-]{22})$/.exec(datos.enlaceInvitacion)?.[1];
	assert.ok(token, datos.enlaceInvitacion);
	return { nombre, token };
}

/** Una petición de `POST /api/inscripciones/menor` como la del formulario S5, con el tutor inventado. */
function formulario(token: string, menor: string, correo: string, cambios: Record<string, unknown> = {}) {
	return {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token,
		menor: { nombre: menor, fechaNacimiento: '2013-04-05' },
		tutor: {
			nombre: 'Tutora Inventada Prueba',
			dni: '12345678Z',
			fechaNacimiento: '1985-04-02',
			correo,
			telefono: '600999888',
			relacion: 'madre',
		},
		casillas: CASILLAS,
		...cambios,
	};
}

interface Envio {
	estado: number;
	datos: Record<string, any>;
	correos: CorreoSaliente[];
}

async function enviar(cuerpo: object, ip: string): Promise<Envio> {
	const proveedor = proveedorMemoria();
	const caso = casoInscribirMenor({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.test',
		proveedor,
	});
	const respuesta = await manejarApiPublica(crearPeticion(RUTA, cuerpo), { ip }, { entorno: process.env, casos: { 'inscripciones/menor': caso } });
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, correos: proveedor.enviados };
}

/** Todo lo de las inscripciones de un menor, por su nombre: cuántas filas y de qué equipo. */
function inscripcionesDe(menor: string): string {
	return ejecutarSql(
		`select coalesce(string_agg(concat_ws(',', e.nombre, j.estado,
		          (select count(*) from inscripciones.tutor t where t.jugador_id = j.id),
		          (select count(*) from inscripciones.verificacion v where v.jugador_id = j.id),
		          (select count(*) from inscripciones.autorizacion_pendiente a where a.jugador_id = j.id),
		          (select string_agg(c.tipo || ':' || c.estado, '+') from inscripciones.correo_pendiente c where c.jugador_id = j.id)), ';'), '')
		   from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where j.nombre_completo = :'menor'`,
		{ menor },
	);
}

function estadoDelEquipo(nombre: string): string {
	return ejecutarSql(`select inscripciones.estado_equipo(id) from inscripciones.equipo where nombre = :'nombre'`, { nombre });
}

/** Jugadores de relleno ya inscritos, con correo (así no piden registro de autorización). */
function llenar(nombre: string, cantidad: number): void {
	ejecutarSql(
		`insert into inscripciones.jugador
		   (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
		 select e.id, e.torneo, 'Relleno ' || n, date '2012-01-01', 'relleno ' || n || '|' || e.id, 'relleno' || n || '.' || e.id || '@example.test',
		        'relleno' || n || '.' || e.id || '@example.test', 'inscrito_pendiente_pago', 'es', gen_random_uuid()
		   from inscripciones.equipo e, generate_series(1, :cantidad) n
		  where e.nombre = :'nombre'`,
		{ nombre, cantidad: String(cantidad) },
	);
}

/** El código de 6 cifras de C2, que el correo escribe en dos grupos de tres. */
function codigoDe(correo: CorreoSaliente): string {
	const coincidencia = /\b(\d{3}) (\d{3})\b/.exec(correo.texto);
	assert.ok(coincidencia, 'C2 lleva el código');
	return coincidencia[1] + coincidencia[2];
}

function tokenDeVerificacion(correo: CorreoSaliente): string | undefined {
	return /\/inscripcio\/verificar\/#v=([\w-]+)/.exec(correo.texto)?.[1];
}

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
	menuts = await crearEquipo('Els Menuts E5', '203.0.113.141');
	altres = await crearEquipo('Els Altres E5', '203.0.113.142');
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

describe('E5 · el tutor envía el formulario (US9)', () => {
	it('el handler real deja al menor pendiente de verificación, con tutor, verificación, casillas y C2', async () => {
		const menor = 'Menor Handler Prueba';
		const cuerpo = formulario(menuts.token, menor, 'tutora.handler.e5@example.test');
		const respuesta = await apiPublica(crearPeticion(RUTA, cuerpo), { ip: '203.0.113.143' } as Context);
		const datos = (await respuesta.json()) as Record<string, any>;
		assert.equal(respuesta.status, 200, JSON.stringify(datos));
		assert.deepEqual(Object.keys(datos).sort(), ['caduca', 'ok', 'reutilizado', 'sustituida', 'tokenReanudacion']);
		assert.equal(datos.reutilizado, false);
		assert.equal(datos.sustituida, false);
		assert.equal(inscripcionesDe(menor), 'Els Menuts E5,pendiente_verificacion,1,1,1,C2:enviado');
	});

	it('el menor pendiente no cuenta para el equipo: con 4 inscritos y 1 pendiente sigue «creado»', async () => {
		llenar('Els Altres E5', 4);
		const { estado } = await enviar(formulario(altres.token, 'Menor Cupo Prueba', 'tutora.cupo.e5@example.test'), '203.0.113.144');
		assert.equal(estado, 200);
		assert.equal(inscripcionesDe('Menor Cupo Prueba').split(',')[1], 'pendiente_verificacion');
		// El mínimo es 5: si el pendiente contara, el equipo estaría «inscrito».
		assert.equal(estadoDelEquipo('Els Altres E5'), 'creado');
	});

	for (const idioma of ['ca', 'es'] as const) {
		it(`C2 va al tutor, con el código fuera del asunto y de la vista previa y sin datos del menor · ${idioma}`, async () => {
			const menor = `Xènia Menorsecreta ${idioma}`;
			const correo = `tutora.c2.${idioma}.e5@example.test`;
			const { estado, datos, correos } = await enviar(formulario(menuts.token, menor, correo, { idioma }), '203.0.113.145');
			assert.equal(estado, 200, JSON.stringify(datos));
			assert.equal(datos.avisoCorreo, undefined);
			assert.equal(correos.length, 1, 'solo C2');
			const [c2] = correos;
			assert.equal(c2.para, correo);
			assert.equal(tokenDeVerificacion(c2), datos.tokenReanudacion);

			// El código del correo es el de esta inscripción: la base guarda su HMAC, no el código.
			const codigo = codigoDe(c2);
			assert.equal(
				ejecutarSql('select codigo_hash from inscripciones.verificacion where token_reanudacion = :\'token\'', { token: datos.tokenReanudacion }),
				hashearCodigoVerificacion(codigo, process.env),
			);
			assert.ok(!JSON.stringify(datos).includes(codigo), 'la respuesta no lleva el código');

			// Lo que se ve en la bandeja de entrada: el asunto y el principio del cuerpo, también el oculto.
			const principioDelHtml = c2.html.slice(c2.html.indexOf('<body')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200);
			for (const lugar of [c2.asunto, principioDelHtml, c2.texto.slice(0, 200)]) {
				assert.ok(!lugar.replace(/\s/g, '').includes(codigo), lugar);
			}
			for (const cuerpo of [c2.asunto, c2.texto, c2.html]) {
				for (const dato of [menor, 'Menorsecreta', '2013-04-05', '05/04/2013']) {
					assert.ok(!cuerpo.includes(dato), `C2 no dice «${dato}»`);
				}
			}
		});
	}

	for (const [donde, destino, sufijo] of [
		['en el mismo equipo', () => menuts, 'mismo'],
		['en otro equipo', () => altres, 'otro'],
	] as const) {
		it(`un segundo envío del mismo menor ${donde} sustituye al primero: queda una sola inscripción pendiente`, async () => {
			const menor = `Menor Sustituido ${donde} Prueba`;
			const correo = `tutora.sustituye.${sufijo}.e5@example.test`;
			const ip = '203.0.113.146';
			const primero = await enviar(formulario(menuts.token, menor, correo), ip);
			assert.equal(primero.estado, 200, JSON.stringify(primero.datos));

			const segundo = await enviar(formulario(destino().token, menor, correo), ip);
			assert.equal(segundo.estado, 200, JSON.stringify(segundo.datos));
			assert.equal(segundo.datos.sustituida, true);
			assert.equal(segundo.datos.reutilizado, false);
			assert.notEqual(segundo.datos.tokenReanudacion, primero.datos.tokenReanudacion);
			assert.equal(segundo.correos.length, 1, 'sale un C2 nuevo');
			assert.equal(inscripcionesDe(menor), `${destino().nombre},pendiente_verificacion,1,1,1,C2:enviado`);

			// El enlace del primer envío ya no vale, y queda anotado como sustituido.
			const anterior = primero.datos.tokenReanudacion;
			const { token: _, ...sinToken } = formulario(destino().token, menor, correo);
			const conAnterior = await enviar({ ...sinToken, tokenReanudacion: anterior }, ip);
			assert.equal(conAnterior.estado, 409);
			assert.deepEqual(conAnterior.datos, { ok: false, error: 'enlace_no_valido' });
			assert.equal(
				ejecutarSql('select motivo from inscripciones.verificacion_cerrada where token_reanudacion = :\'token\'', { token: anterior }),
				'sustituido',
			);
		});
	}
});

const CAMPOS_DE_SALUD = ['alergias', 'lesiones', 'enfermedad', 'medicacion', 'observaciones'] as const;
const CON_A4 = { ...CASILLAS, a4: true };
/** Un texto que se reconoce si aparece donde no debe. No es un dato de salud. */
const TEXTO_DE_SALUD = 'TEXTO-DE-SALUD-DE-PRUEBA';

/** La salud que espera a la verificación (JSON, o vacío si es nula) y si A4 quedó marcada. */
function saludPendiente(menor: string): { salud: Record<string, string | null> | null; a4: boolean } {
	return JSON.parse(
		ejecutarSql(
			`select json_build_object('salud', a.salud,
			          'a4', jsonb_path_exists(a.casillas, '$[*] ? (@.codigo == "A4" && @.aceptada == true)'))
			   from inscripciones.autorizacion_pendiente a join inscripciones.jugador j on j.id = a.jugador_id
			  where j.nombre_completo = :'menor'`,
			{ menor },
		),
	);
}

function filasDeSalud(): string {
	return ejecutarSql('select count(*) from inscripciones.datos_salud');
}

/** Cuántas filas hay en cada tabla en la que escribe el formulario del tutor. */
function totales(): string {
	return ejecutarSql(
		`select concat_ws(',',
		   (select count(*) from inscripciones.jugador),
		   (select count(*) from inscripciones.tutor),
		   (select count(*) from inscripciones.verificacion),
		   (select count(*) from inscripciones.verificacion_cerrada),
		   (select count(*) from inscripciones.autorizacion_pendiente),
		   (select count(*) from inscripciones.datos_salud),
		   (select count(*) from inscripciones.correo_pendiente))`,
	);
}

describe('E5 · salud y A4 (US10)', () => {
	for (const [indice, [caso, cambios]] of (
		[
			['sin la clave `salud`', {}],
			['con los cinco campos vacíos', { salud: Object.fromEntries(CAMPOS_DE_SALUD.map((campo) => [campo, ''])) }],
			['con solo espacios y saltos de línea', { salud: Object.fromEntries(CAMPOS_DE_SALUD.map((campo) => [campo, ' \n\t '])) }],
		] as const
	).entries()) {
		it(`${caso} no hace falta A4 y no se guarda nada de salud`, async () => {
			const menor = `Menor Sin Salud ${indice} Prueba`;
			const { estado, datos } = await enviar(formulario(menuts.token, menor, `tutora.sinsalud${indice}.e5@example.test`, cambios), '203.0.113.151');
			assert.equal(estado, 200, JSON.stringify(datos));
			assert.deepEqual(saludPendiente(menor), { salud: null, a4: false });
			assert.equal(filasDeSalud(), '0');
		});
	}

	it('con A4 marcada pero sin ningún dato no se guarda nada de salud', async () => {
		const menor = 'Menor Solo A4 Prueba';
		const cuerpo = formulario(menuts.token, menor, 'tutora.soloa4.e5@example.test', { casillas: CON_A4, salud: { alergias: '   ' } });
		assert.equal((await enviar(cuerpo, '203.0.113.152')).estado, 200);
		assert.deepEqual(saludPendiente(menor), { salud: null, a4: true });
		assert.equal(filasDeSalud(), '0');
	});

	for (const campo of CAMPOS_DE_SALUD) {
		it(`con «${campo}» relleno y sin A4: salud_sin_consentimiento y no se guarda nada`, async () => {
			const antes = totales();
			const cuerpo = formulario(menuts.token, `Menor Sin A4 ${campo} Prueba`, 'tutora.sina4.e5@example.test', {
				salud: { [campo]: TEXTO_DE_SALUD },
			});
			const { estado, datos, correos } = await enviar(cuerpo, '203.0.113.153');
			assert.equal(estado, 400, JSON.stringify(datos));
			assert.deepEqual(datos, { ok: false, error: 'salud_sin_consentimiento', campos: { 'casillas.a4': 'obligatoria' } });
			assert.equal(correos.length, 0);
			assert.equal(totales(), antes);
		});
	}

	it('con salud y A4 espera en autorizacion_pendiente, sin ninguna fila en datos_salud ni rastro en la respuesta o en C2', async () => {
		const menor = 'Menor Con Salud Prueba';
		const salud = { alergias: `  ${TEXTO_DE_SALUD}  `, observaciones: '   ' };
		const cuerpo = formulario(menuts.token, menor, 'tutora.consalud.e5@example.test', { casillas: CON_A4, salud });
		const { estado, datos, correos } = await enviar(cuerpo, '203.0.113.154');
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.deepEqual(saludPendiente(menor), {
			salud: { alergias: TEXTO_DE_SALUD, lesiones: null, enfermedad: null, medicacion: null, observaciones: null },
			a4: true,
		});
		assert.equal(inscripcionesDe(menor).split(',')[1], 'pendiente_verificacion');
		assert.equal(filasDeSalud(), '0');
		assert.equal(correos.length, 1);
		for (const lugar of [JSON.stringify(datos), correos[0].asunto, correos[0].texto, correos[0].html]) {
			assert.ok(!lugar.includes(TEXTO_DE_SALUD));
		}
	});

	it('peticiones manipuladas con salud y sin A4 no guardan nada ni tocan la inscripción pendiente del menor', async () => {
		const menor = 'Menor Manipulado Prueba';
		const correo = 'tutora.manipulada.e5@example.test';
		const ip = '203.0.113.155';
		const previo = await enviar(formulario(menuts.token, menor, correo), ip);
		assert.equal(previo.estado, 200, JSON.stringify(previo.datos));
		const antes = totales();
		const salud = { medicacion: TEXTO_DE_SALUD };

		// A4 «marcada» de cualquier forma que no sea el booleano `true`, o con otro nombre.
		const casillasFalsas = [{ ...CASILLAS, a4: 'true' }, { ...CASILLAS, a4: 1 }, { ...CASILLAS, A4: true }];
		for (const casillas of casillasFalsas) {
			const { estado, datos } = await enviar(formulario(menuts.token, menor, correo, { casillas, salud }), ip);
			assert.equal(estado, 400, JSON.stringify(casillas));
			assert.equal(datos.error, 'salud_sin_consentimiento', JSON.stringify(casillas));
		}
		// La salud en una forma que no es la del formulario: no pasa de la validación.
		for (const forma of [TEXTO_DE_SALUD, [TEXTO_DE_SALUD], { alergias: [TEXTO_DE_SALUD] }]) {
			const { estado, datos } = await enviar(formulario(menuts.token, menor, correo, { salud: forma }), ip);
			assert.equal(estado, 400, JSON.stringify(forma));
			assert.equal(datos.error, 'datos_no_validos', JSON.stringify(forma));
		}

		assert.equal(totales(), antes, 'no se guarda nada: ni sustitución ni correo nuevo');
		assert.deepEqual(saludPendiente(menor), { salud: null, a4: false });
		assert.equal(
			ejecutarSql('select count(*) from inscripciones.verificacion where token_reanudacion = :\'token\'', { token: previo.datos.tokenReanudacion }),
			'1',
		);
	});
});

/** Una petición a una de las rutas de la verificación, con su caso de uso y un proveedor que la prueba lee. */
async function pedir(ruta: 'verificar' | 'reenviar' | 'estado', cuerpo: object, ip: string): Promise<Envio> {
	const proveedor = proveedorMemoria();
	const opciones = { textosLegales: leerTextosLegales(textosLegalesGenerados), torneo: TORNEO_ACTUAL, origen: 'https://montca.test', proveedor };
	const caso = ruta === 'verificar' ? casoVerificar(opciones) : ruta === 'reenviar' ? casoReenviar(opciones) : casoEstadoVerificacion();
	const respuesta = await manejarApiPublica(crearPeticion(`${RUTA}/${ruta}`, cuerpo), { ip }, {
		entorno: process.env,
		casos: { [`inscripciones/menor/${ruta}`]: caso },
	});
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any>, correos: proveedor.enviados };
}

async function entrarConEnlace(tokenReanudacion: string): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta = await apiPublica(crearPeticion('/api/acceso', { tokenReanudacion }), { ip: '203.0.113.160' } as Context);
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

function correosDe(menor: string): string {
	return ejecutarSql(
		`select coalesce(string_agg(c.tipo || ':' || c.estado, '+' order by c.tipo::text, c.creado_en), '')
		   from inscripciones.correo_pendiente c join inscripciones.jugador j on j.id = c.jugador_id
		  where j.nombre_completo = :'menor'`,
		{ menor },
	);
}

describe('E5 · el tutor verifica su correo (US11)', () => {
	let equipo: Equipo;

	before(async () => {
		equipo = await crearEquipo('Els Verificats E5', '203.0.113.161');
	});

	it('de un envío a la inscripción: pendiente sin C5, código malo, código bueno, un C5 y el estado «verificado»', async () => {
		const menor = 'Menor Verificado Prueba';
		const correo = 'tutora.verifica.e5@example.test';
		const ip = '203.0.113.162';
		const alta = await enviar(formulario(equipo.token, menor, correo, { casillas: CON_A4, salud: { alergias: TEXTO_DE_SALUD } }), ip);
		assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
		const { tokenReanudacion } = alta.datos;
		const codigo = codigoDe(alta.correos[0]);
		// T143: antes de verificar no hay ni un C5, ni enviado ni en la cola.
		assert.equal(correosDe(menor), 'C2:enviado');

		const antes = await pedir('estado', { tokenReanudacion }, ip);
		assert.deepEqual(antes.datos, { ok: true, estado: 'pendiente', equipo: { nombre: equipo.nombre, categoria: 'infantil-cadet' } });
		assert.deepEqual((await entrarConEnlace(tokenReanudacion)).datos, {
			ok: true,
			equipo: { nombre: equipo.nombre, categoria: 'infantil-cadet' },
			formulario: 'tutor',
			admite: true,
		});

		const malo = codigo === '000000' ? '000001' : '000000';
		const fallo = await pedir('verificar', { tokenReanudacion, codigo: malo }, ip);
		assert.deepEqual(fallo.datos, { ok: false, error: 'codigo_incorrecto', intentosRestantes: 4 });
		assert.equal(fallo.correos.length, 0);
		assert.equal(correosDe(menor), 'C2:enviado');

		const bueno = await pedir('verificar', { tokenReanudacion, codigo }, ip);
		assert.equal(bueno.estado, 200, JSON.stringify(bueno.datos));
		assert.deepEqual(bueno.datos, { ok: true, jugador: { estado: 'inscrito_pendiente_pago' }, equipo: { nombre: equipo.nombre } });
		assert.equal(bueno.correos.length, 1);
		const [c5] = bueno.correos;
		assert.equal(c5.para, correo);
		const centimos = Number(ejecutarSql('select importe_centimos from inscripciones.torneo where id = :\'torneo\'', { torneo: TORNEO_ACTUAL }));
		for (const dato of [`${equipo.nombre} - ${menor}`, `${centimos / 100} €`, 'IBAN-DE-PRUEBA']) {
			assert.ok(c5.texto.includes(dato), `C5 lleva «${dato}»`);
		}
		assert.ok(!c5.texto.includes(TEXTO_DE_SALUD) && !c5.html.includes(TEXTO_DE_SALUD));
		assert.equal(correosDe(menor), 'C2:enviado+C5:enviado');
		assert.equal(inscripcionesDe(menor).split(',').slice(0, 5).join(), `${equipo.nombre},inscrito_pendiente_pago,1,0,0`);
		assert.equal(
			ejecutarSql(
				`select r.salud_declarada || ' ' || s.alergias from inscripciones.registro_autorizacion r
				   join inscripciones.datos_salud s on s.jugador_id = r.jugador_id where r.menor_nombre = :'menor'`,
				{ menor },
			),
			`true ${TEXTO_DE_SALUD}`,
		);

		assert.equal((await pedir('estado', { tokenReanudacion }, ip)).datos.estado, 'verificado');
		assert.deepEqual((await entrarConEnlace(tokenReanudacion)).datos, { ok: false, error: 'enlace_no_valido' });
	});

	it('sustitución con el enlace de reanudación: el anterior queda «sustituido» y su código no vale; el nuevo, sí', async () => {
		const menor = 'Menor Corregido Prueba';
		const ip = '203.0.113.163';
		const primero = await enviar(formulario(equipo.token, menor, 'tutora.errata.e5@example.test'), ip);
		assert.equal(primero.estado, 200, JSON.stringify(primero.datos));
		const { token: _, ...sinToken } = formulario(equipo.token, menor, 'tutora.corregida.e5@example.test');
		const segundo = await enviar({ ...sinToken, tokenReanudacion: primero.datos.tokenReanudacion }, ip);
		assert.equal(segundo.estado, 200, JSON.stringify(segundo.datos));

		const anterior = primero.datos.tokenReanudacion;
		assert.equal((await pedir('estado', { tokenReanudacion: anterior }, ip)).datos.estado, 'sustituido');
		const conElViejo = await pedir('verificar', { tokenReanudacion: anterior, codigo: codigoDe(primero.correos[0]) }, ip);
		assert.deepEqual(conElViejo.datos, { ok: false, error: 'enlace_no_valido' });
		const conElNuevo = await pedir(
			'verificar',
			{ tokenReanudacion: segundo.datos.tokenReanudacion, codigo: codigoDe(segundo.correos[0]) },
			ip,
		);
		assert.equal(conElNuevo.estado, 200, JSON.stringify(conElNuevo.datos));
		assert.equal(conElNuevo.correos[0].para, 'tutora.corregida.e5@example.test');
	});

	it('reenviar: uno por minuto, el código anterior deja de valer y el nuevo verifica', async () => {
		const menor = 'Menor Reenvio Prueba';
		const ip = '203.0.113.164';
		const alta = await enviar(formulario(equipo.token, menor, 'tutora.reenvio.e5@example.test'), ip);
		const { tokenReanudacion } = alta.datos;

		const pronto = await pedir('reenviar', { tokenReanudacion, idioma: 'es' }, ip);
		assert.equal(pronto.estado, 429, JSON.stringify(pronto.datos));
		assert.equal(pronto.datos.error, 'reenvio_demasiado_pronto');
		assert.equal(pronto.correos.length, 0);

		ejecutarSql(
			`update inscripciones.verificacion set ultimo_envio_en = ultimo_envio_en - interval '2 minutes'
			  where token_reanudacion = :'token'`,
			{ token: tokenReanudacion },
		);
		const nuevo = await pedir('reenviar', { tokenReanudacion, idioma: 'es' }, ip);
		assert.equal(nuevo.estado, 200, JSON.stringify(nuevo.datos));
		assert.equal(nuevo.correos.length, 1);
		const anterior = codigoDe(alta.correos[0]);
		const codigo = codigoDe(nuevo.correos[0]);
		assert.ok(!JSON.stringify(nuevo.datos).includes(codigo));
		// Uno entre un millón: si el azar repite el código, el anterior es el mismo y no hay nada que comprobar.
		if (anterior !== codigo) {
			assert.equal((await pedir('verificar', { tokenReanudacion, codigo: anterior }, ip)).datos.error, 'codigo_incorrecto');
		}
		assert.equal((await pedir('verificar', { tokenReanudacion, codigo }, ip)).estado, 200);
	});
});

/** Lo que el registro de autorización de un menor dice que se aceptó: el texto de A1 y la versión de la privacidad. */
function aceptadoPor(menor: string): { version: string; a1: { id_texto: string; texto: string; sha256: string } } {
	return JSON.parse(
		ejecutarSql(
			`select json_build_object('version', r.version_privacidad,
			          'a1', (select json_build_object('id_texto', c ->> 'id_texto', 'texto', c ->> 'texto', 'sha256', c ->> 'sha256')
			                   from jsonb_array_elements(r.casillas) c where c ->> 'codigo' = 'A1'))
			   from inscripciones.registro_autorizacion r where r.menor_nombre = :'menor'`,
			{ menor },
		),
	);
}

describe('E5 · la prueba de la autorización no cambia con los textos (US12)', () => {
	it('tras cambiar un texto, el registro antiguo conserva su texto y su versión, y el nuevo lleva los nuevos', async () => {
		const equipo = await crearEquipo('Els Antics E5', '203.0.113.171');
		const ip = '203.0.113.172';

		const inscribirYVerificar = async (menor: string, correo: string, textos: unknown) => {
			const proveedor = proveedorMemoria();
			const opciones = { textosLegales: leerTextosLegales(textos), torneo: TORNEO_ACTUAL, origen: 'https://montca.test', proveedor };
			const alta = await manejarApiPublica(crearPeticion(RUTA, formulario(equipo.token, menor, correo)), { ip }, {
				entorno: process.env,
				casos: { 'inscripciones/menor': casoInscribirMenor(opciones) },
			});
			const { tokenReanudacion } = (await alta.json()) as Record<string, any>;
			const verificado = await pedir('verificar', { tokenReanudacion, codigo: codigoDe(proveedor.enviados[0]) }, ip);
			assert.equal(verificado.estado, 200, JSON.stringify(verificado.datos));
		};

		await inscribirYVerificar('Menor Texto Antiguo Prueba', 'tutora.antigua.e5@example.test', textosLegalesGenerados);
		const antiguo = aceptadoPor('Menor Texto Antiguo Prueba');
		assert.equal(antiguo.version, textosLegalesGenerados.versionPrivacidad);

		const cambiados = structuredClone(textosLegalesGenerados);
		cambiados.versionPrivacidad = 'privacidad-v99';
		cambiados.casillas['representacion-tutor-v2'].es.plantilla = 'Texto cambiado solo para la prueba.';
		await inscribirYVerificar('Menor Texto Nuevo Prueba', 'tutora.nueva.e5@example.test', cambiados);

		const nuevo = aceptadoPor('Menor Texto Nuevo Prueba');
		assert.equal(nuevo.version, 'privacidad-v99');
		assert.equal(nuevo.a1.texto, 'Texto cambiado solo para la prueba.');
		assert.notEqual(nuevo.a1.sha256, antiguo.a1.sha256);
		assert.notEqual(antiguo.a1.texto, nuevo.a1.texto);
		assert.deepEqual(aceptadoPor('Menor Texto Antiguo Prueba'), antiguo, 'el registro antiguo no ha cambiado');
	});
});
