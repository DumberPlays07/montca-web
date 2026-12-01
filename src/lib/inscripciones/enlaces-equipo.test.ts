import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enlacesDelEquipo } from './enlaces-equipo.ts';

describe('enlacesDelEquipo', () => {
	it('enValenciano_noLlevaPrefijoDeIdiomaYPoneLosTokensEnElFragmento', () => {
		assert.deepEqual(enlacesDelEquipo('https://montca.example', 'ca', 'INV', 'GES'), {
			enlaceInvitacion: 'https://montca.example/inscripcio/equip/#t=INV',
			enlaceGestion: 'https://montca.example/inscripcio/gestio/#g=GES',
		});
	});

	it('enCastellano_llevaElPrefijoEs', () => {
		assert.deepEqual(enlacesDelEquipo('https://montca.example', 'es', 'INV', 'GES'), {
			enlaceInvitacion: 'https://montca.example/es/inscripcio/equip/#t=INV',
			enlaceGestion: 'https://montca.example/es/inscripcio/gestio/#g=GES',
		});
	});

	it('conBarraFinalEnElOrigen_noLaDuplica', () => {
		assert.equal(enlacesDelEquipo('https://montca.example///', 'ca', 'INV', 'GES').enlaceInvitacion, 'https://montca.example/inscripcio/equip/#t=INV');
	});

	it('sinOrigen_devuelveRutasRelativas', () => {
		assert.equal(enlacesDelEquipo('', 'ca', 'INV', 'GES').enlaceGestion, '/inscripcio/gestio/#g=GES');
	});
});
