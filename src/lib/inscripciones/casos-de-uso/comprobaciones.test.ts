import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	INDICES_UNICOS_DE_JUGADOR,
	comprobarCategoriaDelJugador,
	errorDeCategoriaARespuesta,
	traducirViolacionUnica,
} from './comprobaciones.ts';

describe('comprobarCategoriaDelJugador (FR-003, FR-030)', () => {
	it('comprobarCategoria_anioDeLaCategoriaDelEquipo_devuelveNull', () => {
		assert.equal(comprobarCategoriaDelJugador('1995-05-17', 'juvenil-senior'), null);
		assert.equal(comprobarCategoriaDelJugador('2012-03-14', 'infantil-cadet'), null);
	});

	it('comprobarCategoria_enLosLimitesDeCadaCategoria_decidePorElAnio', () => {
		assert.equal(comprobarCategoriaDelJugador('2010-12-31', 'juvenil-senior'), null, '2010 es juvenil/sénior');
		assert.equal(comprobarCategoriaDelJugador('2011-01-01', 'infantil-cadet'), null, '2011 es infantil/cadete');
		assert.equal(comprobarCategoriaDelJugador('2014-12-31', 'infantil-cadet'), null, '2014 es infantil/cadete');
	});

	it('comprobarCategoria_adultoEnEquipoInfantil_fueraDeCategoriaConLaCorrecta', () => {
		assert.deepEqual(comprobarCategoriaDelJugador('1995-05-17', 'infantil-cadet'), {
			error: 'fuera_de_categoria',
			categoriaCorrecta: 'juvenil-senior',
		});
	});

	it('comprobarCategoria_menorEnEquipoJuvenil_fueraDeCategoriaConLaCorrecta', () => {
		assert.deepEqual(comprobarCategoriaDelJugador('2011-01-01', 'juvenil-senior'), {
			error: 'fuera_de_categoria',
			categoriaCorrecta: 'infantil-cadet',
		});
	});

	it('comprobarCategoria_2015OPosterior_sinCategoriaSeaCualSeaElEquipo', () => {
		for (const categoria of ['juvenil-senior', 'infantil-cadet'] as const) {
			assert.deepEqual(comprobarCategoriaDelJugador('2015-01-01', categoria), { error: 'sin_categoria' });
			assert.deepEqual(comprobarCategoriaDelJugador('2020-06-30', categoria), { error: 'sin_categoria' });
		}
	});

	it('comprobarCategoria_conLimitesDelEvento_usaLosSuyos', () => {
		const limites = { infantilDesde: 2012, infantilHasta: 2015 };
		assert.equal(comprobarCategoriaDelJugador('2015-01-01', 'infantil-cadet', limites), null);
		assert.deepEqual(comprobarCategoriaDelJugador('2011-06-01', 'infantil-cadet', limites), {
			error: 'fuera_de_categoria',
			categoriaCorrecta: 'juvenil-senior',
		});
	});

	it('comprobarCategoria_fechaQueNoExiste_devuelveNullParaQueLaValideOtro', () => {
		assert.equal(comprobarCategoriaDelJugador('2010-02-30', 'juvenil-senior'), null);
		assert.equal(comprobarCategoriaDelJugador('', 'juvenil-senior'), null);
	});
});

describe('errorDeCategoriaARespuesta', () => {
	it('errorDeCategoriaARespuesta_fueraDeCategoria_409ConLaCategoriaCorrecta', async () => {
		const respuesta = errorDeCategoriaARespuesta({ error: 'fuera_de_categoria', categoriaCorrecta: 'infantil-cadet' });
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'fuera_de_categoria', categoriaCorrecta: 'infantil-cadet' });
	});

	it('errorDeCategoriaARespuesta_sinCategoria_409SinMasDatos', async () => {
		const respuesta = errorDeCategoriaARespuesta({ error: 'sin_categoria' });
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await respuesta.json(), { ok: false, error: 'sin_categoria' });
	});
});

describe('traducirViolacionUnica (FR-004, FR-029)', () => {
	it('traducirViolacionUnica_cadaIndiceUnicoDeJugador_jugadorDuplicado', () => {
		assert.deepEqual(
			[...INDICES_UNICOS_DE_JUGADOR].sort(),
			['jugador_correo_unico', 'jugador_identidad_inscrito_unica', 'jugador_identidad_pendiente_unica'],
		);
		for (const indice of INDICES_UNICOS_DE_JUGADOR) {
			assert.equal(traducirViolacionUnica(indice), 'jugador_duplicado', indice);
		}
	});

	it('traducirViolacionUnica_otrasRestricciones_nullYNoSeTapaNada', () => {
		for (const restriccion of ['equipo_nombre_unico', 'equipo_codigo_unico', 'jugador_clave_envio_unica', '', 'inventada']) {
			assert.equal(traducirViolacionUnica(restriccion), null, restriccion);
		}
	});
});
