/**
 * Lógica del script del formulario de solicitudes que no toca el DOM (spec 003, US4 y US5). La usa
 * `src/scripts/solicitudes-cliente.ts` y se prueba en Node.
 */
import type { Idioma } from '../../components/textos-navegacion.ts';
import { camposDelTipo, esActividad, esTipo, type CampoExtra, type IdActividad, type IdTipo } from './catalogo.ts';
import { CAMPOS_FORMULARIO, type CampoFormulario } from './validacion.ts';

const PREFIJO = 'solicitud';
const PAGINA_GRACIAS: Record<Idioma, string> = { ca: '/contacte/gracies/', es: '/es/contacte/gracias/' };
const PAGINA_ERROR: Record<Idioma, string> = { ca: '/contacte/error/', es: '/es/contacte/error/' };

/** `?tipus=` (G3) y `?activitat=` (D6), solo si son identificadores del catálogo. */
export function preseleccion(busqueda: string): { tipo: IdTipo | null; actividad: IdActividad | null } {
	const parametros = new URLSearchParams(busqueda);
	const tipo = parametros.get('tipus');
	const actividad = parametros.get('activitat');
	return { tipo: esTipo(tipo) ? tipo : null, actividad: esActividad(actividad) ? actividad : null };
}

/** Los campos del tramo «Sobre el grup» que se enseñan; sin tipo elegido, ninguno. */
export function camposVisibles(tipo: IdTipo | null): CampoExtra[] {
	return tipo === null ? [] : camposDelTipo(tipo);
}

export type Destino = { tipo: 'pagina'; url: string } | { tipo: 'campos'; campos: Record<string, string> } | { tipo: 'aviso' };

/**
 * Qué hacer con la respuesta de `/api/solicitud` (contracts/api-solicitud.md). `estado` 0 es que no hubo
 * respuesta (sin red): se avisa en el formulario, porque navegar a otra página tampoco funcionaría.
 */
export function destinoDeRespuesta(estado: number, cuerpo: unknown, idioma: Idioma): Destino {
	if (estado === 0) {
		return { tipo: 'aviso' };
	}
	const respuesta = typeof cuerpo === 'object' && cuerpo !== null ? (cuerpo as { ok?: unknown; error?: unknown; campos?: unknown }) : {};
	if (estado === 200 && respuesta.ok === true) {
		return { tipo: 'pagina', url: PAGINA_GRACIAS[idioma] };
	}
	const campos = respuesta.campos;
	if (respuesta.error === 'datos_no_validos' && typeof campos === 'object' && campos !== null && Object.keys(campos).length > 0) {
		return { tipo: 'campos', campos: campos as Record<string, string> };
	}
	return { tipo: 'pagina', url: PAGINA_ERROR[idioma] };
}

/** El control al que lleva el resumen de errores: el primer radio en el tipo. */
export function idDeCampo(campo: CampoFormulario): string {
	return campo === 'tipo' ? `${PREFIJO}-tipo-1` : `${PREFIJO}-${campo}`;
}

/** El hueco de error del campo (`ErrorCampo`); el tipo comparte uno para sus cinco radios. */
export function idDeError(campo: CampoFormulario): string {
	return `${PREFIJO}-${campo}-error`;
}

/** Los errores en el orden del formulario, solo de los campos que existen en él. */
export function erroresEnOrden(campos: Record<string, string>): Array<[CampoFormulario, string]> {
	return CAMPOS_FORMULARIO.filter((campo) => campos[campo] !== undefined).map((campo) => [campo, campos[campo]]);
}
