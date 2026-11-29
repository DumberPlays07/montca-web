# Implementation Plan: Inscripciones del Torneo de Navidad

**Branch**: `002-inscripciones-torneo` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md) (20 historias, FR-001 a FR-105, SC-001 a SC-015), [historias de usuario v3.1](../../docs/historias-usuario-inscripciones.md), [constitución 2.1.0](../../.specify/memory/constitution.md), `docs/legal/` y la [spec 001](../001-eventos-torneo/spec.md).

## Summary

Inscripción de equipos y jugadores del Torneo de Navidad: crear equipo, entrar con enlace o código, inscribir adultos y menores (con verificación del tutor), correos C1 a C8, panel del capitán, panel de webmaster (pagos, estados, abrir/cerrar, borrado por plazos) y la consulta pública de plazas que la spec 001 espera.

**Enfoque** (justificado en [research.md](research.md)):

- La web sigue siendo **estática** (Astro). Las pantallas de inscripción son páginas con un script pequeño que llama a **Netlify Functions** (`/api/...`), sin adaptador de servidor ni librerías nuevas.
- **El navegador nunca toca las tablas.** Las Functions llaman a **funciones de Postgres (RPC)** con la clave del servidor. Una petición es una llamada y una transacción. La única lectura pública es la vista `plazas_por_categoria` (R1).
- **Los límites se imponen en la base**, con bloqueo de fila e índices únicos, no en la Function (R2). El estado del equipo se calcula, no se guarda.
- **Los datos están separados por cuándo se borran** (data-model §1): inscripciones (03/04/2027), registros de autorización y de administración (03/01/2028), y listas de imagen y futuras actividades (aparte).
- **Tareas programadas**: el cierre del 20/12 **se calcula** (no hay proceso que pueda fallar); el borrado de las 48 h es `pg_cron` (SQL puro); el recordatorio de 24 h y los reintentos de correo son una función programada de Netlify (R5).
- **Correo**: Brevo propuesto, detrás de una interfaz, con una cola que no guarda datos personales (R6, R7).
- **Los textos legales tienen una sola fuente** (`docs/legal/`), de la que un script genera lo que usan las páginas y las Functions, y de ahí sale el texto exacto del registro (R8).

**Fuera del plan**: el diseño visual de formularios y paneles (`/impeccable shape`, todavía sin hacer), y el código. Este plan trata la interfaz como un conjunto de pantallas y estados con un contrato de datos; el diseño se decide después.

## Technical Context

**Language/Version**: TypeScript (tsconfig estricto de Astro), Node ≥ 22.23. SQL de Postgres 15+ (el de Supabase).

**Primary Dependencies**: Astro 7.4.11 (ya instalado). **Ninguna librería nueva en tiempo de ejecución.** Solo una de desarrollo, pendiente de la aprobación de Pablo: `yaml` (`devDependency`, la misma versión que ya instala Astro), para que los scripts lean el YAML del evento (research R12). Sin `supabase-js` ni SDK de correo: `fetch`, como la 001. Tipos de las Functions escritos a mano (no se instala `@netlify/functions`).

**Storage**: Supabase Postgres en la UE (A-14). Esquema `inscripciones` no expuesto, RLS en todas las tablas sin políticas, extensiones `pgcrypto` y `pg_cron`. Detalle en [data-model.md](data-model.md).

**Testing**: `node --test` sobre `.ts` (ya en `npm test`) para lo puro; **pgTAP** (`supabase test db`) para la base; pruebas de extremo a extremo y de concurrencia contra la pila local de Supabase llamando a los *handlers* directamente. Ver [Estrategia de pruebas](#estrategia-de-pruebas).

**Target Platform**: Web estática y Netlify Functions (Node, región por defecto de Netlify: EE. UU. Ohio, ya contemplada en `docs/legal/tratamientos.md` §4). Navegadores móviles actuales; 375 px primero.

**Project Type**: Web (Astro estático + Functions + Supabase).

**Performance Goals**: respuestas de las Functions por debajo de ~1 s con una RPC y un correo (el correo se intenta en la misma petición, con tiempo máximo de 3 s, y pasa a la cola si no llega; research R7); JavaScript de cada pantalla pequeño y sin dependencias; el recuento público sigue siendo una sola petición.

**Constraints**:
- 0 € de coste (constitución VI): Supabase gratuito, Netlify gratuito y Brevo gratuito. **Riesgos conocidos** del plan gratuito abajo.
- Ningún secreto ni IBAN en el repositorio, que es público. **Sin IBAN configurado no se abren las inscripciones**, y si falta con ellas abiertas, la API responde 503 sin guardar nada (research R11, FR-060).
- Ningún dato personal en los logs ni en las páginas públicas.
- Valenciano y castellano; usted en formularios y correos, frases neutras en el resto.
- Cuentas a nombre de Montca (A-14 Supabase, A-32 Netlify y A-33 Brevo).
- Funciones programadas de Netlify: 30 s y solo en el despliegue publicado.

**Scale/Scope**: 1 torneo, 2 categorías, hasta 14 equipos y unos 150 jugadores. Tráfico bajo con picos el día de apertura. Unos 8 tipos de correo, quizá 1.000 en total.

## Constitution Check

*GATE: debe pasar antes de la Fase 0 y se vuelve a comprobar tras la Fase 1.* Constitución **2.1.0**.

| Principio | Estado | Cómo se cumple |
|---|---|---|
| **I. Móvil primero** | ✅ | Recorrido a la inscripción: página del torneo → «Inscriure's» → portal → «Crear equipo»: **tres toques** (research R10). Cada pantalla se comprueba a 375/360 px en el [quickstart](quickstart.md). Los formularios se diseñan con `/impeccable shape` antes de implementarse |
| **II. Valenciano por defecto y castellano** | ✅ | Todo texto en diccionarios `{ca, es}` o en el JSON generado de `docs/legal/`; ninguno en componentes ni plantillas. **Test de claves iguales en los dos idiomas.** El servidor devuelve **códigos de error**, no frases (la interfaz los traduce). **Trato**: usted/vosté en formularios, textos legales y correos; frases neutras en el panel del capitán y el de webmaster (FR-094) |
| **III. No se inventan datos** | ✅ con dependencias | Importe, límites y fechas vienen de las historias y del YAML aprobados. **El IBAN y la lista de términos ofensivos son de Montca**: sin IBAN no se pueden abrir las inscripciones y sin lista el filtro de nombres no actúa (R11, O1, O8). La traducción al valenciano de los textos legales la aprobó Saúl el 28/11/2026; un texto nuevo con `BORRADOR` hace fallar el build de producción (R8, O2). Nada se rellena con valores inventados |
| **IV. Privacidad y menores** | ✅ | Un formulario no se publica sin sus textos legales: **el build de producción falla** con un `BORRADOR` o si `/privacitat` no tiene la política publicada (R8, FR-099; los textos los aprobó Montca el 29/11/2026 y los publica B-08). Un menor no queda inscrito sin verificación: invariante en la RPC y un disparador, probado por todos los caminos. Imagen y futuras actividades: opcionales, desmarcadas y fuera de cualquier condición. Datos limitados a los de `tratamientos.md` y la fecha del capitán infantil/cadete **no llega a la base**. Servidores: Supabase en la UE; Netlify Functions en EE. UU. con el Marco UE-EE. UU. (ya en la política); **el proveedor de correo hay que añadirlo** como encargado (R6) |
| **V. Accesibilidad** | ✅ | Etiquetas y errores asociados, solo teclado, zonas de 44 px, estado por texto y no solo color: se especifica aquí y se verifica con `/impeccable audit` y el quickstart. WCAG 2.2 AA como referencia |
| **VI. Sencillez** | ✅ con aprobaciones pendientes | Astro y Netlify; Supabase y Netlify Functions ya acordados (decisiones del 15/11); **cero librerías en producción**. El proveedor de correo (Brevo) y el uso de `pg_cron` **ya están acordados en `docs/decisiones.md`** (28/11/2026, PR #133). **Herramientas de desarrollo nuevas que debe aceptar Pablo antes de usarlas**: CLI de Supabase y Docker (base local y pgTAP), opcional la CLI de Netlify y **`yaml` como `devDependency`** para que los scripts lean el YAML del evento (research R12). Coste 0 €: **ver riesgos del plan gratuito** |
| **VII. Flujo de trabajo** | ✅ | Issues por zonas tras el PR de la spec; ramas `tipo/descripcion`; PR revisado por el otro. Las migraciones de base se prueban sobre una base vacía antes de cada PR |
| **Contenido y datos** | ✅ | Identificadores de categoría en valenciano ya definidos (`infantil-cadet`, `juvenil-senior`); marcas tal cual; decisiones técnicas anotadas en `docs/decisiones.md` |

**Resultado**: sin violaciones. **No se pide ninguna excepción a la constitución.** De las cuatro **anotaciones obligatorias** (no son excepciones), tres ya están hechas (PR #133): el proveedor de correo y `pg_cron` en `docs/decisiones.md`, Brevo como encargado en `tratamientos.md` y `privacidad.md`, y la versión `privacidad-v1` en `privacidad.md`. Queda la aprobación de Pablo de las herramientas de desarrollo y de `yaml` como `devDependency` (research R12). El DPA de Brevo se acepta al crear la cuenta (A-33).

**Tras la Fase 1** (volver a comprobar con el diseño hecho): sin cambios. El diseño no introduce librerías, datos nuevos ni textos fuera de diccionario. El único punto delicado, la vista pública que se ejecuta con los permisos de su dueño, es **necesario** y queda cubierto por pruebas (contracts/plazas-publica.md §1).

## Riesgos del plan gratuito y de los servicios (decisión de Montca, no del código)

| Riesgo | Efecto | Qué hace el plan | Quién decide |
|---|---|---|---|
| Supabase gratuito **sin copias de seguridad automáticas** | Un error o un borrado accidental no se puede recuperar | Los borrados masivos exigen confirmar escribiendo el nombre del torneo, solo existen dos y están protegidos por fecha. **No hay copia: Montca debe saberlo** antes de abrir | Montca + Saúl (O7) |
| Supabase gratuito **pausa el proyecto tras una semana con poca actividad** | Las inscripciones dejarían de funcionar | La función programada y `pg_cron` generan actividad constante durante el torneo. Antes de abrir, comprobar que está activo | Saúl |
| Brevo gratuito: **300 correos al día** | Un pico podría retrasar correos | La cola los reintenta al día siguiente sin perder ninguno. C2 (código) es el crítico: su fallo se resuelve con «Reenviar código» | Saúl |
| Funciones programadas de Netlify: frecuencia mínima sin confirmar | El recordatorio de 24 h podría retrasarse hasta una hora | Tiene una ventana de 24 h; el borrado de 48 h **no depende de Netlify** | Saúl (O6) |
| Netlify Functions procesa datos en EE. UU. | Es una transferencia internacional | Ya está en la política de privacidad con el Marco UE-EE. UU. y los datos de la base están en la UE | — |

## Project Structure

### Documentation (this feature)

```text
specs/002-inscripciones-torneo/
├── spec.md · checklists/requirements.md
├── plan.md                      # Este archivo
├── research.md                  # Decisiones y alternativas (R1 a R13) y puntos abiertos
├── data-model.md                # Tablas, grupos de borrado, funciones, migraciones
├── quickstart.md                # Cómo validarlo de principio a fin
├── contracts/
│   ├── plazas-publica.md        # Vista pública y cambios en el código de la 001
│   ├── api-publica.md           # Netlify Functions de los formularios
│   ├── api-admin.md             # Netlify Functions del panel de webmaster
│   ├── rpc-base-de-datos.md     # Frontera Functions ↔ Postgres
│   ├── correos.md               # C1 a C8 y la interfaz del proveedor
│   └── textos-legales.md        # Una sola fuente y el texto exacto del registro
└── tasks.md                     # /speckit-tasks (no existe todavía)
```

### Source Code (repository root)

Dueño entre corchetes, como en la 001: **[P]** Pablo, **[S]** Saúl, **[C]** compartido (se avisa antes de tocar). `[P→S]` lo hace Pablo avisando a Saúl.

```text
supabase/                                          [S]
├── config.toml
├── migrations/                                    8 migraciones (data-model §9)
├── seed.sql                                       datos de desarrollo local (nunca producción)
└── tests/                                         pgTAP: permisos, restricciones, inmutabilidad, límites, borrados

netlify/functions/                                 [S]
├── api-publica.mts                                endpoints de api-publica.md
├── api-admin.mts                                  endpoints de api-admin.md
└── tareas-programadas.mts                         recordatorios, reintentos, avisos de borrado

scripts/                                           [S]
├── legal/generar-textos.ts                        contrato textos-legales.md
├── legal/textos-publicados.json                   huellas de los textos ya en producción
└── sembrar-torneo.ts                              YAML del evento → semilla de torneo y categoria_torneo

src/lib/inscripciones/                             [S] lógica pura y adaptadores, con *.test.ts al lado
├── categoria.ts · normalizar.ts · validaciones.ts   año→categoría, nombres, DNI/NIE, correo, teléfono, mayoría de edad
├── codigos.ts                                     códigos, HMAC, IP (usa node:crypto; solo servidor)
├── textos-legales.ts                              renderizarTexto y lectura del JSON generado
├── repositorio.ts                                 cliente de las RPC (fetch) detrás de una interfaz
├── casos-de-uso/                                  un archivo por endpoint: orquesta validar → RPC → correo
├── sesion-admin.ts                                cookies, validación del token de Supabase Auth y segundo paso TOTP obligatorio (FR-109)
├── http.ts                                        respuestas JSON, errores y límites de cuerpo
└── correo/
    ├── proveedor.ts · brevo.ts · memoria.ts · consola.ts   interfaz y las tres implementaciones
    ├── plantillas.ts                              C1 a C8 y aviso de borrado
    └── textos-correos.ts                          diccionario ca/es (provisional hasta B-07)

src/lib/eventos/                                   [P] (cambios de la 001, contracts/plazas-publica.md)
├── fuente-plazas.ts · fuente-supabase.ts · estado.ts · datos-prueba.ts
src/scripts/eventos-cliente.ts                     [P] lee estado remoto
src/components/eventos/EstatInscripcio.astro       [P] plantilla de la fecha

src/content/legal/                                 [S] JSON generado (no se sube)
src/content/eventos/torneig-nadal-2026.yaml        [S] `inscripcion.url` pasa a apuntar al portal

src/pages/…/inscripcio/                            [C] portal, crear-equip, equip, verificar, gestio (× 2 idiomas)
src/pages/…/admin/                                 [C] panel de webmaster (× 2 idiomas), sin enlaces desde la web
src/components/inscripciones/                      [P] formularios, mensajes, tarjetas y paneles (tras /impeccable shape)
├── textos-inscripciones.ts                        [S] diccionario ca/es de la interfaz (provisional hasta B-07)
src/scripts/inscripciones-cliente.ts               [S] envío de formularios, estados de pantalla, errores
src/scripts/admin-cliente.ts                       [S] panel de webmaster

netlify.toml                                       [S] cabeceras de /inscripcio y /admin; `npm run generar:legal` en el build
package.json                                       [C] scripts `generar:legal`, `test:db`; `yaml` solo en devDependencies (pendiente de Pablo)
src/content.config.ts                              [S→P] admite `precio.importeCentimos` y los años de cada categoría
docs/legal/privacidad.md                           [C] + línea `Versión:`; + Brevo (PR de documentación)
docs/legal/tratamientos.md                         [C] + Brevo como encargado
docs/decisiones.md                                 [C] + proveedor de correo y `pg_cron`
```

**Structure Decision**: tres capas con dependencias en un solo sentido, como pide CLAUDE.md §3: **navegador → Function → RPC**. La Function (`casos-de-uso/`) no contiene SQL ni reglas de plazas; el SQL no contiene textos de usuario; el navegador no contiene reglas de negocio más allá de ayudar a rellenar. Las reglas puras (categoría, DNI, normalización) viven en `src/lib/inscripciones/` y las usan tanto las Functions como, si interesa, la validación temprana del formulario, para que sea **el mismo código**. Las reglas atómicas (límites) viven solo en la base.

**Reparto entre las dos personas**: Saúl lleva la base, las Functions, los textos legales, los diccionarios, el script del cliente y `netlify.toml`. Pablo lleva el cambio de la 001 (tiene su código), y los componentes y su estilo cuando exista `/impeccable shape`. **El contrato de [api-publica.md](contracts/api-publica.md) permite que Pablo construya los formularios contra un modo `prueba` del cliente** (respuestas de ejemplo en el navegador, rechazado por el build de producción, como `PUBLIC_FUENTE_PLAZAS=prueba` en la 001) mientras Saúl hace la base.

## Estrategia de pruebas

### 1. Tests unitarios (`node --test`, sin dependencias, junto al código)

Lo que se cubre, porque es lógica pura y se rompe fácil:

| Área | Casos que se prueban |
|---|---|
| **Categoría** (`categoria.ts`) | 2010 → juvenil/sénior; 2011 y 2014 → infantil/cadete; 2015 → sin categoría; el año **límite y los de al lado** (2009, 2010, 2011, 2014, 2015); fecha inválida |
| **Normalización** | «Los Rayos», «los rayos», «Los  Ráyos» → igual; `ñ`, tildes y comillas se conservan al guardar; solo espacios y caracteres de control → rechazo; texto muy largo |
| **DNI/NIE** | Letra correcta e incorrecta, NIE con X/Y/Z, minúsculas, espacios, formato roto, vacío |
| **Validaciones** | Correo, teléfono, tutor de 17 años y de 18 años exactos, fecha futura |
| **Códigos** | Entrada «123 456» → «123456»; «004217» se conserva como texto; menos de 6 o con letras → error; el generador de códigos de la Function no tiene sesgo (histograma con muestra fija) |
| **HMAC** | Determinista, distinto con otro secreto, no devuelve la entrada; la IP en claro no aparece en ninguna salida |
| **Textos legales** | Contrato `textos-legales.md` completo (existen las 12 casillas en 2 idiomas, texto castellano idéntico al Anexo A, huecos sustituidos, `BORRADOR` bloquea la producción, un texto publicado cambiado falla) |
| **Diccionarios** | Mismas claves en `ca` y `es`; ningún texto vacío; en formularios y correos, sin formas de tuteo (red de seguridad) |
| **Correos** | Cada plantilla tiene lo obligatorio de [correos.md](contracts/correos.md); **el concepto de pago sale exacto** («Los Rayos - Marta García»); **ninguna** contiene fecha límite de pago; C3 menciona las 48 h; C2 menciona los 30 min; C6 trae cada autorización con su texto |
| **Sin secretos en el repositorio** | Recorre el repositorio y falla ante un IBAN (`ES` + 22 cifras), una clave de servicio o un `.env` |
| **Casos de uso** (con repositorio y proveedor falsos) | Cada endpoint traduce bien los códigos de error; el fallo de correo no cambia la respuesta; el capitán infantil/cadete **nunca** manda su fecha a la RPC; sin datos de salud no se manda `salud`; sin A4 con salud → `salud_sin_consentimiento`; el límite de intentos corta |
| **La 001** | `fuente-supabase` con las dos columnas nuevas (valida, rechaza filas que discrepan o fechas rotas); `calcularEstado` con estado remoto en cada rama (orden `proximament` → `tancades` → `completes` → `obertes`) y **sin él, los tests existentes intactos** |

### 2. Pruebas de base de datos (pgTAP, `supabase test db`)
Permisos (recorre el catálogo: `anon` y `authenticated` no ejecutan ni leen nada salvo la vista); las restricciones únicas y de formato; inmutabilidad de C (también con `service_role`); disparador «un menor no pasa a inscrito sin registro»; datos de salud solo con A4 y solo de menores verificados; borrado a las 48 h y salvaguarda de lectura; los dos borrados con fechas movidas; **lo que sobrevive al borrado de 03/04/2027**; los 14 casos de la vista pública.

### 3. Concurrencia (SC-003)
Un script contra la base local lanza **20 llamadas simultáneas** y comprueba el resultado exacto:

| Escenario | Resultado esperado |
|---|---|
| 20 `crear_equipo` en una categoría con 1 plaza libre | **1** éxito y 19 `categoria_completa` |
| 20 `inscribir_jugador_adulto` en un equipo con 1 plaza | **1** éxito y 19 `equipo_completo` |
| 20 altas del **mismo** jugador en equipos distintos | **1** éxito y 19 `jugador_duplicado` |
| 2 `verificar_inscripcion` de dos menores para la última plaza | **1** inscrito y el otro `equipo_completo` con sus datos borrados |
| 20 `crear_equipo` con el **mismo nombre** | **1** éxito |
| El mismo envío 5 veces con la misma `clave_envio` | **1** equipo y un solo correo |
| Una sustitución (`inscribir_menor`) y la verificación del pendiente del mismo menor a la vez | O verifica el primero y la sustitución da `jugador_duplicado`, o sustituye y la verificación da `enlace_no_valido`; nunca quedan un inscrito y un pendiente del mismo menor |

### 4. Extremo a extremo mínimas de los flujos P1 (US1 a US14)
Contra la pila local de Supabase, llamando a los *handlers* con `Request` y un proveedor de correo en memoria. **No usan navegador.** Son las **ocho** que, si pasan, demuestran que los flujos P1 funcionan:

| # | Flujo | Historias | Comprueba |
|---|---|---|---|
| E1 | Un capitán juvenil/sénior crea un equipo | US1, US3, US8, US13 | Equipo en `creado`, capitán `inscrito_pendiente_pago`, correos C1 y C4 con enlace, código y concepto exacto, el contador público sube 1 |
| E2 | Un capitán infantil/cadete crea un equipo | US1, US3 | C1 al tutor con el aviso del capitán, **ninguna tabla contiene la fecha de nacimiento enviada** |
| E3 | Entrar con enlace y con código | US5, US6, US7 | Formulario según la categoría; «123 456» vale y `/acceso` lo canjea por el token; los formularios de unirse rechazan un `codigo` (FR-028); el 4.º equipo nuevo en una hora desde la misma IP → `limite_intentos` (FR-106); código inexistente → `codigo_no_valido`; el 11.º intento → `limite_intentos`; categoría y duplicado rechazados; cerrado y completo muestran el motivo |
| E4 | Un adulto se une | US8, US13 | `inscrito_pendiente_pago`, consentimientos guardados con versión y texto, C4, imagen y actividades solo si se marcaron |
| E5 | Un tutor inscribe a un menor | US9, US10, US11, US12, US13 | `pendiente_verificacion` y no cuenta; matriz de salud/A4; **mientras está pendiente**, casillas y salud solo en `autorizacion_pendiente` y ninguna fila en `datos_salud` (FR-089, FR-105); al verificar, registro y salud en la misma transacción, y al caducar o sustituirse no queda ni casilla ni salud; código erróneo ×5 anula; «Reenviar» sustituye; el 6.º código o el intento 25 bloquean la inscripción (`inscripcion_bloqueada`, FR-107); 10 formularios de tutor por hora por IP (FR-106); correcto → inscrito + **registro con los 8 elementos de HU-10** + C5 (nunca antes); tras el cierre pero dentro de 48 h se completa; con equipo completo se borra; **sustitución** (FR-103): un segundo envío del mismo menor, en el mismo equipo o en otro, deja un solo pendiente, el token y el código anteriores dejan de valer, el primero no deja tutor, salud ni correo sin enviar, y con el menor ya inscrito da `jugador_duplicado`; **estado** (FR-104): `/estado` responde `pendiente`, `caducado`, `sustituido` y `verificado` sin más campos que el estado y el equipo, y `/acceso` con `tokenReanudacion` abre el formulario solo mientras está pendiente |
| E6 | Los plazos de 24 h y 48 h | US11 | A las 25 h sale **un** C3 aunque se llame dos veces; a las 49 h `purgar_caducados` lo borra todo y el código ya no vale ni antes de que corra el *cron* |
| E7 | El estado del equipo | US4 | 4 → `creado`, 5.º → `inscrito`, máximo → `completo`, que un pago no lo cambie, que un menor sin verificar no cuente, que si sale uno baje |
| E8 | El webmaster marca el pago | US14 (y P2: US15, US16) | Sin sesión → 401; con sesión sin segundo paso → 403 `mfa_requerida`; el 6.º intento de contraseña en 10 min → 429 (FR-109); el pago va a `pago_historial` y no al registro de administración (FR-071); la lista «Sin permiso de imagen» solo da nombre y equipo (FR-108); usuario de Auth que no está en `webmaster` → 403; no se marca un `pendiente_verificacion`; al marcar sale **una** vez C6 o C7; desmarcar y volver a marcar no reenvía; todo queda en el historial |

Cubren además, de forma cruzada, la seguridad (`anon` no lee tablas ni RPC) y el cierre (abrir, cerrar a mano y por fecha, con las inscripciones cerradas se siguen marcando pagos).

### 5. Manuales, en navegador
Los de [quickstart.md](quickstart.md): 375 px y escritorio, solo teclado, lector de pantalla, consola sin errores, pestaña de red sin peticiones fallidas, y doble clic en «Enviar». **No se propone Playwright**: sería una librería nueva (constitución VI); se puede plantear aparte.

### 6. Qué no se prueba automáticamente (y por qué)
La entrega real de correo a una bandeja (depende del proveedor y del dominio; se comprueba a mano con una cuenta de prueba y las cabeceras SPF/DKIM) y la ejecución real de la función programada de Netlify (solo corre en producción; se prueba la RPC que llama y se usa «Run now» de Netlify).

## Complexity Tracking

> Solo se rellena si hay violaciones de la constitución. **No las hay.** Lo que sigue es la complejidad añadida a propósito, para que se pueda discutir en el PR de la spec.

| Complejidad | Para qué | Por qué no una opción más simple |
|---|---|---|
| Cola de correos (`correo_pendiente`) | No perder correos y poder reenviarlos (FR-024, FR-072) | Enviar y olvidar pierde el rastro ante un fallo entre guardar y enviar |
| Dos mecanismos programados (`pg_cron` y función de Netlify) | El borrado legal no depende de un tercero; el correo exige el secreto de Netlify | Uno solo obliga a poner un secreto en la base o a que el borrado dependa de Netlify |
| HMAC con secreto del servidor en vez de `SHA-256` simple | Que filtrar la base no permita deshacer códigos de 6 cifras ni IPs | Un SHA simple se invierte en segundos |
| Script generador de textos legales | Una sola fuente y el texto exacto en el registro | Copiar los textos a mano los desincroniza; es la prueba legal |
| Registros inmutables por disparador | FR-054, que ni la clave del servidor pueda editarlos | Un permiso de tabla no protege frente a `service_role` |
