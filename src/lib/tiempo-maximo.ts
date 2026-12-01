/**
 * Tiempo máximo de una petición sin `AbortSignal.timeout()`.
 *
 * El temporizador de `AbortSignal.timeout()` no mantiene vivo el proceso de Node: si en ese momento no queda
 * nada más pendiente, Node da por terminado el bucle de eventos y cancela los tests que siguen («Promise
 * resolution is still pending but the event loop has already resolved»). Un `AbortController` con `setTimeout`
 * se comporta igual de cara a `fetch`, pero quien lo usa lo cancela al terminar y no deja ningún temporizador
 * vivo tras la respuesta.
 */
export interface TiempoMaximo {
	/** Se aborta al pasar el tiempo. Se pasa a `fetch` como `signal`. */
	signal: AbortSignal;
	/** Quita el temporizador. Hay que llamarlo siempre al terminar (`finally`). */
	cancelar(): void;
}

export function limitarTiempo(milisegundos: number): TiempoMaximo {
	const controlador = new AbortController();
	const temporizador = setTimeout(() => controlador.abort(new DOMException('Tiempo máximo agotado', 'TimeoutError')), milisegundos);
	return { signal: controlador.signal, cancelar: () => clearTimeout(temporizador) };
}
