/**
 * `MenusTorneo.astro` y su sitio en la página del evento. Se comprueba leyendo el código, como el resto de
 * comprobaciones de marcado; cómo queda se ha revisado en el navegador.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const leer = (nombre: string) => readFileSync(new URL(`../../components/eventos/${nombre}.astro`, import.meta.url), 'utf8');

describe('bloque de menús', () => {
	it('va entre el cartel y las plazas', () => {
		assert.match(leer('PaginaEvento'), /<CartellEvento [^>]*\/>\s*<MenusTorneo [^>]*\/>[\s\S]*<PlazasPorCategoria /);
	});

	it('un evento sin «menus» no pinta nada', () => {
		assert.match(leer('MenusTorneo'), /\{\s*menus && \(\s*<section/);
	});

	it('el WhatsApp es el de la web, sin escribir el número, en pestaña nueva y con su aviso', () => {
		const bloque = leer('MenusTorneo');
		// El número por defecto (el de BotonWhatsApp) y el mensaje propio de los menús.
		assert.match(bloque, /urlWhatsapp\(lang, undefined, t\(lang, 'menusMensajeWhatsapp'\)\)/);
		assert.doesNotMatch(bloque, /wa\.me|\d{9}/);
		assert.match(bloque, /target="_blank" rel="noopener"/);
		assert.match(bloque, /t\(lang, 'nuevaPestana'\)/);
	});
});
