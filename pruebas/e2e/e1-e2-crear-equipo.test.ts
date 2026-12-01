/**
 * E1 y E2 (T061, plan §4): crear un equipo de cada categoría contra la base local, llamando al handler real
 * de `netlify/functions/api-publica.mts` con una `Request`. Sin navegador.
 *
 * - E1: capitán juvenil/sénior. Equipo `creado`, capitán `inscrito_pendiente_pago`, correos C1 y C4 encolados
 *   y el contador público de equipos sube 1.
 * - E2: capitán infantil/cadete. Solo C1 (al tutor), y **ninguna tabla contiene la fecha de nacimiento enviada**
 *   ni los registros de la Function la nombran.
 *
 * Aún no existen las plantillas de C1 (T069) ni de C4 (US13): lo que se comprueba es que las filas de la cola
 * existen, están `pendiente` y que la respuesta avisa con `avisoCorreo: true`. El contenido del correo (enlace y
 * código dentro) se comprobará cuando haya plantilla.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, reiniciarBase } from '../utilidades.ts';

const FECHA_INFANTIL = '2012-03-14';
const CLAVE_JUVENIL = '8b1d6c5e-2a47-4f0e-9a53-1c2d3e4f5a61';
const CLAVE_INFANTIL = '5e7c9a10-6b3d-4c28-8f14-0a9b8c7d6e52';
const CASILLAS = { normas: true, aptitud: true, proteccionDatos: true, imagen: true, infoActividades: false };

let variablesGuardadas: Record<string, string | undefined> = {};
let registro: string[] = [];
let consolaOriginal: typeof console.log;

function contexto(ip: string): Context {
	return { ip } as Context;
}

async function llamar(cuerpo: object, ip: string): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta = await apiPublica(crearPeticion('/api/equipos', cuerpo), contexto(ip));
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

function contador(categoria: string): number {
	return Number(ejecutarSql('select equipos_actuales from public.plazas_por_categoria where categoria = :\'categoria\'', { categoria }));
}

/** Todo lo que hay en el esquema `inscripciones` como texto (datos y estructura), para buscar en él. */
function volcadoDeLaBase(): string {
	const { contenedorDb } = entornoLocal();
	return execFileSync('docker', ['exec', contenedorDb, 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema=inscripciones', '--data-only'], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
	});
}

describe('E1 y E2 · crear un equipo (US1)', () => {
	before(async () => {
		await reiniciarBase();
		variablesGuardadas = { ...process.env };
		Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
		consolaOriginal = console.log;
		registro = [];
		console.log = (...partes: unknown[]) => {
			registro.push(partes.map(String).join(' '));
		};
	});

	after(() => {
		console.log = consolaOriginal;
		for (const clave of Object.keys(process.env)) {
			if (!(clave in variablesGuardadas)) {
				delete process.env[clave];
			}
		}
		Object.assign(process.env, variablesGuardadas);
	});

	it('E1: un capitán juvenil/sénior crea su equipo y queda inscrito', async () => {
		const antes = contador('juvenil-senior');
		const { estado, datos } = await llamar(
			{
				idioma: 'es',
				claveEnvio: CLAVE_JUVENIL,
				categoria: 'juvenil-senior',
				equipo: { nombre: 'Los Rayos E2E' },
				capitan: { nombre: 'Ana Pérez', fechaNacimiento: '1995-05-17', correo: 'ana.e2e@example.test', telefono: '600123456' },
				casillas: CASILLAS,
			},
			'203.0.113.21',
		);
		assert.equal(estado, 200);
		assert.equal(datos.ok, true);
		assert.deepEqual(datos.equipo, { nombre: 'Los Rayos E2E', categoria: 'juvenil-senior' });
		assert.match(datos.codigo, /^\d{6}$/);
		assert.match(datos.enlaceInvitacion, /^https:\/\/montca\.test\/es\/inscripcio\/equip\/#t=[\w-]{22}$/);
		assert.match(datos.enlaceGestion, /^https:\/\/montca\.test\/es\/inscripcio\/gestio\/#g=[\w-]{22}$/);
		// Sin plantilla de C1 y C4 no sale ningún correo: la respuesta lo dice y las filas quedan pendientes.
		assert.equal(datos.avisoCorreo, true);

		assert.equal(ejecutarSql("select estado_equipo from (select inscripciones.estado_equipo(id) as estado_equipo from inscripciones.equipo where nombre = 'Los Rayos E2E') t"), 'creado');
		assert.equal(
			ejecutarSql("select j.es_capitan || ',' || j.estado from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = 'Los Rayos E2E'"),
			'true,inscrito_pendiente_pago',
		);
		assert.equal(
			ejecutarSql(
				"select string_agg(c.tipo || ':' || c.estado, ',' order by c.tipo) from inscripciones.correo_pendiente c " +
					"left join inscripciones.jugador j on j.id = c.jugador_id join inscripciones.equipo e on e.id = coalesce(c.equipo_id, j.equipo_id) where e.nombre = 'Los Rayos E2E'",
			),
			'C1:pendiente,C4:pendiente',
		);
		assert.equal(contador('juvenil-senior'), antes + 1, 'el contador público sube 1');
	});

	it('E1: repetir el envío con la misma clave devuelve el mismo equipo y no suma ni encola nada', async () => {
		const antes = contador('juvenil-senior');
		const filas = ejecutarSql('select count(*) from inscripciones.correo_pendiente');
		const { datos } = await llamar(
			{
				idioma: 'es',
				claveEnvio: CLAVE_JUVENIL,
				categoria: 'juvenil-senior',
				equipo: { nombre: 'Los Rayos E2E' },
				capitan: { nombre: 'Ana Pérez', fechaNacimiento: '1995-05-17', correo: 'ana.e2e@example.test', telefono: '600123456' },
				casillas: CASILLAS,
			},
			'203.0.113.21',
		);
		assert.equal(datos.reutilizado, true);
		assert.equal(contador('juvenil-senior'), antes);
		assert.equal(ejecutarSql('select count(*) from inscripciones.correo_pendiente'), filas);
	});

	it('E2: un capitán infantil/cadete crea su equipo sin guardar su fecha de nacimiento', async () => {
		const antes = contador('infantil-cadet');
		const { estado, datos } = await llamar(
			{
				idioma: 'ca',
				claveEnvio: CLAVE_INFANTIL,
				categoria: 'infantil-cadet',
				fechaNacimientoCapitan: FECHA_INFANTIL,
				equipo: { nombre: 'Els Xicotets E2E' },
				contacto: { correo: 'tutor.e2e@example.test', telefono: '600111222' },
				privacidadLeida: true,
			},
			'203.0.113.22',
		);
		assert.equal(estado, 200);
		assert.deepEqual(datos.equipo, { nombre: 'Els Xicotets E2E', categoria: 'infantil-cadet' });
		assert.match(datos.enlaceInvitacion, /^https:\/\/montca\.test\/inscripcio\/equip\/#t=/);
		assert.equal(JSON.stringify(datos).includes('2012'), false, 'la respuesta no repite la fecha');

		assert.equal(
			ejecutarSql("select contacto_correo || ',' || contacto_telefono from inscripciones.equipo where nombre = 'Els Xicotets E2E'"),
			'tutor.e2e@example.test,600111222',
		);
		assert.equal(ejecutarSql("select count(*) from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = 'Els Xicotets E2E'"), '0');
		assert.equal(
			ejecutarSql("select string_agg(c.tipo || ':' || c.estado, ',') from inscripciones.correo_pendiente c join inscripciones.equipo e on e.id = c.equipo_id where e.nombre = 'Els Xicotets E2E'"),
			'C1:pendiente',
		);
		assert.equal(contador('infantil-cadet'), antes + 1);
	});

	it('E2: ninguna tabla contiene la fecha enviada y los registros de la Function no la nombran', () => {
		const volcado = volcadoDeLaBase();
		assert.equal(volcado.includes(FECHA_INFANTIL), false, 'la fecha del capitán infantil/cadete no está en ninguna tabla');
		assert.equal(registro.join('\n').includes(FECHA_INFANTIL), false);
		assert.equal(registro.join('\n').includes('tutor.e2e@example.test'), false, 'ni el correo del tutor');
		// Sanidad: el volcado sí contiene lo que se guardó, así que la búsqueda anterior no es vacía.
		assert.equal(volcado.includes('Els Xicotets E2E'), true);
	});

	it('el cuarto equipo nuevo en una hora desde la misma IP da limite_intentos (FR-106)', async () => {
		const ip = '203.0.113.23';
		const nuevo = (i: number) => ({
			idioma: 'ca',
			claveEnvio: `00000000-0000-4000-8000-00000000000${i}`,
			categoria: 'infantil-cadet',
			fechaNacimientoCapitan: FECHA_INFANTIL,
			equipo: { nombre: `Equip ${i}` },
			contacto: { correo: `t${i}@example.test`, telefono: '600111222' },
			privacidadLeida: true,
		});
		// La categoría tiene 8 plazas: la semilla ocupa 1 y E2 otra; caben los tres de este test.
		for (const i of [1, 2, 3]) {
			assert.equal((await llamar(nuevo(i), ip)).estado, 200);
		}
		const cuarto = await llamar(nuevo(4), ip);
		assert.equal(cuarto.estado, 429);
		assert.equal(cuarto.datos.error, 'limite_intentos');
		assert.ok(cuarto.datos.reintentarEnSegundos > 0);
		// El rechazo no deja ningún equipo a medias.
		assert.equal(ejecutarSql("select count(*) from inscripciones.equipo where nombre = 'Equip 4'"), '0');
	});
});
