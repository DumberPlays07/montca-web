/**
 * Proveedor de correo en memoria para los tests (contracts/correos.md): guarda los correos en una
 * lista que la prueba lee. No sale nada a la red. Con `CONTEXT=production` la configuración lo rechaza.
 */
import type { CorreoSaliente, ProveedorCorreo, ResultadoEnvio } from './proveedor.ts';

export interface ProveedorEnMemoria extends ProveedorCorreo {
	readonly enviados: CorreoSaliente[];
	/** El próximo envío devuelve este resultado (una sola vez); si es un fallo, el correo no se guarda. */
	preparar(resultado: ResultadoEnvio): void;
}

export function proveedorMemoria(): ProveedorEnMemoria {
	const enviados: CorreoSaliente[] = [];
	const preparados: ResultadoEnvio[] = [];
	return {
		enviados,
		preparar(resultado) {
			preparados.push(resultado);
		},
		async enviar(correo) {
			const resultado = preparados.shift() ?? { ok: true };
			if (resultado.ok) {
				enviados.push({ ...correo });
			}
			return resultado;
		},
	};
}
