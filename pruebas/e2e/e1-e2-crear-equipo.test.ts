/**
 * E1 y E2 (T061, plan §4): crear un equipo de cada categoría contra la base local, llamando al handler real
 * de `netlify/functions/api-publica.mts` con una `Request`. Sin navegador.
 *
 * - E1: capitán juvenil/sénior. Equipo `creado`, capitán `inscrito_pendiente_pago`, correos C1 y C4 encolados
 *   y el contador público de equipos sube 1.
 * - E2: capitán infantil/cadete. Solo C1 (al tutor), y **ninguna tabla contiene la fecha de nacimiento enviada**
 *   ni los registros de la Function la nombran.
 *
 * Con el handler real, C1 y C4 salen al momento (quedan `enviado`) y la respuesta no lleva `avisoCorreo`. El
 * contenido de C1 y de C4 (T074, T143) y el fallo del proveedor se comprueban con el mismo caso de uso y un
 * proveedor en memoria que la prueba puede leer (el handler monta uno nuevo en cada petición).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import { manejarApiPublica } from '../../src/lib/inscripciones/api-publica.ts';
import { casoCrearEquipo } from '../../src/lib/inscripciones/casos-de-uso/crear-equipo.ts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { reintentarCorreosPendientes } from '../../src/lib/inscripciones/tareas-programadas.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, proveedorMemoria, reiniciarBase, sinValoresAleatorios, type ValoresDeEquipo } from '../utilidades.ts';

const FECHA_INFANTIL = '2012-03-14';
/** El año y la fecha en los formatos en que podría filtrarse en una respuesta o en un correo. */
const RASTROS_DE_LA_FECHA = ['2012', FECHA_INFANTIL, '14/03/2012', '14-03-2012'];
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
		// C1 y C4 salieron: no hay nada que avisar.
		assert.equal(datos.avisoCorreo, undefined);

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
			'C1:enviado,C4:enviado',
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
		const respuestaSinAzar = sinValoresAleatorios(JSON.stringify(datos), datos as ValoresDeEquipo);
		for (const rastro of RASTROS_DE_LA_FECHA) {
			assert.equal(respuestaSinAzar.includes(rastro), false, `la respuesta no repite la fecha («${rastro}»)`);
		}

		assert.equal(
			ejecutarSql("select contacto_correo || ',' || contacto_telefono from inscripciones.equipo where nombre = 'Els Xicotets E2E'"),
			'tutor.e2e@example.test,600111222',
		);
		assert.equal(ejecutarSql("select count(*) from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = 'Els Xicotets E2E'"), '0');
		assert.equal(
			ejecutarSql("select string_agg(c.tipo || ':' || c.estado, ',') from inscripciones.correo_pendiente c join inscripciones.equipo e on e.id = c.equipo_id where e.nombre = 'Els Xicotets E2E'"),
			'C1:enviado',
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

	// --- C1 (US3, T074): el contenido del correo y el fallo del proveedor ---------------------------------

	/** Como `llamar`, pero con un proveedor en memoria que la prueba puede leer. */
	async function llamarConProveedor(
		proveedor: ReturnType<typeof proveedorMemoria>,
		cuerpo: object,
		ip: string,
	): Promise<{ estado: number; datos: Record<string, any> }> {
		const caso = casoCrearEquipo({
			textosLegales: leerTextosLegales(textosLegalesGenerados),
			torneo: TORNEO_ACTUAL,
			origen: 'https://montca.test',
			proveedor,
		});
		const respuesta = await manejarApiPublica(crearPeticion('/api/equipos', cuerpo), { ip }, { entorno: process.env, casos: { equipos: caso } });
		return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
	}

	function grupos(codigo: string): string {
		return `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
	}

	/** El importe del torneo en la base, escrito como en el correo. */
	function importeDelTorneo(): string {
		return `${Number(ejecutarSql("select importe_centimos from inscripciones.torneo where id = :'torneo'", { torneo: TORNEO_ACTUAL })) / 100} €`;
	}

	it('E1: C1 al capitán lleva el equipo, la categoría, el enlace, el código y el enlace de gestión (US3)', async () => {
		const proveedor = proveedorMemoria();
		const { estado, datos } = await llamarConProveedor(
			proveedor,
			{
				idioma: 'es',
				claveEnvio: '3f6a1c0e-7d52-4b8a-9e14-2c5d8f0a1b73',
				categoria: 'juvenil-senior',
				equipo: { nombre: 'Los Halcones E2E' },
				capitan: { nombre: 'Luis Gil', fechaNacimiento: '1994-02-08', correo: 'halcon.e2e@example.test', telefono: '600777888' },
				casillas: CASILLAS,
			},
			'203.0.113.31',
		);
		assert.equal(estado, 200);
		assert.equal(datos.avisoCorreo, undefined, 'C1 salió de verdad: la confirmación no avisa de ningún fallo');

		assert.equal(proveedor.enviados.length, 2, 'C1 y C4');
		const [c1, c4] = proveedor.enviados;
		// C4 (T143): al capitán, con el concepto exacto, el importe del torneo y el IBAN de la configuración.
		assert.equal(c4.para, 'halcon.e2e@example.test');
		assert.equal(c4.asunto, 'Cómo pagar la inscripción');
		for (const dato of ['Concepto: Los Halcones E2E - Luis Gil', `Importe: ${importeDelTorneo()}`, 'IBAN: IBAN-DE-PRUEBA']) {
			assert.ok(c4.texto.split('\n').includes(dato), dato);
		}
		assert.equal(c1.para, 'halcon.e2e@example.test');
		assert.equal(c1.asunto, 'Equipo creado: Los Halcones E2E');
		assert.ok(!c1.asunto.replace(/\D/g, '').includes(datos.codigo), 'el código no va en el asunto');
		assert.match(datos.enlaceInvitacion, /^https:\/\/montca\.test\/es\/inscripcio\/equip\/#t=[\w-]{22}$/);
		for (const cuerpo of [c1.texto, c1.html]) {
			assert.ok(cuerpo.includes('Los Halcones E2E'));
			assert.ok(cuerpo.includes('Juvenil/Sénior'));
			assert.ok(cuerpo.includes(grupos(datos.codigo)), 'el código, en dos grupos de tres');
			assert.ok(cuerpo.includes(datos.enlaceInvitacion));
			assert.ok(cuerpo.includes(datos.enlaceGestion));
		}
		assert.ok(!c1.html.includes('data-boton'), 'juvenil/sénior: sin botón de «inscribir al capitán»');
		assert.equal(
			ejecutarSql("select string_agg(c.tipo || ':' || c.estado, ',' order by c.tipo) from inscripciones.correo_pendiente c left join inscripciones.jugador j on j.id = c.jugador_id join inscripciones.equipo e on e.id = coalesce(c.equipo_id, j.equipo_id) where e.nombre = 'Los Halcones E2E'"),
			'C1:enviado,C4:enviado',
		);
	});

	it('E2: C1 al tutor avisa de que el capitán no está inscrito y le da el enlace para inscribirlo, sin la fecha (US3)', async () => {
		const proveedor = proveedorMemoria();
		const { estado, datos } = await llamarConProveedor(
			proveedor,
			{
				idioma: 'ca',
				claveEnvio: '9d2e4b61-0f8c-4a37-b5e9-6c1a7d3f2e84',
				categoria: 'infantil-cadet',
				fechaNacimientoCapitan: FECHA_INFANTIL,
				equipo: { nombre: 'Els Petits E2E' },
				contacto: { correo: 'tutor2.e2e@example.test', telefono: '600333444' },
				privacidadLeida: true,
			},
			'203.0.113.32',
		);
		assert.equal(estado, 200);
		assert.equal(datos.avisoCorreo, undefined);
		assert.equal(proveedor.enviados.length, 1, 'infantil/cadete: solo C1');
		const [c1] = proveedor.enviados;
		assert.equal(c1.para, 'tutor2.e2e@example.test');
		assert.equal(c1.asunto, 'Equip creat: Els Petits E2E');
		for (const cuerpo of [c1.texto, c1.html]) {
			assert.ok(cuerpo.includes('Infantil/Cadet'));
			assert.ok(cuerpo.includes('El capità encara no està inscrit.'));
			assert.ok(cuerpo.includes('Inscriure el capità'));
			assert.ok(cuerpo.includes(grupos(datos.codigo)));
			assert.ok(cuerpo.includes(datos.enlaceInvitacion));
			assert.ok(cuerpo.includes(datos.enlaceGestion));
			const cuerpoSinAzar = sinValoresAleatorios(cuerpo, datos as ValoresDeEquipo);
			for (const rastro of RASTROS_DE_LA_FECHA) {
				assert.equal(cuerpoSinAzar.includes(rastro), false, `ni la fecha ni el año del capitán («${rastro}»)`);
			}
		}
		assert.match(c1.html, new RegExp(`<a href="${datos.enlaceInvitacion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" data-boton="principal"`));
	});

	describe('con el proveedor de correo fallando (FR-024, US3 crit. 8)', () => {
		const NOMBRE = 'Els Fallits E2E';
		const CORREO_CAPITAN = 'fallido.e2e@example.test';
		let respuesta: Record<string, any>;

		function filaC1(): string {
			return ejecutarSql(
				"select c.estado || ',' || c.intentos || ',' || coalesce(c.error, '') || ',' || (c.proximo_intento_en > now() + interval '4 minutes')::text || ',' || (c.reservado_hasta is null)::text " +
					`from inscripciones.correo_pendiente c join inscripciones.equipo e on e.id = c.equipo_id where e.nombre = '${NOMBRE}' and c.tipo = 'C1'`,
			);
		}

		function filaC4(): string {
			return ejecutarSql(
				"select c.estado || ',' || c.intentos || ',' || (c.reservado_hasta is null)::text from inscripciones.correo_pendiente c " +
					`join inscripciones.jugador j on j.id = c.jugador_id join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = '${NOMBRE}' and c.tipo = 'C4'`,
			);
		}

		it('el equipo se crea, la respuesta es 200 con avisoCorreo y la fila de C1 queda pendiente de reintento', async () => {
			const proveedor = proveedorMemoria();
			proveedor.preparar({ ok: false, codigo: 'proveedor_fallo', reintentable: true });
			const { estado, datos } = await llamarConProveedor(
				proveedor,
				{
					idioma: 'es',
					claveEnvio: '1a7c5e93-4d06-4f82-a1b7-8e3f9c2d0a65',
					categoria: 'juvenil-senior',
					equipo: { nombre: NOMBRE },
					capitan: { nombre: 'Rosa Vidal', fechaNacimiento: '1993-09-30', correo: CORREO_CAPITAN, telefono: '600555666' },
					casillas: CASILLAS,
				},
				'203.0.113.33',
			);
			respuesta = datos;
			assert.equal(estado, 200);
			assert.equal(datos.ok, true);
			assert.equal(datos.avisoCorreo, true, 'con el correo caído la confirmación avisa y mantiene el enlace y el código a la vista');
			assert.match(datos.codigo, /^\d{6}$/);
			assert.deepEqual(proveedor.enviados.map((correo) => correo.asunto), ['Cómo pagar la inscripción'], 'solo falla C1: C4 sale');
			assert.equal(ejecutarSql(`select count(*) from inscripciones.equipo where nombre = '${NOMBRE}'`), '1');
			// pendiente, 1 intento, el código del proveedor (sin texto libre), a reintentar en unos 5 minutos y sin reserva.
			assert.equal(filaC1(), 'pendiente,1,proveedor_fallo,true,true');
		});

		it('antes de que toque, la función programada no lo coge', async () => {
			const proveedor = proveedorMemoria();
			const resumen = await reintentarCorreosPendientes(process.env, {
				textosLegales: () => leerTextosLegales(textosLegalesGenerados),
				torneo: TORNEO_ACTUAL,
				origen: 'https://montca.test',
				proveedor,
			});
			assert.equal(resumen?.reclamados, 0);
			assert.equal(proveedor.enviados.length, 0);
		});

		it('sin IBAN, la función programada no coge C4: ni se reserva ni gasta un intento (FR-060)', async () => {
			const proveedor = proveedorMemoria();
			// El primer C4 salió al momento: se devuelve a la cola, como si no hubiera salido.
			ejecutarSql(
				"update inscripciones.correo_pendiente c set estado = 'pendiente', enviado_en = null, proximo_intento_en = now() - interval '1 minute' " +
					`from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where j.id = c.jugador_id and c.tipo = 'C4' and e.nombre = '${NOMBRE}'`,
			);
			const { IBAN_ASOCIACION: _quitado, ...sinIban } = process.env;
			const resumen = await reintentarCorreosPendientes(sinIban, {
				textosLegales: () => leerTextosLegales(textosLegalesGenerados),
				torneo: TORNEO_ACTUAL,
				origen: 'https://montca.test',
				proveedor,
			});
			assert.equal(resumen?.reclamados, 0);
			assert.equal(proveedor.enviados.length, 0);
			assert.equal(filaC4(), 'pendiente,0,true');
		});

		it('cuando toca, la función programada reintenta C1 y C4 con los datos de las tablas', async () => {
			ejecutarSql(
				`update inscripciones.correo_pendiente set proximo_intento_en = now() - interval '1 minute' where tipo = 'C1' and equipo_id = (select id from inscripciones.equipo where nombre = '${NOMBRE}')`,
			);
			const proveedor = proveedorMemoria();
			const resumen = await reintentarCorreosPendientes(process.env, {
				textosLegales: () => leerTextosLegales(textosLegalesGenerados),
				torneo: TORNEO_ACTUAL,
				origen: 'https://montca.test',
				proveedor,
			});

			assert.deepEqual(resumen, { reclamados: 2, enviados: 2, noEnviados: 0, omitidos: 0, fallo: null });
			assert.equal(proveedor.enviados.length, 2);
			const c4 = proveedor.enviados.find((correo) => correo.asunto === 'Cómo pagar la inscripción');
			assert.equal(c4?.para, CORREO_CAPITAN);
			for (const dato of [`Concepto: ${NOMBRE} - Rosa Vidal`, `Importe: ${importeDelTorneo()}`, 'IBAN: IBAN-DE-PRUEBA']) {
				assert.ok(c4?.texto.split('\n').includes(dato), dato);
			}
			const c1 = proveedor.enviados.find((correo) => correo !== c4)!;
			assert.equal(c1.para, CORREO_CAPITAN);
			assert.equal(c1.asunto, `Equipo creado: ${NOMBRE}`);
			for (const cuerpo of [c1.texto, c1.html]) {
				assert.ok(cuerpo.includes(grupos(respuesta.codigo)));
				assert.ok(cuerpo.includes(respuesta.enlaceInvitacion));
				assert.ok(cuerpo.includes(respuesta.enlaceGestion));
			}
			assert.equal(filaC1().split(',')[0], 'enviado');
			assert.equal(filaC4(), 'enviado,0,true');
		});

		it('una pasada más no vuelve a enviar lo ya enviado', async () => {
			const proveedor = proveedorMemoria();
			const resumen = await reintentarCorreosPendientes(process.env, {
				textosLegales: () => leerTextosLegales(textosLegalesGenerados),
				torneo: TORNEO_ACTUAL,
				origen: 'https://montca.test',
				proveedor,
			});
			assert.equal(resumen?.reclamados, 0);
			assert.equal(proveedor.enviados.length, 0);
		});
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
