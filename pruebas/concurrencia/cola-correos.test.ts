/**
 * Concurrencia de la cola de correos (T067, research R7): varias pasadas de la función programada a la vez
 * no se llevan nunca el mismo correo. Es lo que da `FOR UPDATE SKIP LOCKED` en `reclamar_correos`; pgTAP solo
 * puede comprobar que está escrito (una transacción no se cruza con otra), así que aquí se prueba de verdad,
 * contra la base local, con llamadas simultáneas (`npm run test:e2e`).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import type { ResultadoRpc } from '../../src/lib/inscripciones/repositorio.ts';
import { ejecutarSql, lanzarSimultaneas, reiniciarBase, repositorioLocal } from '../utilidades.ts';

const CORREOS_EN_COLA = 30;
const PASADAS_SIMULTANEAS = 10;
const CORREOS_POR_PASADA = 4;

function idsDe(respuesta: ResultadoRpc): string[] {
	assert.equal(respuesta.ok, true, 'reclamar_correos responde ok');
	return (respuesta.correos as { id: string }[]).map((correo) => correo.id);
}

describe('cola de correos · pasadas simultáneas (research R7)', () => {
	before(async () => {
		await reiniciarBase();
		// Treinta C1 vencidos, colgados del equipo de la semilla.
		ejecutarSql(
			`insert into inscripciones.correo_pendiente (tipo, equipo_id, proximo_intento_en)
			 select 'C1', (select id from inscripciones.equipo order by creado_en limit 1), now() - interval '1 minute'
			   from generate_series(1, ${CORREOS_EN_COLA})`,
		);
	});

	it('diez pasadas a la vez reclaman cada correo una sola vez, sin repetir ni perder ninguno', async () => {
		assert.equal(ejecutarSql("select count(*) from inscripciones.correo_pendiente where tipo = 'C1' and estado = 'pendiente'"), String(CORREOS_EN_COLA));

		const resultados = await lanzarSimultaneas(PASADAS_SIMULTANEAS, () =>
			repositorioLocal().reclamar_correos({ p_limite: CORREOS_POR_PASADA, p_tipos: ['C1'] }),
		);
		const errores = resultados.filter((resultado): resultado is Error => resultado instanceof Error);
		assert.deepEqual(errores.map((error) => error.message), [], 'ninguna llamada acaba en un error de red o de la base');

		const reclamados = (resultados as ResultadoRpc[]).flatMap(idsDe);
		assert.equal(new Set(reclamados).size, reclamados.length, 'ningún correo sale dos veces');
		for (const respuesta of resultados as ResultadoRpc[]) {
			assert.ok(idsDe(respuesta).length <= CORREOS_POR_PASADA, 'nadie pasa del máximo');
		}

		// Lo que ninguna pasada se llevó sigue libre: una pasada más lo recoge y, entre todo, salen los treinta.
		const resto = idsDe(await repositorioLocal().reclamar_correos({ p_limite: 100, p_tipos: ['C1'] }));
		assert.equal(new Set([...reclamados, ...resto]).size, CORREOS_EN_COLA);
		assert.equal(reclamados.length + resto.length, CORREOS_EN_COLA, 'ni un correo reclamado dos veces ni uno perdido');
		assert.equal(ejecutarSql('select count(*) from inscripciones.correo_pendiente where reservado_hasta is not null'), String(CORREOS_EN_COLA));
	});
});
