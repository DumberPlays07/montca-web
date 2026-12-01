/**
 * Función programada: recordatorios C3, reintentos de correo y avisos de borrado (research R5).
 * Esqueleto sin tareas todavía.
 *
 * Punto abierto O6: la documentación de Netlify no dice cuál es la frecuencia mínima de una
 * función programada en el plan gratuito. Si «cada 10 minutos» no se admite, se cambia por `@hourly`:
 * el recordatorio de 24 h tiene una ventana de 24 h, así que una hora de retraso no lo estropea.
 * Solo corre en despliegues publicados (no en previews ni ramas); se prueba con «Run now» de Netlify.
 */
import type { Config } from '../../src/lib/inscripciones/netlify-tipos.ts';

export default async (_peticion: Request): Promise<void> => {
	// Las tareas (encolar_recordatorios, reclamar_correos, avisos_borrado_vencidos…) se añaden aquí.
};

export const config: Config = {
	schedule: '*/10 * * * *',
};
