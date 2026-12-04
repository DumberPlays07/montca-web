/** Categorías que una página de evento deja en el HTML para el script (C-04, HU-19). */
import type { CategoriaParaPlazas } from './estado.ts';

/** Lo único que hace falta de la raíz de la página (un `HTMLElement` lo cumple). */
export interface RaizConCategorias {
	querySelectorAll(selector: string): Iterable<{ getAttribute(nombre: string): string | null }>;
}

/** Los bloques de categoría de la página, con su máximo de equipos. */
export function categoriasDeEvento(raiz: RaizConCategorias): CategoriaParaPlazas[] {
	return Array.from(raiz.querySelectorAll('[data-categoria][data-max-equipos]')).map((bloque) => ({
		id: bloque.getAttribute('data-categoria') ?? '',
		maxEquipos: Number(bloque.getAttribute('data-max-equipos')),
	}));
}
