import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fuenteSupabase } from './fuente-supabase.ts';

const EVENTO = 'torneig-nadal-2026';

/** Un `fetch` falso que guarda la petición y responde lo que se le diga. */
function peticionFalsa(respuesta: { ok?: boolean; cuerpo?: unknown; falla?: boolean }) {
	const llamadas: { direccion: string; init: RequestInit | undefined }[] = [];
	const peticion = (async (direccion: string | URL | Request, init?: RequestInit) => {
		llamadas.push({ direccion: String(direccion), init });
		if (respuesta.falla) {
			throw new Error('sin red');
		}
		return { ok: respuesta.ok ?? true, json: async () => respuesta.cuerpo } as Response;
	}) as typeof fetch;
	return { peticion, llamadas };
}

function fuente(respuesta: Parameters<typeof peticionFalsa>[0], url = 'https://ejemplo.supabase.co') {
	const { peticion, llamadas } = peticionFalsa(respuesta);
	return { fuente: fuenteSupabase({ url, clavePublica: 'clave-publica', peticion }), llamadas };
}

/** Las dos columnas globales, repetidas en cada fila (US18, FR-080). */
const COLUMNAS_ESTADO = { inscripciones_abiertas: true, cierre_efectivo: '2026-12-20T22:59:59+00:00' };

describe('fuenteSupabase', () => {
	it('pide los recuentos del evento a la consulta pública con la clave pública', async () => {
		const { fuente: f, llamadas } = fuente({ cuerpo: [] }, 'https://ejemplo.supabase.co/');
		await f.obtenerPlazas(EVENTO);
		assert.equal(llamadas.length, 1);
		assert.equal(
			llamadas[0].direccion,
			'https://ejemplo.supabase.co/rest/v1/plazas_por_categoria?evento=eq.torneig-nadal-2026&select=categoria,equipos_actuales,inscripciones_abiertas,cierre_efectivo',
		);
		assert.deepEqual(llamadas[0].init?.headers, {
			apikey: 'clave-publica',
			Authorization: 'Bearer clave-publica',
		});
	});

	it('convierte equipos_actuales en equiposActuales', async () => {
		const { fuente: f } = fuente({
			cuerpo: [
				{ categoria: 'infantil-cadet', equipos_actuales: 5, ...COLUMNAS_ESTADO },
				{ categoria: 'juvenil-senior', equipos_actuales: 0, ...COLUMNAS_ESTADO },
			],
		});
		assert.deepEqual(await f.obtenerPlazas(EVENTO), {
			tipo: 'ok',
			plazas: [
				{ categoria: 'infantil-cadet', equiposActuales: 5 },
				{ categoria: 'juvenil-senior', equiposActuales: 0 },
			],
			estado: { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T22:59:59+00:00' },
		});
	});

	it('una respuesta con error HTTP es un error, no una excepción', async () => {
		const { fuente: f } = fuente({ ok: false, cuerpo: { message: 'no' } });
		assert.deepEqual(await f.obtenerPlazas(EVENTO), { tipo: 'error' });
	});

	it('un fallo de red es un error, no una excepción', async () => {
		const { fuente: f } = fuente({ falla: true });
		assert.deepEqual(await f.obtenerPlazas(EVENTO), { tipo: 'error' });
	});

	it('una fila con otra forma es un error, nunca un número inventado', async () => {
		const casos: unknown[] = [
			{ categoria: 'x', equipos_actuales: 1 },
			[1],
			[{ categoria: 'x' }],
			[{ categoria: 'x', equipos_actuales: -2 }],
			[{ categoria: 'x', equipos_actuales: '3' }],
		];
		for (const cuerpo of casos) {
			const { fuente: f } = fuente({ cuerpo });
			assert.deepEqual(await f.obtenerPlazas(EVENTO), { tipo: 'error' }, JSON.stringify(cuerpo));
		}
	});
});

describe('fuenteSupabase · estado de las inscripciones (US18)', () => {
	const fila = (categoria: string, cambios: Record<string, unknown> = {}) => ({
		categoria,
		equipos_actuales: 1,
		...COLUMNAS_ESTADO,
		...cambios,
	});

	it('cerradas llega como inscripcionesAbiertas false', async () => {
		const { fuente: f } = fuente({ cuerpo: [fila('infantil-cadet', { inscripciones_abiertas: false })] });
		const resultado = await f.obtenerPlazas(EVENTO);
		assert.equal(resultado.tipo === 'ok' && resultado.estado.inscripcionesAbiertas, false);
	});

	it('columnas ausentes, mal formadas o distintas entre filas son un error', async () => {
		const casos: unknown[][] = [
			[],
			[{ categoria: 'x', equipos_actuales: 1 }],
			[fila('x', { inscripciones_abiertas: 'true' })],
			[fila('x', { inscripciones_abiertas: null })],
			[fila('x', { cierre_efectivo: null })],
			[fila('x', { cierre_efectivo: 'pronto' })],
			[fila('x', { cierre_efectivo: '2026-12-20' })],
			[fila('x'), fila('y', { inscripciones_abiertas: false })],
			[fila('x'), fila('y', { cierre_efectivo: '2026-12-22T22:59:59+00:00' })],
			[fila('x'), { categoria: 'y', equipos_actuales: 1 }],
		];
		for (const cuerpo of casos) {
			const { fuente: f } = fuente({ cuerpo });
			assert.deepEqual(await f.obtenerPlazas(EVENTO), { tipo: 'error' }, JSON.stringify(cuerpo));
		}
	});
});
