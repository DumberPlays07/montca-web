/**
 * El límite por IP de los endpoints que cuentan cada intento (data-model §7, FR-107): se cuenta antes de mirar
 * nada, así que un intento fallido gasta lo mismo que uno bueno.
 *
 * SOLO DE SERVIDOR. Devuelve la respuesta que hay que dar si no se puede seguir, o `null`.
 */
import { errorDeNegocio, noDisponible } from './http.ts';
import type { Repositorio } from './repositorio.ts';

export async function contarIntento(repositorio: Repositorio, ipHash: string, accion: string): Promise<Response | null> {
	if (ipHash.trim() === '') {
		return noDisponible();
	}
	const limite = await repositorio.registrar_intento({ p_ip_hash: ipHash, p_accion: accion, p_contar: true });
	if (!limite.ok) {
		return noDisponible();
	}
	if (limite.permitido === false) {
		return errorDeNegocio('limite_intentos', { reintentarEnSegundos: Number(limite.reintentar_en) });
	}
	return null;
}
