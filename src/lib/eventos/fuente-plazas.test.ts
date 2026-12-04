import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	type EntornoFuente,
	type PlazasCategoria,
	elegirFuente,
	fuenteIncrustada,
	fuenteNinguna,
	nombreDeFuente,
	validarEntornoFuente,
} from './fuente-plazas.ts';

const EVENTO = 'torneig-nadal-2026';

const PLAZAS: PlazasCategoria[] = [
	{ categoria: 'infantil-cadet', equiposActuales: 5 },
	{ categoria: 'juvenil-senior', equiposActuales: 2 },
];

/** Estado global de las inscripciones que acompaña a los recuentos (US18, FR-080). */
const ESTADO = { inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T23:59:59+01:00' };

/** Una página falsa con, como mucho, un `<script type="application/json">` de plazas. */
function paginaCon(texto: string | null, evento = EVENTO) {
	return {
		querySelector(selector: string) {
			const esperado = `script[data-plazas-publicas="${evento}"]`;
			return selector === esperado && texto !== null ? { textContent: texto } : null;
		},
	};
}

describe('nombreDeFuente', () => {
	it('sin variable vale ninguna', () => {
		assert.equal(nombreDeFuente({}), 'ninguna');
	});

	it('una variable vacía o con espacios también vale ninguna', () => {
		assert.equal(nombreDeFuente({ PUBLIC_FUENTE_PLAZAS: '' }), 'ninguna');
		assert.equal(nombreDeFuente({ PUBLIC_FUENTE_PLAZAS: '  ' }), 'ninguna');
	});

	it('reconoce ninguna, prueba y supabase', () => {
		for (const nombre of ['ninguna', 'prueba', 'supabase'] as const) {
			assert.equal(nombreDeFuente({ PUBLIC_FUENTE_PLAZAS: nombre }), nombre);
		}
	});

	it('un valor desconocido avisa en vez de caer en silencio en otra fuente', () => {
		assert.throws(() => nombreDeFuente({ PUBLIC_FUENTE_PLAZAS: 'pruebas' }), /PUBLIC_FUENTE_PLAZAS.*pruebas/);
	});
});

describe('validarEntornoFuente', () => {
	const supabaseCompleto: EntornoFuente = {
		PUBLIC_FUENTE_PLAZAS: 'supabase',
		PUBLIC_SUPABASE_URL: 'https://ejemplo.supabase.co',
		PUBLIC_SUPABASE_ANON_KEY: 'clave-publica',
	};

	it('prueba en producción de Netlify hace fallar el build (FR-035)', () => {
		assert.throws(
			() => validarEntornoFuente({ PUBLIC_FUENTE_PLAZAS: 'prueba', CONTEXT: 'production' }),
			/prueba.*producci/is,
		);
	});

	it('prueba en local y en las vistas previas es válida', () => {
		for (const contexto of [undefined, 'dev', 'deploy-preview', 'branch-deploy']) {
			assert.equal(validarEntornoFuente({ PUBLIC_FUENTE_PLAZAS: 'prueba', CONTEXT: contexto }), 'prueba');
		}
	});

	it('ninguna es válida en producción y es lo que pasa sin configurar nada', () => {
		assert.equal(validarEntornoFuente({ CONTEXT: 'production' }), 'ninguna');
		assert.equal(validarEntornoFuente({ PUBLIC_FUENTE_PLAZAS: 'ninguna', CONTEXT: 'production' }), 'ninguna');
	});

	it('supabase sin URL hace fallar el build', () => {
		assert.throws(() => validarEntornoFuente({ ...supabaseCompleto, PUBLIC_SUPABASE_URL: '' }), /PUBLIC_SUPABASE_URL/);
		assert.throws(() => validarEntornoFuente({ ...supabaseCompleto, PUBLIC_SUPABASE_URL: undefined }), /PUBLIC_SUPABASE_URL/);
	});

	it('supabase sin clave pública hace fallar el build', () => {
		assert.throws(() => validarEntornoFuente({ ...supabaseCompleto, PUBLIC_SUPABASE_ANON_KEY: '' }), /PUBLIC_SUPABASE_ANON_KEY/);
	});

	it('supabase con URL y clave es válida, también en producción', () => {
		assert.equal(validarEntornoFuente({ ...supabaseCompleto, CONTEXT: 'production' }), 'supabase');
	});

	// Inscripciones (spec 002, T035): lo que no puede llegar a producción además de las plazas de prueba.
	describe('inscripciones en producción', () => {
		it('un proveedor de correo de pruebas hace fallar el build', () => {
			for (const proveedor of ['memoria', 'consola']) {
				assert.throws(
					() => validarEntornoFuente({ CONTEXT: 'production', CORREO_PROVEEDOR: proveedor }),
					new RegExp(`CORREO_PROVEEDOR.*${proveedor}.*producci`, 'is'),
				);
			}
		});

		it('el cliente de inscripciones en modo prueba hace fallar el build', () => {
			assert.throws(
				() => validarEntornoFuente({ CONTEXT: 'production', PUBLIC_INSCRIPCIONES_MODO: 'prueba' }),
				/PUBLIC_INSCRIPCIONES_MODO.*prueba.*producci/is,
			);
		});

		it('brevo y el modo real son válidos en producción, y también sin definir', () => {
			assert.equal(validarEntornoFuente({ CONTEXT: 'production', CORREO_PROVEEDOR: 'brevo' }), 'ninguna');
			assert.equal(validarEntornoFuente({ CONTEXT: 'production', PUBLIC_INSCRIPCIONES_MODO: 'real' }), 'ninguna');
			assert.equal(validarEntornoFuente({ CONTEXT: 'production', CORREO_PROVEEDOR: '', PUBLIC_INSCRIPCIONES_MODO: '' }), 'ninguna');
		});

		it('memoria, consola y modo prueba son válidos en local y en las vistas previas', () => {
			for (const contexto of [undefined, 'dev', 'deploy-preview', 'branch-deploy']) {
				assert.equal(
					validarEntornoFuente({ CONTEXT: contexto, CORREO_PROVEEDOR: 'memoria', PUBLIC_INSCRIPCIONES_MODO: 'prueba' }),
					'ninguna',
				);
				assert.equal(validarEntornoFuente({ CONTEXT: contexto, CORREO_PROVEEDOR: 'consola' }), 'ninguna');
			}
		});

		it('un modo que no existe falla en cualquier entorno, para que un error al escribirlo no pase en silencio', () => {
			assert.throws(() => validarEntornoFuente({ PUBLIC_INSCRIPCIONES_MODO: 'pruebas' }), /PUBLIC_INSCRIPCIONES_MODO.*pruebas/);
			assert.throws(
				() => validarEntornoFuente({ CONTEXT: 'production', PUBLIC_INSCRIPCIONES_MODO: 'Prueba' }),
				/PUBLIC_INSCRIPCIONES_MODO/,
			);
		});

		it('las plazas de prueba siguen rechazándose primero, con su mensaje', () => {
			assert.throws(
				() => validarEntornoFuente({ PUBLIC_FUENTE_PLAZAS: 'prueba', CONTEXT: 'production', CORREO_PROVEEDOR: 'memoria' }),
				/PUBLIC_FUENTE_PLAZAS/,
			);
		});
	});
});

describe('fuenteNinguna', () => {
	it('no tiene fuente', async () => {
		assert.deepEqual(await fuenteNinguna.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});
});

describe('fuenteIncrustada', () => {
	it('lee los recuentos que la página dejó al construirse', async () => {
		const fuente = fuenteIncrustada(paginaCon(JSON.stringify({ plazas: PLAZAS, estado: ESTADO })));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'ok', plazas: PLAZAS, estado: ESTADO });
	});

	it('un recuento de cero es válido: aún no hay equipos', async () => {
		const ceros = PLAZAS.map((plazas) => ({ ...plazas, equiposActuales: 0 }));
		const fuente = fuenteIncrustada(paginaCon(JSON.stringify({ plazas: ceros, estado: ESTADO })));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'ok', plazas: ceros, estado: ESTADO });
	});

	it('sin los datos en la página no hay fuente', async () => {
		const fuente = fuenteIncrustada(paginaCon(null));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});

	it('los datos de otro evento no valen', async () => {
		const fuente = fuenteIncrustada(paginaCon(JSON.stringify(PLAZAS), 'otro-evento'));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});

	it('un JSON roto es un error, no una excepción', async () => {
		const fuente = fuenteIncrustada(paginaCon('[{"categoria":'));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'error' });
	});

	it('algo que no es una lista de recuentos válidos es un error', async () => {
		const casos = [
			'{"categoria":"x"}',
			'"hola"',
			'[1,2]',
			'[{"categoria":"x"}]',
			'[{"categoria":"x","equiposActuales":-1}]',
			'[{"categoria":"x","equiposActuales":1.5}]',
			'[{"categoria":"x","equiposActuales":"3"}]',
		];
		for (const texto of casos) {
			const fuente = fuenteIncrustada(paginaCon(texto));
			assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'error' }, texto);
		}
	});
});

describe('elegirFuente', () => {
	it('ninguna: no hay fuente aunque la página lleve datos', async () => {
		const fuente = elegirFuente({ PUBLIC_FUENTE_PLAZAS: 'ninguna' }, paginaCon(JSON.stringify(PLAZAS)));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});

	it('por defecto es ninguna', async () => {
		const fuente = elegirFuente({}, paginaCon(JSON.stringify(PLAZAS)));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});

	it('la variable antigua PUBLIC_FUENTE_EQUIPOS ya no se lee', async () => {
		const entornoAntiguo = { PUBLIC_FUENTE_EQUIPOS: 'prueba' } as EntornoFuente;
		const fuente = elegirFuente(entornoAntiguo, paginaCon(JSON.stringify(PLAZAS)));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'sin-fuente' });
	});

	it('prueba: lee la página', async () => {
		const fuente = elegirFuente({ PUBLIC_FUENTE_PLAZAS: 'prueba' }, paginaCon(JSON.stringify({ plazas: PLAZAS, estado: ESTADO })));
		assert.deepEqual(await fuente.obtenerPlazas(EVENTO), { tipo: 'ok', plazas: PLAZAS, estado: ESTADO });
	});
});

describe('fuenteIncrustada · estado de las inscripciones (US18)', () => {
	const leer = (datos: unknown) => fuenteIncrustada(paginaCon(JSON.stringify(datos))).obtenerPlazas(EVENTO);

	it('cerradas también es un estado válido', async () => {
		const estado = { ...ESTADO, inscripcionesAbiertas: false };
		assert.deepEqual(await leer({ plazas: PLAZAS, estado }), { tipo: 'ok', plazas: PLAZAS, estado });
	});

	it('sin estado, o con un estado mal formado, es un error: nunca se inventa', async () => {
		const casos: unknown[] = [
			PLAZAS,
			{ plazas: PLAZAS },
			{ plazas: PLAZAS, estado: null },
			{ plazas: PLAZAS, estado: { ...ESTADO, inscripcionesAbiertas: 'true' } },
			{ plazas: PLAZAS, estado: { inscripcionesAbiertas: true } },
			{ plazas: PLAZAS, estado: { ...ESTADO, cierreEfectivo: 'pronto' } },
			{ plazas: PLAZAS, estado: { ...ESTADO, cierreEfectivo: '2026-12-20' } },
			{ plazas: PLAZAS, estado: { ...ESTADO, cierreEfectivo: '2026-12-20T23:59:59' } },
			{ plazas: PLAZAS, estado: { ...ESTADO, cierreEfectivo: '2026-13-45T23:59:59+01:00' } },
		];
		for (const datos of casos) {
			assert.deepEqual(await leer(datos), { tipo: 'error' }, JSON.stringify(datos));
		}
	});

	it('un recuento mal formado junto a un estado válido sigue siendo un error', async () => {
		for (const plazas of [{}, [1], [{ categoria: 'x' }], [{ categoria: 'x', equiposActuales: -1 }]]) {
			assert.deepEqual(await leer({ plazas, estado: ESTADO }), { tipo: 'error' }, JSON.stringify(plazas));
		}
	});
});
