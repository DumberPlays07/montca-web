/**
 * E7 (T077, plan §4, US4): el estado del equipo se calcula solo con los jugadores contables.
 *
 * - 4 jugadores → `creado`; el 5.º → `inscrito`; el máximo (10 infantil/cadete, 12 juvenil/sénior) → `completo`.
 * - Un cambio de pago no lo mueve; un menor `pendiente_verificacion` no cuenta; si sale un jugador, baja.
 *
 * Los equipos se crean con el handler real de `POST /api/equipos` y los jugadores que siguen se insertan por SQL
 * de prueba, porque los formularios de unirse llegan con US8 y US9 (tasks.md, US4 «Independent Test»). Los
 * jugadores de prueba llevan correo (como un adulto): así no necesitan registro de autorización y el estado se
 * prueba sin depender de US11. El menor pendiente de verificación sí va sin correo, que es como queda de verdad.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, reiniciarBase } from '../utilidades.ts';

const CASILLAS = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
const MAXIMO_INFANTIL = 10;
const MAXIMO_JUVENIL = 12;
const MINIMO = 5;

let variablesGuardadas: Record<string, string | undefined> = {};

async function crearEquipo(cuerpo: object, ip: string): Promise<Record<string, any>> {
	const respuesta = await apiPublica(crearPeticion('/api/equipos', cuerpo), { ip } as Context);
	const datos = (await respuesta.json()) as Record<string, any>;
	assert.equal(respuesta.status, 200, `crear equipo: ${JSON.stringify(datos)}`);
	return datos;
}

function estado(nombre: string): string {
	return ejecutarSql("select inscripciones.estado_equipo(id) from inscripciones.equipo where nombre = :'nombre'", { nombre });
}

/**
 * Añade `cantidad` jugadores a un equipo con el estado dado. `prefijo` los hace únicos (identidad y correo) y
 * `anio` los deja dentro de los años de la categoría. Sin correo con `estado = pendiente_verificacion`: así es un menor.
 */
function anadirJugadores(nombre: string, prefijo: string, cantidad: number, estadoJugador: string, anio: number): void {
	ejecutarSql(
		`insert into inscripciones.jugador
		   (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
		 select e.id, e.torneo, :'prefijo' || ' ' || n, make_date(:anio, 3, 14), :'prefijo' || ' ' || n || '|' || :anio,
		        case when :'estado' = 'pendiente_verificacion' then null else :'prefijo' || n || '@ejemplo.test' end,
		        case when :'estado' = 'pendiente_verificacion' then null else :'prefijo' || n || '@ejemplo.test' end,
		        :'estado'::inscripciones.estado_jugador, 'es', gen_random_uuid()
		   from inscripciones.equipo e, generate_series(1, :cantidad) n
		  where e.nombre = :'nombre'`,
		{ nombre, prefijo, estado: estadoJugador, cantidad: String(cantidad), anio: String(anio) },
	);
}

function contables(nombre: string): number {
	return Number(
		ejecutarSql(
			"select count(*) from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = :'nombre' and j.estado in ('inscrito_pendiente_pago', 'pagado')",
			{ nombre },
		),
	);
}

describe('E7 · el estado del equipo (US4)', () => {
	before(async () => {
		await reiniciarBase();
		variablesGuardadas = { ...process.env };
		Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
	});

	after(() => {
		for (const clave of Object.keys(process.env)) {
			if (!(clave in variablesGuardadas)) {
				delete process.env[clave];
			}
		}
		Object.assign(process.env, variablesGuardadas);
	});

	it('juvenil/sénior: el capitán es el primero; 4 → creado, el 5.º → inscrito, el 12.º → completo', async () => {
		const nombre = 'Los Rayos E7';
		await crearEquipo(
			{
				idioma: 'es',
				claveEnvio: '11111111-aaaa-4bbb-8ccc-000000000001',
				categoria: 'juvenil-senior',
				equipo: { nombre },
				capitan: { nombre: 'Ana Pérez', fechaNacimiento: '1995-05-17', correo: 'ana.e7@example.test', telefono: '600123456' },
				casillas: CASILLAS,
			},
			'203.0.113.71',
		);
		assert.equal(contables(nombre), 1);
		assert.equal(estado(nombre), 'creado', 'con el capitán solo');

		anadirJugadores(nombre, 'rayo', MINIMO - 2, 'inscrito_pendiente_pago', 1998);
		assert.equal(contables(nombre), MINIMO - 1);
		assert.equal(estado(nombre), 'creado', `con ${MINIMO - 1} jugadores`);

		anadirJugadores(nombre, 'rayoquinto', 1, 'inscrito_pendiente_pago', 1998);
		assert.equal(estado(nombre), 'inscrito', `con ${MINIMO} jugadores`);

		anadirJugadores(nombre, 'rayomas', MAXIMO_JUVENIL - MINIMO - 1, 'inscrito_pendiente_pago', 1998);
		assert.equal(contables(nombre), MAXIMO_JUVENIL - 1);
		assert.equal(estado(nombre), 'inscrito', `con ${MAXIMO_JUVENIL - 1} jugadores`);

		anadirJugadores(nombre, 'rayoultimo', 1, 'inscrito_pendiente_pago', 1998);
		assert.equal(estado(nombre), 'completo', `con ${MAXIMO_JUVENIL} jugadores`);
	});

	it('infantil/cadete: el capitán no cuenta; un menor pendiente de verificación tampoco; el máximo es 10', async () => {
		const nombre = 'Els Xicotets E7';
		await crearEquipo(
			{
				idioma: 'ca',
				claveEnvio: '11111111-aaaa-4bbb-8ccc-000000000002',
				categoria: 'infantil-cadet',
				fechaNacimientoCapitan: '2012-03-14',
				equipo: { nombre },
				contacto: { correo: 'tutor.e7@example.test', telefono: '600111222' },
				privacidadLeida: true,
			},
			'203.0.113.72',
		);
		assert.equal(estado(nombre), 'creado', 'sin ningún jugador');

		anadirJugadores(nombre, 'xic', MINIMO - 1, 'inscrito_pendiente_pago', 2012);
		assert.equal(estado(nombre), 'creado', `con ${MINIMO - 1} jugadores`);

		anadirJugadores(nombre, 'pendiente', 4, 'pendiente_verificacion', 2013);
		assert.equal(contables(nombre), MINIMO - 1, 'los pendientes de verificación no cuentan');
		assert.equal(estado(nombre), 'creado', 'cuatro pendientes de verificación no llevan a inscrito');

		anadirJugadores(nombre, 'xicquinto', 1, 'inscrito_pendiente_pago', 2012);
		assert.equal(estado(nombre), 'inscrito', `el ${MINIMO}.º jugador contable`);

		anadirJugadores(nombre, 'xicmas', MAXIMO_INFANTIL - MINIMO - 1, 'inscrito_pendiente_pago', 2012);
		assert.equal(estado(nombre), 'inscrito', `con ${MAXIMO_INFANTIL - 1} jugadores y 4 pendientes: los pendientes no llenan el equipo`);

		anadirJugadores(nombre, 'xicultimo', 1, 'inscrito_pendiente_pago', 2012);
		assert.equal(estado(nombre), 'completo', `con ${MAXIMO_INFANTIL} jugadores`);
	});

	it('un cambio de pago no cambia el estado, ni al marcar ni al desmarcar', () => {
		const nombre = 'Els Xicotets E7';
		ejecutarSql(
			`update inscripciones.jugador j set estado = 'pagado', pagado_en = now()
			  from inscripciones.equipo e
			 where e.id = j.equipo_id and e.nombre = :'nombre' and j.estado = 'inscrito_pendiente_pago'`,
			{ nombre },
		);
		assert.equal(estado(nombre), 'completo', 'todos pagados');
		ejecutarSql(
			`update inscripciones.jugador j set estado = 'inscrito_pendiente_pago', pagado_en = null
			  from inscripciones.equipo e
			 where e.id = j.equipo_id and e.nombre = :'nombre' and j.estado = 'pagado' and j.nombre_completo like 'xic %'`,
			{ nombre },
		);
		assert.equal(estado(nombre), 'completo', 'pagos desmarcados');
	});

	it('si sale un jugador, el estado baja al que corresponde', () => {
		const nombre = 'Els Xicotets E7';
		const salir = (): void => {
			ejecutarSql(
				`delete from inscripciones.jugador where id = (
				   select j.id from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
				    where e.nombre = :'nombre' and j.estado <> 'pendiente_verificacion' limit 1)`,
				{ nombre },
			);
		};
		salir();
		assert.equal(contables(nombre), MAXIMO_INFANTIL - 1);
		assert.equal(estado(nombre), 'inscrito', 'del máximo a uno menos');
		for (let restantes = MAXIMO_INFANTIL - 1; restantes > MINIMO; restantes -= 1) {
			salir();
		}
		assert.equal(contables(nombre), MINIMO);
		assert.equal(estado(nombre), 'inscrito', 'en el mínimo');
		salir();
		assert.equal(estado(nombre), 'creado', 'por debajo del mínimo');
	});
});
