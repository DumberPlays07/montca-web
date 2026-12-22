# Research: formulario de solicitudes con CRM (spec 003)

Cada apartado: **Decisión**, **Por qué** y **Alternativas**. Las decisiones de Saúl (D1–D20, G1–G3 de la spec) no se reabren; aquí se decide solo cómo cumplirlas.

## R1. Un solo formulario HTML, con y sin JavaScript

- **Decisión**: `<form method="post" action="/api/solicitud">` normal, con todos los campos en el HTML. El script (`src/scripts/solicitudes-cliente.ts`) añade: mostrar u ocultar el tramo según el tipo, elegir tipo y actividad desde `?tipus=` y `?activitat=`, el tiempo desde la carga, la validación en línea con las reglas de `validacion.ts`, el botón ocupado y el envío con `fetch` en JSON. Si la respuesta es éxito, el script navega a la página de agradecimiento; si trae errores de campo, los pinta; si es otro error, navega a la página de error.
- **Por qué**: D15 (sin JavaScript tiene que funcionar) y una sola página de éxito y de error que mantener (brief de diseño).
- **Alternativas**: mensaje de éxito dentro de Contacte con JavaScript (dos sitios con el mismo texto); solo JavaScript (rompe D15).

## R2. Una Function propia en `/api/solicitud`

- **Decisión**: `netlify/functions/solicitud.mts` con `config.path = '/api/solicitud'`. La de inscripciones (`api-publica.mts`, que atiende `/api/*`) pasa a `excludedPath: ['/api/admin/*', '/api/solicitud']`, para que no haya dos Functions en la misma ruta.
- **Por qué**: la de inscripciones exige JSON, IBAN, proveedor de correo y Supabase en cada ruta (`leerConfiguracion`); el formulario necesita aceptar también un envío normal y responder con redirecciones. Mezclarlo complicaría las dos.
- **Alternativas**: un caso de uso más en `api-publica` (arrastra sus requisitos y su formato de respuesta).

## R3. Antispam en dos sitios

- **Decisión**:
  - **Campo trampa** `sitio_web` (nombre verosímil para un robot), fuera de la vista con CSS, `tabindex="-1"`, `autocomplete="off"` y `aria-hidden="true"` en su contenedor. Relleno → la Function responde éxito sin reenviar.
  - **Tiempo mínimo**: el script envía `ms` (milisegundos desde la carga). Si llega y es menor de 3000, igual que el campo trampa. Sin JavaScript no llega y no se comprueba (suposición aceptada).
  - **Límite por conexión** en el Apps Script (R4).
- **Por qué**: D8 y G1. Responder éxito a un robot no le da pistas (US6).
- **Alternativas**: captcha (descartado por D8).

## R4. Límite de 5 por hora en `CacheService`

- **Decisión**: la Function calcula `HMAC-SHA-256(IP, IP_HASH_PEPPER)` con `hashearIp` de `src/lib/inscripciones/codigos.ts` (la misma función y la misma clave que las inscripciones) y lo manda como `ipHash`. El script usa una **ventana fija de una hora**: clave `sol:<ipHash>:<hora>` (hora = `floor(ahora / 3600000)`), que guarda en `CacheService.getScriptCache()` con caducidad igual a los segundos que faltan para acabar la hora, así que se borra sola al acabarla. Lee, suma y escribe dentro de `LockService.getScriptLock()` para que dos envíos a la vez no pierdan una cuenta. La sexta en la misma hora → `limite_intentos`, sin guardar ni enviar. Si la caché o el bloqueo fallan → deja pasar (la solicitud vale más que el límite).
- **Por qué**: G1; no añade Supabase ni migraciones, y el *hash* no sale de Google, que ya es encargado de T1. `CacheService` puede olvidar antes de tiempo; con el campo trampa y el tiempo mínimo basta.
- **Alternativas**: `registrar_intento` de Supabase (descartado en G1); memoria de la Function (cada instancia cuenta por su lado).

## R5. Function → Apps Script

- **Decisión**: `fetch(url, { method: 'POST', body: JSON, redirect: 'follow', signal: AbortSignal.timeout(8000) })`. La aplicación web de Apps Script responde a `POST /exec` con una redirección 302 a `script.googleusercontent.com`; `fetch` la sigue con `GET` y recibe el JSON de `ContentService`. El `doPost` ya se ha ejecutado al redirigir. La Function **no reintenta** (FR-028). El JSON de respuesta es `{ ok: true, fila, avisoNoEnviado }` o `{ ok: false, error }` (contrato [apps-script.md](contracts/apps-script.md)); cualquier otra cosa (HTML de error de Google, tiempo agotado, estado distinto de 200) es `no_disponible`.
- **Por qué**: el Apps Script no puede devolver códigos HTTP propios ni leer cabeceras: el resultado va en el cuerpo, y el secreto también.
- **Tiempo**: 8 s deja margen dentro de los 10 s de una Function síncrona en el plan gratuito de Netlify.
- **Alternativas**: reintentar (duplicaría filas si el primer intento sí guardó).

## R6. Apps Script con pruebas en Node

- **Decisión**: el script se escribe en JavaScript plano sin `import`/`export` (en Apps Script todos los archivos comparten el ámbito global). `Logica.js` y `Textos.js` solo declaran funciones y constantes y no tocan servicios de Google. Las pruebas los cargan con `node:vm` en un contexto nuevo (`apps-script/solicitudes/cargar.ts`) y llaman a sus funciones. `Codigo.js` usa los servicios y se prueba a mano. En el repositorio llevan extensión `.js` y la guía dice con qué nombre crearlos en el editor (el editor los guarda como `.gs`).
- **Por qué**: D18, sin herramientas nuevas (ni `clasp` ni empaquetador).
- **Alternativas**: TypeScript compilado para Apps Script (necesita un paso de build y una librería); `clasp` (otra herramienta y credenciales en el ordenador).

## R7. Catálogo y reglas compartidas

- **Decisión**: `src/lib/solicitudes/catalogo.ts` define los 5 tipos (`particular`, `grup`, `escola`, `empresa`, `entitat`), qué campos extra pide cada uno, las 7 actividades con su identificador y sus nombres en los dos idiomas, y los límites de longitud. `validacion.ts` aplica las reglas y lo usan el script del navegador y la Function. La Function manda al script el **nombre en valenciano** de la actividad y del tipo (el Sheet y el aviso a Montca van en valenciano), además del identificador del tipo. El script vuelve a comprobar la forma (obligatorios por tipo, longitudes, correo, personas) con una copia de esas reglas en `Logica.js`; un archivo de casos compartido (`apps-script/solicitudes/casos-validacion.json`) lo prueban las dos implementaciones, así que no pueden separarse sin que falle una prueba.
- **Por qué**: FR-032 (el script no confía en la Function) sin duplicar el catálogo de actividades.
- **Alternativas**: que el script tenga su propio catálogo (dos listas que mantener).

## R8. Recuadro legal y casilla desde el generador

- **Decisión**: `scripts/legal/generar-textos.ts` pasa a leer también el apartado 1 de `capas-formularios.md` como `capa-solicitudes`, con su casilla «He leído la política de privacidad» en los dos idiomas. A diferencia de la del apartado 3, esta casilla no lleva nota debajo; el generador exige la nota solo donde ya la exigía. Se actualiza `specs/002-inscripciones-torneo/contracts/textos-legales.md` (el contrato del generador) con el recuadro nuevo. La versión de la política que se guarda es `versionPrivacidad` del mismo JSON.
- **Por qué**: constitución II e IV: el texto aprobado tiene una sola fuente.
- **Alternativas**: copiar el texto a `textos-solicitudes.ts` (dos fuentes que se separan).

## R9. Sheet preparado con código

- **Decisión**: `prepararHoja()` (idempotente):
  - pestaña `Sol·licituds` con la cabecera de [sheet-crm.md](contracts/sheet-crm.md), primera fila fija y columnas de texto con formato de texto;
  - validación de datos en «Estat» (lista fija) y en «Responsable» (lista de la propiedad `RESPONSABLES`, si existe; si no, sin validación);
  - formato condicional sobre toda la fila: primero el **rojo** de las «tancada» con más de 12 meses desde su fecha de cierre (regla con `EDATE(TODAY(); -12)`, así el rojo está siempre al día aunque el activador no haya pasado) y después un color por estado. El formato condicional manda sobre el color puesto a mano, así que el activador mensual no pinta: cuenta esas filas y avisa (D17);
  - vistas de filtro por tipo y por estado con el servicio avanzado `Sheets` (`batchUpdate` con `addFilterView`), que `appsscript.json` activa; si no está disponible, sigue sin ellas y lo dice en el registro;
  - pestaña `Resum` con `COUNTIF` por estado y por tipo.
  La fecha de cierre la pone el activador simple `onEdit`, que llama a la función pura `fechaDeCierre(estadoAnterior, estadoNuevo, ahora)`. La revisión mensual (`revisarPlazos`) usa `filasCaducadas(filas, ahora)` y la crea `crearActivador()` (un activador por tiempo, el día 1 de cada mes a las 9 h), que borra antes los activadores repetidos.
- **Por qué**: D9, D17 y la guía: que Montca no tenga que dar formato a mano.
- **Alternativas**: dar formato a mano siguiendo la guía (más largo y más fácil de equivocarse).

## R10. Correos desde la cuenta de Montca

- **Decisión**: `MailApp.sendEmail({ to, subject, body, htmlBody, replyTo, name: 'Montca Actiu' })`. El aviso va a `CORREOS_AVISO` (separadas por comas, se recortan los espacios y se ignoran las vacías), con «Responder a» el correo del solicitante. La respuesta automática va al solicitante, con «Responder a» la cuenta de Montca. Antes de enviar se mira `MailApp.getRemainingDailyQuota()`; si no llega para los dos, se envía primero el aviso. Cada fallo se apunta en «Aviso no enviado» («avís», «resposta» o los dos). El HTML sigue la **Plantilla de correo** de `DESIGN.md` (tablas, estilos en línea, sin imágenes) y todo texto libre se escapa.
- **Por qué**: D10–D13.
- **Alternativas**: `GmailApp` (pide más permisos sobre el buzón entero).

## R11. Nombres de las variables

- **Decisión**: en Netlify, `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO` (con el prefijo, para no confundirlas con las de las inscripciones), más `IP_HASH_PEPPER`, que ya existe. En el Apps Script, las propiedades `SECRETO`, `CORREOS_AVISO` y `RESPONSABLES` (opcional), como decidió Saúl. El valor de `SOLICITUDES_SECRETO` y el de `SECRETO` son el mismo.
- **Por qué**: D19 y el repositorio público.
