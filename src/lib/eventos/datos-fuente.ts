/**
 * De la respuesta de `FuentePlazas` a lo que necesita `calcularEstado`. La usan la página del evento,
 * las tarjetas de la lista y la franja de la portada.
 */
import { type EquiposPorCategoria, equiposPorCategoria } from './estado.ts';
import type { EstadoRemoto, ResultadoPlazas } from './fuente-plazas.ts';

/** Lo que se sabe por la fuente de plazas. Vacío sin fuente, con error o mientras no llega. */
export interface DatosFuente {
	recuento?: EquiposPorCategoria;
	estado?: EstadoRemoto;
}

/**
 * @returns el recuento y el estado remoto. Sin `recuento` si falta el de alguna categoría; vacío
 *   si la fuente no ha dado datos, y entonces el estado sale del YAML.
 */
export function datosDeFuente(resultado: ResultadoPlazas, idsCategorias: string[]): DatosFuente {
	if (resultado.tipo !== 'ok') {
		return {};
	}
	const recuento = equiposPorCategoria(resultado.plazas, idsCategorias);
	const completo = idsCategorias.every((id) => recuento[id] !== undefined);
	return { recuento: completo ? recuento : undefined, estado: resultado.estado };
}
