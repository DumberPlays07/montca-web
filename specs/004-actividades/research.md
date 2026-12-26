# Research: actividades de Montca (spec 004)

Cada apartado: **Decisión**, **Por qué** y **Alternativas**. Lo que ya decide la spec no se reabre.

## R1. YAML por actividad y esquema fuera de `content.config.ts`

- **Decisión**: `src/content/actividades/<id>.yaml`. El esquema está en `src/lib/actividades/esquema.ts` como función que recibe el validador de imagen, y `content.config.ts` le pasa el de Astro.
- **Por qué**: S-2 pide el sistema de los eventos. `astro:content` no existe fuera de Astro; `astro/zod` sí, así que el esquema se prueba con `node --test`.
- **Alternativas**: el esquema dentro de `content.config.ts` (no se puede probar suelto); un solo archivo con todas (más conflictos entre dos personas).

## R2. El formulario lee un JSON generado

- **Decisión**: `scripts/actividades/generar-catalogo.ts` escribe `src/lib/solicitudes/actividades.generated.json` con `id` y `nombre` de las publicadas, en orden. No se sube. Corre en `npm test`, `npm run build` y `npm run test:e2e`.
- **Por qué**: `catalogo.ts` lo usan el navegador, la Function y las pruebas, y ninguno puede leer colecciones ni YAML. Es lo que ya se hace con `textos-legales.generated.json`.
- **Alternativas**: pasar las actividades desde la página (la Function se quedaría sin lista); una prueba que compare dos copias (siguen siendo dos copias, contra FR-005).
- **Consecuencia**: el tipo `IdActividad` pasa a ser texto. Lo que llega de fuera lo sigue comprobando `esActividad`.

## R3. Reglas entre actividades

- **Decisión**: las comprueba el generador, que va antes del build: identificador u orden repetido, relacionada que no existe o que es ella misma, y las páginas propias sin ninguna relacionada.
- **Por qué**: el esquema de Astro mira los archivos de uno en uno, y una referencia rota no detiene el build.
- **Alternativas**: comprobarlo en la página (falla tarde y con peor mensaje).

## R4. Dos enlaces por actividad en la lista

- **Decisión**: una fila con el enlace a la página (nombre, frase y datos) y, debajo, «Demana pressupost», con el nombre de la actividad para lector de pantalla. Un enlace nunca va dentro del otro.
- **Por qué**: SC-001. HTML no permite enlaces anidados. A la derecha, en escritorio, lo tapaba el botón flotante de WhatsApp.
- **Alternativas**: la ficha sobre el mapa (P-4, descartada).

## R5. Edad y grupo, con palabras

- **Decisión**: `publico` y `grupo` son textos («Xiquets de 8 a 16 anys», «De 10 a 30 persones»).
- **Por qué**: el catálogo mezcla intervalos, versiones y equipos; con números harían falta excepciones. Un solo límite se dice tal cual.
- **Alternativas**: mínimo y máximo numéricos. Harán falta si C-02 filtra por edad; se añaden entonces.

## R6. Un solo nombre por actividad

- **Decisión**: el del formulario (G2). «Rutes temàtiques» y «Torneigs i jornades esportives» de Escoles pasan a «Montca Rutes» y «Montca Sports»; lo que decían va en la descripción. En la lista, si el formato y su única actividad se llaman igual, el nombre se lee una vez.
- **Por qué**: FR-005.

## R7. Qué sale en Escoles i AMPA

- **Decisión**: las publicadas de `activitats`, `rutes` y `sports`. Repte 5 Cims no, como hasta ahora: se hace por libre.
- **Por qué**: B-11 ya lo decidió; esta feature solo cambia de dónde salen los datos.

## R8. Actividad que se retira

- **Decisión**: se borra el archivo y se añade una redirección a Activitats. Hoy no hay ninguna, así que no se construye nada; está en [quickstart.md](quickstart.md).
- **Por qué**: es un caso raro y las redirecciones ya tienen su sitio.

## R9. Fotos sin metadatos

- **Decisión**: el generador rechaza una foto que lleve EXIF o XMP.
- **Por qué**: Astro limpia las versiones que genera, pero también copia la original a `dist/`, con su ubicación si la lleva. Se vio al probar con una foto falsa (FR-025).
- **Alternativas**: limpiarla al construir (haría falta otra librería o tocar el proceso de Astro).
