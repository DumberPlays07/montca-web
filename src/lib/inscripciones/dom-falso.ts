/**
 * DOM mínimo para probar `admin-cliente.ts` en Node, con la misma idea que el `Nodo` de
 * `inscripciones-cliente.test.ts` y además `<template>` y `cloneNode` en profundidad. Solo para las pruebas.
 *
 * Entiende los selectores simples que usa el script: `etiqueta`, `#id`, `.clase`, `[atributo]`,
 * `[atributo="valor"]`, descendientes (`A B`) y listas separadas por comas. No hay `innerHTML`: si el código lo usara, no habría dónde escribir.
 */
export class Nodo {
	hidden = false;
	disabled = false;
	checked = false;
	open = false;
	value = '';
	hijos: Nodo[] = [];
	padre: Nodo | null = null;
	escuchas: Array<{ tipo: string; funcion: (evento: unknown) => void }> = [];
	atributos: Map<string, string>;
	etiqueta: string;
	private texto = '';
	static enfocado: Nodo | null = null;
	static raiz: Nodo;

	constructor(etiqueta: string, atributos: Record<string, string> = {}, hijos: Array<Nodo | string> = []) {
		this.etiqueta = etiqueta;
		this.atributos = new Map(Object.entries(atributos));
		this.replaceChildren(...hijos);
	}

	get dataset(): Record<string, string | undefined> {
		const clave = (nombre: string) => `data-${nombre.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`)}`;
		return new Proxy({} as Record<string, string | undefined>, {
			get: (_, nombre: string) => this.atributos.get(clave(nombre)),
			set: (_, nombre: string, valor: string) => {
				this.atributos.set(clave(nombre), String(valor));
				return true;
			},
		});
	}

	get id(): string {
		return this.atributos.get('id') ?? '';
	}
	set id(valor: string) {
		this.atributos.set('id', valor);
	}
	get classList() {
		const clases = () => (this.atributos.get('class') ?? '').split(' ').filter(Boolean);
		return {
			contains: (clase: string) => clases().includes(clase),
			add: (clase: string) => {
				this.atributos.set('class', [...clases().filter((otra) => otra !== clase), clase].join(' '));
			},
			toggle: (clase: string, poner: boolean) => {
				const otras = clases().filter((otra) => otra !== clase);
				this.atributos.set('class', (poner ? [...otras, clase] : otras).join(' '));
			},
		};
	}
	get textContent(): string {
		return this.texto + this.hijos.map((hijo) => hijo.textContent).join('');
	}
	set textContent(valor: string) {
		this.replaceChildren();
		this.texto = valor;
	}
	/** Todo lo que hay en el árbol (textos, atributos y valores): para comprobar que algo ya no está. */
	volcado(): string {
		return [this.texto, this.value, ...this.atributos.values(), ...this.hijos.map((hijo) => hijo.volcado())].join(' ');
	}
	get content(): Nodo {
		return this;
	}
	get firstElementChild(): Nodo | null {
		return this.hijos[0] ?? null;
	}
	get ownerDocument() {
		return {
			createElement: (etiqueta: string) => new Nodo(etiqueta),
			getElementById: (id: string) => Nodo.raiz.querySelector(`#${id}`),
			get activeElement() {
				return Nodo.enfocado;
			},
		};
	}
	cloneNode(profundo = false): Nodo {
		const copia = new Nodo(this.etiqueta, Object.fromEntries(this.atributos));
		copia.texto = this.texto;
		copia.hidden = this.hidden;
		copia.disabled = this.disabled;
		if (profundo) {
			copia.append(...this.hijos.map((hijo) => hijo.cloneNode(true)));
		}
		return copia;
	}
	append(...nodos: Nodo[]): void {
		for (const nodo of nodos) {
			nodo.remove();
			nodo.padre = this;
			this.hijos.push(nodo);
		}
	}
	remove(): void {
		if (this.padre !== null) {
			this.padre.hijos = this.padre.hijos.filter((hijo) => hijo !== this);
			this.padre = null;
		}
	}
	replaceWith(nodo: Nodo): void {
		const padre = this.padre;
		if (padre !== null) {
			const sitio = padre.hijos.indexOf(this);
			nodo.remove();
			padre.hijos[sitio] = nodo;
			nodo.padre = padre;
			this.padre = null;
		}
	}
	replaceChildren(...nodos: Array<Nodo | string>): void {
		this.hijos.forEach((hijo) => (hijo.padre = null));
		this.hijos = [];
		this.texto = nodos.filter((nodo) => typeof nodo === 'string').join('');
		this.append(...nodos.filter((nodo) => typeof nodo !== 'string'));
	}
	setAttribute(nombre: string, valor: string): void {
		this.atributos.set(nombre, valor);
	}
	removeAttribute(nombre: string): void {
		this.atributos.delete(nombre);
	}
	hasAttribute(nombre: string): boolean {
		return this.atributos.has(nombre);
	}
	getAttribute(nombre: string): string | null {
		return this.atributos.get(nombre) ?? null;
	}
	closest(selector: string): Nodo | null {
		return this.coincide(selector) ? this : (this.padre?.closest(selector) ?? null);
	}
	private coincide(lista: string): boolean {
		return lista.split(', ').some((selector) => {
			// Los espacios de dentro de `[…]` no separan.
			const partes = selector.split(/ (?![^[]*\])/);
			return this.coincideUno(partes.pop()!) && this.tieneAntepasados(partes);
		});
	}
	/** Si los antepasados cumplen `partes`, de dentro afuera y con otros elementos entre medias. */
	private tieneAntepasados(partes: string[]): boolean {
		if (partes.length === 0) {
			return true;
		}
		const padre = this.padre;
		if (padre === null) {
			return false;
		}
		return padre.tieneAntepasados(padre.coincideUno(partes.at(-1)!) ? partes.slice(0, -1) : partes);
	}
	private coincideUno(selector: string): boolean {
		const sinAtributos = selector.replace(/\[[^\]]*\]/g, '');
		const clase = /\.([\w-]+)/.exec(sinAtributos)?.[1];
		const etiqueta = /^[a-z0-9]+/.exec(sinAtributos)?.[0];
		const id = /#([\w-]+)/.exec(sinAtributos)?.[1];
		if (clase !== undefined && !this.classList.contains(clase)) {
			return false;
		}
		if (etiqueta !== undefined && etiqueta !== this.etiqueta) {
			return false;
		}
		if (id !== undefined && id !== this.id) {
			return false;
		}
		return [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, nombre, valor]) =>
			valor === undefined ? this.atributos.has(nombre!) : this.atributos.get(nombre!) === valor,
		);
	}
	querySelectorAll(selector: string): Nodo[] {
		// Como en el navegador, lo que hay dentro de un `<template>` no se encuentra desde fuera.
		return this.hijos.flatMap((hijo) => [
			...(hijo.coincide(selector) ? [hijo] : []),
			...(hijo.etiqueta === 'template' ? [] : hijo.querySelectorAll(selector)),
		]);
	}
	querySelector(selector: string): Nodo | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}
	focus(): void {
		Nodo.enfocado = this;
	}
	showModal(): void {
		this.open = true;
	}
	/** Como el `<dialog>` real: cerrar (con el botón o con Escape) dispara `close`. */
	close(): void {
		if (this.open) {
			this.open = false;
			this.emitir('close');
		}
	}
	reset(): void {
		for (const control of this.querySelectorAll('input, textarea')) {
			if (!['radio', 'checkbox'].includes(control.getAttribute('type') ?? '')) {
				control.value = '';
				control.checked = false;
			}
		}
	}
	addEventListener(tipo: string, funcion: (evento: unknown) => void): void {
		this.escuchas.push({ tipo, funcion });
	}
	removeEventListener(): void {}
	/** Dispara el evento aquí y lo hace subir hasta la raíz, con `target`, para probar la delegación. */
	emitir(tipo: string, extra: Record<string, unknown> = {}): void {
		let parado = false;
		const evento = {
			target: this,
			preventDefault() {},
			stopPropagation() {
				parado = true;
			},
			...extra,
		};
		for (let nodo: Nodo | null = this; nodo !== null && !parado; nodo = nodo.padre) {
			for (const escucha of nodo.escuchas.filter((e) => e.tipo === tipo)) {
				escucha.funcion(evento);
			}
		}
	}
}

export const el = (etiqueta: string, atributos: Record<string, string> = {}, ...hijos: Array<Nodo | string>) =>
	new Nodo(etiqueta, atributos, hijos);

/** Deja terminar las promesas pendientes. */
export const tic = () => new Promise((resolver) => setImmediate(resolver));
