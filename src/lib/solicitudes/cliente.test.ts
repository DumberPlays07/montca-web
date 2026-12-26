/**
 * Lógica del script del formulario de solicitudes, sin DOM (spec 003, US4 y US5).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { camposVisibles, destinoDeRespuesta, erroresEnOrden, idDeCampo, idDeError, preseleccion } from './cliente.ts';

describe('preseleccion (US4, D6, G3)', () => {
	it('lee ?tipus= y ?activitat= si están en el catálogo', () => {
		assert.deepEqual(preseleccion('?tipus=escola&activitat=dia-de-campament'), { tipo: 'escola', actividad: 'dia-de-campament' });
		assert.deepEqual(preseleccion('tipus=empresa'), { tipo: 'empresa', actividad: null });
	});

	it('ignora lo que no está en el catálogo, vacío o repetido raro', () => {
		assert.deepEqual(preseleccion(''), { tipo: null, actividad: null });
		assert.deepEqual(preseleccion('?tipus=colegio&activitat=montca-camp'), { tipo: null, actividad: null });
		assert.deepEqual(preseleccion('?tipus=&activitat='), { tipo: null, actividad: null });
		assert.deepEqual(preseleccion('?tipus=ESCOLA'), { tipo: null, actividad: null });
		assert.deepEqual(preseleccion('?tipus=%3Cscript%3E'), { tipo: null, actividad: null });
	});
});

describe('camposVisibles (data-model §1)', () => {
	it('sin tipo elegido no enseña el tramo del grupo', () => {
		assert.deepEqual(camposVisibles(null), []);
	});

	it('cada tipo enseña sus campos', () => {
		assert.deepEqual(camposVisibles('particular'), []);
		assert.deepEqual(camposVisibles('grup'), ['personas', 'edades', 'fecha']);
		assert.deepEqual(camposVisibles('escola'), ['entidad', 'personas', 'edades', 'fecha']);
		assert.deepEqual(camposVisibles('entitat'), ['entidad', 'personas', 'edades', 'fecha']);
	});
});

describe('destinoDeRespuesta (US5)', () => {
	it('éxito → página de agradecimiento en el idioma', () => {
		assert.deepEqual(destinoDeRespuesta(200, { ok: true }, 'ca'), { tipo: 'pagina', url: '/contacte/gracies/' });
		assert.deepEqual(destinoDeRespuesta(200, { ok: true }, 'es'), { tipo: 'pagina', url: '/es/contacte/gracias/' });
	});

	it('errores de campo → se pintan en línea', () => {
		assert.deepEqual(destinoDeRespuesta(400, { ok: false, error: 'datos_no_validos', campos: { correo: 'formato' } }, 'ca'), {
			tipo: 'campos',
			campos: { correo: 'formato' },
		});
	});

	it('límite, no disponible o cuerpo raro → página de error', () => {
		for (const [estado, cuerpo] of [
			[429, { ok: false, error: 'limite_intentos' }],
			[503, { ok: false, error: 'no_disponible' }],
			[400, { ok: false, error: 'cuerpo_no_valido' }],
			[400, { ok: false, error: 'datos_no_validos' }],
			[502, '<html>'],
			[200, null],
			[200, { ok: 'sí' }],
		] as const) {
			assert.deepEqual(destinoDeRespuesta(estado, cuerpo, 'es'), { tipo: 'pagina', url: '/es/contacte/error/' }, `${estado} ${JSON.stringify(cuerpo)}`);
		}
	});

	it('sin respuesta (red caída) → aviso en el formulario, sin perder lo escrito', () => {
		assert.deepEqual(destinoDeRespuesta(0, null, 'ca'), { tipo: 'aviso' });
	});
});

describe('ids de los campos', () => {
	it('el tipo apunta a su primer radio y comparte un error; el resto, a su campo', () => {
		assert.equal(idDeCampo('tipo'), 'solicitud-tipo-1');
		assert.equal(idDeError('tipo'), 'solicitud-tipo-error');
		assert.equal(idDeCampo('correo'), 'solicitud-correo');
		assert.equal(idDeError('correo'), 'solicitud-correo-error');
		assert.equal(idDeCampo('privacidad'), 'solicitud-privacidad');
	});

	it('erroresEnOrden sigue el orden del formulario, no el del objeto', () => {
		assert.deepEqual(
			erroresEnOrden({ privacidad: 'obligatorio', tipo: 'obligatorio', correo: 'formato' }).map(([campo]) => campo),
			['tipo', 'correo', 'privacidad'],
		);
	});

	it('erroresEnOrden descarta los campos que el formulario no tiene', () => {
		assert.deepEqual(erroresEnOrden({ sitio_web: 'x', correo: 'formato' }), [['correo', 'formato']]);
	});
});
