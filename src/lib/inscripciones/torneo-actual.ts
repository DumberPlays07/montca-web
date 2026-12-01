/**
 * El torneo de esta edición: es el `id` del YAML del evento (`src/content/eventos/`) y la clave de
 * `datosEvento` en el JSON legal. Las Functions no leen el YAML (`yaml` es una `devDependency`), así que el
 * identificador se escribe aquí, una sola vez, para todas. Una edición nueva cambia este valor y la semilla
 * del torneo a la vez.
 */
export const TORNEO_ACTUAL = 'torneig-nadal-2026';
