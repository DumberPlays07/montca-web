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
import { before, describe, it } from 'node:test';
import { reiniciarBase } from '../utilidades.ts';

/** Las llamadas simultáneas de cada escenario (SC-003). */
export const LLAMADAS_SIMULTANEAS = 20;

describe('Concurrencia de la última plaza (SC-003)', () => {
	before(async () => {
		await reiniciarBase();
	});

	describe('crear equipo (T050)', () => {
		it.todo('20 crear_equipo en una categoría con 1 plaza libre: 1 éxito y 19 categoria_completa');
		it.todo('20 crear_equipo con el mismo nombre: 1 éxito');
		it.todo('el mismo envío 5 veces con la misma clave_envio: 1 equipo y un solo correo');
	});

	describe('unirse a un equipo (T105)', () => {
		it.todo('20 inscribir_jugador_adulto en un equipo con 1 plaza: 1 éxito y 19 equipo_completo');
	});

	describe('jugador único (T097)', () => {
		it.todo('20 altas del mismo jugador en equipos distintos: 1 éxito y 19 jugador_duplicado');
	});

	describe('verificación del tutor (T135)', () => {
		it.todo('2 verificar_inscripcion de dos menores para la última plaza: 1 inscrito y el otro equipo_completo con sus datos borrados');
		it.todo('una sustitución (inscribir_menor) y la verificación del pendiente del mismo menor a la vez: nunca quedan un inscrito y un pendiente');
	});
});
