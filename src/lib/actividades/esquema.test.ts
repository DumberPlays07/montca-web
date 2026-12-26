/** Reglas de un archivo de actividad (spec 004, data-model §1). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'astro/zod';
import { CATEGORIAS, esquemaActividad } from './esquema.ts';

const esquema = esquemaActividad(z.string().min(1));
const texto = (valor: string) => ({ ca: valor, es: valor });

const MINIMA = {
	categoria: 'activitats',
	estado: 'publicada',
	orden: 1,
	nombre: texto('Prova'),
	frase: texto('Frase'),
	descripcion: texto('Descripció'),
	publico: texto('Xiquets de 8 a 16 anys'),
	grupo: texto('De 10 a 30 persones'),
};

/** Los problemas, como «campo: mensaje». Vacío si cumple. */
function problemas(cambios: Record<string, unknown>): string[] {
	const resultado = esquema.safeParse({ ...MINIMA, ...cambios });
	return resultado.success ? [] : resultado.error.issues.map((p) => `${p.path.join('.')}: ${p.message}`);
}

describe('campos obligatorios (FR-001, FR-002)', () => {
	it('acepta una actividad con lo mínimo, sin precio, duración ni fotos', () => {
		assert.deepEqual(problemas({}), []);
	});

	for (const campo of Object.keys(MINIMA)) {
		it(`falla sin ${campo}`, () => {
			assert.ok(problemas({ [campo]: undefined }).some((p) => p.startsWith(campo)));
		});
	}

	it('el grupo solo puede faltar en el Repte', () => {
		assert.deepEqual(problemas({ grupo: undefined, categoria: 'repte' }), []);
		assert.deepEqual(problemas({ grupo: undefined, categoria: 'sports' }), ['grupo: falta el tamaño del grupo']);
	});

	it('las rutas necesitan sus temas', () => {
		assert.deepEqual(problemas({ categoria: 'rutes' }), ['temas: faltan los temas de las rutas']);
		assert.deepEqual(problemas({ categoria: 'rutes', temas: [{ nombre: texto('Nocturna') }] }), []);
	});

	it('solo acepta las seis categorías de la constitución', () => {
		assert.deepEqual([...CATEGORIAS], ['activitats', 'rutes', 'sports', 'repte', 'camp', 'aventura']);
		assert.equal(problemas({ categoria: 'tallers' }).length, 1);
	});

	it('el orden es un entero positivo', () => {
		for (const orden of [0, -1, 1.5, '1']) {
			assert.equal(problemas({ orden }).length, 1, String(orden));
		}
	});
});

describe('textos en los dos idiomas (constitución II)', () => {
	it('falla si falta un idioma, está vacío o solo tiene espacios, y dice cuál', () => {
		assert.deepEqual(problemas({ nombre: { ca: 'Prova' } }), ['nombre.es: falta el texto en castellano']);
		assert.deepEqual(problemas({ frase: { ca: '', es: 'Frase' } }), ['frase.ca: falta el texto en valenciano']);
		assert.deepEqual(problemas({ publico: { ca: 'Tots', es: '   ' } }), ['publico.es: falta el texto en castellano']);
	});

	it('acepta tildes, ñ, l·l y comillas', () => {
		assert.deepEqual(problemas({ nombre: texto('Pàdel «col·lectiu» "d\'any" ñ') }), []);
	});
});

describe('datos opcionales (FR-003, FR-004)', () => {
	it('acepta todos a la vez', () => {
		const completa = {
			recorrido: [{ nombre: texto('Inici'), texto: texto('Text') }],
			temas: [{ nombre: texto('Tema'), frase: texto('Frase'), publico: texto('Adults') }],
			duracion: texto('2 hores'),
			precio: { importeCentimos: 1250, por: 'persona' },
			incluye: [texto('Material')],
			llevar: [texto('Aigua')],
			lugar: texto('Cocentaina'),
			puntoEncuentro: { nombre: 'Plaça', direccion: '', localidad: 'Cocentaina' },
			fotos: [{ archivo: './foto.jpg', alt: texto('Una foto') }],
			relacionadas: ['altra'],
		};
		assert.deepEqual(problemas(completa), []);
	});

	it('el precio es un entero positivo de céntimos, por persona o por grupo', () => {
		for (const importeCentimos of [0, -100, 12.5, '1000']) {
			assert.equal(problemas({ precio: { importeCentimos, por: 'persona' } }).length, 1, String(importeCentimos));
		}
		assert.equal(problemas({ precio: { importeCentimos: 1000 } }).length, 1);
		assert.equal(problemas({ precio: { importeCentimos: 1000, por: 'equip' } }).length, 1);
	});

	it('una foto sin texto alternativo en un idioma falla y dice qué foto', () => {
		const fotos = [
			{ archivo: './1.jpg', alt: texto('La primera') },
			{ archivo: './2.jpg', alt: { ca: 'La segona' } },
		];
		assert.deepEqual(problemas({ fotos }), ['fotos.1.alt.es: falta el texto en castellano']);
	});

	it('una lista vacía falla: si no hay datos, se quita el campo', () => {
		for (const campo of ['recorrido', 'temas', 'incluye', 'llevar', 'fotos']) {
			assert.equal(problemas({ [campo]: [] }).length, 1, campo);
		}
	});

	it('un campo mal escrito falla en vez de no salir', () => {
		assert.match(problemas({ duracio: texto('2 hores') })[0], /duracio/);
	});
});
