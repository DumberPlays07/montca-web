import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { htmlLegal } from './documento.ts';
import { domicilioAvisoLegal } from './domicilio.ts';

const AVISO = readFileSync(new URL('../../../docs/legal/aviso-legal.md', import.meta.url), 'utf8');
const INVENTADO = 'Carrer Inventat, 1, 00000 Enlloc';

describe('domicilioAvisoLegal', () => {
	it('usa AVISO_LEGAL_DOMICILIO, sin espacios sobrantes', () => {
		assert.equal(domicilioAvisoLegal({ AVISO_LEGAL_DOMICILIO: ` ${INVENTADO} `, CONTEXT: 'production' }, 'ca'), INVENTADO);
	});

	it('en producción, sin la variable o vacía, falla y dice qué hacer', () => {
		for (const valor of [undefined, '', '   ']) {
			assert.throws(() => domicilioAvisoLegal({ AVISO_LEGAL_DOMICILIO: valor, CONTEXT: 'production' }, 'es'), /AVISO_LEGAL_DOMICILIO.*Netlify/);
		}
	});

	it('fuera de producción pone un relleno que se nota, en el idioma de la página', () => {
		assert.match(domicilioAvisoLegal({}, 'ca'), /^\[domicili pendent.*AVISO_LEGAL_DOMICILIO/);
		assert.match(domicilioAvisoLegal({ CONTEXT: 'deploy-preview' }, 'es'), /^\[domicilio pendiente.*AVISO_LEGAL_DOMICILIO/);
	});
});

describe('aviso-legal.md publicado', () => {
	for (const lang of ['ca', 'es'] as const) {
		const html = htmlLegal(AVISO, lang, { domicilio: INVENTADO });
		const prefijo = lang === 'ca' ? '' : '/es';

		it(`${lang}: lleva lo que pide el art. 10 de la LSSI`, () => {
			for (const dato of ['Associació Juvenil i Esportiva Montca Actiu', 'G88904354', INVENTADO, 'montcaadventure@gmail.com', '722 79 60 66', 'CV-03-069000-A']) {
				assert.ok(html.includes(dato), dato);
			}
		});

		it(`${lang}: enlaza a la privacidad y a las cookies de su idioma`, () => {
			assert.ok(html.includes(`href="${prefijo}/privacitat/"`));
			assert.ok(html.includes(`href="${prefijo}/cookies/"`));
		});
	}

	it('el domicilio no está escrito en el documento', () => {
		assert.equal(AVISO.match(/\*\*Domicilio?:\*\* \{\{domicilio\}\}$/gm)?.length, 2);
	});
});
