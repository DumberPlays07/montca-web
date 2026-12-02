/**
 * Enlaces absolutos de un equipo: el de invitación (para los compañeros) y el de gestión (privado, solo
 * para quien creó el equipo). Los tokens van en el fragmento (`#`): el navegador no los envía al servidor
 * ni quedan en los registros de acceso (FR-021, research R10).
 *
 * Los usan la respuesta de `POST /api/equipos` y el correo C1, tanto al enviarlo en el momento como al
 * reintentarlo desde la función programada: tienen que ser siempre los mismos.
 */
export type IdiomaEnlaces = 'ca' | 'es';

export interface EnlacesDelEquipo {
	enlaceInvitacion: string;
	enlaceGestion: string;
}

/**
 * `origen` es la URL de la web (`URL` de Netlify), con o sin barra final. Vacío: las rutas salen relativas
 * (solo pasa en local si Netlify no define `URL`; un correo no admite rutas relativas y su plantilla las rechaza).
 */
export function enlacesDelEquipo(
	origen: string,
	idioma: IdiomaEnlaces,
	tokenInvitacion: string,
	tokenGestion: string,
): EnlacesDelEquipo {
	const base = origen.replace(/\/+$/, '');
	const prefijo = idioma === 'es' ? '/es' : '';
	return {
		enlaceInvitacion: `${base}${prefijo}/inscripcio/equip/#t=${tokenInvitacion}`,
		enlaceGestion: `${base}${prefijo}/inscripcio/gestio/#g=${tokenGestion}`,
	};
}

/**
 * El enlace de reanudación de la verificación del tutor (C2 y C3, diseno.md S6), con el token en el fragmento como
 * los demás. Sin `origen` sale relativo, y la plantilla del correo lo rechaza.
 */
export function enlaceDeVerificacion(origen: string, idioma: IdiomaEnlaces, tokenReanudacion: string): string {
	const prefijo = idioma === 'es' ? '/es' : '';
	return `${origen.replace(/\/+$/, '')}${prefijo}/inscripcio/verificar/#v=${tokenReanudacion}`;
}
