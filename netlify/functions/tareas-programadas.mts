/**
 * Función programada: recordatorios C3, reintentos de correo y avisos de borrado (research R5).
 * Primero encola los recordatorios que tocan (T129) y después reintenta los correos pendientes (T070, research R7),
 * entre ellos esos C3.
 * La lógica está en `src/lib/inscripciones/tareas-programadas.ts`, donde se prueba sin Netlify.
 *
 * Punto abierto O6: la documentación de Netlify no dice cuál es la frecuencia mínima de una
 * función programada en el plan gratuito. Si «cada 10 minutos» no se admite, se cambia por `@hourly`:
 * el recordatorio de 24 h tiene una ventana de 24 h, así que una hora de retraso no lo estropea.
 * Solo corre en despliegues publicados (no en previews ni ramas); se prueba con «Run now» de Netlify.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import type { Config } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { encolarRecordatorios, enviarAvisosDeBorrado, reintentarCorreosPendientes } from '../../src/lib/inscripciones/tareas-programadas.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';

export default async (_peticion: Request): Promise<void> => {
	// Antes que los reintentos, para que los C3 de esta pasada salgan ya.
	await encolarRecordatorios(process.env);
	const opciones = {
		textosLegales: () => leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	};
	await reintentarCorreosPendientes(process.env, opciones);
	await enviarAvisosDeBorrado(process.env, opciones);
};

export const config: Config = {
	schedule: '*/10 * * * *',
};
