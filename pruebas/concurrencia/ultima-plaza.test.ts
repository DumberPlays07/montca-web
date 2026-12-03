/**
 * Concurrencia de la última plaza (SC-003, plan §3, research R2 y R12).
 *
 * Lanza 20 llamadas a la vez contra la base local y comprueba el resultado **exacto**: si sale 2 donde
 * debe salir 1, es un fallo de bloqueo en la RPC, no un test mal escrito. Va en `pruebas/` y no en
 * `npm test` porque necesita la pila local de Supabase (`npm run test:e2e`).
 *
 * T046 deja la estructura de la tabla del plan con cada escenario como `todo`: un `todo` no falla ni
 * cuenta como hecho. Cada historia rellena el suyo cuando existe la RPC que prueba, y hasta entonces
 * `tasks.md` lo deja sin marcar:
 *
 *   | Escenario                                                        | Tarea |
 *   | ---------------------------------------------------------------- | ----- |
 *   | 20 crear_equipo, 1 plaza libre → 1 éxito y 19 categoria_completa | T050  |
 *   | 20 crear_equipo con el mismo nombre → 1 éxito                    | T050  |
 *   | el mismo envío 5 veces con la misma clave_envio → 1 equipo       | T050  |
 *   | 20 inscribir_jugador_adulto, 1 plaza → 1 éxito y 19 equipo_completo | T105 |
 *   | 20 altas del mismo jugador en equipos distintos → 1 y 19 jugador_duplicado | T097 |
 *   | 2 verificar_inscripcion para la última plaza → 1 inscrito y 1 equipo_completo | T135 |
 *   | una sustitución y la verificación del mismo menor a la vez       | T135  |
 *
 * Cómo se escribe cada uno (para que todos se parezcan):
 *   1. `await reiniciarBase()` una vez, en `before`.
 *   2. Dejar la base en el punto de partida con SQL (`ejecutarSql`, por ejemplo bajando `max_equipos`
 *      de la categoría a 1) o con las propias RPC. Nunca se mueve el reloj: `moverFecha` mueve fechas de datos.
 *   3. `lanzarSimultaneas(20, (i) => repositorioLocal().crear_equipo({ ... nombre y clave_envio propios ... }))`.
 *   4. Contar por código: `resultados.filter((r) => !(r instanceof Error) && r.ok).length === 1` y
 *      `resultados.filter((r) => !(r instanceof Error) && !r.ok && r.error === 'categoria_completa').length === 19`.
 *      Un `Error` en la lista es un fallo de red o de la base, y debe hacer fallar el test.
 *   5. Comprobar también el estado final en la base con un `SELECT`, no solo las respuestas.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, it } from 'node:test';
import type { ResultadoRpc } from '../../src/lib/inscripciones/repositorio.ts';
import { ejecutarSql, lanzarSimultaneas, reiniciarBase, repositorioLocal } from '../utilidades.ts';

/** Las llamadas simultáneas de cada escenario (SC-003). */
export const LLAMADAS_SIMULTANEAS = 20;

const TORNEO = 'torneig-nadal-2026';

/** Las respuestas de las llamadas que no han fallado por red o por la base (un `Error` hace fallar el test). */
function respuestas(resultados: Array<ResultadoRpc | Error>): ResultadoRpc[] {
	const errores = resultados.filter((resultado): resultado is Error => resultado instanceof Error);
	assert.deepEqual(errores.map((error) => error.message), [], 'ninguna llamada puede acabar en un error de red o de la base');
	return resultados as ResultadoRpc[];
}

function contarPorCodigo(resultados: ResultadoRpc[], error: string): number {
	return resultados.filter((resultado) => !resultado.ok && resultado.error === error).length;
}

/** Parámetros de `crear_equipo` de un capitán juvenil/sénior propio de la llamada `i` (nombre, correo y clave distintos). */
function parametrosJuvenil(i: number, nombre = `Equipo ${i}`): Record<string, unknown> {
	const casilla = (codigo: string, obligatoria: boolean) => ({
		codigo,
		id_texto: `${codigo}-v1`,
		idioma: 'es',
		texto: `Texto ${codigo}`,
		sha256: `hash-${codigo}`,
		obligatoria,
		aceptada: obligatoria,
	});
	return {
		p_torneo: TORNEO,
		p_categoria: 'juvenil-senior',
		p_nombre: nombre,
		p_nombre_norm: nombre.toLowerCase(),
		p_correo: `capitan${i}@example.test`,
		p_telefono: '600000000',
		p_idioma: 'es',
		p_clave_envio: randomUUID(),
		p_capitan: {
			nombre: `Capitan ${i}`,
			fecha_nacimiento: '1990-01-01',
			identidad_norm: `capitan ${i}|1990-01-01`,
			correo_norm: `capitan${i}@example.test`,
			emergencia_nombre: null,
			emergencia_telefono: null,
			casillas: [
				casilla('normas', true),
				casilla('aptitud', true),
				casilla('proteccion_datos', true),
				casilla('imagen', false),
				casilla('info_actividades', false),
			],
		},
	};
}

function parametrosInfantil(nombre: string, clave: string = randomUUID()): Record<string, unknown> {
	return {
		p_torneo: TORNEO,
		p_categoria: 'infantil-cadet',
		p_nombre: nombre,
		p_nombre_norm: nombre.toLowerCase(),
		p_correo: 'tutor@example.test',
		p_telefono: '600000000',
		p_idioma: 'ca',
		p_clave_envio: clave,
	};
}

function limpiarEquipos(): void {
	ejecutarSql('delete from inscripciones.equipo');
}

/** Un equipo juvenil/sénior sin capitán (solo C1): `crear_equipo` con `p_capitan` nulo. Devuelve su token de invitación. */
async function crearEquipoJuvenil(nombre: string): Promise<string> {
	const repositorio = repositorioLocal();
	const resultado = await repositorio.crear_equipo({
		p_torneo: TORNEO,
		p_categoria: 'juvenil-senior',
		p_nombre: nombre,
		p_nombre_norm: nombre.toLowerCase(),
		p_correo: 'contacto@example.test',
		p_telefono: '600000000',
		p_idioma: 'es',
		p_clave_envio: randomUUID(),
	});
	assert.equal(resultado.ok, true, `el equipo «${nombre}» se crea`);
	return String(resultado.ok ? resultado.token_invitacion : '');
}

/** Parámetros de `inscribir_jugador_adulto` del jugador `jugador` en el equipo del token; cada llamada lleva su `clave_envio`. */
function parametrosAdulto(token: string, jugador: { nombre: string; fecha: string; correo: string }): Record<string, unknown> {
	const casilla = (codigo: string, obligatoria: boolean) => ({
		codigo,
		id_texto: `${codigo}-v1`,
		idioma: 'es',
		texto: `Texto ${codigo}`,
		sha256: `hash-${codigo}`,
		obligatoria,
		aceptada: obligatoria,
	});
	return {
		p_token: token,
		p_idioma: 'es',
		p_clave_envio: randomUUID(),
		p_jugador: {
			nombre: jugador.nombre,
			fecha_nacimiento: jugador.fecha,
			identidad_norm: `${jugador.nombre.toLowerCase()}|${jugador.fecha}`,
			correo: jugador.correo,
			correo_norm: jugador.correo.toLowerCase(),
			telefono: '600111222',
			emergencia_nombre: null,
			emergencia_telefono: null,
			casillas: [
				casilla('normas', true),
				casilla('aptitud', true),
				casilla('proteccion_datos', true),
				casilla('imagen', false),
				casilla('info_actividades', false),
			],
		},
	};
}

describe('Concurrencia de la última plaza (SC-003)', () => {
	before(async () => {
		await reiniciarBase();
	});

	describe('crear equipo (T050)', () => {
		it('20 crear_equipo en una categoría con 1 plaza libre: 1 éxito y 19 categoria_completa', async () => {
			limpiarEquipos();
			ejecutarSql("update inscripciones.categoria_torneo set max_equipos = 1 where categoria = 'juvenil-senior'");
			try {
				const repositorio = repositorioLocal();
				const resultados = respuestas(
					await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) => repositorio.crear_equipo(parametrosJuvenil(i))),
				);
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'categoria_completa'), LLAMADAS_SIMULTANEAS - 1);
				assert.equal(ejecutarSql("select count(*) from inscripciones.equipo where categoria = 'juvenil-senior'"), '1');
				assert.equal(ejecutarSql('select count(*) from inscripciones.jugador'), '1', 'solo el capitán del equipo que entró');
				// Caso 12 de plazas-publica.md (T168): el recuento público tampoco pasa del máximo.
				assert.equal(ejecutarSql("select equipos_actuales from public.plazas_por_categoria where categoria = 'juvenil-senior'"), '1');
			} finally {
				ejecutarSql("update inscripciones.categoria_torneo set max_equipos = 6 where categoria = 'juvenil-senior'");
			}
		});

		it('20 crear_equipo con el mismo nombre (en las dos categorías): 1 éxito', async () => {
			limpiarEquipos();
			const repositorio = repositorioLocal();
			// Mitad en cada categoría: las dos categorías se bloquean por separado, así que solo el índice único
			// de (torneo, nombre_norm) evita el segundo equipo; la RPC lo tiene que contar como nombre_repetido.
			const resultados = respuestas(
				await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) =>
					i % 2 === 0 ? repositorio.crear_equipo(parametrosJuvenil(i, 'Los Gemelos')) : repositorio.crear_equipo(parametrosInfantil('Los Gemelos')),
				),
			);
			assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
			assert.equal(contarPorCodigo(resultados, 'nombre_repetido'), LLAMADAS_SIMULTANEAS - 1);
			assert.equal(ejecutarSql("select count(*) from inscripciones.equipo where nombre_norm = 'los gemelos'"), '1');
		});

		it('el mismo envío 5 veces con la misma clave_envio: 1 equipo y un solo correo', async () => {
			limpiarEquipos();
			const repositorio = repositorioLocal();
			const clave = randomUUID();
			const resultados = respuestas(
				await lanzarSimultaneas(5, () => repositorio.crear_equipo(parametrosInfantil('Doble Clic', clave))),
			);
			assert.equal(resultados.every((resultado) => resultado.ok), true, 'todas las respuestas son un éxito');
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.reutilizado === false).length, 1);
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.reutilizado === true).length, 4);
			assert.equal(new Set(resultados.map((resultado) => (resultado.ok ? resultado.codigo : ''))).size, 1, 'todas devuelven el mismo código');
			assert.equal(ejecutarSql("select count(*) from inscripciones.equipo where nombre_norm = 'doble clic'"), '1');
			assert.equal(ejecutarSql('select count(*) from inscripciones.correo_pendiente'), '1', 'un solo C1 en la cola');
			const correosDevueltos = resultados.flatMap((resultado) => (resultado.ok ? (resultado.correos as unknown[]) : []));
			assert.equal(correosDevueltos.length, 1, 'solo una respuesta lleva el correo que despachar');
		});
	});

	describe('unirse a un equipo (T105)', () => {
		it('20 inscribir_jugador_adulto en un equipo con 1 plaza libre: 1 éxito y 19 equipo_completo', async () => {
			limpiarEquipos();
			const token = await crearEquipoJuvenil('Los Ultimos');
			// Tope de 5 jugadores (el mínimo de la categoría) y 4 ya inscritos: queda una sola plaza. Las 20 personas son distintas, así que solo el cupo las separa.
			ejecutarSql("update inscripciones.categoria_torneo set max_jugadores = 5 where categoria = 'juvenil-senior'");
			try {
				const repositorio = repositorioLocal();
				for (const i of [1, 2, 3, 4]) {
					const previo = await repositorio.inscribir_jugador_adulto(
						parametrosAdulto(token, { nombre: `Previo ${i}`, fecha: '1990-01-01', correo: `previo${i}@example.test` }),
					);
					assert.equal(previo.ok, true, `el jugador previo ${i} se inscribe`);
				}
				const resultados = respuestas(
					await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) =>
						repositorio.inscribir_jugador_adulto(
							parametrosAdulto(token, { nombre: `Jugador ${i}`, fecha: '1995-05-05', correo: `jugador${i}@example.test` }),
						),
					),
				);
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'equipo_completo'), LLAMADAS_SIMULTANEAS - 1);
				assert.equal(ejecutarSql('select count(*) from inscripciones.jugador'), '5', 'cuatro previos y el que entró');
				assert.equal(
					ejecutarSql("select count(*) from inscripciones.correo_pendiente where tipo = 'C4'"),
					'5',
					'un C4 por jugador que entró, ninguno por los rechazados',
				);
			} finally {
				ejecutarSql("update inscripciones.categoria_torneo set max_jugadores = 12 where categoria = 'juvenil-senior'");
			}
		});

		it('el mismo envío (misma clave_envio) 5 veces a la vez: 1 jugador y un solo C4', async () => {
			limpiarEquipos();
			const token = await crearEquipoJuvenil('Doble Clic Adulto');
			const parametros = parametrosAdulto(token, { nombre: 'Doble Clic', fecha: '1992-02-02', correo: 'doble@example.test' });
			const repositorio = repositorioLocal();
			const resultados = respuestas(await lanzarSimultaneas(5, () => repositorio.inscribir_jugador_adulto(parametros)));
			assert.equal(resultados.every((resultado) => resultado.ok), true, 'todas las respuestas son un éxito');
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.reutilizado === false).length, 1);
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.reutilizado === true).length, 4);
			assert.equal(ejecutarSql('select count(*) from inscripciones.jugador'), '1');
			assert.equal(ejecutarSql("select count(*) from inscripciones.correo_pendiente where tipo = 'C4'"), '1');
		});
	});

	describe('jugador único (T097)', () => {
		const EQUIPOS = LLAMADAS_SIMULTANEAS;

		/** 20 equipos juvenil/sénior, cada uno con su token: caben porque se sube el tope de equipos de la categoría. */
		async function veinteEquipos(): Promise<string[]> {
			limpiarEquipos();
			ejecutarSql("update inscripciones.categoria_torneo set max_equipos = 30 where categoria = 'juvenil-senior'");
			const tokens: string[] = [];
			for (let i = 0; i < EQUIPOS; i++) {
				tokens.push(await crearEquipoJuvenil(`Equipo ${i}`));
			}
			return tokens;
		}

		function restaurarTope(): void {
			ejecutarSql("update inscripciones.categoria_torneo set max_equipos = 6 where categoria = 'juvenil-senior'");
		}

		it('20 altas del mismo jugador en equipos distintos: 1 éxito y 19 jugador_duplicado', async () => {
			const tokens = await veinteEquipos();
			try {
				const repositorio = repositorioLocal();
				const resultados = respuestas(
					await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) =>
						repositorio.inscribir_jugador_adulto(
							parametrosAdulto(tokens[i], { nombre: 'Ana Pérez', fecha: '1995-03-01', correo: 'ana@example.test' }),
						),
					),
				);
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'jugador_duplicado'), LLAMADAS_SIMULTANEAS - 1);
				assert.equal(ejecutarSql("select count(*) from inscripciones.jugador where nombre_completo = 'Ana Pérez'"), '1');
				assert.equal(ejecutarSql("select count(*) from inscripciones.correo_pendiente where tipo = 'C4'"), '1');
				assert.equal(ejecutarSql('select count(*) from inscripciones.jugador_consentimiento'), '5', 'solo las casillas del que entró');
			} finally {
				restaurarTope();
			}
		});

		it('20 altas con el mismo nombre y fecha y correos distintos: 1 éxito y 19 jugador_duplicado (el índice de la identidad)', async () => {
			const tokens = await veinteEquipos();
			try {
				const repositorio = repositorioLocal();
				const resultados = respuestas(
					await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) =>
						repositorio.inscribir_jugador_adulto(
							parametrosAdulto(tokens[i], { nombre: 'Berta Ruiz', fecha: '1996-06-06', correo: `berta${i}@example.test` }),
						),
					),
				);
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'jugador_duplicado'), LLAMADAS_SIMULTANEAS - 1);
				assert.equal(ejecutarSql("select count(*) from inscripciones.jugador where nombre_completo = 'Berta Ruiz'"), '1');
			} finally {
				restaurarTope();
			}
		});

		it('20 altas con el mismo correo y personas distintas: 1 éxito y 19 jugador_duplicado (O4, el índice del correo)', async () => {
			const tokens = await veinteEquipos();
			try {
				const repositorio = repositorioLocal();
				const resultados = respuestas(
					await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, (i) =>
						repositorio.inscribir_jugador_adulto(
							parametrosAdulto(tokens[i], { nombre: `Persona ${i}`, fecha: '1997-07-07', correo: 'compartido@example.test' }),
						),
					),
				);
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'jugador_duplicado'), LLAMADAS_SIMULTANEAS - 1);
				assert.equal(ejecutarSql("select count(*) from inscripciones.jugador where correo_norm = 'compartido@example.test'"), '1');
			} finally {
				restaurarTope();
			}
		});
	});

	describe('formulario del tutor (T107)', () => {
		/** Un equipo infantil/cadete y los parámetros de `inscribir_menor` del mismo menor. */
		async function equipoInfantil(): Promise<string> {
			limpiarEquipos();
			const resultado = await repositorioLocal().crear_equipo(parametrosInfantil('Els Simultanis'));
			assert.equal(resultado.ok, true);
			return String(resultado.ok ? resultado.token_invitacion : '');
		}

		function parametrosMenor(token: string, clave: string = randomUUID()): Record<string, unknown> {
			return {
				p_idioma: 'es',
				p_clave_envio: clave,
				p_menor: { nombre: 'Menor Simultaneo', fecha_nacimiento: '2012-03-01', identidad_norm: 'menor simultaneo|2012-03-01' },
				p_tutor: { nombre: 'Tutora de Prueba', dni: '00000000T', fecha_nacimiento: '1985-05-05', correo: 'tutora@example.test', telefono: '600111222', relacion: 'madre' },
				p_casillas: ['A1', 'A2', 'A3', 'A5'].map((codigo) => ({ codigo, id_texto: codigo, idioma: 'es', texto: codigo, sha256: codigo, obligatoria: true, aceptada: true })),
				p_version_privacidad: 'privacidad-v1',
				p_codigo_hash: 'hash',
				p_token: token,
			};
		}

		const FILAS = `select (select count(*) from inscripciones.jugador) || ' ' || (select count(*) from inscripciones.tutor)
			|| ' ' || (select count(*) from inscripciones.verificacion) || ' ' || (select count(*) from inscripciones.autorizacion_pendiente)
			|| ' ' || (select count(*) from inscripciones.correo_pendiente where tipo = 'C2')`;

		it('20 envíos simultáneos del mismo menor: queda una sola inscripción pendiente', async () => {
			const token = await equipoInfantil();
			const repositorio = repositorioLocal();
			const resultados = respuestas(await lanzarSimultaneas(LLAMADAS_SIMULTANEAS, () => repositorio.inscribir_menor(parametrosMenor(token))));
			assert.equal(resultados.filter((resultado) => resultado.ok).length, LLAMADAS_SIMULTANEAS, 'ninguno falla: cada uno sustituye al anterior');
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.sustituida === false).length, 1);
			assert.equal(ejecutarSql(FILAS), '1 1 1 1 1');
		});

		it('el mismo envío (misma clave_envio) 5 veces a la vez: 1 inscripción y un solo C2', async () => {
			const token = await equipoInfantil();
			const parametros = parametrosMenor(token);
			const repositorio = repositorioLocal();
			const resultados = respuestas(await lanzarSimultaneas(5, () => repositorio.inscribir_menor(parametros)));
			assert.equal(resultados.every((resultado) => resultado.ok), true);
			assert.equal(resultados.filter((resultado) => resultado.ok && resultado.reutilizado === true).length, 4);
			assert.equal(resultados.flatMap((resultado) => (resultado.ok ? (resultado.correos as unknown[]) : [])).length, 1);
			assert.equal(ejecutarSql(FILAS), '1 1 1 1 1');
		});
	});

	describe('verificación del tutor (T135)', () => {
		/** Cuántas veces se repite el cruce de sustitución y verificación: la ventana de una carrera es estrecha. */
		const RONDAS = 25;

		async function equipoInfantil(nombre: string): Promise<string> {
			const resultado = await repositorioLocal().crear_equipo(parametrosInfantil(nombre));
			assert.equal(resultado.ok, true, `el equipo «${nombre}» se crea`);
			return String(resultado.ok ? resultado.token_invitacion : '');
		}

		function parametrosMenor(token: string, menor: string): Record<string, unknown> {
			return {
				p_idioma: 'es',
				p_clave_envio: randomUUID(),
				p_menor: { nombre: menor, fecha_nacimiento: '2012-03-01', identidad_norm: `${menor.toLowerCase()}|2012-03-01` },
				p_tutor: { nombre: 'Tutora de Prueba', dni: '00000000T', fecha_nacimiento: '1985-05-05', correo: 'tutora@example.test', telefono: '600111222', relacion: 'madre' },
				p_casillas: ['A1', 'A2', 'A3', 'A5'].map((codigo) => ({ codigo, id_texto: codigo, idioma: 'es', texto: codigo, sha256: codigo, obligatoria: true, aceptada: true })),
				p_version_privacidad: 'privacidad-v1',
				p_codigo_hash: 'hash',
				p_token: token,
			};
		}

		/** Un menor pendiente. Devuelve su token de reanudación. */
		async function pendiente(token: string, menor: string): Promise<string> {
			const resultado = await repositorioLocal().inscribir_menor(parametrosMenor(token, menor));
			assert.equal(resultado.ok, true, `«${menor}» queda pendiente`);
			return String(resultado.ok ? resultado.token_reanudacion : '');
		}

		const verificar = (token: string) => repositorioLocal().verificar_inscripcion({ p_token_reanudacion: token, p_codigo_hash: 'hash' });

		it('2 verificar_inscripcion de dos menores para la última plaza: 1 inscrito y el otro equipo_completo con sus datos borrados', async () => {
			limpiarEquipos();
			const token = await equipoInfantil('Els Dos Ultims');
			ejecutarSql("update inscripciones.categoria_torneo set max_jugadores = 5 where categoria = 'infantil-cadet'");
			try {
				ejecutarSql(
					`insert into inscripciones.jugador
					   (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
					 select e.id, e.torneo, 'Relleno ' || n, date '2012-01-01', 'relleno ' || n, 'relleno' || n || '@example.test',
					        'relleno' || n || '@example.test', 'inscrito_pendiente_pago', 'es', gen_random_uuid()
					   from inscripciones.equipo e, generate_series(1, 4) n`,
				);
				const tokens = [await pendiente(token, 'Menor Primero'), await pendiente(token, 'Menor Segundo')];
				const resultados = respuestas(await lanzarSimultaneas(2, (i) => verificar(tokens[i])));
				assert.equal(resultados.filter((resultado) => resultado.ok).length, 1);
				assert.equal(contarPorCodigo(resultados, 'equipo_completo'), 1);
				assert.equal(ejecutarSql("select count(*) from inscripciones.jugador where estado = 'inscrito_pendiente_pago'"), '5');
				assert.equal(
					ejecutarSql(`select (select count(*) from inscripciones.jugador where nombre_completo like 'Menor %')
						|| ' ' || (select count(*) from inscripciones.tutor) || ' ' || (select count(*) from inscripciones.verificacion)
						|| ' ' || (select count(*) from inscripciones.autorizacion_pendiente)
						|| ' ' || (select count(*) from inscripciones.correo_pendiente where tipo = 'C5')`),
					'1 1 0 0 1',
					'del que no entró no queda nada',
				);
			} finally {
				ejecutarSql("update inscripciones.categoria_torneo set max_jugadores = 10 where categoria = 'infantil-cadet'");
			}
		});

		it('una sustitución (inscribir_menor) y la verificación del pendiente del mismo menor a la vez: nunca quedan un inscrito y un pendiente', async () => {
			limpiarEquipos();
			// La sustitución va a OTRO equipo: así el bloqueo del equipo no las ordena y solo queda el de la identidad.
			const propio = await equipoInfantil('Els Propis');
			const otro = await equipoInfantil('Els Forans');
			const repositorio = repositorioLocal();
			for (let ronda = 0; ronda < RONDAS; ronda++) {
				const menor = `Menor Cruce ${ronda}`;
				const token = await pendiente(propio, menor);
				ejecutarSql("delete from inscripciones.jugador where nombre_completo <> :'menor'", { menor });
				const resultados = respuestas(
					await lanzarSimultaneas(2, (i) => (i === ronda % 2 ? verificar(token) : repositorio.inscribir_menor(parametrosMenor(otro, menor)))),
				);
				assert.equal(
					ejecutarSql("select count(*) from inscripciones.jugador where nombre_completo = :'menor'", { menor }),
					'1',
					`ronda ${ronda}: queda una sola inscripción del menor`,
				);
				// O se verificó antes (y el envío nuevo es un duplicado) o se sustituyó antes (y el enlace ya no vale).
				const errores = resultados.flatMap((resultado) => (resultado.ok ? [] : [resultado.error]));
				assert.equal(errores.length, 1, `ronda ${ronda}: ${JSON.stringify(resultados)}`);
				assert.ok(['jugador_duplicado', 'enlace_no_valido'].includes(errores[0]), `ronda ${ronda}: ${errores[0]}`);
			}
		});
	});
});
