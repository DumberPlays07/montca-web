/**
 * Proveedor de correo para el desarrollo local (contracts/correos.md): no envía nada y NO imprime
 * el cuerpo, el asunto ni el destinatario, porque llevan códigos, enlaces con token y nombres
 * (FR-091). Solo deja constancia de que el envío se simuló.
 */
import type { ProveedorCorreo } from './proveedor.ts';

export function proveedorConsola(escribir: (linea: string) => void = console.log): ProveedorCorreo {
	return {
		async enviar() {
			escribir('[correo:consola] envío simulado, sin salir de este equipo');
			return { ok: true };
		},
	};
}
