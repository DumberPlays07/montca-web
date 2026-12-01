/**
 * Interfaz del proveedor de correo y su selección por `CORREO_PROVEEDOR` (contracts/correos.md, research R6).
 *
 * SOLO DE SERVIDOR. El proveedor es una pieza intercambiable: cambiarlo es tocar un archivo.
 */
import type { ConfiguracionCorreo } from '../configuracion.ts';
import { proveedorConsola } from './consola.ts';
import { proveedorMemoria } from './memoria.ts';

export interface CorreoSaliente {
	para: string;
	asunto: string;
	/** Alternativa en texto plano, en el mismo orden que el HTML. */
	texto: string;
	html: string;
	responderA: string;
}

/**
 * `reintentable`: un fallo de red, un 5xx o el límite diario dejan el correo `pendiente`; uno que
 * no lo es (dirección rechazada) lo deja `fallido` y visible en el panel.
 */
export type ResultadoEnvio = { ok: true } | { ok: false; codigo: string; reintentable: boolean };

export interface ProveedorCorreo {
	/** Nunca lanza: un fallo vuelve como `{ ok: false }`. No escribe el destinatario ni el cuerpo en los registros. */
	enviar(correo: CorreoSaliente): Promise<ResultadoEnvio>;
}

/** Crea el proveedor que dice `configuracion.proveedor`. */
export function crearProveedorCorreo(configuracion: ConfiguracionCorreo): ProveedorCorreo {
	switch (configuracion.proveedor) {
		case 'memoria':
			return proveedorMemoria();
		case 'consola':
			return proveedorConsola();
		case 'brevo':
			throw new Error('El proveedor brevo se conecta en T032.');
	}
}
