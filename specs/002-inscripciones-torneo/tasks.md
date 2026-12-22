---
description: "Tareas de la spec 002: inscripciones del Torneo de Navidad"
---

# Tasks: Inscripciones del Torneo de Navidad

**Input**: [spec.md](spec.md) (US1 a US20, FR-001 a FR-104), [plan.md](plan.md), [research.md](research.md) (R1 a R13), [data-model.md](data-model.md), [contracts/](contracts/), [diseno.md](diseno.md), [quickstart.md](quickstart.md), constitución 2.1.0 y [docs/tareas.md](../../docs/tareas.md).

**Tests**: sí. El plan los pide (estrategia de pruebas §1 a §5): unitarias con `node --test`, pgTAP, concurrencia, extremo a extremo E1 a E8 y las comprobaciones manuales del quickstart. En cada historia van **antes** de la implementación y deben fallar primero.

**No se duplican** tareas de `docs/tareas.md`: las cuentas e infraestructura (A-12, A-14, A-32, A-33) solo se citan en la fase de lanzamiento.

## Formato: `[ID] [P?] [Historia] Zona · Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos y sin depender de tareas sin terminar).
- **[USn]**: historia de usuario de spec.md.
- **Zona** (plan.md, *Source Code*): **Saúl** (base, Functions, `src/lib/inscripciones/`, scripts, diccionarios, scripts del cliente, `netlify.toml`, YAML), **Pablo** (código de la 001 en `src/lib/eventos/`, `eventos-cliente.ts`, componentes `.astro` y estilos), **Compartido** (`src/pages/`, `package.json`, `docs/`: se avisa antes de tocarlo). Como `[P]` ya significa «paralelo», la zona va en texto y no entre corchetes.
- Entre paréntesis, de dónde sale la tarea (FR, HU, contrato, R del research).

## Convenciones de rutas

- Migraciones: `supabase/migrations/<marca de tiempo>_<nombre>.sql`, en el orden de data-model §9. En las tareas se citan como `…_rpc_publicas.sql`. Antes de abrir inscripciones no hay datos reales, así que las migraciones 4 a 8 **se van completando historia a historia** (son archivos sin aplicar en producción); tras abrir, solo migraciones nuevas.
- pgTAP: `supabase/tests/NN_<tema>.test.sql`.
- Unitarias: junto al código (`*.test.ts`), dentro de lo que recoge `npm test`.
- Extremo a extremo y concurrencia: `pruebas/e2e/` y `pruebas/concurrencia/` (fuera de `src/lib/` para que `npm test` no las ejecute sin la base local), con `npm run test:e2e`. **Suposición**: el plan no fija esta carpeta; se elige `pruebas/` por el idioma del proyecto.
- Casos de uso: `src/lib/inscripciones/casos-de-uso/<endpoint>.ts`, un archivo por endpoint (plan.md).
- Páginas (rutas de research R10): portal y crear equipo en `src/pages/esdeveniments/torneig-nadal-2026/inscripcio/`; unirse, verificar y gestión en `src/pages/inscripcio/`; panel en `src/pages/admin/`. Cada una con su copia en `src/pages/es/…`.

---

## Phase 1: Preparación

**Purpose**: herramientas, configuración y estructura que necesita todo lo demás.

- [x] T001 Compartido · Pedir a Pablo, en el issue de la base de datos, la aprobación de la CLI de Supabase y Docker (y, opcional, la CLI de Netlify) como herramientas de desarrollo y de **`yaml` como `devDependency`** (misma versión que ya instala Astro, `2.9.1`), y anotarla en `docs/decisiones.md` §2. Ninguna librería nueva en tiempo de ejecución (constitución VI, research R12)
- [x] T002 Saúl · `supabase init` para crear `supabase/config.toml` y `supabase/tests/`. En `[auth]`, registro público desactivado (`enable_signup = false`) (research R9, FR-064)
- [x] T003 Compartido · En `package.json`, tras la aprobación de T001, `yaml` en `devDependencies` (nunca en `dependencies`), y estos scripts: `generar:legal` (`node scripts/legal/generar-textos.ts`), `test` que primero genera los textos y luego ejecuta `node --test "src/lib/**/*.test.ts" "scripts/**/*.test.ts"`, `test:db` (`supabase test db`) y `test:e2e` (`node --test "pruebas/**/*.test.ts"`) (plan, estrategia de pruebas)
- [x] T004 [P] Saúl · Añadir `src/content/legal/*.generated.json` a `.gitignore` y crear `.env.example` solo con los **nombres** de las variables de research R11 (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `PUBLIC_FUENTE_PLAZAS`, `IP_HASH_PEPPER`, `CODIGO_HASH_PEPPER`, `IBAN_ASOCIACION`, `CORREO_PROVEEDOR`, `CORREO_API_KEY`, `CORREO_REMITENTE`, `CORREO_RESPONDER_A`), sin valores
- [x] T005 [P] Saúl · En `netlify.toml`, cabeceras `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` y `Cache-Control: no-store` para `/inscripcio/*`, `/es/inscripcio/*`, `/esdeveniments/*/inscripcio/*`, `/es/esdeveniments/*/inscripcio/*`, `/admin/*` y `/es/admin/*`. Deben quedarse cuando se quite el `noindex` global (research R10, FR-021). Comprobar con `netlify dev` o en una vista previa que el portal, crear equipo, unirse, verificar, gestión y el panel devuelven las tres cabeceras

---

## Phase 2: Base común (bloquea todas las historias)

**Purpose**: base de datos con sus permisos, textos legales generados, diccionarios, reglas puras, correo y esqueleto de las Functions y del cliente.

**⚠️ Ninguna historia empieza hasta terminar esta fase.** Dentro de la fase, la base (T006 a T014) y el resto (T015 a T047) pueden ir en paralelo.

### Base de datos

- [x] T006 Saúl · Crear las 8 migraciones vacías, con cabecera y en este orden: `…_base_y_configuracion.sql`, `…_datos_de_inscripcion.sql`, `…_registros_conservados.sql`, `…_rpc_publicas.sql`, `…_rpc_administracion.sql`, `…_rpc_tareas.sql`, `…_vista_publica_y_cierre.sql`, `…_programacion_cron.sql` en `supabase/migrations/` (data-model §9)
- [x] T007 Saúl · Migración 1 en `supabase/migrations/…_base_y_configuracion.sql`: extensiones `pgcrypto` y `pg_cron`; esquema `inscripciones`; tipos `estado_jugador` (`pendiente_verificacion`, `inscrito_pendiente_pago`, `pagado`), `tipo_correo` (`C1` a `C8`; el aviso de borrado no pasa por la cola), `estado_correo` (`pendiente`, `enviado`, `fallido`), `accion_admin` (los 10 valores de data-model §2) e `idioma` (`ca`, `es`); tablas `torneo` (`cerrada_a_mano` **empieza en `true`**, `importe_centimos` entero), `categoria_torneo` (PK `(torneo, categoria)`), `webmaster` (`usuario_id` → `auth.users(id) ON DELETE CASCADE`) y `termino_prohibido` (`termino_norm` PK, `modo` `palabra` o `contiene`); privilegios por defecto cerrados para `anon` y `authenticated` (data-model §2 y §3)
- [x] T008 Saúl · Migración 2 en `supabase/migrations/…_datos_de_inscripcion.sql`: `equipo` (`codigo` char(6) con `CHECK` `^[0-9]{6}$` y único; `token_invitacion` y `token_gestion` únicos y con `CHECK` de que difieren; único `(torneo, nombre_norm)`; `clave_envio` único; disparador que impide cambiar `categoria`), `jugador` (los tres índices únicos parciales de data-model §4: `(torneo, identidad_norm)` donde `estado <> 'pendiente_verificacion'`, `(torneo, identidad_norm)` donde `estado = 'pendiente_verificacion'` y `(torneo, correo_norm)` donde no es nulo; índice `(equipo_id, estado)`; disparador de fecha de nacimiento dentro de los años de la categoría; disparador que exige `registro_autorizacion` para que un menor pase a `inscrito_pendiente_pago`), `tutor` (`CHECK` de mayor de 18 y de `contacto2_*` «los tres juntos o ninguno»; `relacion` en `padre`, `madre`, `tutor_legal`), `datos_salud` (`CHECK` de al menos un campo no nulo), `verificacion` (`enviado_en` = primer envío y `ultimo_envio_en` = último; `codigos_enviados` con `CHECK` de 1 a 5, `intentos_totales` de 0 a 25 y `bloqueada_en`, FR-107), `autorizacion_pendiente` (casillas A1 a A7 con su texto, `version_privacidad` y `salud` en JSON, nula si no se rellenó; `CHECK` de que `salud` solo tiene valor con A4 aceptada), `jugador_consentimiento` (con `idioma`, `texto`, `sha256` y `obligatoria`), `pago_historial` y `correo_pendiente` (`CHECK` de exactamente una de `equipo_id` o `jugador_id`). El disparador de `datos_salud` exige el `registro_autorizacion` del jugador con A4 marcada. Todas con `ON DELETE CASCADE` hacia `equipo`/`jugador`, RLS activada **sin políticas** y permisos revocados (data-model §4, FR-004, FR-089, FR-103, FR-105)
- [x] T009 Saúl · Migración 3 en `supabase/migrations/…_registros_conservados.sql`: `registro_autorizacion` (con `jugador_id` uuid **sin FK**, para que los disparadores de `jugador` y `datos_salud` encuentren el registro) y `registro_administracion` sin FK al grupo B, con el disparador `BEFORE UPDATE OR DELETE` que lanza salvo con el interruptor local de la transacción (también para `service_role`); `consentimiento_imagen` y `lista_futuras_actividades` (`token_baja` único) sin FK; `intento_acceso` (PK `(ip_hash, accion, ventana)`, `accion` en `codigo_equipo`, `estado_verificacion`, `recuperar_gestion`, `crear_equipo`, `formulario_tutor`, `verificar_codigo`, `reenviar_codigo` y `sesion_admin`, con ventanas de 10 min o de 1 h según data-model §7), `aviso_borrado` (PK `(torneo, tipo)`) y `verificacion_cerrada` (`token_reanudacion` PK, `equipo_id` FK `ON DELETE CASCADE`, `motivo` en `caducado`, `sustituido`, `verificado`, `cerrado_en`; **ninguna columna de personas**) (data-model §5 a §7, FR-054, FR-104)
- [x] T010 Saúl · En `supabase/migrations/…_rpc_publicas.sql`, funciones internas: `ahora_madrid()`, `inscripciones_abiertas(torneo)` = `NOT cerrada_a_mano AND ahora < cierre_efectivo`, `estado_equipo(equipo)` (`creado` < 5 contables, `inscrito`, `completo` = máximo; contables = `inscrito_pendiente_pago` o `pagado`), `fecha_borrado_inscripciones` (`ultimo_dia` + 3 meses) y `fecha_borrado_registros` (+ 1 año) a las 00:00 de Madrid, generador de código de 6 cifras por muestreo con rechazo con `gen_random_bytes` y de tokens de 128 bits en base64url. Todas con `SET search_path = ''`, `SECURITY DEFINER` y `EXECUTE` solo a `service_role`; devuelven `jsonb` `{ok, …}` o `{ok: false, error}` (data-model §3 y §8, research R2 y R4, contrato RPC)
- [x] T011 Saúl · Migración 7 en `supabase/migrations/…_vista_publica_y_cierre.sql`: vista `public.plazas_por_categoria` con exactamente `evento`, `categoria`, `equipos_actuales`, `inscripciones_abiertas`, `cierre_efectivo` (desde `categoria_torneo` con `LEFT JOIN` agregado a `equipo`), `GRANT SELECT` solo a `anon` y bloque final que falla si `anon` o `authenticated` pueden ejecutar alguna función de `public` o leer algo de `inscripciones` (contracts/plazas-publica.md §1, FR-076, FR-077)
- [x] T012 Saúl · `supabase/seed.sql` (solo local, nunca producción): torneo de prueba, sus dos categorías, términos ofensivos de ejemplo, un webmaster local y dos equipos de ejemplo (uno por categoría) con tokens y código fijos para probar el acceso sin pasar por US1 (data-model §9)
- [x] T013 [P] Saúl · pgTAP `supabase/tests/01_permisos.test.sql`: recorre el catálogo y comprueba que `anon` y `authenticated` no ejecutan ninguna función ni leen ninguna tabla, salvo `SELECT` en la vista (contrato RPC, prueba 1; plazas-publica caso 13)
- [x] T014 [P] Saúl · pgTAP `supabase/tests/02_restricciones.test.sql`: formato del código, tokens distintos, únicos de nombre y código, `CHECK` de tutor, salud y contacto 2, categoría inmutable, fecha de nacimiento fuera de categoría rechazada por el disparador e inmutabilidad de `registro_autorizacion` y `registro_administracion` con `service_role` (contrato RPC, prueba 3)

### Configuración del torneo

- [x] T015 Saúl · `src/lib/inscripciones/semilla-torneo.ts` (lógica pura, con `semilla-torneo.test.ts` que compara YAML y semilla) y `scripts/sembrar-torneo.ts`, que lee `src/content/eventos/torneig-nadal-2026.yaml` con `yaml` y escribe el SQL de `torneo` (`nombre` = `nombre.ca`, `ultimo_dia` = última jornada, `cierre_automatico` y `cierre_efectivo` = `inscripcion.cierre`, `importe_centimos` = `precio.importeCentimos`) y de `categoria_torneo` (`max_equipos`, `min_jugadores`, `max_jugadores`, `anio_nacimiento_desde` y `anio_nacimiento_hasta` de cada categoría). Falla si falta un número (research R11, data-model §3)
- [x] T016 Saúl · Ampliar el esquema de `src/content.config.ts` con `precio.importeCentimos` (entero ≥ 0, solo con `confirmado: true`, como la regla actual de `importe`) y `anioNacimientoDesde` y `anioNacimientoHasta` opcionales en cada categoría (enteros, desde ≤ hasta); que `src/lib/eventos/json-ld.ts` y su test tomen el precio de `importeCentimos / 100` (y quitar `importe`, que nadie usa); documentar los campos en `specs/001-eventos-torneo/data-model.md` §1. **Avisar a Pablo**: `json-ld.ts` es de su zona. Hasta entonces Astro ignora los campos nuevos y el JSON-LD no lleva oferta (N4)

### Textos legales

- [x] T017 Saúl · `src/lib/inscripciones/textos-legales.ts`: `renderizarTexto(plantilla, datosEvento, idioma)` (rellena `{evento}`, `{fechas}`, `{lugar}` y falla si queda un hueco) y lectura del JSON generado, con `textos-legales.test.ts` (contracts/textos-legales.md, pruebas 3)
- [x] T018 Saúl · `scripts/legal/generar-textos.ts` (`node:fs` y `yaml` para los datos del evento de `{evento}`, `{fechas}` y `{lugar}`) que lee `docs/legal/consentimientos.md` (bloques `### … · \`id\` · obligatoria|opcional` y `**Versió en valencià · \`id-ca\`**`), `docs/legal/capas-formularios.md` (apartados 2 a 5 y la casilla del apartado 3) y la versión de `docs/legal/privacidad.md`, y escribe `src/content/legal/textos-legales.generated.json` con la forma del contrato. Convierte los enlaces de la política a la ruta real por idioma (`/privacitat`, `/es/privacitat`). La versión es el identificador de la línea `Versión: privacidad-v1 · Fecha: 28/11/2026` (`versionPrivacidad: "privacidad-v1"`); si falta o cambia de forma, falla (contracts/textos-legales.md, research R8)
- [x] T019 Saúl · `scripts/legal/textos-publicados.json` (vacío, `{}`) y `scripts/legal/generar-textos.test.ts`: las 12 casillas (A1 a A7 y las 5 de adultos) en los dos idiomas, texto castellano idéntico a `consentimientos.md`, identificadores no repetidos, fallo con valenciano ausente, fallo con un texto publicado cambiado y fallo con `BORRADOR` y `CONTEXT=production` (contracts/textos-legales.md, reglas 1 a 4 y pruebas 1 a 5; FR-098, FR-099)

### Reglas puras (con su test al lado)

- [x] T020 [P] Saúl · `src/lib/inscripciones/categoria.ts` y `categoria.test.ts`: año → `juvenil-senior` (≤ 2010), `infantil-cadet` (2011 a 2014), sin categoría (≥ 2015); años 2009, 2010, 2011, 2014 y 2015; fecha inválida (FR-001, plan §1)
- [x] T021 [P] Saúl · `src/lib/inscripciones/normalizar.ts` y `normalizar.test.ts`: nombre normalizado (minúsculas, sin tildes, espacios colapsados: «Los Rayos», «los rayos» y «Los  Ráyos» iguales), `identidad_norm` = nombre normalizado + `|` + fecha, correo normalizado; rechazo de solo espacios y caracteres de control; texto muy largo; `ñ`, tildes y comillas se conservan en el valor guardado. La normalización se hace aquí y la RPC recibe `nombre_norm`, `identidad_norm` y `correo_norm` ya calculados (research R13, contrato RPC; RN-15, RN-18, FR-004, FR-010)
- [x] T022 [P] Saúl · `src/lib/inscripciones/validaciones.ts` y `validaciones.test.ts`: DNI/NIE (letra correcta e incorrecta, X/Y/Z, minúsculas, espacios y guiones, vacío), correo, teléfono, tutor de 17 y de 18 años exactos, fecha futura (FR-017, FR-036)
- [x] T023 [P] Saúl · `src/lib/inscripciones/codigos.ts` y `codigos.test.ts` (usa `node:crypto`, solo servidor): normalizar el código de equipo («123 456» → «123456», «004217» como texto, error si no son 6 cifras), código de verificación con `crypto.randomInt` sin sesgo (histograma con muestra fija), HMAC-SHA-256 determinista con `CODIGO_HASH_PEPPER` y con `IP_HASH_PEPPER`, sin devolver nunca la entrada (research R4, FR-028, FR-045)
- [x] T024 [P] Saúl · `src/lib/inscripciones/sin-secretos.test.ts`: recorre el repositorio y falla ante un IBAN (`ES` + 22 cifras), una clave de servicio de Supabase o un `.env` subido (FR-060, plan §1)

### Diccionarios

- [x] T025 [P] Saúl · `src/components/inscripciones/textos-inscripciones.ts` (`{ ca, es }` y `rellenar()`, aviso «provisional hasta B-07»): un texto por cada código de error de contracts/api-publica.md, con las frases literales de las historias tal cual, y los textos comunes de diseno.md §2 (carga, servicio caído, botón ocupado, sin JavaScript). Formularios en usted/vosté; portal y paneles con frases neutras (FR-093, FR-094)
- [x] T026 [P] Saúl · `src/lib/inscripciones/correo/textos-correos.ts` (`{ ca, es }`, usted/vosté, provisional hasta B-07): marca en texto, pie (por qué lo recibe, contacto, política) y textos comunes de la pieza 10 de diseno.md (contracts/correos.md)
- [x] T027 Saúl · `src/lib/inscripciones/diccionarios.test.ts`: mismas claves en `ca` y `es`, ningún texto vacío y, en formularios y correos, ninguna forma de tuteo de la lista de research R8. Cada historia que añade claves vuelve a pasarlo (FR-093, FR-094, SC-011)

### Servidor

- [x] T028 [P] Saúl · `src/lib/inscripciones/configuracion.ts` y su test: lee las variables de research R11 y dice qué falta; las Functions responden `503 no_disponible` si falta algo imprescindible. **Archivo nuevo, no está en el árbol del plan**: separa la lectura del entorno de `http.ts` (research R11)
- [x] T029 [P] Saúl · `src/lib/inscripciones/http.ts` y `http.test.ts`: respuestas JSON con los HTTP de api-publica.md (200, 400 con `campos`, 409, 410, 429 con `reintentarEnSegundos`, 503), `Cache-Control: no-store`, rechazo de cuerpos de más de 32 KB, solo `POST`, y registro técnico con solo endpoint, código de error y duración (FR-091, FR-100)
- [x] T030 Saúl · `src/lib/inscripciones/repositorio.ts` y su test: interfaz con una operación por RPC y la implementación `fetch` contra `POST {SUPABASE_URL}/rest/v1/rpc/<nombre>` con la clave del servidor, más un repositorio falso en memoria para los tests de casos de uso (research R1, contrato RPC)
- [x] T031 [P] Saúl · `src/lib/inscripciones/correo/proveedor.ts` (interfaz `ProveedorCorreo`, `CorreoSaliente`, `ResultadoEnvio` del contrato), `correo/memoria.ts` y `correo/consola.ts` (no imprime el cuerpo), elegidos por `CORREO_PROVEEDOR` (contracts/correos.md). El árbol del plan no lista `consola.ts`, pero el contrato sí
- [x] T032 Saúl · `src/lib/inscripciones/correo/brevo.ts` y su test con `fetch` falso: envío transaccional (el seguimiento de aperturas y clics queda en el modo anónimo de la cuenta y la implementación no intenta desactivarlo, salvo que la API de Brevo lo permita por envío; eso se comprueba en su documentación al implementar, research R6), nunca lanza, fallos reintentables (red, 5xx, límite diario) y no reintentables. El punto de acceso y la cabecera de la clave se confirman en la documentación de Brevo al implementar (contracts/correos.md, research R6). Comprobación: Con la reescritura de enlaces de Brevo, el correo de prueba abre bien los enlaces con token: después de la redirección, la web recibe el fragmento (#…) completo. Si se pierde, no se abren inscripciones hasta resolverlo (por ejemplo, pasando el token en la ruta o en la query). **Nota**: el código y su test están hechos; la comprobación con la cuenta real de Brevo (el fragmento `#t=…` tras la reescritura de enlaces y la respuesta al superar el límite diario) pasa a T219, en la fase 24.
- [x] T033 Saúl · `src/lib/inscripciones/correo/plantillas.ts` (estructura de la pieza 10 de diseno.md: columna de 600 px, HTML con tablas y estilos en línea, texto plano en el mismo orden, sin imágenes, una acción principal, código nunca en el asunto ni en la vista previa) y `plantillas.test.ts` con las reglas comunes (contracts/correos.md)
- [x] T034 Saúl · RPC `marcar_correo` en `supabase/migrations/…_rpc_tareas.sql` (sube intentos con espera creciente; a los 5, `fallido`) y `src/lib/inscripciones/correo/despachar.ts`: intenta enviar una fila de `correo_pendiente` en la misma petición con un máximo de **3 s** y la marca; si falla, queda para el reintento. **Archivo nuevo**: evita repetir el envío en cada caso de uso (research R7, FR-024)
- [x] T035 Saúl · Comprobación de producción en el mismo sitio donde la 001 rechaza `PUBLIC_FUENTE_PLAZAS=prueba` (`src/lib/eventos/fuente-plazas.ts`, función que comprueba el entorno al construir; **avisar a Pablo**, es su zona): con `CONTEXT=production`, el build falla si `CORREO_PROVEEDOR` es `memoria` o `consola` o si el cliente de inscripciones está en modo `prueba` (contracts/correos.md, plan)
- [x] T036 Saúl · `scripts/legal/comprobar-privacidad.ts` y su test, ejecutado en `netlify.toml` después de `astro build`: con `CONTEXT=production` y si `dist/` contiene páginas de inscripción, falla si `dist/privacitat/index.html` o `dist/es/privacitat/index.html` no contienen la política publicada (el identificador `privacidad-v1` y el texto de un apartado de `docs/legal/privacidad.md`) o siguen siendo la página provisional. Se comprueba el contenido, no el título. Sin páginas de inscripción no comprueba nada, para no romper la web actual (FR-099, research R8)
- [x] T037 Saúl · RPC `registrar_intento` (`ip_hash`, `accion`, `contar`; ventanas y límites de data-model §7) en `…_rpc_publicas.sql`, `purgar_intentos` (más de 2 h) en `…_rpc_tareas.sql` y su `cron.schedule` cada 10 min en `…_programacion_cron.sql`, con pgTAP `supabase/tests/03_intentos.test.sql`: cuenta de forma atómica por ventana, cada acción con su límite, `contar: false` no suma y la purga. Va en la base porque lo usan US1, US6, US9, US11 y US14 (contrato RPC, FR-028, FR-106, FR-107, FR-109)
- [x] T038 Saúl · `src/lib/inscripciones/netlify-tipos.ts` (tipos de `Context` y `Config` escritos a mano, research R13) y esqueleto de `netlify/functions/api-publica.mts` con `config.path` bajo `/api/`, reparto por ruta a los casos de uso, `405` si no es `POST` y `404` en JSON para rutas desconocidas. La IP sale de `context.ip` y solo se pasa su HMAC (research R4). **Los tipos están en `src/lib/inscripciones/netlify-tipos.ts`, no en `netlify/functions/`**: Netlify trata cada archivo de esa carpeta como una Function, así que ahí solo van las tres Functions
- [x] T039 [P] Saúl · Esqueleto de `netlify/functions/api-admin.mts` bajo `/api/admin/` (exige `X-Montca-Panel: 1` y `Content-Type: application/json`, si no `400`) (contracts/api-admin.md)
- [x] T040 [P] Saúl · Esqueleto de `netlify/functions/tareas-programadas.mts` con `schedule` `*/10 * * * *` (si Netlify no lo admite en el plan gratuito, `@hourly`: punto abierto O6 del research), sin tareas todavía (research R5)

### Cliente y componentes comunes

- [x] T041 Saúl · `src/scripts/inscripciones-cliente.ts` (base): `fetch` a `/api/…` con `claveEnvio` (UUID al cargar el formulario), lectura del token del fragmento (`#t=`, `#r=`, `#v=`, `#g=`), traducción de códigos de error con los diccionarios, botón ocupado con `aria-busy`, resumen de errores con foco, `beforeunload` con datos sin enviar, **nada en `localStorage` ni `sessionStorage`**, y modo `prueba` con respuestas de ejemplo en `src/scripts/inscripciones-prueba.ts` para que Pablo construya los formularios sin la base (plan, reparto; diseno.md §2)
- [x] T042 [P] Pablo · Iconos nuevos en `src/components/Icono.astro`: copiar, compartir, información, error, correcto y candado (trazo de 2 px, 24 px) (diseno.md §6)
- [x] T043 [P] Pablo · `src/components/inscripciones/CampoTexto.astro`, `CampoFecha.astro` (día, mes y año numéricos, un solo error), `CampoCodigo.astro` (un campo, espacios, `inputmode="numeric"`, variante `one-time-code`), `GrupoOpciones.astro` (radios de 44 px en `fieldset`) y `TramoFormulario.astro` (`fieldset` con marca numerada). Etiqueta encima, ayuda y error asociados con `aria-describedby`, `aria-invalid`, campos de 48 px y texto de 1rem (diseno.md §2 y §6, FR-095)
- [x] T044 [P] Pablo · `src/components/inscripciones/CasillaLegal.astro` (título, texto literal completo como etiqueta, nota literal, error en la fila, enlaces en pestaña nueva con texto oculto, sin premarcar) y `RecuadroInformativo.astro` (capa entera, abierta, Body 1rem). Reciben los textos ya renderizados del JSON y muestran «TEXT PROVISIONAL / TEXTO PROVISIONAL» si `borrador: true` (FR-039, FR-041, FR-042, FR-043, contracts/textos-legales.md)
- [x] T045 [P] Pablo · `src/components/inscripciones/ResumenErrores.astro` (`role="alert"`, enlaces a cada campo), `AvisoFormulario.astro` (plano Pedra con icono), `BotonEnviar.astro` (teja, estado ocupado sin rueda), `PantallaEstado.astro` (icono, `h1` con foco, frase y acción) y `EtiquetaEstado.astro` (estado en texto con el plano y la marca de diseno.md §6) (FR-096, FR-100)

### Pruebas de extremo a extremo (utilidades)

- [x] T046 Saúl · `pruebas/utilidades.ts`: reinicio de la base local, creación de `Request` para los *handlers*, proveedor de correo `memoria`, ayudas para mover fechas de los datos (nunca el reloj) y lanzar N llamadas simultáneas; `pruebas/concurrencia/ultima-plaza.test.ts` vacío con la estructura de la tabla de concurrencia del plan (plan §3 y §4, research R12)
- [x] T047 Saúl · Comprobar el punto de partida: `supabase db reset` sin errores sobre base vacía, `npm test` (incluidos los tests actuales de la 001) y `npm run test:db` en verde antes de empezar las historias (quickstart §1 y §2, CLAUDE.md §2)
- [x] T218 Pablo · Dibujar con CSS el punto que separa datos, según la Floating Dot Rule de `DESIGN.md` («·» como carácter prohibido), en `TramoFormulario.astro` (#137, «{numero} · {titulo}») y en el resumen de la fecha de `FormularioCrearEquipo.astro` (#138). **PR aparte, cuando #137 y #138 estén en `main`**

**Checkpoint**: la base se crea desde cero, los permisos están cerrados, los textos legales se generan y el cliente tiene modo `prueba`.

---

## Phase 3: User Story 1 · Crear un equipo como capitán (P1) 🎯 MVP

**Goal**: un capitán crea su equipo en su categoría; el juvenil/sénior queda inscrito como primer jugador y del infantil/cadete no se guarda la fecha (HU-01).

**Independent Test**: crear un equipo de cada categoría y comprobar categoría, código, contacto, capitán adulto en `inscrito_pendiente_pago` y que ninguna tabla contiene la fecha del capitán infantil/cadete (E1 y E2 del plan).

### Tests de US1

- [x] T048 [P] [US1] Saúl · pgTAP `supabase/tests/10_crear_equipo.test.sql`: cupo (8 y 6), inscripciones cerradas (a mano y por fecha), nombre repetido normalizado, nombre ofensivo en modo `palabra` y `contiene`, capitán adulto ya inscrito → `jugador_duplicado`, misma `clave_envio` → `reutilizado` sin segunda fila ni segundo correo, infantil/cadete sin fila en `jugador`, C1 (y C4 en adulto) encolados (FR-005, FR-010, FR-016, FR-018)
- [x] T049 [P] [US1] Saúl · `src/lib/inscripciones/casos-de-uso/crear-equipo.test.ts` con repositorio y proveedor falsos: la fecha del capitán infantil/cadete **nunca** llega a la RPC; sin `privacidadLeida` → `casilla_obligatoria`; casillas obligatorias de adulto; traducción de cada error de la RPC; fallo de correo → `200` con `avisoCorreo: true`; el 4.º equipo nuevo en una hora desde la misma IP → `limite_intentos`, y un envío `reutilizado` no gasta el límite (FR-014, FR-024, FR-043, FR-106)
- [x] T050 [P] [US1] Saúl · En `pruebas/concurrencia/ultima-plaza.test.ts`: 20 `crear_equipo` con 1 plaza libre → 1 éxito y 19 `categoria_completa`; 20 con el mismo nombre → 1 éxito; el mismo envío 5 veces con la misma `clave_envio` → 1 equipo y un solo correo (SC-003, plan §3)

### Implementación de US1

- [x] T051 [US1] Saúl · RPC `crear_equipo` en `supabase/migrations/…_rpc_publicas.sql`: bloquea `categoria_torneo … FOR UPDATE`, comprueba abiertas, cupo, nombre (único y no prohibido) y, en adulto, jugador único; genera código (reintento hasta 10 veces si choca) y dos tokens; inserta equipo y, si es adulto, capitán (`es_capitan`), sus consentimientos y las filas de `consentimiento_imagen` y `lista_futuras_actividades` solo si se marcaron; encola C1 y C4; devuelve `{ equipo, codigo, token_invitacion, token_gestion, reutilizado, correos }` (contrato RPC, research R2)
- [x] T052 [US1] Saúl · `src/lib/inscripciones/casos-de-uso/crear-equipo.ts`: valida todo en el servidor, decide la categoría con `categoria.ts` (si no coincide con la enviada → `fuera_de_categoria`), descarta la fecha del capitán infantil/cadete, resuelve el texto de cada casilla desde el JSON en el idioma de la petición (nunca del navegador), consulta `registrar_intento` (`crear_equipo`, `contar: false`) antes de la RPC y lo cuenta después solo si el alta es nueva, llama a la RPC y despacha C1 con `despachar.ts`. El cliente manda la categoría calculada por la fecha, así que `fuera_de_categoria` solo sale con peticiones manipuladas (FR-012 a FR-019, FR-030)
- [x] T053 [US1] Saúl · Ruta `POST /api/equipos` en `netlify/functions/api-publica.mts` (contracts/api-publica.md)
- [x] T054 [P] [US1] Saúl · Claves de S1 en `src/components/inscripciones/textos-inscripciones.ts`: paso de la fecha, las dos variantes, aviso del capitán menor, sin categoría, pista que no cuadra y los estados de la tabla de S1 (diseno.md S1)
- [x] T055 [P] [US1] Pablo · `src/components/inscripciones/FormularioCrearEquipo.astro`: paso de la fecha con resumen y «Canviar», variante juvenil/sénior (datos, equipo, contacto de emergencia opcional, 5 casillas y capa `crear-equipo-juvenil-senior`) y variante infantil/cadete (aviso, correo del tutor, teléfono, equipo, capa y casilla «He llegit la política de privacitat»). Una sola teja por paso (diseno.md S1, FR-012 a FR-014, FR-043)
- [x] T056 [US1] Compartido · Páginas `src/pages/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip.astro` y `src/pages/es/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip.astro` con `FormularioCrearEquipo`, aviso sin JavaScript y `noindex` (research R10) **Nota (01/12/2026):** es la primera tarea que crea una página que lee `textos-legales.generated.json`: añadir `prebuild` con `npm run generar:legal` en `package.json`, para que el build lo genere antes.
- [x] T057 [US1] Saúl · En `src/scripts/inscripciones-cliente.ts`, lógica de S1: categoría por la fecha con `categoria.ts`, cambio de variante conservando el nombre del equipo, foco al primer título, `role="status"` con la categoría, pista `?categoria=`, envío y pintado de errores por campo y de las pantallas de estado (cerradas, categoría completa) (diseno.md S1)
- [x] T058 [P] [US1] Pablo · `src/components/inscripciones/PortalInscripcion.astro`: estado de las inscripciones con `EstatInscripcio`, «Crear un equip» (secundario verde, a `crear-equip/` sin pista: el botón por categoría con contador llega en US18) y los huecos para «Tinc un codi d'equip» (US6) y «He perdut l'enllaç del panell» (US20) (diseno.md P)
- [x] T059 [US1] Compartido · Páginas del portal `src/pages/esdeveniments/torneig-nadal-2026/inscripcio/index.astro` y `src/pages/es/esdeveniments/torneig-nadal-2026/inscripcio/index.astro` (research R10)
- [x] T060 [US1] Saúl · `inscripcion.url` de `src/content/eventos/torneig-nadal-2026.yaml` pasa a apuntar al portal y se comprueba en `src/lib/eventos/enlaces.test.ts` que `destinoInscripcion` respeta el prefijo `/es/` (**avisar a Pablo**: `enlaces.ts` es de su zona) (research R10, punto abierto O9)
- [x] T061 [US1] Saúl · E2E `pruebas/e2e/e1-e2-crear-equipo.test.ts`: E1 (equipo `creado`, capitán `inscrito_pendiente_pago`, C1 con enlace y código, el contador público sube 1) y E2 (C1 al tutor con el aviso del capitán, **ninguna tabla contiene la fecha enviada**) (plan §4) 

**Checkpoint**: se crean equipos de las dos categorías y salen en el recuento público.

---

## Phase 4: User Story 2 · Explicación antes de crear el equipo (P1)

**Goal**: el capitán lee cómo funciona la inscripción antes de los campos (HU-02).

**Independent Test**: abrir crear equipo a 360 px y comprobar que la explicación está antes de los campos, cubre todos los puntos de HU-02 y se lee sin zoom ni desplazamiento horizontal.

- [x] T062 [P] [US2] Saúl · Claves de la explicación en `src/components/inscripciones/textos-inscripciones.ts`, con huecos para las cifras (8 y 6 equipos, 5–10 y 5–12 jugadores, 10 €, 20/12), que salen de los datos del evento y no del diccionario (FR-015, constitución III)
- [x] T063 [P] [US2] Pablo · `src/components/inscripciones/ExplicacionInscripcion.astro`: lista numerada de seis puntos con la tabla de categorías de dos columnas en el punto 1, abierta y en plano Herba clara (diseno.md S1)
- [x] T064 [US2] Compartido · Poner `ExplicacionInscripcion` antes del paso de la fecha en las dos páginas `crear-equip.astro` de T056 (FR-015)
- [x] T065 [US2] Compartido · Comprobación manual M1 del quickstart a 360 px y 375 px: explicación completa antes de los campos, sin zoom ni desplazamiento horizontal (US2, SC-010)

---

## Phase 5: User Story 3 · Enlace y código por correo (P1)

**Goal**: al crear el equipo llega C1 con el enlace de invitación, el código y el enlace de gestión, y la confirmación en pantalla los muestra también (HU-03).

**Independent Test**: crear un equipo y comprobar que llega C1 con un enlace y un código de 6 cifras que llevan al formulario de ese equipo; con el correo caído, el equipo sigue creado y el fallo queda en la cola.

### Tests de US3

- [x] T066 [P] [US3] Saúl · En `src/lib/inscripciones/correo/plantillas.test.ts`: C1 juvenil/sénior y C1 infantil/cadete (aviso de capitán no inscrito y enlace para inscribirlo) con nombre, categoría, enlace de invitación, código, enlace de gestión e instrucciones; enlaces absolutos con el token en `#` (FR-022, contracts/correos.md)
- [x] T067 [P] [US3] Saúl · pgTAP `supabase/tests/20_cola_correos.test.sql`: `reclamar_correos` con `FOR UPDATE SKIP LOCKED`, reserva y vencimientos; `marcar_correo` con espera creciente y `fallido` a los 5 (research R7)

### Implementación de US3

- [x] T068 [US3] Saúl · RPC `reclamar_correos` en `supabase/migrations/…_rpc_tareas.sql`: devuelve hasta N filas `pendiente` vencidas (`proximo_intento_en` y `reservado_hasta`; los `fallido` no, hasta que un webmaster los reenvía) con lo necesario para construir el correo (destinatario, enlaces, concepto) y las reserva unos minutos (contrato RPC)
- [x] T069 [US3] Saúl · Plantilla C1 (las dos variantes) en `src/lib/inscripciones/correo/plantillas.ts` y sus textos en `correo/textos-correos.ts` (diseno.md pieza 10, tabla de correos)
- [x] T070 [US3] Saúl · En `netlify/functions/tareas-programadas.mts`, reintentos: `reclamar_correos` → construir → enviar → `marcar_correo`. C2 no se reintenta (research R7)
- [x] T071 [P] [US3] Pablo · `src/components/inscripciones/BloqueCompartir.astro`: enlace de invitación (se parte, no se corta) y código en dos grupos de tres, «Copiar» con «Copiat» y `role="status"`, «Compartir» con Web Share (si no existe, «Copiar l'enllaç» pasa a ser la teja). Nunca el enlace de gestión (diseno.md S2, D3)
- [x] T072 [P] [US3] Pablo · `src/components/inscripciones/ConfirmacionEquipo.astro` (S2): «Equip creat», `BloqueCompartir`, «Què passa ara» en sus dos variantes, aviso del panel privado y aviso de `avisoCorreo` (diseno.md S2, FR-023)
- [x] T073 [US3] Saúl · En `src/scripts/inscripciones-cliente.ts`, S2 tras el éxito de S1: datos de la respuesta, mensaje para compartir desde el diccionario (con tú, permitido: diseno.md D3) y código copiado sin espacio (FR-023)
- [x] T074 [US3] Saúl · En `pruebas/e2e/e1-e2-crear-equipo.test.ts`: contenido de C1 en las dos categorías y, con el proveedor fallando, equipo creado, `200` con `avisoCorreo` y la fila de C1 pendiente de reintento (US3 crit. 8, FR-024)

---

## Phase 6: User Story 4 · Estado del equipo (P1)

**Goal**: el estado `creado` / `inscrito` / `completo` se calcula solo con los jugadores contables (HU-17, RN-19).

**Independent Test**: E7 del plan, con jugadores insertados por SQL de prueba para no depender de US8.

- [x] T075 [P] [US4] Saúl · pgTAP `supabase/tests/11_estado_equipo.test.sql`: 4 → `creado`, 5.º → `inscrito`, máximo (10 o 12) → `completo`, un cambio de pago no lo cambia, un `pendiente_verificacion` no cuenta, al borrar un jugador baja (FR-006, FR-007)
- [x] T076 [P] [US4] Saúl · Claves de los estados de equipo (`creat`, `inscrit`, `complet`) y de jugador en `src/components/inscripciones/textos-inscripciones.ts`, para `EtiquetaEstado` (FR-096)
- [x] T077 [US4] Saúl · E2E `pruebas/e2e/e7-estado-equipo.test.ts` (plan §4, E7)

---

## Phase 7: User Story 5 · Unirse con el enlace (P1)

**Goal**: el enlace de invitación lleva al formulario de la categoría del equipo con su nombre visible (HU-04).

**Independent Test**: con los equipos de ejemplo de `seed.sql`, abrir el enlace de cada uno y llegar al formulario correcto; enlace inválido, cerradas y completo muestran su pantalla de estado.

### Tests de US5

- [x] T078 [P] [US5] Saúl · pgTAP `supabase/tests/12_resolver_acceso.test.sql` (token): válido de cada categoría, inexistente → `enlace_no_valido`, cerradas y completo → `admite: false` con `motivo`, y la salida no lleva código ni tokens (FR-025, FR-026)
- [x] T079 [P] [US5] Saúl · `src/lib/inscripciones/casos-de-uso/acceso.test.ts` (rama del token) con repositorio falso

### Implementación de US5

- [x] T080 [US5] Saúl · RPC `resolver_acceso` (rama `token`) en `supabase/migrations/…_rpc_publicas.sql`: `{ equipo: { nombre, categoria }, formulario, admite, motivo? }` (contrato RPC)
- [x] T081 [US5] Saúl · `src/lib/inscripciones/casos-de-uso/acceso.ts` y ruta `POST /api/acceso` en `netlify/functions/api-publica.mts`; es la única ruta que acepta el código de equipo (contracts/api-publica.md, FR-028)
- [x] T082 [P] [US5] Saúl · Claves de la página de unirse (carga, enlace no válido, cerradas, completo, servicio caído) en `textos-inscripciones.ts` (diseno.md S3)
- [x] T083 [P] [US5] Pablo · `src/components/inscripciones/PaginaUnirse.astro`: cabecera con el nombre del equipo, hueco reservado mientras carga y pantallas de estado de la tabla «Página de unirse» de diseno.md, con el hueco para S3 en «enlace no válido»
- [x] T084 [US5] Compartido · Páginas `src/pages/inscripcio/equip.astro` y `src/pages/es/inscripcio/equip.astro` (research R10). El nombre del equipo llega por la API, nunca en el HTML publicado (FR-088)
- [x] T085 [US5] Saúl · En `src/scripts/inscripciones-cliente.ts`: leer `#t=`, llamar a `/api/acceso` y mostrar el formulario según `formulario` o la pantalla de estado según `motivo` (FR-025, FR-026)
- [x] T086 [US5] Saúl · E2E `pruebas/e2e/e3-acceso.test.ts` (parte del enlace): formulario según la categoría, enlace roto, cerradas y completo (plan §4, E3)

---

## Phase 8: User Story 6 · Unirse con el código (P1)

**Goal**: con el código de 6 cifras se llega al mismo destino que con el enlace, con límite de intentos por IP (HU-05, FR-027, FR-028).

**Independent Test**: código válido (también «123 456» y con ceros iniciales), código inexistente y el 11.º intento en 10 minutos frenado.

### Tests de US6

- [x] T087 [P] [US6] Saúl · pgTAP `supabase/tests/13_acceso_codigo.test.sql`: la rama `codigo` de `resolver_acceso` compara como texto («004217») y devuelve `token_invitacion` (el canje), y con `token` no devuelve ninguno (research R4, FR-028)
- [x] T088 [P] [US6] Saúl · En `src/lib/inscripciones/casos-de-uso/acceso.test.ts`: «123 456» vale, menos de 6 cifras → error de campo, inexistente → `codigo_no_valido`, 11.º intento → `limite_intentos` con `reintentarEnSegundos`, la IP en claro no llega al repositorio

### Implementación de US6

- [x] T089 [US6] Saúl · Rama `codigo` de `resolver_acceso` en `…_rpc_publicas.sql`, que devuelve `token_invitacion`, y, en `casos-de-uso/acceso.ts`, `registrar_intento` **antes** de resolver (10 por 10 min, acción `codigo_equipo`) (FR-028)
- [x] T090 [P] [US6] Saúl · Claves de S3 («El codi té 6 números», «Codi no vàlid» / «Código no válido», «Massa intents seguits…») en `textos-inscripciones.ts` (diseno.md S3)
- [x] T091 [P] [US6] Pablo · `src/components/inscripciones/EntrarConCodigo.astro` (S3): `CampoCodigo` y «Entrar» al lado en escritorio y debajo a 360 px; se usa en `PortalInscripcion.astro` y en `PaginaUnirse.astro` (diseno.md S3)
- [x] T092 [US6] Saúl · En `src/scripts/inscripciones-cliente.ts`: envío del código a `/api/acceso`, navegación a `/inscripcio/equip/#t=<token>` con el token que devuelve (el código no va en la dirección) y botón desactivado durante el freno (diseno.md S3, research R10, FR-028)
- [x] T093 [US6] Saúl · En `pruebas/e2e/e3-acceso.test.ts` (parte del código): «123 456», código inexistente y el 11.º intento → `limite_intentos` (plan §4, E3)

---

## Phase 9: User Story 7 · Categoría y jugador único en el servidor (P1)

**Goal**: las comprobaciones de categoría por año y de jugador único se repiten en el servidor y rechazan también peticiones manipuladas (HU-05b).

**Independent Test**: el capitán adulto ya inscrito (US1) y las inserciones directas por SQL se rechazan; los formularios de US8 y US9 usan estas mismas piezas, y sus E2E (E4 y E5) prueban la petición manipulada.

- [x] T094 [P] [US7] Saúl · `src/lib/inscripciones/casos-de-uso/comprobaciones.ts` y su test: categoría del jugador frente a la del equipo (`fuera_de_categoria` con `categoriaCorrecta`, `sin_categoria` con 2015 o después) y traducción de la violación de los índices únicos de `jugador` a `jugador_duplicado`. La usan `crear-equipo`, `inscribir-adulto` e `inscribir-menor` (FR-003, FR-029, FR-030)
- [x] T095 [P] [US7] Saúl · pgTAP `supabase/tests/14_jugador_unico.test.sql`: mismo nombre normalizado y fecha en otro equipo → rechazo; en juvenil/sénior, mismo correo → rechazo (punto abierto O4 del research); un `pendiente_verificacion` no bloquea (FR-004, FR-103)
- [x] T096 [P] [US7] Saúl · Claves de los mensajes de categoría de S4 y S5 y de «Este jugador ya está inscrito en otro equipo del torneo» en `textos-inscripciones.ts` (diseno.md S4 y S5)
- [x] T097 [US7] Saúl · En `pruebas/concurrencia/ultima-plaza.test.ts`: 20 altas del **mismo** jugador en equipos distintos → 1 éxito y 19 `jugador_duplicado` (se completa cuando exista la RPC de T100) (SC-003)

---

## Phase 10: User Story 8 · Inscripción juvenil/sénior (P1)

**Goal**: el jugador adulto se une a su equipo y queda en `inscrito_pendiente_pago` (HU-06).

**Independent Test**: E4 del plan: con el enlace de un equipo juvenil/sénior, enviar el formulario y comprobar el estado, los consentimientos guardados con versión y texto, imagen y futuras actividades solo si se marcaron, y el correo de pago encolado.

### Tests de US8

- [x] T098 [P] [US8] Saúl · pgTAP `supabase/tests/15_inscribir_adulto.test.sql`: cupo con bloqueo del equipo, cerradas, categoría, jugador único, `clave_envio`, C4 encolado y que el equipo solo se resuelve por token (FR-028, FR-032 a FR-034)
- [x] T099 [P] [US8] Saúl · `src/lib/inscripciones/casos-de-uso/inscribir-adulto.test.ts`: casillas obligatorias, opcionales sin marcar guardadas como no aceptadas, una petición con `codigo` → `400`, textos resueltos en el servidor y traducción de errores (FR-033, SC-007)

### Implementación de US8

- [x] T100 [US8] Saúl · RPC `inscribir_jugador_adulto` en `…_rpc_publicas.sql`: equipo **solo por token** (FR-028), bloquea el equipo `FOR UPDATE`, comprueba abiertas, cupo, categoría por año y jugador único; inserta `inscrito_pendiente_pago`, sus consentimientos y las filas de D solo si se marcaron; encola C4 (contrato RPC)
- [x] T101 [US8] Saúl · `src/lib/inscripciones/casos-de-uso/inscribir-adulto.ts` y ruta `POST /api/jugadores/adulto` en `netlify/functions/api-publica.mts` (contracts/api-publica.md)
- [x] T102 [P] [US8] Saúl · Claves de S4 (campos, «L'equip s'ha completat mentre emplenava el formulari», éxito sin fecha límite de pago) en `textos-inscripciones.ts` (diseno.md S4, FR-059)
- [x] T103 [P] [US8] Pablo · `src/components/inscripciones/FormularioAdulto.astro` (S4): nombre del equipo arriba, datos, contacto de emergencia opcional, 5 casillas y capa `inscripcion-juvenil-senior` (diseno.md S4, FR-032, FR-041)
- [x] T104 [US8] Saúl · En `src/scripts/inscripciones-cliente.ts`: envío de S4, año fuera de categoría al salir del campo, equipo lleno → pantalla de estado y pantalla de éxito (diseno.md S4)
- [x] T105 [US8] Saúl · En `pruebas/concurrencia/ultima-plaza.test.ts`: 20 `inscribir_jugador_adulto` con 1 plaza → 1 éxito y 19 `equipo_completo` (SC-003)
- [x] T106 [US8] Saúl · E2E `pruebas/e2e/e4-adulto.test.ts`, incluidas peticiones manipuladas (año de otra categoría, jugador ya inscrito, `codigo` en lugar de token) y un jugador de 16 y otro de 17 años que se inscriben sin tutor (plan §4, E4; US7 crit. 4; FR-011, FR-028)

---

## Phase 11: User Story 9 · Inscribir a un menor como tutor (P1)

**Goal**: el tutor rellena sus datos y los del menor, el menor queda `pendiente_verificacion` y llega el código C2; un envío nuevo del mismo menor sustituye al pendiente (HU-07, FR-103).

**Independent Test**: rellenar el formulario como tutor y comprobar que se envía C2 al tutor, que el menor no cuenta para el equipo y que un segundo envío deja una sola inscripción pendiente.

### Tests de US9

- [x] T107 [P] [US9] Saúl · pgTAP `supabase/tests/16_inscribir_menor.test.sql`: no comprueba el cupo; el menor no cuenta; sustitución en el mismo equipo y en otro (una sola fila pendiente, token y código anteriores → `enlace_no_valido`, sin tutor, salud, verificación ni correo sin enviar del primero, token anterior en `verificacion_cerrada` como `sustituido`, sin `autorizacion_pendiente` del primero); con el menor ya inscrito → `jugador_duplicado`; dos envíos simultáneos dejan una fila; tras el envío, `autorizacion_pendiente` tiene las siete casillas (también las no marcadas) y `datos_salud` **ninguna fila** (contrato RPC, prueba 6; FR-089, FR-105)
- [x] T108 [P] [US9] Saúl · `src/lib/inscripciones/casos-de-uso/inscribir-menor.test.ts`: DNI/NIE, tutor menor de 18, el código se genera y solo su HMAC llega a la RPC, sin datos de salud no se manda `salud`, misma `claveEnvio` → `reutilizado` sin sustitución y sin gastar el límite; el 11.º formulario en una hora desde la misma IP → `limite_intentos`; una petición con `codigo` → `400` (FR-028, FR-036, FR-045, FR-106)
- [x] T109 [P] [US9] Saúl · Plantilla C2 en `correo/plantillas.ts` con su test en `plantillas.test.ts`: código y enlace de reanudación, menciona los 30 minutos, el código nunca en el asunto ni en la vista previa (contracts/correos.md, diseno.md pieza 10)

### Implementación de US9

- [x] T110 [US9] Saúl · RPC `inscribir_menor` en `…_rpc_publicas.sql`: equipo por token o `token_reanudacion` vivo, nunca por código (resuelto **antes** del borrado); `pg_advisory_xact_lock` sobre torneo + `identidad_norm`; abiertas, categoría y jugador único solo contra inscritos y pagados; borra el pendiente del mismo menor con todo lo suyo y anota `sustituido`; inserta `pendiente_verificacion`, tutor, `verificacion` (`codigos_enviados = 1`) y `autorizacion_pendiente` (casillas con texto, versión de la política y salud si la hay), **nada en `datos_salud`**; encola C2; devuelve `{ token_reanudacion, caduca_codigo, caduca_inscripcion, sustituida }` (contrato RPC, FR-103)
- [x] T111 [US9] Saúl · `src/lib/inscripciones/casos-de-uso/inscribir-menor.ts` y ruta `POST /api/inscripciones/menor` en `netlify/functions/api-publica.mts`; C2 se despacha al momento y **no se reintenta**; límite de 10 formularios por hora por IP (`formulario_tutor`, consultado antes y contado solo si el alta es nueva) (contracts/api-publica.md, research R7, FR-106)
- [x] T112 [P] [US9] Saúl · Claves de S5, tramos 1 a 3 (aviso para el tutor, índice, DNI, relación, segundo contacto, errores) en `textos-inscripciones.ts` (diseno.md S5)
- [x] T113 [P] [US9] Pablo · `src/components/inscripciones/DesplegableOpcional.astro` («Afegir…» con `aria-expanded`, contador de campos y «Llevar/Esborrar» que vacía) y `src/components/inscripciones/FormularioTutor.astro` con el aviso, el índice y los tramos 1 (tutor), 2 (menor) y 3 (contactos de emergencia, con el segundo contacto plegado) (diseno.md S5, FR-035 a FR-037)
- [x] T114 [US9] Saúl · En `src/scripts/inscripciones-cliente.ts`: DNI en mayúsculas y validado al salir del campo, tutor menor de 18, envío de S5 y paso a S6 con el correo escrito (diseno.md S5)
  - **Hecho** (03/12/2026, con T132 a T134): S6 se pinta en la página de unirse sin recargar, con el correo y las horas de la respuesta; la dirección pasa a `/inscripcio/verificar/#v=<token>` con `history.pushState` sin estado, y atrás y adelante cambian entre el formulario (ya vacío) y S6. El `AbortError: Transition was skipped` no sale al pasar a S6 ni al volver: no era del router de Astro (no hay `ClientRouter`), sino del `skipTransition()` de `src/lib/vuelo.ts`, que lo deja en la consola al ir atrás entre dos páginas cualesquiera de la web (pendiente de Pablo).
- [x] T115 [US9] Saúl · E2E `pruebas/e2e/e5-menor.test.ts` (parte del formulario): `pendiente_verificacion` que no cuenta, C2 al tutor y sustitución (plan §4, E5)

---

## Phase 12: User Story 10 · Autorizaciones del menor (P1)

**Goal**: A1 a A7 una a una con su texto literal; A4 solo con datos de salud; sin A4 no se guarda salud (HU-08).

**Independent Test**: cada casilla con su texto y desmarcada; las obligatorias bloquean, las opcionales no; con salud y sin A4 no se envía, también con petición manipulada.

### Tests de US10

- [x] T116 [P] [US10] Saúl · En `casos-de-uso/inscribir-menor.test.ts`, matriz de salud: sin campos → sin `salud` y sin exigir A4; con un campo y sin A4 → `salud_sin_consentimiento`; solo espacios cuenta como vacío; A1, A2, A3 y A5 obligatorias; A6 y A7 opcionales (FR-039, FR-040, SC-008)
- [x] T117 [P] [US10] Saúl · pgTAP `supabase/tests/17_salud.test.sql`: la RPC rechaza salud sin A4; el `CHECK` de `autorizacion_pendiente` impide salud sin A4; el disparador impide insertar `datos_salud` sin un registro con A4 aunque se salte la RPC; y una inscripción pendiente no tiene ninguna fila en `datos_salud` (data-model §4, FR-089)

### Implementación de US10

- [x] T118 [US10] Saúl · En `…_rpc_publicas.sql` (`inscribir_menor`) y `casos-de-uso/inscribir-menor.ts`: comprobación de A4 con salud en los dos sitios; la Function renderiza las siete casillas (marcadas o no) con su SHA-256 y la RPC las guarda con la salud en `autorizacion_pendiente` (FR-040, FR-105)
- [x] T119 [P] [US10] Saúl · Claves de los tramos 4 y 5 (salud, aviso de A4 en `role="status"`, error de A4 con las dos salidas) en `textos-inscripciones.ts` (diseno.md S5)
- [x] T120 [P] [US10] Pablo · En `FormularioTutor.astro`: tramo 4 (cinco áreas de texto plegadas con `DesplegableOpcional` y «Esborrar la informació de salut») y tramo 5 (A1 a A7 con `CasillaLegal` en el orden del Anexo A, A4 en su sitio entre A3 y A5) y la capa `inscripcion-infantil-cadet` entera (diseno.md S5, FR-039, FR-043)
- [x] T121 [US10] Saúl · En `src/scripts/inscripciones-cliente.ts`: A4 aparece con el primer dato de salud, se quita y se **desmarca** al vaciarlos, y plegar el tramo no borra (diseno.md S5)
- [x] T122 [US10] Saúl · En `pruebas/e2e/e5-menor.test.ts`: matriz de salud y A4 y petición manipulada con salud sin A4 (plan §4, E5)

---

## Phase 13: User Story 11 · Verificar el correo con un código (P1)

**Goal**: el menor queda inscrito solo con el código correcto; caduca a los 30 min, se anula a los 5 fallos, recordatorio a las 24 h y borrado a las 48 h; la pantalla del código sabe al abrirse en qué estado está el enlace (HU-09, FR-104).

**Independent Test**: E5 (verificación, sustitución y estado) y E6 (24 h y 48 h) del plan.

### Tests de US11

- [x] T123 [P] [US11] Saúl · pgTAP `supabase/tests/18_verificacion.test.sql`: orden de comprobaciones de `verificar_inscripcion` (pasos 0 a 5), el fallo de código se confirma y no se deshace, anulación a los 5, caducidad a los 30 min, ≥ 48 h → `inscripcion_caducada` y `caducado`, equipo completo → borra al menor sin rastro (tampoco su `autorizacion_pendiente`), tras verificar hay `datos_salud` si dio salud y no queda `autorizacion_pendiente`, verifica con las inscripciones cerradas, `renovar_codigo` (1 por minuto, intentos del código a 0, +30 min), el tope por inscripción (el 6.º código y el intento 25 → `bloqueada_en` e `inscripcion_bloqueada`, también con el código bueno; contrato RPC, prueba 8), las 24 h y 48 h contadas desde `jugador.creado_en` aunque se reenvíe el código, `estado_verificacion` en sus cinco estados (con `bloqueado`) y `enlace_no_valido` (contrato RPC, prueba 7), y ningún código vale después de 48 h aunque no haya corrido el *cron* (FR-044 a FR-052, FR-104, FR-107)
- [x] T124 [P] [US11] Saúl · `src/lib/inscripciones/casos-de-uso/verificar.test.ts`, `reenviar.test.ts` y `estado-verificacion.test.ts`: traducción de errores y HTTP (`410` para `inscripcion_caducada`, `429` para `reenvio_demasiado_pronto` y `limite_intentos`), `409` para `inscripcion_bloqueada`; límites por IP de 10 por 10 min (`estado_verificacion`), 20 por 10 min (`verificar_codigo`) y 10 por hora (`reenviar_codigo`) (FR-107)
- [x] T125 [P] [US11] Saúl · Plantilla C3 en `correo/plantillas.ts` y su test: enlace de reanudación, fecha y hora del borrado y aviso de las 48 h (FR-049)

### Implementación de US11

- [x] T126 [US11] Saúl · RPC `verificar_inscripcion` en `…_rpc_publicas.sql` con el orden del contrato: bloquea **primero la identidad del menor** (el mismo bloqueo consultivo que `inscribir_menor`), después el equipo y la verificación; comprueba el bloqueo y suma `intentos_totales` (FR-107); en el éxito, en este orden y en una transacción: inserta `registro_autorizacion` (tutor, menor, equipo y los tres datos de la verificación, con las casillas y la versión copiadas de `autorizacion_pendiente`), crea `datos_salud` si hay salud, pasa a `inscrito_pendiente_pago`, crea las filas de D si A6/A7, borra `verificacion` y `autorizacion_pendiente`, anota `verificado` y encola C5. **No mira si las inscripciones están abiertas** (P-18) (contrato RPC, FR-044, FR-051 a FR-053)
- [x] T127 [US11] Saúl · RPC `renovar_codigo` (tope de 5 códigos; suma `codigos_enviados`, no reinicia `intentos_totales`, FR-107), `estado_verificacion` (solo lectura, solo `estado` y `equipo`; con `bloqueado`) y rama `token_reanudacion` de `resolver_acceso` (solo pendiente y < 48 h, siempre `formulario: "tutor"`) en `…_rpc_publicas.sql`; salvaguarda de las 48 h en toda RPC que toque un pendiente (contrato RPC, research R5)
- [x] T128 [US11] Saúl · `purgar_caducados` (pendientes con ≥ 48 h desde `jugador.creado_en`, con su token como `caducado`, correos enviados de más de 7 días y `verificacion_cerrada` de más de 7 días) y `encolar_recordatorios` (≥ 24 h desde `jugador.creado_en`, sin recordatorio: pone `recordatorio_enviado_en` y encola C3 en una sentencia) en `…_rpc_tareas.sql`, y `cron.schedule` de `purgar_caducados` cada 5 min en `…_programacion_cron.sql` (FR-049, FR-050, FR-102)
- [x] T129 [US11] Saúl · En `netlify/functions/tareas-programadas.mts`: `encolar_recordatorios` antes de los reintentos (research R5)
- [x] T130 [US11] Saúl · `src/lib/inscripciones/casos-de-uso/verificar.ts`, `reenviar.ts` y `estado-verificacion.ts`, y rutas `POST /api/inscripciones/menor/verificar`, `/reenviar` y `/estado` en `netlify/functions/api-publica.mts`; `/acceso` acepta `tokenReanudacion` sin límite por IP; `/verificar` y `/reenviar` con sus límites por IP (`verificar_codigo`, `reenviar_codigo`) (contracts/api-publica.md, FR-107)
- [x] T131 [P] [US11] Saúl · Claves de S6 (todos los estados de su tabla, también «S'han fet massa intents» del bloqueo, y «S'ha equivocat de correu?» en los dos idiomas) en `textos-inscripciones.ts` (diseno.md S6)
- [x] T132 [P] [US11] Pablo · `src/components/inscripciones/PantallaVerificacion.astro` (S6): campo `one-time-code`, «Verificar», «No li ha arribat?», «S'ha equivocat de correu?» con enlace normal y aviso «Pot tornar més tard»; las horas solo si vienen de S5; pantalla de estado de inscripción bloqueada sin campo de código (diseno.md S6, FR-107)
- [x] T133 [US11] Compartido · Páginas `src/pages/inscripcio/verificar.astro` y `src/pages/es/inscripcio/verificar.astro` (research R10)
- [x] T134 [US11] Saúl · En `src/scripts/inscripciones-cliente.ts`: S6 pide `/estado` al cargar y muestra la pantalla que toque (también `bloqueado`); verificar, reenviar con freno de 1 minuto anunciado una vez, cambio de teja con código anulado o caducado, enlace a `/inscripcio/equip/#r=<token>`; y en la página de unirse, entrada con `#r=` que envía con `tokenReanudacion` (diseno.md S5 y S6, FR-048, FR-104)
- [x] T135 [US11] Saúl · En `pruebas/concurrencia/ultima-plaza.test.ts`: 2 `verificar_inscripcion` de dos menores para la última plaza → 1 inscrito y el otro `equipo_completo` con sus datos borrados; y una sustitución y la verificación del pendiente del mismo menor a la vez → nunca quedan un inscrito y un pendiente del mismo menor (SC-003, plan §3)
- [x] T136 [US11] Saúl · En `pruebas/e2e/e5-menor.test.ts` (verificación, sustitución y estado) y `pruebas/e2e/e6-plazos.test.ts` (a las 25 h desde el envío del formulario **un** C3 aunque la tarea corra dos veces y aunque se haya reenviado el código; a las 49 h `purgar_caducados` lo borra todo y el código no vale ni antes del *cron*) (plan §4, E5 y E6)

---

## Phase 14: User Story 12 · Prueba de la autorización (P1)

**Goal**: cada autorización deja un registro completo, inmutable y fuera del alcance de la clave pública (HU-10).

**Independent Test**: completar una inscripción de menor y comprobar el registro con los 8 elementos de HU-10, que no se puede modificar ni borrar ni con `service_role` y que `anon` no lo lee.

- [x] T137 [P] [US12] Saúl · pgTAP `supabase/tests/19_registro_autorizacion.test.sql`: tras verificar, el registro tiene nombre del tutor, correo verificado (**sin DNI**: no hay columna de DNI en `registro_autorizacion`), `autorizado_en` con zona, menor, equipo, categoría, `version_privacidad`, las 7 casillas (también las no marcadas, con texto y `sha256`, idénticas a las que se guardaron al enviar) y los tres datos de la verificación; `UPDATE` y `DELETE` fallan con `service_role`; `anon` no lo lee; `consentimiento_imagen` y `lista_futuras_actividades` solo si A6/A7 (FR-053 a FR-055, SC-005)
- [x] T138 [P] [US12] Saúl · pgTAP en el mismo archivo: ningún camino pasa un menor a `inscrito_pendiente_pago` sin registro (UPDATE directo, `inscribir_jugador_adulto` con datos de menor, `admin_marcar_pago` sobre pendiente cuando exista) (data-model §2, SC-005)
- [x] T139 [US12] Saúl · En `pruebas/e2e/e5-menor.test.ts`: tras cambiar un texto en el JSON generado de prueba, el registro antiguo conserva su texto y su versión (FR-054, US12 crit. 2)

---

## Phase 15: User Story 13 · Información de pago por correo (P1)

**Goal**: C4 al adulto al inscribirse (también el capitán) y C5 al tutor al verificar, con el IBAN de la configuración y el concepto exacto; ninguna fecha límite de pago (HU-11).

**Independent Test**: completar una inscripción de cada tipo y comprobar C4 y C5 con importe, método, IBAN, concepto «Los Rayos - Marta García» y aviso de validez, sin fecha límite; sin `IBAN_ASOCIACION` no sale ningún correo de pago.

- [x] T140 [P] [US13] Saúl · En `correo/plantillas.test.ts`: C4 y C5 con importe de `torneo.importe_centimos`, transferencia, IBAN de `IBAN_ASOCIACION`, **concepto exacto** «Nombre equipo - Nombre jugador» (C5 con el nombre del menor) y aviso de validez; **ninguna** plantilla ni diccionario contiene una fecha límite de pago (FR-057 a FR-059)
- [x] T141 [US13] Saúl · Plantillas C4 y C5 en `correo/plantillas.ts` y sus textos en `correo/textos-correos.ts` (diseno.md pieza 10)
- [x] T142 [US13] Saúl · Despachar C4 en `casos-de-uso/crear-equipo.ts` (adulto) y `inscribir-adulto.ts`, y C5 en `verificar.ts`; construirlos también en el reintento de `tareas-programadas.mts`, que **no** envía C4 ni C5 sin IBAN (los deja pendientes). Defensa: sin `IBAN_ASOCIACION`, `crear-equipo`, `inscribir-adulto`, `inscribir-menor` y `verificar` responden `503 no_disponible` **antes** de llamar a la RPC, sin guardar nada, con su test en cada `*.test.ts` (FR-060, research R11, contracts/api-publica.md)
- [x] T143 [US13] Saúl · En `pruebas/e2e/e1-e2-crear-equipo.test.ts`, `e4-adulto.test.ts` y `e5-menor.test.ts`: C4 y C5 con el concepto exacto, C5 nunca antes de verificar (plan §4, E1, E4 y E5)

---

## Phase 16: User Story 14 · Marcar a un jugador como pagado (P1)

**Goal**: solo webmasters con sesión ven y cambian inscripciones; marcan y desmarcan pagos con historial, filtran, buscan, renombran, sacan jugadores, borran equipos y reenvían correos fallidos (HU-12, FR-064 a FR-072).

**Independent Test**: E8 del plan: sin sesión → 401, usuario de Auth fuera de `webmaster` → 403, un `pendiente_verificacion` no se marca, al marcar queda quién y cuándo, y todo queda en `registro_administracion`.

### Tests de US14

- [x] T144 [P] [US14] Saúl · pgTAP `supabase/tests/21_administracion.test.sql`: cada RPC de administración rechaza a quien no está en `webmaster` (`no_autorizado`); marcar y desmarcar con `pago_historial`; `jugador_no_verificado`; `enviar_confirmacion: true` solo la primera vez; renombrar con las reglas de crear; sacar jugador baja el estado; borrar equipo libera la plaza y anula código y enlaces; el filtro único (`todos`, `creado`, `inscrito`, `completo`, `pendiente_pago`) y el contacto solo con `pendiente_pago`; DNI y salud solo en el detalle; cada acción en `registro_administracion` solo con identificadores, **y las marcas de pago no** (solo en `pago_historial`) (contrato RPC, prueba 2; FR-065, FR-071)
- [x] T145 [P] [US14] Saúl · `src/lib/inscripciones/sesion-admin.test.ts`: cookies `HttpOnly; Secure; SameSite=Strict; Path=/api/admin`, falta de `X-Montca-Panel` → 400, sin sesión → 401, fuera de la tabla → 403, renovación con el token de refresco, mensaje único `credenciales`; sin segundo paso (`aal1`) → `403 mfa_requerida` en todas las rutas salvo el alta y la verificación del factor; el 6.º intento de contraseña o de código TOTP en 10 min desde la misma IP real → `429` (research R9, FR-109)

### Implementación de US14

- [x] T146 [US14] Saúl · RPC `admin_panel`, `admin_detalle_jugador`, `admin_marcar_pago` (encola C6 o C7 la primera vez), `admin_renombrar_equipo`, `admin_sacar_jugador`, `admin_borrar_equipo` y `admin_correos_fallidos` (listar y reenviar; C2 no) en `supabase/migrations/…_rpc_administracion.sql`, con el filtro único en `admin_panel`; todas empiezan comprobando `webmaster` y las que cambian algo insertan en `registro_administracion` con `detalle` solo de identificadores, salvo `admin_marcar_pago`, que solo anota en `pago_historial` (contrato RPC, FR-065 a FR-072)
- [x] T147 [US14] Saúl · `src/lib/inscripciones/sesion-admin.ts`: acceso por contraseña de Supabase Auth con la clave pública, cookies técnicas, validación del token en cada petición (exige `aal2`) y comprobación de `webmaster` (research R9, FR-109)
- [x] T148 [US14] Saúl · `src/lib/inscripciones/casos-de-uso/admin-*.ts` y rutas de `netlify/functions/api-admin.mts`: `POST`/`DELETE /api/admin/sesion`, `/panel`, `/jugador`, `/pago`, `/equipo/renombrar`, `/jugador/sacar`, `/equipo/borrar`, `/correos`. El webmaster sale siempre de la sesión; las escrituras devuelven el elemento actualizado (contracts/api-admin.md)
- [x] T149 [P] [US14] Saúl · Claves del panel con frases neutras (entrar, verificación en dos pasos, lista «Sense permís d'imatge», errores de sesión, filtros, búsqueda, confirmaciones en línea, correos fallidos, estados de la tabla de S8) en `textos-inscripciones.ts` (diseno.md S8, FR-094)
- [x] T150 [US14] Saúl · Verificación en dos pasos obligatoria en `src/lib/inscripciones/sesion-admin.ts` y `netlify/functions/api-admin.mts`: `POST /api/admin/sesion` devuelve `mfa: "alta" | "verificar"`, `POST /api/admin/sesion/mfa/alta` (factor TOTP de Supabase Auth, devuelve la `uri` para el QR) y `POST /api/admin/sesion/mfa` (desafío y verificación, sesión `aal2`), con el límite de 5 intentos cada 10 min por IP real (`sesion_admin`) en la contraseña y en el código. El detalle de la API de MFA se confirma en la documentación de Supabase al implementar (contracts/api-admin.md, research R9, FR-109) Nota: activar `[auth.mfa.totp]` (`enroll_enabled` y `verify_enabled`) en `supabase/config.toml` para probarlo en local.
- [x] T151 [US14] Saúl · RPC `admin_sin_imagen` en `…_rpc_administracion.sql` (solo `{ nombre, equipo }` de los jugadores `inscrito_pendiente_pago` o `pagado` con `imagen_aceptada = false`, por equipo), caso de uso y ruta `POST /api/admin/sin-imagen`, con pgTAP en `supabase/tests/21_administracion.test.sql` (ninguna otra columna; sin pendientes) (contracts/api-admin.md, FR-108)
- [x] T152 [P] [US14] Pablo · Variante de `BaseLayout` o *layout* propio del panel sin la navegación pública, con `noindex` (punto abierto O6 de diseno.md: lo decide Pablo) en `src/layouts/`
- [x] T153 [P] [US14] Pablo · `src/components/inscripciones/panel/BarraPanel.astro`, `FiltroEquipos.astro`, `FilaEquipo.astro` (destacado de los `creado` con las inscripciones cerradas, FR-069), `FilaJugador.astro` (casilla de pago de 44 px; sin casilla en `pendent de verificació`), `ConfirmacionEnLinea.astro`, `DialogoJugador.astro` (`<dialog>` con foco, Escape y «Tancar»; salud en bloque aparte), `PasoVerificacion.astro` (alta del segundo factor con QR y clave, y código TOTP con `CampoCodigo`, FR-109) y `ListaSinImagen.astro` (recuento y lista desplegable de nombre y equipo, FR-108) (diseno.md S8)
- [x] T154 [US14] Compartido · Páginas `src/pages/admin/index.astro` y `src/pages/es/admin/index.astro`, sin enlaces desde ninguna página (research R10)
- [x] T155 [US14] Saúl · `src/scripts/admin-cliente.ts`: entrar con contraseña y segundo paso (alta del factor la primera vez) y salir, carga, lista «Sense permís d'imatge», filtros, búsqueda por concepto que despliega solo los equipos con coincidencias, marcar pago con confirmación la primera vez (O5 de diseno.md), renombrar, sacar, borrar equipo, ver detalle, contacto con `tel:` y `mailto:` solo con el filtro de pago pendiente y reenviar correos (diseno.md S8)
- [x] T156 [US14] Saúl · Webmaster local en `supabase/seed.sql` y E2E `pruebas/e2e/e8-webmaster.test.ts`, con el segundo paso, el límite de acceso, el pago fuera del registro de administración y la lista sin permiso de imagen (plan §4, E8; quickstart §5; FR-071, FR-108, FR-109)

**Checkpoint**: todas las historias P1 funcionan. Con US17, US18, T194 a T201 y la fase 24 es el MVP.

---

## Phase 17: User Story 15 · Confirmación al tutor con justificante (P2)

**Goal**: la primera vez que se marca el pago de un menor, C6 llega al tutor con el justificante del registro (HU-13).

**Independent Test**: marcar como pagado a un menor y comprobar un solo C6 con cada autorización «Acceptada» o «No acceptada» y su texto completo; desmarcar y volver a marcar no reenvía.

- [x] T157 [P] [US15] Saúl · En `correo/plantillas.test.ts`: C6 con menor, equipo, fecha y hora con zona, correo verificado, cada autorización con su estado en palabra y su texto del registro, y versión de la política (FR-061)
- [x] T158 [US15] Saúl · Plantilla C6 en `correo/plantillas.ts` (textos de las casillas desde `registro_autorizacion`, no del diccionario), datos de C6 en `reclamar_correos` (`…_rpc_tareas.sql`) y despacho en `casos-de-uso/admin-pago.ts` (contracts/correos.md)
- [x] T159 [US15] Saúl · En `pruebas/e2e/e8-webmaster.test.ts`: un solo C6 tras marcar, desmarcar y marcar (FR-063)

---

## Phase 18: User Story 16 · Confirmación al jugador juvenil/sénior (P2)

**Goal**: la primera vez que se marca el pago de un adulto, C7 le confirma que puede jugar (HU-14).

**Independent Test**: marcar como pagado a un adulto y comprobar un solo C7 con equipo, categoría, datos del torneo y resumen de lo aceptado.

- [x] T160 [P] [US16] Saúl · En `correo/plantillas.test.ts`: C7 con equipo, categoría, fechas y lugar y resumen de lo aceptado (normas, aptitud, protección de datos y las opcionales marcadas) (FR-062)
- [x] T161 [US16] Saúl · Plantilla C7 en `correo/plantillas.ts`, datos en `reclamar_correos` y despacho en `casos-de-uso/admin-pago.ts`
- [x] T162 [US16] Saúl · En `pruebas/e2e/e8-webmaster.test.ts`: un solo C7 tras marcar, desmarcar y marcar (FR-063)

---

## Phase 19: User Story 17 · Abrir y cerrar las inscripciones (P2, **en el MVP**)

**Goal**: cierre automático el 20/12 a las 23:59 (calculado) y apertura y cierre a mano por un webmaster (HU-16).

**Independent Test**: cerrar desde el panel y comprobar que no se crean equipos ni jugadores, que se siguen marcando pagos y que un menor pendiente verifica; volver a abrir.

**Por qué está en el MVP**: la base nace con `cerrada_a_mano = true` (research R3). Sin este botón, las inscripciones solo se pueden abrir a mano en SQL.

- [x] T163 [P] [US17] Saúl · pgTAP `supabase/tests/22_abrir_cerrar.test.sql`: `cerrar` inmediato; `abrir` reabre; si ya pasó el cierre exige fecha futura (`cierre_en_el_pasado`); con `cierre_efectivo` en el pasado la vista da `false` sin ejecutar nada; queda en `registro_administracion` (FR-070, FR-071, FR-102). Y en `src/lib/inscripciones/casos-de-uso/admin-inscripciones.test.ts`: sin `IBAN_ASOCIACION`, `abrir` → `409 iban_no_configurado` sin llamar a la RPC, y `cerrar` funciona (FR-060)
- [x] T164 [US17] Saúl · RPC `admin_cambiar_inscripciones` en `…_rpc_administracion.sql`, caso de uso `casos-de-uso/admin-inscripciones.ts` (comprueba el IBAN antes de abrir) y ruta `POST /api/admin/inscripciones` en `netlify/functions/api-admin.mts`; `ibanConfigurado` en la respuesta de `/api/admin/panel` (contracts/api-admin.md, FR-060)
- [x] T165 [P] [US17] Saúl · Claves de abrir y cerrar (confirmación, «a mà», fecha nueva, «La data de tancament ha de ser posterior a ara», falta el IBAN) en `textos-inscripciones.ts` (diseno.md S8)
- [x] T166 [US17] Pablo · En el panel, línea de estado con el botón «Tancar/Obrir les inscripcions», confirmación en línea, campos de fecha y hora de Madrid con `CampoFecha` y, sin IBAN, «Obrir» desactivado con el aviso que explica por qué, en `src/components/inscripciones/panel/EstadoInscripciones.astro`; lógica en `src/scripts/admin-cliente.ts` (Saúl) (diseno.md S8, FR-060)
- [x] T167 [US17] Saúl · E2E `pruebas/e2e/e9-cierre.test.ts`: abrir, cerrar a mano y por fecha; con las inscripciones cerradas se rechaza crear y unirse, se siguen marcando pagos y un pendiente verifica dentro de las 48 h (plan §4, cobertura cruzada; FR-052, FR-071)

---

## Phase 20: User Story 18 · Plazas libres por categoría y ampliación de la 001 (P2, **en el MVP**)

**Goal**: la página del torneo lee el recuento, el estado y la fecha de cierre de la vista sin volver a publicar, y cada categoría tiene su botón de crear equipo, que desaparece al completarse (HU-19, FR-076 a FR-080).

**Independent Test**: crear y borrar equipos y ver el contador al recargar; llenar una categoría y comprobar «Completa» sin botón (y rechazo en el servidor); cerrar a mano desde el panel y ver «tancades» en la página del torneo sin publicar.

### Tests de US18

- [x] T168 [P] [US18] Saúl · pgTAP `supabase/tests/23_plazas_publicas.test.sql`: los 10 casos de `specs/001-eventos-torneo/contracts/vista-publica.md` y los casos 11 a 14 de contracts/plazas-publica.md (la base nace cerrada, exactamente 5 columnas, `anon` no lee tablas ni RPC) (FR-076, FR-077)
- [x] T169 [P] [US18] Pablo · Ampliar `src/lib/eventos/fuente-plazas.test.ts`, `fuente-supabase.test.ts`, `datos-prueba.test.ts` y `estado.test.ts`: las dos columnas nuevas (booleano, fecha válida, iguales en todas las filas; si no, `error`), la fuente `prueba` con `{ plazas, estado }` y `calcularEstado` con estado remoto en cada rama (`proximament` → `tancades` → `completes` → `obertes`). **Los tests actuales siguen sin tocarse** (contracts/plazas-publica.md §3, plan §1)

### Implementación de US18 (código de la 001, zona de Pablo)

- [x] T170 [US18] Pablo · `src/lib/eventos/fuente-plazas.ts`: `ResultadoPlazas` `ok` con `estado: { inscripcionesAbiertas, cierreEfectivo }` y `fuenteIncrustada` con `{ plazas, estado }` (contracts/plazas-publica.md §3)
- [x] T171 [US18] Pablo · `src/lib/eventos/fuente-supabase.ts`: `select=categoria,equipos_actuales,inscripciones_abiertas,cierre_efectivo` y su validación; sigue sin lanzar y con 8 s de máximo
- [x] T172 [P] [US18] Pablo · `src/lib/eventos/datos-prueba.ts`: exporta `estadoPrueba` (abierta, con el cierre del YAML)
- [x] T173 [US18] Pablo · `src/lib/eventos/estado.ts`: `calcularEstado(evento, ahora, equiposPorCategoria?, estadoRemoto?)` con el orden del contrato; sin `estadoRemoto`, igual que ahora
- [x] T174 [US18] Pablo · `src/components/eventos/EstatInscripcio.astro`: deja `data-plantilla-obertes` con `{fecha}` en el HTML (constitución II)
- [x] T175 [US18] Pablo · `src/scripts/eventos-cliente.ts`: guarda `estado` con el recuento, lo pasa a `calcularEstado` en cada repintado y pinta la fecha de `cierreEfectivo` con `diaMes` de `fechas.ts`; con `sin-fuente` o `error`, como hoy
- [x] T176 [US18] Pablo · Botón «Crear un equip» por categoría en `src/components/eventos/PlazasPorCategoria.astro` (secundario verde, nombre accesible con la categoría, enlace a `crear-equip/?categoria=<id>`; no sale con «Completa», `proximament`, `tancades` ni sin dirección de inscripción; sale con error de carga) y uso del mismo bloque en `PortalInscripcion.astro` en lugar del botón único de T058 (diseno.md pieza 9 y P, D2, FR-078)
- [x] T177 [P] [US18] Saúl · Claves del botón por categoría y de los estados del portal (las dos completas, cerradas, error de plazas) en `textos-inscripciones.ts` (diseno.md P)
- [x] T178 [US18] Compartido · Comprobación manual: con `PUBLIC_FUENTE_PLAZAS=supabase` contra la base local, el contador cambia al recargar tras crear y borrar un equipo (menos de 1 minuto), «Completa» sin botón, cerrar a mano cambia la página del torneo a «tancades» sin publicar, y el estado se entiende sin color (US18, SC-009, quickstart M10) **Hecha (05/12/2026).**

---

## Phase 21: User Story 19 · Borrado por plazos (P2)

**Goal**: aviso por correo y en el panel cuando llega cada fecha de 8.4, y botones de borrado que solo funcionan desde su fecha y conservan lo que debe conservarse (HU-18).

**Independent Test**: moviendo `ultimo_dia`, el panel avisa, el botón se activa, el borrado del 03/04/2027 deja los registros de autorización, la imagen vigente y futuras actividades, y el del 03/01/2028 deja solo su propia anotación.

- [x] T179 [P] [US19] Saúl · pgTAP `supabase/tests/24_borrados.test.sql`: antes de su fecha → `plazo_no_cumplido` con `disponibleDesde`; `confirmacion_incorrecta`; lo que sobrevive al 03/04/2027 (C y D, también equipos sin jugadores borrados); el del 03/01/2028 borra C y deja su anotación; `avisos_borrado_vencidos` devuelve cada aviso hasta que `marcar_aviso_borrado` lo anota, y después ya no (contrato RPC, prueba 4; FR-081 a FR-086, SC-013) El de registros exige el de inscripciones y no borra `aviso_borrado` (05/12/2026).
- [x] T180 [US19] Saúl · RPC `admin_borrar_datos_inscripcion` y `admin_borrar_registros_autorizacion` (interruptor de inmutabilidad dentro de su transacción y anotación propia) en `…_rpc_administracion.sql`, y `avisos_borrado_vencidos` (único sitio que lee `auth.users`; no marca nada) y `marcar_aviso_borrado` en `…_rpc_tareas.sql` (contrato RPC) Hechas en la migración nueva `20261205200000_borrado_por_plazos.sql` (las aplicadas no se editan), que además reemplaza `admin_panel` para devolver `hecho` y `hecho_en`.
- [x] T181 [US19] Saúl · Plantilla del aviso de borrado en `correo/plantillas.ts` (qué botón, desde cuándo y borrar también las exportaciones fuera de la web) con su test, y envío directo, sin cola, en `netlify/functions/tareas-programadas.mts`: `avisos_borrado_vencidos` → enviar a cada webmaster → `marcar_aviso_borrado` solo si salió (FR-081, FR-085, contracts/correos.md)
- [x] T182 [US19] Saúl · `casos-de-uso/admin-borrado.ts` y ruta `POST /api/admin/borrado` en `netlify/functions/api-admin.mts`; `avisosBorrado` en la respuesta del panel (contracts/api-admin.md)
- [x] T183 [P] [US19] Saúl · Claves de las filas de borrado y de la confirmación por nombre en `textos-inscripciones.ts` (diseno.md S8)
- [x] T184 [P] [US19] Pablo · `src/components/inscripciones/panel/FilaBorrado.astro` (desactivado con su motivo antes de la fecha; arriba como aviso Pedra cuando llega) y `ConfirmacionPorNombre.astro` (lista de lo que se borra y lo que se conserva; «Esborrar definitivament» activo solo si el nombre coincide exacto); lógica en `src/scripts/admin-cliente.ts` (Saúl) (diseno.md S8)
- [x] T185 [US19] Saúl · Comprobaciones de quickstart §6 (borrado de inscripciones, de registros y antes de la fecha) contra la base local, anotando el resultado en el PR (hecho el 05/12/2026: las tres, también en Chrome a 360 y 1280 px)

---

## Phase 22: User Story 20 · Panel del capitán (P3)

**Goal**: el capitán ve con su enlace privado quién se ha apuntado y quién ha pagado, sin datos de contacto, y puede recuperar el enlace con el código y el correo (HU-15, C8).

**Independent Test**: abrir el enlace de gestión de un equipo con jugadores en los tres estados y comprobar nombres y estados sin correos, teléfonos, fechas, DNI ni salud; recuperar el enlace solo al correo con el que se creó.

- [x] T186 [P] [US20] Saúl · pgTAP `supabase/tests/25_panel_capitan.test.sql`: `panel_capitan` solo devuelve nombres, estados, estado del equipo, mínimo, máximo, faltan y quedan; `recuperar_gestion` responde siempre igual y solo encola C8 si coinciden (FR-073 a FR-075)
- [x] T187 [P] [US20] Saúl · `casos-de-uso/panel-capitan.test.ts` y `recuperar-gestion.test.ts`: respuesta sin campos de contacto, siempre `200 { ok: true }` al recuperar, límite de 5 por 10 min (acción `recuperar_gestion`); y plantilla C8 en `correo/plantillas.test.ts`
- [x] T188 [US20] Saúl · RPC `panel_capitan` y `recuperar_gestion` en `…_rpc_publicas.sql`, plantilla C8, casos de uso y rutas `POST /api/gestion/panel` y `/api/gestion/recuperar` en `netlify/functions/api-publica.mts` (contracts/api-publica.md). Nota: las RPC van en la migración nueva `20261205180000_panel_capitan.sql`, porque las inscripciones ya estaban abiertas
- [x] T189 [P] [US20] Saúl · Claves de S7 y de «He perdut l'enllaç del panell» (frases neutras en S7; usted en el formulario de recuperar) en `textos-inscripciones.ts` (diseno.md S7 y P)
- [x] T190 [P] [US20] Pablo · `src/components/inscripciones/MarcadorPlazasEquipo.astro` (decorativo, `aria-hidden`) y `PanelCapitan.astro` (S7: estado primero, lista con `EtiquetaEstado`, `BloqueCompartir`, aviso de enlace privado, contacto por WhatsApp; sin botón de compartir el panel), y la sección desplegable de recuperar en `PortalInscripcion.astro` (diseno.md S7 y P, D3)
- [x] T191 [US20] Compartido · Páginas `src/pages/inscripcio/gestio.astro` y `src/pages/es/inscripcio/gestio.astro` (research R10). Nota: en el arreglo `hotfix/pagina-gestio` se crearon como página provisional de aviso (`PaginaGestionEquipo.astro`), porque el enlace de C1 daba 404; T191 la sustituyó por el panel
- [x] T192 [US20] Saúl · En `src/scripts/inscripciones-cliente.ts`: leer `#g=`, cargar el panel y sus estados (cerradas, completo, enlace no válido con el formulario de recuperar) y enviar la recuperación (diseno.md S7)
- [x] T193 [US20] Compartido · Comprobación manual M8 del quickstart: solo nombres y estados, y el enlace de invitación no lleva al panel (FR-074, SC-015). Hecho en local el 05/12/2026 con datos ficticios

---

## Phase 23: Acabado y comprobaciones transversales

**Purpose**: las comprobaciones del quickstart y la revisión de diseño, sobre todas las pantallas.

- [x] T194 Compartido · Quickstart §1 y §2 completos: `supabase db reset` sobre base vacía, `npm test`, `npm run test:db` y `npm run test:e2e` en verde; la tabla de concurrencia con **exactamente 1** éxito en cada escenario (si sale 2 es un fallo de bloqueo, no un test que ajustar) (SC-003) **Hecha (06/12/2026)**: `supabase db reset` local sin errores (10 migraciones); `npm test` 1949 pasan, 0 fallos, 0 canceladas; `npm run test:db` 782 pasan (21 ficheros); `npm run test:e2e` 128 pasan, 0 fallos; concurrencia: exactamente 1 éxito en cada escenario.
- [x] T195 [P] Compartido · Quickstart §3: `npm run generar:legal` normal y con `CONTEXT=production`; los dos pasan, porque `docs/legal/` no tiene ninguna marca `BORRADOR` (valenciano aprobado por Saúl el 28/11/2026). Con `BORRADOR` añadido a mano a un texto en una copia local, el de producción falla y dice cuál (FR-098, FR-099) **Hecha (06/12/2026)**: ambos pasan (12 casillas, 4 recuadros, `privacidad-v1`); con `BORRADOR` añadido a mano en `normas-adulto-v1`, el de producción falla y nombra ese texto; cambio deshecho, `docs/legal/` sin cambios.
- [x] T196 [P] Compartido · A 360 px y 375 px y en escritorio, todas las pantallas (P, S1 a S8, panel) sin desplazamiento horizontal, también con zoom al 200 % (FR-095, SC-010, diseno.md §5) **Hecha (14/12/2026, PR #186): medida a 320 px (reflujo WCAG 1.4.10), 360, 375, escritorio y escritorio al 200 % (640 px). Los desbordes a 180 px (zoom 200 % sobre un móvil: tabla de S1, títulos de tramo de S5, portal y código de S7) quedan para después del 20/12.**
- [x] T197 [P] Compartido · Recorrido completo **solo con teclado** de cada formulario y del panel, en el orden visual, con el foco al título o al resumen al cambiar de estado (FR-095, quickstart M11) **Hecha (14/12/2026, PR #186), con respuestas simuladas en local y sin lector de pantalla.**
- [ ] T198 [P] Compartido · Recorrido con **lector de pantalla** (TalkBack o VoiceOver en el móvil y NVDA en escritorio): etiquetas, errores asociados, anuncios `role="status"` y estados entendidos por el texto y sin color (FR-096, SC-010)
- [x] T199 [P] Compartido · **Sin datos personales en las páginas públicas**: tras `npm run build`, buscar en `dist/` nombres de equipo, correos, teléfonos y fechas de los datos de prueba; revisar el código fuente y la pestaña de red de la página del torneo, el portal y las páginas con enlace (sin sesión, solo recuentos por categoría) (FR-088, SC-004, quickstart M12) Además, un test que lea `dist/` y compruebe que ninguna página publicada lleva nombres de equipo (FR-088). **Hecha (14/12/2026)**: el simulador ya no entra en el build y `scripts/datos-prueba.dist-test.ts` (en `postbuild`) revisa `dist/`; de los nombres de equipo mira los de dos o más palabras. Las páginas con enlace devuelven los datos del equipo a quien tiene el enlace, como piden FR-025, FR-073 y FR-104; torneo y portal, solo recuentos.
- [x] T200 [P] Compartido · Consola del navegador sin errores, pestaña de red sin peticiones fallidas y doble clic en cada «Enviar» con un solo resultado y un solo correo (quickstart M9 y M12, FR-018) **Hecha (14/12/2026)**, con las funciones reales, base de datos simulada en local y correo por consola. El `401 sin_sesion` de `POST /api/admin/panel` al entrar en `/admin/` sin sesión es la comprobación de sesión prevista y no cuenta como petición fallida.
- [x] T201 Pablo · `/impeccable audit` de todas las pantallas nuevas, con los puntos O4 (errores sin color propio) y O5 (confirmar el primer pago sin pasar de 30 s, SC-014) de diseno.md **Hecha (14/12/2026): auditoría del 10/12 y arreglos en el PR #185; O5 sigue sin medir con una persona (T202).**
- [ ] T202 Compartido · Prueba con personas: al menos 10 intentos de tutor (menos de 5 min, SC-001) y de capitán y adulto (menos de 3 min, SC-002) desde el móvil, anotando el resultado en el PR
- [x] T203 Compartido · Ruta real de las normas en lugar de `/ruta-de-las-normas` en `docs/legal/consentimientos.md` (punto abierto O7 de diseno.md; la casilla no se publica con un enlace roto) **Hecha (05/12/2026).**
- [x] T204 Pablo · `/impeccable document` para añadir a `DESIGN.md` los componentes de formulario, las etiquetas de estado, el panel y la plantilla de correo (diseno.md §6) **Hecha (14/12/2026), PR #190.**
- [x] T205 Compartido · Repasar los mensajes de spec.md contra `specs/002-inscripciones-torneo/checklists/requirements.md` y comparar los campos que recoge cada formulario y cada tabla con `docs/legal/tratamientos.md` (FR-087: ninguno de más); actualizar el estado de C-05 y C-06 en `docs/tareas.md` **Hecha (20/12/2026).** Mensajes: los 30 entrecomillados de spec.md cumplen la lista: 22 son literales de las historias, 3 son ejemplos de datos, «aceptar todo» es lo que se prohíbe y los otros 4 son reescrituras previstas (frase neutra de HU-15 en FR-094, rótulos del panel y de la 001 que coinciden con el código). Nota de la lista corregida: la traducción al valenciano de las casillas ya está (#132). Campos: ninguna tabla ni formulario recoge un dato personal que no esté en `tratamientos.md`; los del menor van sin correo ni teléfono y la fecha de nacimiento del capitán no se guarda. Quedan cuatro omisiones de la ficha, no campos de más, con la propuesta de texto en el PR de cierre de la spec (idioma de jugador, equipo y tutor; constancia de las casillas del adulto en `jugador_consentimiento`; `es_menor` en T5; `salud_declarada` en T4). Pendiente de que Saúl apruebe el texto legal. El estado de C-05 y C-06 en `docs/tareas.md` va en el PR de documentación del 20/12/2026.

---

## Phase 24: Lanzamiento

**Purpose**: lo que hace falta para abrir en producción. Las cuentas e infraestructura **ya son tareas de `docs/tareas.md`**: aquí solo se citan. Las decisiones de Montca se citan con su punto abierto.

### Referencias (no se duplican)

- [x] T206 Referencia · **B-08** en `docs/tareas.md`: publicar en la web la política de privacidad, el aviso legal y la de cookies aprobados por Montca el 29/11/2026. **Bloquea abrir las inscripciones** (FR-042, FR-099); T036 hace fallar el build si falta **Hecha (05/12/2026).**
- [x] T207 Referencia · **A-32** en `docs/tareas.md`: sitio de Netlify en la cuenta de Montca (antes de configurar Supabase, el correo y el dominio en producción) **Hecha (05/12/2026).**
- [x] T208 Referencia · **A-14** en `docs/tareas.md`: proyecto Supabase de Montca en la UE **Hecha (05/12/2026).**
- [x] T209 Referencia · **A-33** en `docs/tareas.md`: cuenta de Brevo de Montca, DPA, verificación del dominio (SPF, DKIM y DMARC empezando en `p=none`) antes de probar los correos, y clave de API solo en Netlify **Hecha (05/12/2026).**
- [x] T210 Referencia · **A-12** en `docs/tareas.md`: conectar `montcactiu.com` a Netlify y publicar con el dominio, sin tocar los registros de Brevo **Hecha (05/12/2026).**
- [x] T211 Referencia · Decisiones de Montca pendientes, anotadas en `docs/decisiones.md` antes de abrir: copias de seguridad y pausa por inactividad de Supabase gratuito (punto abierto O7 del research), valor del **IBAN** (O8), lista de términos ofensivos (O1) y criterio de duplicado por correo en juvenil/sénior (O4) — O4 ya está anotado (02/12/2026); O8 resuelto (06/12/2026): IBAN de Montca configurado en Netlify, fuera del repo; quedan O1 y O7 **Hecha (20/12/2026):** O7, plan gratuito y se reactiva si Supabase avisa de la pausa; O1, Montca no quiere lista de términos, los nombres inadecuados se renombran desde el panel y Montca habla con el capitán (la tabla se queda vacía en producción; con ella vacía el filtro no rechaza nada, pgTAP 10). Anotadas en `research.md` y en `docs/decisiones.md`.

### Tareas propias de la spec (no están en `docs/tareas.md`)

- [x] T212 Saúl · Aplicar las migraciones al Supabase de Montca (tras A-14) y sembrar el torneo con `scripts/sembrar-torneo.ts`; registro público de Auth desactivado y cuentas de webmaster creadas a mano y añadidas a `webmaster`; cada webmaster da de alta su segundo factor TOTP en el primer acceso (obligatorio, FR-109) (research R9, quickstart §7) **Hecha (05/12/2026).**
- [x] T213 Saúl · Variables de Netlify solo en el contexto `production` y solo para Functions (las de research R11, con `CORREO_PROVEEDOR=brevo`); *deploy previews* sin claves de la base; `PUBLIC_FUENTE_PLAZAS=supabase` en producción (research R11) **Hecha (05/12/2026).** Nota: alcance solo Functions a revisar con el plan de pago de Netlify.
- [x] T214 Saúl · En el PR que abre las inscripciones, añadir a `scripts/legal/textos-publicados.json` el SHA-256 de cada texto que sale a producción (contracts/textos-legales.md, regla 2)
  - Hecho para las casillas, que es lo que el generador comprueba. Queda para después proteger también los recuadros (`capas-formularios.md`) y las páginas legales.
- [ ] T215 Saúl · Comprobar en producción la función programada (frecuencia admitida, O6, y «Run now» de Netlify) y que un correo de cada tipo llega a una bandeja real y no a spam, con las cabeceras en verde y sin enlaces reescritos (plan §6, quickstart §7) **Falta:** ver un C3 real. C8 comprobado en producción el 06/12/2026: llega en menos de un minuto.
- [x] T216 Compartido · Abrir las inscripciones con el botón del panel y comprobar en la página del torneo que cambia a «obertes» sin volver a publicar (quickstart §7) **Hecha (05/12/2026).**
- [x] T217 Pablo · Borrar `src/pages/muestra-formularios.astro` (página de muestra de los componentes de T042 a T045, `noindex`, sin enlazar) **antes de abrir las inscripciones** (T216), y comprobar que no queda en `dist/` ni ninguna referencia a ella
- [ ] T219 Saúl · Comprobar con la cuenta real de Brevo, antes de abrir, que un enlace con `#t=…` llega entero tras la reescritura de enlaces (si se pierde el fragmento, no se abren las inscripciones hasta resolverlo) y cómo responde la API al superar el límite diario (confirmar o corregir `not_enough_credits` en `src/lib/inscripciones/correo/brevo.ts`). Viene de T032. **Falta (05/12/2026):** ver qué responde Brevo al límite diario. **20/12/2026:** la documentación oficial no dice qué responde `POST /v3/smtp/email` al llegar al límite diario: el punto de acceso solo documenta el `400` (con `not_enough_credits` e `Insufficient credits` entre sus códigos) y la documentación general da `402` = «necesita activación o más créditos» y `429` = límite de peticiones (developers.brevo.com: reference/sendtransacemail, docs/how-it-works, docs/api-limits, docs/limit-headers). `brevo.ts` ya reintentaba con los dos códigos, 429 y 5xx; ahora también con 402, con su prueba. Sigue abierta: hay que verlo con la cuenta real (o preguntarlo al soporte de Brevo).

---

## Dependencies & Execution Order

### Fases

- **Preparación (1)** → **Base común (2)** → historias. La base común bloquea todo.
- **P1 en orden**: US1 → US3 (C1 y S2 sobre el alta) · US2 en paralelo con US3 · US4 en paralelo con todo lo de después (solo tests) · US5 → US6 (añade la rama del código) · US7 antes de US8 y US9 (sus comprobaciones) · US8 · US9 → US10 → US11 → US12 · US13 (C4 y C5 sobre US1, US8 y US11) · US14.
- **US5 y US6 no necesitan US1** para probarse: usan los equipos de ejemplo de `seed.sql` (T012).
- **P2**: US17 justo después de US14 y US18 en cuanto esté la vista (T011), independiente de las demás P2; las dos están en el MVP. US15 y US16 tras US14; US19 tras US14.
- **P3**: US20 tras US3 (necesita C1 con el enlace de gestión).
- **Acabado (23)** tras las historias que entren; **lanzamiento (24)** al final.

### Dentro de cada historia

Tests (fallando) → RPC → caso de uso y ruta → diccionario y componente (en paralelo) → página → script del cliente → E2E.

### Archivos que tocan varias historias (no van en paralelo entre sí)

`…_rpc_publicas.sql`, `…_rpc_administracion.sql`, `…_rpc_tareas.sql`, `api-publica.mts`, `api-admin.mts`, `inscripciones-cliente.ts`, `admin-cliente.ts`, `textos-inscripciones.ts`, `plantillas.ts`, `FormularioTutor.astro` y `pruebas/concurrencia/ultima-plaza.test.ts`. Dos personas en paralelo: una lleva la base y otra los componentes, nunca dos en el mismo de esta lista.

## Parallel Examples

**Base común**, a la vez: Saúl con T007 a T011 (migraciones, en orden); otra sesión con T020 a T024 (reglas puras), y Pablo con T042 a T045 (componentes contra el modo `prueba` de T041).

**US1**, a la vez: T048, T049 y T050 (tests); después T054 (claves, Saúl), T055 y T058 (componentes, Pablo).

**US9 y US10**: Pablo hace T113 y T120 (`FormularioTutor`) mientras Saúl hace T110 y T118 (RPC) contra el mismo contrato de api-publica.md.

**US18**: Pablo hace T169 a T176 (código de la 001) en paralelo con cualquier historia de Saúl; solo necesita la vista de T011.

## Implementation Strategy

### MVP mínimo para abrir inscripciones

**Fases 1 y 2 + todas las historias P1 (US1 a US14) + US17 (abrir y cerrar) + US18 (plazas y ampliación de la 001) + las comprobaciones T194 a T201 de la fase 23 + la fase 24 completa (con B-08).** Decidido el 29/11/2026. Es lo mínimo porque:

- Las historias P1 son las que la spec marca como imprescindibles: crear equipo, entrar, inscribir adultos y menores con verificación, prueba de la autorización, correo de pago y marcado de pagos.
- **US17 entra en el MVP aunque es P2**: la base nace cerrada a mano (research R3) y solo el botón de HU-16 la abre, y además comprueba que haya IBAN (FR-060).
- **US18 entra en el MVP aunque es P2**: sin ella, la página del torneo sigue con `PUBLIC_FUENTE_PLAZAS=ninguna` y el estado del YAML, así que un cierre desde el panel no se vería, y no habría botón por categoría ni contador.
- El borrado de las 48 h y el recordatorio de las 24 h (US11) son legales y van dentro del MVP.
- **T194 a T201** son las comprobaciones que la constitución y la spec exigen antes de publicar: pruebas sobre base vacía, textos legales, 360/375 px (constitución I), teclado, lector de pantalla, ningún dato personal en público (SC-004), consola y doble clic, y `/impeccable audit`.
- **La fase 24** es la puesta en producción: B-08 (la política publicada, que bloquea), cuentas de Montca, migraciones, Auth sin registro público y con segundo factor, variables solo en producción y la apertura.

**Puede llegar después de abrir**: US15 y US16 (C6 y C7: los webmasters ya marcan pagos), US19 (no antes del 03/04/2027) y US20 (P3).

### Entrega incremental

1. Fases 1 y 2 → la base y los textos legales funcionan.
2. US1 a US4 → se crean equipos (demo interna).
3. US5 a US8 → los adultos se apuntan.
4. US9 a US13 → los menores, con verificación y correo de pago.
5. US14 + US17 + US18 → todo lo funcional del MVP.
6. T194 a T201 y la fase 24 (con B-08) → **MVP**: se puede abrir.
7. US15, US16, US20 y, antes de abril de 2027, US19.

### Modelo para `/speckit-implement`

Sonnet con esfuerzo medium para las tareas de este archivo, que ya están detalladas. Opus con esfuerzo high para las RPC con bloqueos (T051, T100, T110, T126) si la prueba de concurrencia falla tras dos intentos.

---

## Notas: lo que no cuadraba en la spec y el plan

Todas están resueltas desde el 29/11/2026 y aplicadas en spec, plan, data-model, contratos, diseno.md y este archivo. Solo queda pendiente la aprobación de Pablo de `yaml` como `devDependency` (T001).

Los hallazgos del `/speckit-analyze` del 29/11/2026 también están aplicados: política aprobada y B-08 como bloqueante (T036, T206), registro sin DNI, nombre y correo en T5, solo token en los formularios de unirse (FR-028), límites de creación y de formularios (FR-106), tope de códigos del tutor (FR-107), lista sin permiso de imagen (FR-108), segundo factor obligatorio y límite de acceso al panel (FR-109), 24/48 h desde el envío, pagos fuera del registro de administración, filtro único y correo con 3 s como máximo.

- **N1 · Casillas del menor mientras está pendiente** — ✅ Decidido (29/11/2026): se guardan, marcadas o no y con su texto exacto y la versión de la política, en `autorizacion_pendiente`; pasan al registro en `verificar_inscripcion` y se borran con la inscripción si caduca o se sustituye (FR-105, data-model §4).
- **N2 · Salud del menor pendiente** — ✅ Decidido (29/11/2026): también va en `autorizacion_pendiente`; `verificar_inscripcion` crea en la misma transacción el registro (con A4) y después `datos_salud`, así que el disparador no cambia. No hay datos de salud de nadie sin verificar (FR-089).
- **N3 · Rutas y cabeceras** — ✅ Decidido (29/11/2026): las cabeceras `noindex` cubren `/inscripcio/*`, `/esdeveniments/*/inscripcio/*` y `/admin/*`, con y sin `/es/` (research R10, T005).
- **N4 · Semilla desde el YAML** — ✅ Decidido (29/11/2026): el YAML ya lleva el precio confirmado («10 € per jugador», `importeCentimos: 1000`) y los años de cada categoría como números (commit `fix(eventos)`). Los scripts lo leen con `yaml` como `devDependency`, **pendiente de la aprobación de Pablo** (T001, research R12). El esquema de la 001 los admitirá en T016. `torneo.nombre` es `nombre.ca` («Torneig de Nadal»).
- **N5 · Versión de la política** — ✅ Aplicado (29/11/2026): se guarda el identificador `privacidad-v1` de la cabecera de `privacidad.md`; research R8 y O3, data-model y contracts/textos-legales.md corregidos (T018).
- **N6 · Dónde se normaliza** — ✅ Aplicado (29/11/2026): en la Function con `normalizar.ts`; la RPC recibe `nombre_norm`, `identidad_norm` y `correo_norm` ya calculados (research R13, contrato RPC, T021).
- **N7 · Sin IBAN** — ✅ Decidido (29/11/2026): sin IBAN no se pueden abrir las inscripciones (el botón lo comprueba y lo explica, T163 a T166); como defensa, la API responde 503 sin guardar nada (T142). Un fallo del proveedor de correo sigue siendo `200` con `avisoCorreo` (FR-060, research R11, contratos de API).
- **N8 · Aviso de borrado sin cola** — ✅ Aplicado (29/11/2026): `aviso_borrado` sale de `tipo_correo`; la función programada envía el aviso directamente y lo marca con `marcar_aviso_borrado` solo cuando sale, así que se reintenta en cada pasada (data-model §7, contrato RPC, correos.md, T180 y T181).
- **N9 · Ya no hay `BORRADOR` en `docs/legal/`** — ✅ Correcto (29/11/2026): el valenciano lo revisó y aprobó Saúl el 28/11/2026 (`docs/decisiones.md`), así que el build de producción pasa. La comprobación de `BORRADOR` se mantiene para los textos futuros (FR-098, T019, T195).
- **N10 · Apertura y prioridad** — ✅ Decidido (29/11/2026): el MVP son las fases 1 y 2, las historias P1, US17 y US18.
- **Erratas y documentos desfasados** — ✅ Corregidos (29/11/2026): FR-077 cita a FR-076 y el paréntesis de FR-076 está en su sitio; los pasos de `verificar_inscripcion` van de 0 a 5; US18 crit. 2 dice «Completa», como la 001; la cuenta de Brevo es A-33 y A-11 está hecha; el árbol del plan lista `correo/consola.ts`; research O3 y O5 y las anotaciones de Brevo y `pg_cron` constan como hechas (PR #133).
