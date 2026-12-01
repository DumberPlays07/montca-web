/**
 * La parte de `inscripciones-cliente.ts` que decide qué se ve en la página de unirse (T085, US5, diseno.md S3
 * «Página de unirse», FR-025 y FR-026): qué se manda a `/api/acceso` según la dirección y qué pantalla corresponde a
 * cada respuesta. Sin DOM: lo que toca la página se prueba en E2E y a mano.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	cuerpoDeAcceso,
	maximoDeJugadores,
	pantallaDeAcceso,
	type RespuestaApi,
} from '../../scripts/inscripciones-cliente.ts';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';
const OTRO_TOKEN = 'zYxWvUtSrQpOnMlKjIhGfE';

describe('cuerpoDeAcceso · qué se manda según la dirección', () => {
	it('con #t= manda el token de invitación', () => {
		assert.deepEqual(cuerpoDeAcceso(`#t=${TOKEN}`), { token: TOKEN });
	});

	it('con #r= manda el token de reanudación', () => {
		assert.deepEqual(cuerpoDeAcceso(`#r=${TOKEN}`), { tokenReanudacion: TOKEN });
	});

	it('con los dos manda solo el de invitación: la API admite una entrada', () => {
		assert.deepEqual(cuerpoDeAcceso(`#r=${OTRO_TOKEN}&t=${TOKEN}`), { token: TOKEN });
	});

	it('sin fragmento, vacío o con un token mal formado no manda nada', () => {
		for (const hash of ['', '#', '#t=', '#t=corto', '#t=con espacios en medio 123', `#x=${TOKEN}`, `#g=${TOKEN}`, `#v=${TOKEN}`]) {
			assert.equal(cuerpoDeAcceso(hash), null, hash);
		}
	});

	it('nunca manda un código de equipo desde la dirección (FR-028)', () => {
		assert.equal(cuerpoDeAcceso('#codigo=123456'), null);
		assert.equal(cuerpoDeAcceso('#c=123456'), null);
		assert.equal(cuerpoDeAcceso('#t=123456'), null);
	});
});

describe('pantallaDeAcceso · qué pantalla toca para cada respuesta', () => {
	const equipo = { nombre: 'Los Rayos', categoria: 'juvenil-senior' };

	it('admite y es de adulto: el formulario de adulto, con el nombre', () => {
		const respuesta: RespuestaApi = { ok: true, equipo, formulario: 'adulto', admite: true };
		assert.deepEqual(pantallaDeAcceso(respuesta), { tipo: 'formulario', formulario: 'adulto', nombre: 'Los Rayos', categoria: 'juvenil-senior' });
	});

	it('admite y es de tutor: el formulario del tutor', () => {
		const respuesta: RespuestaApi = { ok: true, equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' }, formulario: 'tutor', admite: true };
		assert.deepEqual(pantallaDeAcceso(respuesta), { tipo: 'formulario', formulario: 'tutor', nombre: 'Els Xicotets', categoria: 'infantil-cadet' });
	});

	it('cerradas: la pantalla de cerradas, sin formulario', () => {
		const respuesta: RespuestaApi = { ok: true, equipo, formulario: 'adulto', admite: false, motivo: 'inscripciones_cerradas' };
		assert.deepEqual(pantallaDeAcceso(respuesta), { tipo: 'cerradas' });
	});

	it('equipo completo: la pantalla de completo, con el nombre y la categoría para su título y su frase', () => {
		const respuesta: RespuestaApi = { ok: true, equipo, formulario: 'adulto', admite: false, motivo: 'equipo_completo' };
		assert.deepEqual(pantallaDeAcceso(respuesta), { tipo: 'completo', nombre: 'Los Rayos', categoria: 'juvenil-senior' });
	});

	it('enlace no válido: la pantalla del enlace roto', () => {
		assert.deepEqual(pantallaDeAcceso({ ok: false, error: 'enlace_no_valido' }), { tipo: 'enlace-no-valido' });
	});

	it('cualquier otro error, o un fallo de red, es «servicio caído»', () => {
		for (const error of ['no_disponible', 'no_implementado', 'cuerpo_no_valido', 'limite_intentos', 'algo_raro']) {
			assert.deepEqual(pantallaDeAcceso({ ok: false, error }), { tipo: 'servicio-caido' }, error);
		}
	});

	it('una respuesta que no tiene la forma del contrato es «servicio caído», no una pantalla a medias', () => {
		const rotas: RespuestaApi[] = [
			{ ok: true },
			{ ok: true, equipo: 'Los Rayos', formulario: 'adulto', admite: true },
			{ ok: true, equipo, formulario: 'otro', admite: true },
			{ ok: true, equipo, formulario: 'adulto', admite: false },
			{ ok: true, equipo, formulario: 'adulto', admite: false, motivo: 'inventado' },
			{ ok: true, equipo: { nombre: 3, categoria: 'x' }, formulario: 'adulto', admite: true },
		];
		for (const respuesta of rotas) {
			assert.deepEqual(pantallaDeAcceso(respuesta), { tipo: 'servicio-caido' }, JSON.stringify(respuesta));
		}
	});
});

describe('maximoDeJugadores · la cifra de «Té el màxim de {max} jugadors» sale de los datos del evento', () => {
	const categorias = [
		{ id: 'infantil-cadet', maxJugadores: 10 },
		{ id: 'juvenil-senior', maxJugadores: 12 },
	];

	it('devuelve el máximo de la categoría del equipo', () => {
		assert.equal(maximoDeJugadores(categorias, 'juvenil-senior'), 12);
		assert.equal(maximoDeJugadores(categorias, 'infantil-cadet'), 10);
	});

	it('una categoría que no está: null (la frase no inventa una cifra)', () => {
		assert.equal(maximoDeJugadores(categorias, 'otra'), null);
		assert.equal(maximoDeJugadores([], 'juvenil-senior'), null);
	});
});
