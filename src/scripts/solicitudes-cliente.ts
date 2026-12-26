/**
 * Script del formulario de solicitudes de Contacte (spec 003, US4 y US5, D15).
 *
 * El formulario funciona sin esto (envío normal y redirección de la Function). Con JavaScript:
 * - enseña solo los campos del tipo elegido y quita la ayuda «solo si es un grupo…»;
 * - preselecciona `?tipus=` y `?activitat=`;
 * - valida en línea con las mismas reglas que el servidor (`validarSolicitud`), sin borrar nada;
 * - envía en JSON con el tiempo desde que se cargó la página (`ms`, antispam D8) y navega a la página de
 *   agradecimiento o de error, o pinta los errores de campo que devuelva el servidor.
 *
 * Nada de lo escrito se guarda en el navegador ni sale en la consola.
 */
import { textoDeError, textosSolicitudes } from '../components/solicitudes/textos-solicitudes.ts';
import type { Idioma } from '../components/textos-navegacion';
import { camposVisibles, destinoDeRespuesta, erroresEnOrden, idDeCampo, idDeError, preseleccion } from '../lib/solicitudes/cliente.ts';
import { esTipo, type IdTipo } from '../lib/solicitudes/catalogo.ts';
import { CAMPOS_FORMULARIO, validarSolicitud } from '../lib/solicitudes/validacion.ts';
import { limitarTiempo } from '../lib/tiempo-maximo.ts';
import { ejecutarOcupado, mostrarResumenErrores, ocultarResumenErrores, pintarErrorCampo, type ErrorDeCampo } from './inscripciones-cliente.ts';

/** Más que los 8 s que espera la Function al Apps Script. */
const TIEMPO_MAXIMO_ENVIO_MS = 15000;

function tipoElegido(formulario: HTMLFormElement): IdTipo | null {
	const marcado = formulario.querySelector<HTMLInputElement>('input[name="tipo"]:checked')?.value;
	return esTipo(marcado) ? marcado : null;
}

/** Enseña el tramo «Sobre el grup» y sus campos según el tipo. Lo oculto sigue en el formulario: el servidor lo descarta. */
function aplicarTipo(formulario: HTMLFormElement): void {
	const visibles = new Set<string>(camposVisibles(tipoElegido(formulario)));
	const tramo = formulario.querySelector<HTMLElement>('[data-tramo-grupo]');
	if (tramo !== null) {
		tramo.hidden = visibles.size === 0;
	}
	formulario.querySelectorAll<HTMLElement>('[data-campo-extra]').forEach((campo) => {
		campo.hidden = !visibles.has(campo.dataset.campoExtra ?? '');
	});
}

function preseleccionar(formulario: HTMLFormElement, busqueda: string): void {
	const { tipo, actividad } = preseleccion(busqueda);
	if (tipo !== null) {
		const radio = formulario.querySelector<HTMLInputElement>(`input[name="tipo"][value="${tipo}"]`);
		if (radio !== null) {
			radio.checked = true;
		}
	}
	if (actividad !== null) {
		const lista = formulario.querySelector<HTMLSelectElement>('select[name="actividad"]');
		if (lista !== null) {
			lista.value = actividad;
		}
	}
}

/** Lo que se envía: los campos del formulario como texto, la casilla como «si» y el tiempo. */
function leerEntrada(formulario: HTMLFormElement, cargadoEn: number): Record<string, string | number> {
	const entrada: Record<string, string | number> = {};
	new FormData(formulario).forEach((valor, nombre) => {
		if (typeof valor === 'string') {
			entrada[nombre] = valor;
		}
	});
	entrada.privacidad = formulario.querySelector<HTMLInputElement>('input[name="privacidad"]')?.checked ? 'si' : '';
	entrada.ms = Math.round(performance.now() - cargadoEn);
	return entrada;
}

/** Pinta los errores en cada campo y en el resumen (con el foco); sin errores, lo limpia todo. */
function pintarErrores(formulario: HTMLFormElement, idioma: Idioma, campos: Record<string, string>): void {
	for (const campo of CAMPOS_FORMULARIO) {
		pintarErrorCampo(formulario, idDeCampo(campo), null, idDeError(campo));
	}
	const resumen = formulario.querySelector<HTMLElement>('[data-resumen-errores]');
	const errores: ErrorDeCampo[] = erroresEnOrden(campos).map(([campo, codigo]) => {
		const texto = textoDeError(idioma, campo, codigo);
		pintarErrorCampo(formulario, idDeCampo(campo), texto, idDeError(campo));
		// La `legend` del tipo («Vosté és…») no se entiende en el resumen: se usa el nombre del bloque.
		return campo === 'tipo' ? { campo: idDeCampo(campo), texto, etiqueta: textosSolicitudes[idioma].tramoQuien } : { campo: idDeCampo(campo), texto };
	});
	if (resumen === null) {
		return;
	}
	if (errores.length === 0) {
		ocultarResumenErrores(resumen);
	} else {
		mostrarResumenErrores(resumen, textosSolicitudes[idioma].resumenTitulo, errores);
	}
}

function avisarFalloDeRed(formulario: HTMLFormElement, idioma: Idioma, visible: boolean): void {
	const aviso = formulario.querySelector<HTMLElement>('[data-aviso-envio]');
	if (aviso === null) {
		return;
	}
	const texto = aviso.querySelector('[data-texto-aviso]');
	if (texto !== null) {
		texto.textContent = visible ? textosSolicitudes[idioma].error_envio : '';
	}
	aviso.hidden = !visible;
}

async function enviar(entrada: Record<string, string | number>): Promise<{ estado: number; cuerpo: unknown }> {
	const tiempo = limitarTiempo(TIEMPO_MAXIMO_ENVIO_MS);
	try {
		const respuesta = await fetch('/api/solicitud', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(entrada),
			signal: tiempo.signal,
		});
		let cuerpo: unknown = null;
		try {
			cuerpo = await respuesta.json();
		} catch {
			// Una página de error de Netlify en vez de JSON: `destinoDeRespuesta` la trata como fallo.
		}
		return { estado: respuesta.status, cuerpo };
	} catch {
		// Sin red o tiempo agotado: estado 0, se avisa en el formulario sin perder lo escrito.
		return { estado: 0, cuerpo: null };
	} finally {
		tiempo.cancelar();
	}
}

function iniciar(formulario: HTMLFormElement): void {
	const cargadoEn = performance.now();
	const idioma: Idioma = formulario.dataset.idioma === 'es' ? 'es' : 'ca';
	const boton = formulario.querySelector<HTMLElement>('[data-boton-enviar]');

	formulario.noValidate = true;
	formulario.querySelectorAll<HTMLElement>('[data-ayuda-sin-js]').forEach((ayuda) => {
		ayuda.hidden = true;
	});
	preseleccionar(formulario, window.location.search);
	aplicarTipo(formulario);
	formulario.querySelectorAll<HTMLInputElement>('input[name="tipo"]').forEach((radio) => {
		radio.addEventListener('change', () => aplicarTipo(formulario));
	});

	formulario.addEventListener('submit', (evento) => {
		evento.preventDefault();
		if (boton === null) {
			return;
		}
		avisarFalloDeRed(formulario, idioma, false);
		const entrada = leerEntrada(formulario, cargadoEn);
		const validacion = validarSolicitud(entrada);
		if (!validacion.ok) {
			pintarErrores(formulario, idioma, validacion.campos);
			return;
		}
		pintarErrores(formulario, idioma, {});
		void ejecutarOcupado(boton, async () => {
			const { estado, cuerpo } = await enviar(entrada);
			const destino = destinoDeRespuesta(estado, cuerpo, idioma);
			if (destino.tipo === 'pagina') {
				window.location.assign(destino.url);
			} else if (destino.tipo === 'campos') {
				pintarErrores(formulario, idioma, destino.campos);
			} else {
				avisarFalloDeRed(formulario, idioma, true);
			}
		});
	});
}

document.querySelectorAll<HTMLFormElement>('form[data-formulario-solicitud]').forEach(iniciar);
