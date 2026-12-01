/**
 * Función programada: recordatorios C3, reintentos de correo y avisos de borrado (research R5).
 * Hoy solo reintenta los correos pendientes (T070, research R7): lo que no salió al momento al crear el equipo.
 * La lógica está en `src/lib/inscripciones/tareas-programadas.ts`, donde se prueba sin Netlify.
 *
 * Punto abierto O6: la documentación de Netlify no dice cuál es la frecuencia mínima de una
 * función programada en el plan gratuito. Si «cada 10 minutos» no se admite, se cambia por `@hourly`:
 * el recordatorio de 24 h tiene una ventana de 24 h, así que una hora de retraso no lo estropea.
 * Solo corre en despliegues publicados (no en previews ni ramas); se prueba con «Run now» de Netlify.
 */
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import type { Config } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { reintentarCorreosPendientes } from '../../src/lib/inscripciones/tareas-programadas.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';

export default async (_peticion: Request): Promise<void> => {
	// Las demás tareas (encolar_recordatorios, avisos_borrado_vencidos…) se añaden aquí con su historia.
	await reintentarCorreosPendientes(process.env, {
		textosLegales: () => leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: (process.env.URL ?? '').trim(),
	});
};

export const config: Config = {
	schedule: '*/10 * * * *',
};
