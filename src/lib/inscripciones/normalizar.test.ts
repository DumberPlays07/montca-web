import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { identidadNormalizada, limpiarNombre, normalizarCorreo, normalizarNombre } from './normalizar.ts';

describe('normalizarNombre', () => {
	it('«Los Rayos», «los rayos» y «Los  Ráyos» son el mismo nombre (RN-18)', () => {
		const a = normalizarNombre('Los Rayos');
		assert.equal(a, 'los rayos');
		assert.equal(normalizarNombre('los rayos'), a);
		assert.equal(normalizarNombre('Los  Ráyos'), a);
	});

	it('quita tildes y diéresis, también en mayúsculas', () => {
		assert.equal(normalizarNombre('JOSÉ ÁNGEL PÜIG'), 'jose angel puig');
		assert.equal(normalizarNombre('Òscar Çarcia'), 'oscar carcia');
	});

	it('la ñ se iguala a n: «Muñoz» y «Munoz», «Els Niños» y «Els Ninos» coinciden', () => {
		assert.equal(normalizarNombre('Muñoz'), 'munoz');
		assert.equal(normalizarNombre('Muñoz'), normalizarNombre('Munoz'));
		assert.equal(normalizarNombre('Els Niños'), normalizarNombre('Els Ninos'));
	});

	it('colapsa espacios, tabuladores y espacios duros, y recorta los extremos', () => {
		assert.equal(normalizarNombre('  los \t rayos  fc  '), 'los rayos fc');
	});

	it('conserva las comillas y el punto medio del valenciano', () => {
		assert.equal(normalizarNombre("L'Òliba «Roja»"), "l'oliba «roja»");
		assert.equal(normalizarNombre('Col·legi'), 'col·legi');
	});

	it('da el mismo resultado con letras compuestas y descompuestas (NFC y NFD)', () => {
		assert.equal(normalizarNombre('Ráyos'), normalizarNombre('Ráyos'));
		assert.equal(normalizarNombre('Muñoz'), normalizarNombre('Muñoz'));
		assert.equal(normalizarNombre('Muñoz'), 'munoz');
	});
});

describe('limpiarNombre', () => {
	it('un nombre normal se acepta y se guarda tal cual, con ñ, tildes y comillas', () => {
		const nombre = 'Los Niños "Ráyos" d\'Alcoi';
		assert.deepEqual(limpiarNombre(nombre), { ok: true, valor: nombre });
	});

	it('recorta los espacios de los extremos pero no toca los de dentro', () => {
		assert.deepEqual(limpiarNombre('  Los  Rayos '), { ok: true, valor: 'Los  Rayos' });
	});

	it('vacío o solo espacios se rechaza con el motivo «vacio»', () => {
		assert.deepEqual(limpiarNombre(''), { ok: false, motivo: 'vacio' });
		assert.deepEqual(limpiarNombre('    '), { ok: false, motivo: 'vacio' });
		assert.deepEqual(limpiarNombre('  '), { ok: false, motivo: 'vacio' });
	});

	it('caracteres de control: motivo «caracteres_no_validos»', () => {
		for (const nombre of ['Los\u0000Rayos', 'Los\nRayos', 'Los\tRayos', 'Los\u007fRayos', 'Los\u0085Rayos', 'Los‮Rayos']) {
			assert.deepEqual(limpiarNombre(nombre), { ok: false, motivo: 'caracteres_no_validos' }, JSON.stringify(nombre));
		}
	});

	it('un texto muy largo se rechaza con el motivo «demasiado_largo» y el límite justo se acepta', () => {
		assert.deepEqual(limpiarNombre('a'.repeat(100)), { ok: true, valor: 'a'.repeat(100) });
		assert.deepEqual(limpiarNombre('a'.repeat(101)), { ok: false, motivo: 'demasiado_largo' });
		assert.deepEqual(limpiarNombre('abcdef', 5), { ok: false, motivo: 'demasiado_largo' });
	});

	it('cuenta caracteres, no unidades UTF-16: un emoji cuenta como uno', () => {
		assert.deepEqual(limpiarNombre('😀'.repeat(100)), { ok: true, valor: '😀'.repeat(100) });
	});
});

describe('identidadNormalizada', () => {
	it('es el nombre normalizado, una barra vertical y la fecha (RN-15)', () => {
		assert.equal(identidadNormalizada('Ana López', '2012-05-03'), 'ana lopez|2012-05-03');
	});

	it('la misma persona escrita de otra manera da la misma identidad', () => {
		assert.equal(
			identidadNormalizada('  ANA   LÓPEZ ', '2012-05-03'),
			identidadNormalizada('ana lopez', '2012-05-03'),
		);
	});

	it('con otra fecha es otra identidad', () => {
		assert.notEqual(identidadNormalizada('Ana López', '2012-05-03'), identidadNormalizada('Ana López', '2012-05-04'));
	});

	it('una fecha inválida devuelve null', () => {
		assert.equal(identidadNormalizada('Ana López', '3/5/2012'), null);
		assert.equal(identidadNormalizada('Ana López', '2012-02-30'), null);
	});

	it('un nombre vacío devuelve null', () => {
		assert.equal(identidadNormalizada('   ', '2012-05-03'), null);
	});
});

describe('normalizarCorreo', () => {
	it('pasa a minúsculas y recorta los extremos', () => {
		assert.equal(normalizarCorreo('  Ana.Lopez@Correo.ES '), 'ana.lopez@correo.es');
	});

	it('no altera lo que viene antes del +, ni los puntos', () => {
		assert.equal(normalizarCorreo('a.b+torneo@x.es'), 'a.b+torneo@x.es');
	});
});
