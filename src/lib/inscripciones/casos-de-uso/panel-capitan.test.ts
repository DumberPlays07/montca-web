/**
 * El panel del capitán (`POST /api/gestion/panel`, T187, US20, FR-073, FR-074, contracts/api-publica.md).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { panelCapitan } from './panel-capitan.ts';

const GESTION = 'TokenGestion0000000001';
const ORIGEN = 'https://montca.example';
const CIERRE = '2026-12-20T22:59:59+00:00';

/** Con campos de más, como si la base devolviera de lo que no debe: nada de eso puede salir. */
const RPC: ResultadoRpc = {
	ok: true,
	equipo: {
		nombre: 'Los Rayos', categoria: 'juvenil-senior', estado: 'creado', codigo: '004217',
		token_invitacion: 'TokenInvitacion0000001', token_gestion: GESTION, contacto_correo: 'capitan@example.test',
	},
	jugadores: [
		{ nombre: 'Marta García', estado: 'pagado', correo: 'marta@example.test', telefono: '600111111', fecha_nacimiento: '1995-01-01' },
		{ nombre: 'Laia Soler', estado: 'pendiente_verificacion' },
	],
	minimo: 5, maximo: 12, faltan: 4, quedan: 11, cierre_efectivo: CIERRE, inscripciones_abiertas: true,
};

const montar = (respuesta: ResultadoRpc = RPC) => repositorioEnMemoria({ panel_capitan: respuesta });
const ejecutar = (montaje: ReturnType<typeof montar>, cuerpo: Record<string, unknown> = { token: GESTION, idioma: 'ca' }) =>
	panelCapitan({ cuerpo }, { repositorio: montaje.repositorio, origen: ORIGEN });
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;

describe('panel del capitán', () => {
	it('soloLoDelContrato_sinContactoNiFechasNiTokenDeGestion', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), {
			ok: true,
			equipo: {
				nombre: 'Los Rayos', categoria: 'juvenil-senior', estado: 'creado', codigo: '004217',
				enlaceInvitacion: `${ORIGEN}/inscripcio/equip/#t=TokenInvitacion0000001`,
			},
			cierreEfectivo: CIERRE,
			inscripcionesAbiertas: true,
			jugadores: [{ nombre: 'Marta García', estado: 'pagado' }, { nombre: 'Laia Soler', estado: 'pendiente_verificacion' }],
			minimo: 5, maximo: 12, faltanParaMinimo: 4, plazasLibres: 11,
		});
		assert.deepEqual(montaje.llamadas, [{ nombre: 'panel_capitan', parametros: { p_token_gestion: GESTION } }]);
	});

	it('elEnlaceDeInvitacionVaEnElIdiomaDeLaPagina', async () => {
		const { equipo } = await leer(await ejecutar(montar(), { token: GESTION, idioma: 'es' }));
		assert.equal(equipo.enlaceInvitacion, `${ORIGEN}/es/inscripcio/equip/#t=TokenInvitacion0000001`);
	});

	it('enlaceDesconocido_409', async () => {
		const respuesta = await ejecutar(montar({ ok: false, error: 'enlace_no_valido' }));
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'enlace_no_valido' });
	});

	it('sinTokenOSinIdioma_400_yTokenMalFormado_enlaceNoValido_sinLlamarALaBase', async () => {
		const montaje = montar();
		assert.deepEqual((await leer(await ejecutar(montaje, { idioma: 'ca' }))).campos, { token: 'obligatorio' });
		assert.deepEqual((await leer(await ejecutar(montaje, { token: GESTION }))).campos, { idioma: 'formato' });
		assert.equal((await leer(await ejecutar(montaje, { token: 'no vale', idioma: 'ca' }))).error, 'enlace_no_valido');
		assert.deepEqual(montaje.llamadas, []);
	});

	it('unaRespuestaDeLaBaseSinLaFormaDelContrato_503', async () => {
		for (const cambio of [
			{ equipo: null },
			{ jugadores: 'ninguno' },
			{ jugadores: [{ nombre: 'Sin estado' }] },
			{ jugadores: [{ nombre: 'Otro', estado: 'borrado' }] },
			{ faltan: '4' },
			{ inscripciones_abiertas: null },
		]) {
			assert.equal((await ejecutar(montar({ ...RPC, ...cambio } as ResultadoRpc))).status, 503, JSON.stringify(cambio));
		}
		assert.equal((await ejecutar(montar({ ok: false, error: 'base_caida' }))).status, 503);
	});
});
