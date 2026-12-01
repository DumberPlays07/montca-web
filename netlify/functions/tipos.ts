/**
 * Tipos de las Netlify Functions escritos a mano (research R13): el paquete `@netlify/functions`
 * solo aporta tipos y no se instala (constitución VI, cero librerías nuevas).
 *
 * Fuente: https://docs.netlify.com/build/functions/api/ (Context object y Config object),
 * leída el 01/12/2026. Solo se declara lo que la documentación da con tipo y lo que usan las
 * Functions; si Netlify añade campos, se amplía aquí. La documentación no da el tipo numérico de
 * `latitude` y `longitude`.
 */

export interface Context {
	/** IP del cliente. De aquí sale el HMAC para el límite de intentos (research R4). */
	ip: string;
	geo: {
		city?: string;
		country?: { code?: string; name?: string };
		latitude?: number;
		longitude?: number;
		subdivision?: { code?: string; name?: string };
		timezone?: string;
		postalCode?: string;
	};
	/** Grupos con nombre de `config.path` (por ejemplo `/pets/:name`). La consulta no está aquí. */
	params: Record<string, string>;
	site: { id?: string; name?: string; url?: string };
	deploy: { context?: string; id?: string; published?: boolean; skewProtectionToken?: string };
	account: { id?: string };
	requestId: string;
	/** Sigue ejecutándose tras devolver la respuesta (`ExtendableEvent.waitUntil`). */
	waitUntil(promesa: Promise<unknown>): void;
}

export type MetodoHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';

export interface Config {
	background?: boolean;
	/** Cada ruta empieza por `/`. */
	excludedPath?: string | string[];
	method?: MetodoHttp | MetodoHttp[];
	/** Cada ruta empieza por `/`; admite comodines y grupos con nombre (`URLPattern`). Excluyente con `schedule`. */
	path?: string | string[];
	preferStatic?: boolean;
	/** Expresión cron en UTC. La función deja de aceptar peticiones web. Excluyente con `path`. */
	schedule?: string;
}
