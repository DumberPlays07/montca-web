/**
 * E5, parte del formulario (T115, plan §4, US9): un tutor inscribe a un menor contra la base local. Sin navegador.
 *
 * El handler real de `netlify/functions/api-publica.mts` monta un proveedor de correo nuevo en cada petición, que la
 * prueba no puede leer: el alta va por el mismo reparto (`manejarApiPublica`) y el mismo caso de uso con un proveedor
 * en memoria, para leer C2. Una prueba pasa por el handler real para comprobar que la ruta está enchufada.
 *
 * La verificación del código (US11) y lo que viene después todavía no se prueban aquí.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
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
