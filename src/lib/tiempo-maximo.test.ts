import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { limitarTiempo } from './tiempo-maximo.ts';

describe('limitarTiempo', () => {
	it('aborta la señal al pasar el tiempo, con un error de tiempo agotado', async () => {
		const tiempo = limitarTiempo(5);
		await new Promise((resolver) => tiempo.signal.addEventListener('abort', resolver, { once: true }));
		assert.equal(tiempo.signal.aborted, true);
		assert.equal((tiempo.signal.reason as Error).name, 'TimeoutError');
		tiempo.cancelar();
	});

	it('cancelar a tiempo deja la señal sin abortar y no deja ningún temporizador vivo', async () => {
		const tiempo = limitarTiempo(20);
		tiempo.cancelar();
		await new Promise((resolver) => setTimeout(resolver, 50));
		assert.equal(tiempo.signal.aborted, false);
	});
});
