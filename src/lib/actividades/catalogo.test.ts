/** Reglas entre actividades y lista del formulario (spec 004, FR-005 y FR-007), también con los archivos reales. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerArchivosDeActividades } from '../../../scripts/actividades/generar-catalogo.ts';
import actividadesGeneradas from '../solicitudes/actividades.generated.json' with { type: 'json' };
import { type ArchivoActividad, comprobarActividades, opcionesFormulario } from './catalogo.ts';

const texto = (valor: string) => ({ ca: valor, es: valor });

function archivo(nombre: string, cambios: Record<string, unknown> = {}): ArchivoActividad {
	const contenido = {
		categoria: 'sports',
		estado: 'publicada',
		orden: 1,
		nombre: texto(nombre),
		frase: texto('Frase'),
		descripcion: texto('Descripció'),
		publico: texto('Tots'),
		grupo: texto('Grup'),
		...cambios,
	};
	return { archivo: `${nombre}.yaml`, contenido };
}

describe('comprobarActividades con archivos de prueba', () => {
	it('las devuelve por orden, con el nombre del archivo como id', () => {
		const actividades = comprobarActividades([archivo('segona', { orden: 2 }), archivo('primera')]);
		assert.deepEqual(actividades.map(({ id }) => id), ['primera', 'segona']);
	});

	it('falla sin ninguna actividad', () => {
		assert.throws(() => comprobarActividades([]), /No hay ninguna actividad/);
	});

	it('un dato que falta dice el archivo y el campo, y salen todos los problemas a la vez', () => {
		const archivos = [archivo('una', { nombre: { ca: 'Una' } }), archivo('dos', { orden: 0 }), { archivo: 'buit.yaml', contenido: null }];
		assert.throws(() => comprobarActividades(archivos), (error: Error) => {
			assert.match(error.message, /una\.yaml · nombre\.es: falta el texto en castellano/);
			assert.match(error.message, /dos\.yaml · orden: /);
			assert.match(error.message, /buit\.yaml · archivo: /);
			return true;
		});
	});

	it('falla con un identificador repetido (.yaml y .yml) o mal escrito', () => {
		const repetido = { ...archivo('una', { orden: 2 }), archivo: 'una.yml' };
		assert.throws(() => comprobarActividades([archivo('una'), repetido]), /una\.yml · nombre del archivo: el identificador «una» ya lo usa una\.yaml/);
		assert.throws(() => comprobarActividades([archivo('Últim Refugi')]), /minúsculas/);
	});

	it('falla con un orden repetido', () => {
		assert.throws(() => comprobarActividades([archivo('una'), archivo('dos')]), /dos\.yaml · orden: el 1 ya lo usa una\.yaml/);
	});

	it('falla si una relacionada no existe o es ella misma', () => {
		assert.throws(() => comprobarActividades([archivo('una', { relacionadas: ['cap'] })]), /una\.yaml · relacionadas: no existe «cap»/);
		assert.throws(() => comprobarActividades([archivo('una', { relacionadas: ['una'] })]), /no puede estar ella misma/);
	});

	it('una actividad con página propia necesita alguna relacionada', () => {
		assert.throws(() => comprobarActividades([archivo('una', { categoria: 'activitats' })]), /necesita al menos una/);
	});

	it('no deja publicar una categoría que no tiene página', () => {
		assert.throws(() => comprobarActividades([archivo('una', { categoria: 'camp' })]), /«camp» no tiene página/);
		assert.doesNotThrow(() => comprobarActividades([archivo('una', { categoria: 'camp', estado: 'proximament' })]));
	});

	it('el formulario solo lleva las publicadas', () => {
		const actividades = comprobarActividades([archivo('una'), archivo('dos', { orden: 2, estado: 'proximament' })]);
		assert.deepEqual(opcionesFormulario(actividades), [{ id: 'una', nombre: texto('una') }]);
	});
});

describe('las actividades reales', () => {
	const actividades = comprobarActividades(leerArchivosDeActividades());

	it('son las siete de la spec, en su orden, y solo Montca Camp está en «Pròximament»', () => {
		assert.deepEqual(actividades.map(({ id }) => id), ['scape-room-castell', 'ultim-refugi', 'dia-de-campament', 'rutes', 'sports', 'repte-5-cims', 'camp']);
		assert.deepEqual(actividades.filter(({ data }) => data.estado === 'proximament').map(({ id }) => id), ['camp']);
	});

	it('no llevan ningún dato que Montca no haya dado (FR-008)', () => {
		// Al recibir un dato de M-1 a M-7, se añade al YAML y se quita su campo de aquí.
		for (const { id, data } of actividades) {
			for (const campo of ['precio', 'duracion', 'incluye', 'llevar', 'lugar', 'puntoEncuentro', 'fotos'] as const) {
				assert.equal(data[campo], undefined, `${id}: ${campo}`);
			}
		}
	});

	it('no afirman títulos, seguros ni certificados (FR-011)', () => {
		assert.doesNotMatch(JSON.stringify(actividades), /titulad|titulat|certificad|certificat|asseguran|segur[oe]|homologa/i);
	});

	it('el JSON del formulario está al día', () => {
		assert.deepEqual(actividadesGeneradas, opcionesFormulario(actividades));
	});
});
