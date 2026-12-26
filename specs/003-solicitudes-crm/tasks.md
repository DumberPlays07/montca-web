---

description: "Tareas de la spec 003: formulario de solicitudes con CRM"
---

# Tasks: Formulario de solicitudes con CRM

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [diseno.md](diseno.md), [quickstart.md](quickstart.md)

**Tests**: sí. Saúl pide `node --test` para la lógica del Apps Script (D18) y el proyecto exige pruebas en verde antes de cada PR. Cada prueba se escribe antes que su código y se ve fallar.

**Organización**: por historia. Zonas (`docs/decisiones.md`): Saúl, textos, formularios e i18n; Pablo, componentes y estilos. Aquí todo lo hace Saúl con Claude Code. Los componentes nuevos (`CampoArea`, `CampoLista`) siguen `formulario.css` sin estilos propios, y el PR lo revisa Pablo.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Añadir `"apps-script/**/*.test.ts"` al script `test` de `package.json` y `scripts/solicitudes.dist-test.ts` al `postbuild`
- [X] T002 [P] Añadir `src/components/solicitudes` y `src/lib/solicitudes` a `ARCHIVOS_DE_TEXTOS` en `scripts/comprobar-textos-pendientes.ts` (y su prueba en `scripts/comprobar-textos-pendientes.test.ts`, si existe)

---

## Phase 2: Foundational

**⚠️ Bloquea todas las historias.**

- [X] T003 [P] Prueba de `src/lib/solicitudes/catalogo.test.ts`: 5 tipos `particular`, `grup`, `escola`, `empresa`, `entitat`; 7 actividades `scape-room-castell`, `ultim-refugi`, `dia-de-campament`, `rutes`, `sports`, `repte-5-cims`, `no-ho-se`, con nombre en `ca` y `es`; campos extra por tipo según data-model §1; ninguna actividad menciona «passaport» ni «pasaporte»
- [X] T004 [P] Catálogo en `src/lib/solicitudes/catalogo.ts` (tipos, actividades, `camposDelTipo(tipo)`, límites: nombre/entidad/edades 200, fecha 100, mensaje 3000, correo 254, personas 1–1000, teléfono 9–15 cifras)
- [X] T005 Tabla de casos compartida en `apps-script/solicitudes/casos-validacion.json` (entrada → errores esperados por campo): vacíos, solo espacios, límites y límite + 1, correo sin `@` o con espacios, personas 0, -1, 1.5, `abc`, 1000 y 1001, teléfono corto, con `+` y con espacios, `ñ`/tildes/comillas, campos de otro tipo descartados
- [X] T006 Prueba de `src/lib/solicitudes/validacion.test.ts` que recorre `casos-validacion.json` y comprueba también tipo y actividad desconocidos (`no_valido`), actividad vacía → `no-ho-se` y privacidad sin marcar (`obligatorio`)
- [X] T007 `validarSolicitud(entrada)` en `src/lib/solicitudes/validacion.ts`: devuelve `{ ok: true, datos }` (recortados, con solo los campos del tipo, `personas` como número) o `{ ok: false, campos }` con códigos `obligatorio`, `formato`, `demasiado_largo`, `fuera_de_rango`, `no_valido`
- [X] T008 [P] Generador legal: prueba en `scripts/legal/generar-textos.test.ts` de que sale `capa-solicitudes` con su casilla en `ca` y `es` (sin nota obligatoria), y cambio en `scripts/legal/generar-textos.ts` (`CAPAS_ESPERADAS` con el apartado 1; casilla permitida en `capa-solicitudes` y en la de crear equipo infantil/cadete; nota exigida solo en esta última); tipos en `src/lib/inscripciones/textos-legales.ts` si hace falta; contrato en `specs/002-inscripciones-torneo/contracts/textos-legales.md`
- [X] T009 [P] Textos de interfaz en `src/components/solicitudes/textos-solicitudes.ts` (`{ ca, es }`, de usted): título y entrada de la sección, tipos, etiquetas y ayudas, «(opcional)», ayuda del tramo sin JavaScript, opción vacía de actividad, plazo, botón y «Enviant…», errores por código, resumen de errores, páginas de agradecimiento y error, y el título de la sección en Contacte; prueba de que las dos lenguas tienen las mismas claves en `src/components/solicitudes/textos-solicitudes.test.ts` — *Hecho:* la prueba de claves y del usted está en `src/lib/inscripciones/diccionarios.test.ts` (se añadió `textos-solicitudes` a `DICCIONARIOS_CON_USTED`), no en un archivo aparte.

**Checkpoint**: catálogo, reglas y textos listos.

---

## Phase 3: User Story 1 - Pedir información o presupuesto (Priority: P1) 🎯 MVP

**Goal**: el formulario en Contacte envía a `/api/solicitud` y se llega al agradecimiento.

**Independent Test**: con un Apps Script falso, enviar una solicitud válida de cada tipo con y sin JavaScript y llegar a la página de agradecimiento en el idioma de la página.

### Tests

- [X] T010 [P] [US1] Pruebas de `src/lib/solicitudes/api-solicitud.test.ts` con `fetch` falso, según `contracts/api-solicitud.md`: solo `POST`; JSON y `x-www-form-urlencoded`; cuerpo > 32 KB; éxito → `200 {ok:true}` (JSON) o `303` a `/contacte/gracies/` o `/es/contacte/gracias/`; el cuerpo enviado al script lleva `secreto`, `ipHash` (64 hex), `versionPrivacidad`, `tipoNombre` y `actividadNombre`, y nunca la IP; `Cache-Control: no-store`
- [X] T011 [P] [US1] Pruebas en `src/lib/inscripciones/funciones-netlify.test.ts`: `solicitud.mts` declara `path: '/api/solicitud'`; `api-publica.mts` excluye `['/api/admin/*', '/api/solicitud']` (se cambia la aserción actual, que fijaba solo `/api/admin/*`, porque la ruta nueva es de otra Function)

### Implementation

- [X] T012 [US1] `manejarSolicitud(peticion, contexto, opciones)` en `src/lib/solicitudes/api-solicitud.ts`: leer el cuerpo según `Content-Type`, validar con `validarSolicitud`, comprobar configuración (`SOLICITUDES_APPS_SCRIPT_URL`, `SOLICITUDES_SECRETO`, `IP_HASH_PEPPER`, IP), `hashearIp` de `src/lib/inscripciones/codigos.ts`, reenviar con `fetch` inyectable y `AbortSignal.timeout(8000)` sin reintentos, traducir la respuesta (tabla de `contracts/apps-script.md`) y responder JSON o `303`; registro de una línea sin datos
- [X] T013 [US1] Function `netlify/functions/solicitud.mts` (config `path: '/api/solicitud'`, `method: 'POST'`; versión de la política de `textos-legales.generated.json`) y `excludedPath` en `netlify/functions/api-publica.mts` — *Hecho sin `method: 'POST'`* en la config: así un GET recibe el 405 en JSON de la Function y no un 404 de Netlify.
- [X] T014 [P] [US1] `src/components/solicitudes/CampoArea.astro` (área de texto de 6 líneas, con las mismas piezas que `CampoTexto`: etiqueta, ayuda, hueco de error, `aria-describedby`, `maxlength`) y `src/components/solicitudes/CampoLista.astro` (desplegable nativo con opción vacía), con las clases de `src/components/inscripciones/formulario.css`
- [X] T015 [US1] `src/components/solicitudes/FormularioSolicitud.astro` en el orden de `diseno.md` §2: `GrupoOpciones` de tipo, `CampoTexto` de nombre, correo (`type=email`, `autocomplete=email`) y teléfono (`type=tel`, corto), `TramoFormulario` «Sobre el grup» con entidad, personas (`inputmode=numeric`, corto), edades y fecha, `CampoLista` de actividad, `CampoArea` de mensaje, `RecuadroInformativo` con `capa-solicitudes`, `CasillaLegal` de privacidad, frase del plazo, campo trampa `sitio_web` (contenedor `aria-hidden`, `tabindex="-1"`, `autocomplete="off"`, fuera de la vista), `idioma` oculto y `BotonEnviar`; `method="post"`, `action="/api/solicitud"`, `novalidate` solo lo pone el script
- [X] T016 [US1] Sección `#formulari` en `src/components/PaginaContacto.astro`, entre el correo y «També et pot servir», sin tocar el resto de la página
- [X] T017 [P] [US1] Páginas de agradecimiento: `src/components/solicitudes/PaginaResultadoSolicitud.astro` (variantes `gracies` y `error`, `noindex`) y `src/pages/contacte/gracies.astro`, `src/pages/es/contacte/gracias.astro`
- [X] T018 [US1] Prueba sobre `dist/` en `scripts/solicitudes.dist-test.ts`: el formulario está en `contacte/index.html` y `es/contacte/index.html` con `id="formulari"`, `action="/api/solicitud"` y `method="post"`; las páginas de agradecimiento existen y llevan `noindex`; el campo trampa lleva `tabindex="-1"`

**Checkpoint**: MVP: se puede enviar y se llega al agradecimiento (sin Google, con el Apps Script falso de las pruebas).

---

## Phase 4: User Story 2 - Montca recibe la solicitud y la gestiona en el Sheet (Priority: P1)

**Goal**: el Apps Script guarda la fila, avisa a Montca y el Sheet queda preparado.

**Independent Test**: `node --test apps-script/` en verde; a mano, la guía hasta ver la fila y el aviso.

### Tests

- [X] T019 [P] [US2] `apps-script/solicitudes/cargar.ts`: carga `Logica.js` y `Textos.js` en un contexto `node:vm` y devuelve sus funciones
- [X] T020 [P] [US2] Pruebas de `apps-script/solicitudes/logica.test.ts`: `secretoValido` (vacío o distinto → falso); `validarSolicitud` con `casos-validacion.json` (mismos resultados que la Function en lo que el script comprueba); `filaDeSolicitud` en el orden A–R de data-model §4, estado `nova`, `Sí (privacidad-v1)`, sin `ipHash`; `textoSeguro` pone `'` delante de `=`, `+`, `-`, `@`; `enlaceFila(url, gid, fila)`; `destinatarios('a@x.es, ,b@x.es ')` → 2; `fechaDeCierre` (entrar en `tancada` → ahora; salir → vacía; otro cambio → sin cambios)

### Implementation

- [X] T021 [US2] `apps-script/solicitudes/Logica.js` (JavaScript plano, sin módulos ni servicios de Google): las funciones de T020 y `COLUMNAS`, `ESTADOS`
- [X] T022 [US2] `apps-script/solicitudes/Codigo.js`: `doPost(e)` en el orden de `contracts/apps-script.md` (secreto, límite, validar, `appendRow`, correos, respuesta JSON con `ContentService`), `prepararHoja()` según `contracts/sheet-crm.md` (idempotente; vistas de filtro con el servicio avanzado `Sheets`, saltándolas si no está), `onEdit(e)` para la fecha de cierre y `probarCorreo()`
- [X] T023 [US2] Aviso a Montca (S1 de `contracts/correos.md`) en `apps-script/solicitudes/Textos.js` (`avisoMontca(datos, enlace)` → `{ asunto, texto, html }`, todo escapado) con su prueba en `apps-script/solicitudes/textos.test.ts`
- [X] T024 [US2] `apps-script/solicitudes/appsscript.json`: `timeZone: "Europe/Madrid"`, `runtimeVersion: "V8"`, servicio avanzado Sheets v4, `webapp: { executeAs: "USER_DEPLOYING", access: "ANYONE_ANONYMOUS" }`, `exceptionLogging: "STACKDRIVER"`

**Checkpoint**: con la guía hecha, una solicitud llega al Sheet y al correo de Montca.

---

## Phase 5: User Story 8 - Desplegar con la cuenta de Montca siguiendo una guía (Priority: P1)

**Goal**: una guía que Saúl o Claude in Chrome siguen sin preguntar.

**Independent Test**: seguirla en una cuenta de pruebas y llegar a una solicitud real.

- [X] T025 [US8] `docs/guia-solicitudes-apps-script.md`: crear el Sheet (nombre exacto), abrir Extensiones → Apps Script, crear los archivos `Logica`, `Textos` y `Codigo` y pegar cada uno, mostrar y pegar `appsscript.json`, guardar, lanzar `prepararHoja` y aceptar los permisos (qué pantallas salen y qué pulsar en «Google no ha verificado esta aplicación»), poner `SECRETO` (cómo generarlo) y `CORREOS_AVISO` (y `RESPONSABLES`), lanzar `probarCorreo`, lanzar `crearActivador`, desplegar como aplicación web y copiar la URL, poner `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO` en Netlify (secretas, contexto producción y, si se quiere probar en la vista previa, Deploy Previews), redesplegar, prueba completa (tabla del quickstart), cómo actualizar el script (nueva versión del despliegue, misma URL) y qué hacer al pasar a Google Workspace (A-25). Qué se tiene que ver tras cada paso. Ninguna URL, secreto ni correo real

---

## Phase 6: User Story 3 - Respuesta automática (Priority: P2)

**Goal**: el solicitante recibe un correo en su idioma, de usted, sin su mensaje.

**Independent Test**: prueba de textos en los dos idiomas; a mano, recibirlo.

- [X] T026 [P] [US3] Prueba en `apps-script/solicitudes/textos.test.ts`: `respuestaAutomatica('ca'|'es')` lleva los textos de S2, el enlace `wa.me` del número principal, el usted, y no contiene el mensaje del solicitante; idioma desconocido → `ca`
- [X] T027 [US3] `respuestaAutomatica(idioma)` en `apps-script/solicitudes/Textos.js` y su envío en `doPost` de `apps-script/solicitudes/Codigo.js` (después del aviso; cuota con `MailApp.getRemainingDailyQuota()`; fallos a la columna R con `Logica.avisoNoEnviado(fallos)`), con prueba de `avisoNoEnviado` en `apps-script/solicitudes/logica.test.ts`

---

## Phase 7: User Story 4 - Llegar con la actividad o el tipo ya elegidos (Priority: P2)

**Goal**: `?tipus=` y `?activitat=` preseleccionan.

**Independent Test**: abrir `/contacte/?tipus=escola&activitat=dia-de-campament#formulari`.

- [X] T028 [P] [US4] Prueba de `src/lib/solicitudes/cliente.test.ts`: `preseleccion(search)` devuelve tipo y actividad solo si existen en el catálogo; `camposVisibles(tipo)` según data-model §1
- [X] T029 [US4] `preseleccion` y `camposVisibles` en `src/lib/solicitudes/cliente.ts` (sin DOM) y su uso en `src/scripts/solicitudes-cliente.ts` (marcar el radio y la opción; mostrar u ocultar el tramo y la entidad; sin JavaScript todo se ve)

---

## Phase 8: User Story 5 - Errores claros sin perder lo escrito (Priority: P2)

**Goal**: errores en línea y página de error.

**Independent Test**: enviar vacío, con correo mal escrito y con el Apps Script caído.

- [X] T030 [P] [US5] Pruebas en `src/lib/solicitudes/api-solicitud.test.ts`: datos no válidos → `400` con `campos` (JSON) o `303` a `/contacte/error/` o `/es/contacte/error/`; sin configuración, script caído (lanza), lento (aborta), HTML en lugar de JSON, `no_autorizado`, `no_guardada`, `limite_intentos` → los códigos de la tabla; nunca reintenta (una sola llamada a `fetch`); los registros no contienen el correo ni el nombre
- [X] T031 [P] [US5] Prueba en `src/lib/solicitudes/cliente.test.ts`: `destinoDeRespuesta(estado, cuerpo, idioma)` → agradecimiento, errores de campo o página de error
- [X] T032 [US5] En `src/scripts/solicitudes-cliente.ts`: validación en línea con `validarSolicitud` (solo los campos visibles), `ResumenErrores` con foco, errores por campo sin borrar lo escrito, botón ocupado durante el envío (`aria-busy`, «Enviant…»), envío JSON y navegación según `destinoDeRespuesta`
- [X] T033 [P] [US5] Páginas de error `src/pages/contacte/error.astro` y `src/pages/es/contacte/error.astro` con `PaginaResultadoSolicitud` (variante `error`), y su comprobación en `scripts/solicitudes.dist-test.ts`

---

## Phase 9: User Story 6 - Que no entre spam (Priority: P2)

**Goal**: el campo trampa, el tiempo y el límite.

**Independent Test**: campo trampa relleno o `ms` < 3000 → agradecimiento sin llamar al script; sexta solicitud → error.

- [X] T034 [P] [US6] Pruebas en `src/lib/solicitudes/api-solicitud.test.ts`: `sitio_web` relleno o `ms` < 3000 → éxito sin llamar a `fetch`; `ms` ausente → se sigue; `ms` ≥ 3000 → se sigue
- [X] T035 [P] [US6] Pruebas en `apps-script/solicitudes/logica.test.ts`: `claveIntentos(ipHash, ahora)` y `segundosHastaFinDeHora(ahora)` (≥ 1); `decidirIntento(cuenta)` permite hasta 5 y rechaza la sexta
- [X] T036 [US6] Antispam en `src/lib/solicitudes/api-solicitud.ts`; `ms` en `src/scripts/solicitudes-cliente.ts`; funciones de T035 en `apps-script/solicitudes/Logica.js` y su uso en `doPost` de `apps-script/solicitudes/Codigo.js` con `CacheService` y `LockService` (si fallan, deja pasar)

---

## Phase 10: User Story 7 - Las solicitudes cerradas no se quedan para siempre (Priority: P3)

**Goal**: rojo a los 12 meses y aviso mensual.

**Independent Test**: filas con cierre de hace 11, 12 y 13 meses.

- [X] T037 [P] [US7] Pruebas en `apps-script/solicitudes/logica.test.ts` y `textos.test.ts`: `filasCaducadas(filas, ahora)` cuenta solo las `tancada` con fecha de cierre de hace 12 meses o más (11 no, 12 sí, 13 sí, sin fecha no); `avisoPlazos(n, urlSheet)` (S3)
- [X] T038 [US7] `filasCaducadas` en `Logica.js`, `avisoPlazos` en `Textos.js`, y en `Codigo.js` la regla de formato condicional roja (en `prepararHoja`), `revisarPlazos()` (cuenta y avisa, no borra) y `crearActivador()` (día 1 a las 9 h, sin duplicados)

---

## Phase 11: Polish & Cross-Cutting

- [ ] T039 [P] `docs/tareas.md`: C-03 con su estado y el pendiente «desplegar el Apps Script con la cuenta de Montca siguiendo la guía»; nueva tarea «Avisa'm». `docs/decisiones.md`: la Function delante del Apps Script (D1) y el límite en el Apps Script (G1) (en el PR de documentación, no en el de código) — *Va en el PR de documentación, aparte del de código.*
- [X] T040 `/impeccable audit` del formulario y las páginas nuevas a 375 px y en escritorio; corregir lo que salga — *Hecho:* capturas a 375 px y 1280 px del formulario y las páginas, y prueba en el navegador del script (preselección, campos por tipo, resumen con foco, envío). Salió y se arregló: el selector de idioma del agradecimiento llevaba a `/contacte/gracias/` (404); `rutaEnOtroIdioma` tiene ahora una tabla de rutas traducidas.
- [X] T042 Sitemap (FR-052, hallazgo E1 de `/speckit-analyze`): en la rama de B-14 (#199), añadir `/^\/contacte\/(gracies|gracias|error)\//` a `RUTAS_PRIVADAS` de `src/lib/seo/seo.ts` y las cabeceras `X-Robots-Tag: noindex` de esas cuatro rutas en `netlify.toml`, para que las páginas de agradecimiento y error no salgan en el sitemap entre en el orden que entre cada PR — *Hecho de otra forma* en la rama de B-14 (#199), con `RUTAS_SIN_INDEXAR` en `src/lib/seo/seo.ts` (las cuatro rutas quedan fuera del sitemap sin ser privadas) y su prueba; sin cabeceras en `netlify.toml`, porque la prueba de `dist/` de #199 exige un `Disallow` en `robots.txt` por cada cabecera `noindex`. Las páginas llevan su `<meta name="robots" content="noindex, nofollow">`
- [ ] T041 Revisión final: `npm test`, `npm run build` (con su `postbuild`), `git diff` completo sin URL, secretos ni datos personales, y el formulario recorrido solo con el teclado — *Hecho:* `npm test`, `npm run build` con `postbuild` y `git diff` revisado. *Pendiente:* recorrer el formulario a mano solo con el teclado (comprobado por código: campo trampa con `tabindex="-1"`, foco al resumen de errores, controles nativos).

---

## Dependencies & Execution Order

- **Setup (T001–T002)** → **Foundational (T003–T009)** → historias.
- **US1** (T010–T018) necesita la fase 2. **US2** (T019–T024) solo necesita T005 (los casos compartidos); puede ir en paralelo con US1.
- **US8** (T025) necesita US2 terminada (la guía describe los archivos del script).
- **US3** depende de US2 (`Codigo.js`). **US4** y **US5** dependen de US1 (formulario y script del navegador). **US6** toca la Function (US1) y el script (US2). **US7** depende de US2.
- **Polish** al final.

## Parallel Example: Foundational

```text
T003 + T004 (catálogo)   |  T008 (generador legal)  |  T009 (textos)
```

## Parallel Example: US1 y US2

```text
US1: T010, T011, T014, T017 en paralelo → T012 → T013 → T015 → T016 → T018
US2: T019, T020 en paralelo → T021 → T023 → T022 → T024
```

## Implementation Strategy

1. **MVP** = fases 1–3: el formulario funciona de punta a punta contra un Apps Script falso.
2. US2 + US8: con la guía, funciona de verdad en la cuenta de Montca.
3. US3–US6: respuesta automática, preselección, errores y antispam completos.
4. US7: el plazo de 12 meses.
5. Audit, revisión y PR borrador contra `develop`, dependiente del PR de la spec.
