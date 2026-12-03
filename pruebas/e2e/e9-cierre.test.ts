/**
 * E9 (T167, plan §4 cobertura cruzada, US17; FR-052, FR-070, FR-071, FR-102): abrir, cerrar a mano y cerrar por
 * fecha, contra la pila local y con los handlers reales. Sin navegador.
 *
 * Con las inscripciones cerradas se rechaza crear un equipo y unirse (adulto y menor), el webmaster sigue marcando
 * pagos y un menor pendiente verifica dentro de sus 48 horas. El reloj no se falsea: se mueven las fechas de los
 * datos (data-model §8). Las pruebas van en orden: cada una parte de como dejó la base la anterior.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, moverFecha, proveedorMemoria, reiniciarBase } from '../utilidades.ts';
import { entrarConDosPasos, type Navegador } from './panel.ts';

const ADULTO = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };

let variablesGuardadas: Record<string, string | undefined> = {};
let webmaster: Navegador;
let invitacionAdultos = '';
let invitacionMenores = '';

/** Un menor que ha enviado su tutor y todavía no tiene el código escrito. */
interface Pendiente {
	id: string;
	token: string;
	codigo: string;
}
let dentroDePlazo: Pendiente;
let fueraDePlazo: Pendiente;

async function publica(ruta: string, cuerpo: object, ip: string): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta = await apiPublica(crearPeticion(ruta, cuerpo), { ip } as Context);
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

function equipoDeAdultos(nombre: string) {
	return {
		idioma: 'es',
		claveEnvio: randomUUID(),
		categoria: 'juvenil-senior',
		equipo: { nombre },
		capitan: { nombre: `Capitana de ${nombre}`, fechaNacimiento: '1995-05-17', correo: `${randomUUID()}@example.test`, telefono: '600123456' },
		casillas: ADULTO,
	};
}

function jugadorAdulto(nombre: string) {
	return {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token: invitacionAdultos,
		jugador: { nombre, fechaNacimiento: '2000-02-02', correo: `${randomUUID()}@example.test`, telefono: '600222333' },
		casillas: ADULTO,
	};
}

function formularioDeMenor(nombre: string) {
	return {
		idioma: 'es',
		claveEnvio: randomUUID(),
		token: invitacionMenores,
		menor: { nombre, fechaNacimiento: '2013-04-05' },
		tutor: { nombre: 'Tutora Inventada E9', dni: '12345678Z', fechaNacimiento: '1985-04-02', correo: `${randomUUID()}@example.test`, telefono: '600999888', relacion: 'madre' },
		casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false },
	};
}

function tokenDe(enlace: string): string {
	const token = /#t=([\w-]{22})$/.exec(enlace)?.[1];
	assert.ok(token, enlace);
	return token;
}

function idJugador(nombre: string): string {
	return ejecutarSql(`select id from inscripciones.jugador where nombre_completo = :'nombre'`, { nombre });
}

/** El alta va por el caso de uso con un proveedor en memoria, para leer el código de C2. */
async function inscribirMenor(nombre: string, ip: string): Promise<Pendiente> {
	const proveedor = proveedorMemoria();
	const caso = casoInscribirMenor({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.test',
		proveedor,
	});
	const respuesta = await manejarApiPublica(crearPeticion('/api/inscripciones/menor', formularioDeMenor(nombre)), { ip }, {
		entorno: process.env,
		casos: { 'inscripciones/menor': caso },
	});
	const datos = (await respuesta.json()) as Record<string, any>;
	assert.equal(respuesta.status, 200, JSON.stringify(datos));
	const codigo = /\b(\d{3}) (\d{3})\b/.exec(proveedor.enviados[0].texto);
	assert.ok(codigo, 'C2 lleva el código');
	return { id: idJugador(nombre), token: datos.tokenReanudacion, codigo: codigo[1] + codigo[2] };
}

function verificar(pendiente: Pendiente, ip: string) {
	return publica('/api/inscripciones/menor/verificar', { tokenReanudacion: pendiente.token, codigo: pendiente.codigo }, ip);
}

/** Lo que lee el portal: el mismo valor en las dos categorías. */
function vistaAbierta(): string {
	return ejecutarSql(`select string_agg(distinct inscripciones_abiertas::text, ',') from public.plazas_por_categoria where evento = :'torneo'`, {
		torneo: TORNEO_ACTUAL,
	});
}

function datosGuardados(): string {
	return ejecutarSql(`select (select count(*) from inscripciones.equipo) || ',' || (select count(*) from inscripciones.jugador)`);
}

/** Crear equipo, unirse como adulto y enviar el formulario de un menor: los tres, rechazados y sin guardar nada. */
async function seRechazaTodoAlta(sufijo: string, ip: string): Promise<void> {
	const antes = datosGuardados();
	for (const [ruta, cuerpo] of [
		['/api/equipos', equipoDeAdultos(`Rechazado ${sufijo}`)],
		['/api/jugadores/adulto', jugadorAdulto(`Adulta Rechazada ${sufijo}`)],
		['/api/inscripciones/menor', formularioDeMenor(`Menor Rechazado ${sufijo}`)],
	] as const) {
		const { estado, datos } = await publica(ruta, cuerpo, ip);
		assert.deepEqual([estado, datos.error], [409, 'inscripciones_cerradas'], ruta);
	}
	const enlace = await publica('/api/acceso', { token: invitacionAdultos }, ip);
	assert.deepEqual([enlace.datos.admite, enlace.datos.motivo], [false, 'inscripciones_cerradas']);
	assert.equal(datosGuardados(), antes);
}

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));

	const adultos = await publica('/api/equipos', equipoDeAdultos('Los Cierres E9'), '203.0.113.200');
	assert.equal(adultos.estado, 200, JSON.stringify(adultos.datos));
	invitacionAdultos = tokenDe(adultos.datos.enlaceInvitacion);
	const menores = await publica(
		'/api/equipos',
		{
			idioma: 'ca',
			claveEnvio: randomUUID(),
			categoria: 'infantil-cadet',
			fechaNacimientoCapitan: '2012-03-14',
			equipo: { nombre: 'Els Tancats E9' },
			contacto: { correo: 'contacte.e9@example.test', telefono: '600111222' },
			privacidadLeida: true,
		},
		'203.0.113.201',
	);
	assert.equal(menores.estado, 200, JSON.stringify(menores.datos));
	invitacionMenores = tokenDe(menores.datos.enlaceInvitacion);

	dentroDePlazo = await inscribirMenor('Menor Dentro E9', '203.0.113.202');
	fueraDePlazo = await inscribirMenor('Menor Fuera E9', '203.0.113.203');
	webmaster = await entrarConDosPasos('203.0.113.204');
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

describe('E9 · cerrar a mano (US17)', () => {
	it('el cierre es inmediato: lo ven el panel y la vista pública', async () => {
		assert.equal(vistaAbierta(), 'true');
		const { estado, datos } = await webmaster.pedir('inscripciones', { accion: 'cerrar' });
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.deepEqual([datos.torneo.inscripcionesAbiertas, datos.torneo.cerradaAMano], [false, true]);
		assert.equal(vistaAbierta(), 'false');
		const panel = await webmaster.pedir('panel');
		assert.deepEqual([panel.datos.torneo.inscripcionesAbiertas, panel.datos.torneo.cerradaAMano], [false, true]);
	});

	it('se rechaza crear y unirse, sin guardar nada (FR-070)', async () => {
		await seRechazaTodoAlta('A Mano', '203.0.113.205');
	});

	it('los pagos se siguen marcando (FR-071)', async () => {
		const jugadorId = idJugador('Capitana de Los Cierres E9');
		const { estado, datos } = await webmaster.pedir('pago', { jugadorId, pagado: true });
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.equal(datos.jugador.estado, 'pagado');
	});

	it('un pendiente verifica dentro de las 48 horas; pasadas, no (FR-052)', async () => {
		assert.equal(moverFecha({ tabla: 'jugador', columna: 'creado_en', donde: { id: dentroDePlazo.id }, desplazamiento: '-47 hours -55 minutes' }), 1);
		assert.equal(moverFecha({ tabla: 'jugador', columna: 'creado_en', donde: { id: fueraDePlazo.id }, desplazamiento: '-48 hours -1 minute' }), 1);

		const dentro = await verificar(dentroDePlazo, '203.0.113.206');
		assert.equal(dentro.estado, 200, JSON.stringify(dentro.datos));
		assert.equal(dentro.datos.jugador.estado, 'inscrito_pendiente_pago');

		const fuera = await verificar(fueraDePlazo, '203.0.113.206');
		assert.equal(fuera.datos.error, 'inscripcion_caducada', JSON.stringify(fuera.datos));
	});

	it('abrir reabre y vuelve a admitir altas', async () => {
		const { estado, datos } = await webmaster.pedir('inscripciones', { accion: 'abrir' });
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.deepEqual([datos.torneo.inscripcionesAbiertas, datos.torneo.cerradaAMano], [true, false]);
		assert.equal(vistaAbierta(), 'true');
		const alta = await publica('/api/jugadores/adulto', jugadorAdulto('Adulta Reabierta E9'), '203.0.113.207');
		assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
	});
});

describe('E9 · cerrar por fecha (FR-102)', () => {
	it('pasada la fecha, está cerrado sin ejecutar nada', async () => {
		assert.equal(moverFecha({ tabla: 'torneo', columna: 'cierre_efectivo', donde: { id: TORNEO_ACTUAL }, desplazamiento: '-31 days' }), 1);
		assert.equal(vistaAbierta(), 'false');
		await seRechazaTodoAlta('Por Fecha', '203.0.113.208');
	});

	it('los pagos se siguen marcando', async () => {
		const jugadorId = idJugador('Menor Dentro E9');
		const { estado, datos } = await webmaster.pedir('pago', { jugadorId, pagado: true });
		assert.equal(estado, 200, JSON.stringify(datos));
		assert.equal(datos.jugador.estado, 'pagado');
	});

	it('para reabrir hace falta una fecha futura', async () => {
		const sinFecha = await webmaster.pedir('inscripciones', { accion: 'abrir' });
		assert.deepEqual([sinFecha.estado, sinFecha.datos.error], [409, 'cierre_en_el_pasado']);
		const pasada = await webmaster.pedir('inscripciones', { accion: 'abrir', cierreEfectivo: new Date(Date.now() - 3_600_000).toISOString() });
		assert.deepEqual([pasada.estado, pasada.datos.error], [409, 'cierre_en_el_pasado']);
		assert.equal(vistaAbierta(), 'false');

		const cierre = new Date(Date.now() + 7 * 24 * 3_600_000).toISOString();
		const futura = await webmaster.pedir('inscripciones', { accion: 'abrir', cierreEfectivo: cierre });
		assert.equal(futura.estado, 200, JSON.stringify(futura.datos));
		assert.equal(new Date(futura.datos.torneo.cierreEfectivo).getTime(), new Date(cierre).getTime());
		assert.equal(vistaAbierta(), 'true');
		const alta = await publica('/api/jugadores/adulto', jugadorAdulto('Adulta Con Fecha E9'), '203.0.113.209');
		assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
	});

	it('cada apertura y cierre queda anotada con el webmaster; los rechazos, no (FR-071)', () => {
		assert.equal(
			ejecutarSql(
				`select string_agg(accion::text, ',' order by en) filter (where webmaster_id = '00000000-0000-0000-0000-00000000aa01')
				   from inscripciones.registro_administracion where accion in ('abrir_inscripciones', 'cerrar_inscripciones')`,
			),
			'cerrar_inscripciones,abrir_inscripciones,abrir_inscripciones',
		);
	});
});
