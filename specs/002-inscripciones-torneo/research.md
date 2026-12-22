# Investigación (Fase 0) · Inscripciones del Torneo de Navidad

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-28

Cada decisión sigue el formato *Decisión / Por qué / Alternativas descartadas*. El stack (Astro, Netlify Functions, Supabase UE con RLS, webmasters con Supabase Auth, configuración fuera del repositorio) viene dado y **no se reabre**. Lo que sigue lo desarrolla.

Las comprobaciones de servicios externos de este documento se hicieron el 28/11/2026 con fuentes públicas. Donde la fuente no es oficial o es ambigua, lo dice y lo pasa a la tabla de [puntos abiertos](#puntos-abiertos-que-no-puede-cerrar-el-plan).

---

## R1 · Cómo habla la web con la base de datos (el modelo de acceso)

**Decisión**: el navegador **nunca** lee ni escribe tablas. Hay dos puertas:

1. **Lectura pública única**: la vista `plazas_por_categoria` (contrato de la 001, ampliado), con la clave `anon`.
2. **Todo lo demás pasa por Netlify Functions**, que llaman a funciones de Postgres (RPC) con la clave `service_role`. Esa clave solo existe en las variables de entorno de las Functions (nunca con prefijo `PUBLIC_`, nunca en el build, nunca en el navegador).

Las tablas están en un esquema propio (`inscripciones`) que PostgREST no expone, con RLS activada **y sin ninguna política**, y con todos los permisos revocados a `anon` y `authenticated`. Las RPC viven en `public` (PostgREST solo ve ese esquema sin tocar la configuración del proyecto), con `EXECUTE` revocado a `PUBLIC`, `anon` y `authenticated` y concedido solo a `service_role`. Son tres capas: el esquema no expuesto, RLS sin políticas y permisos revocados.

El **panel de webmaster también va por Functions**, no por RPC directa con el JWT del usuario.

**Por qué**:
- Marcar un pago ya necesita una Function (envía C6 o C7). Con una sola puerta hay un solo sitio donde comprobar quién es el webmaster, un solo registro de administración y ninguna función de Postgres a la vista del navegador.
- Es lo que piden 8.3 y FR-090: el público *solo puede enviar inscripciones a través de operaciones controladas, nunca leerlas*.
- Las comprobaciones que no son atómicas (formato de DNI, un correo concreto) caben mejor en TypeScript con tests unitarios. Las atómicas (límites, jugador único) están en la base (R2).

**Alternativas descartadas**:
- *RPC directas desde el navegador con `anon`*: exige una función `SECURITY DEFINER` por acción abierta al mundo y un límite de intentos en SQL. Deja la IP fuera de reglas (el navegador no puede dar su IP de forma fiable). Y los correos igualmente necesitan una Function.
- *El panel con el JWT del webmaster y RPC que comprueban `es_webmaster()`*: menos código, pero abre al navegador una superficie con DNI y salud, y duplica el sitio donde se envían correos.
- *Conexión directa a Postgres desde las Functions (`pg`)*: añadiría una librería y un pool en serverless. `fetch` contra PostgREST es lo que ya usa la 001.

**Consecuencia**: cada cambio de negocio de una petición es **una sola llamada RPC**, y esa llamada es una transacción. Es lo que permite R2. Las llamadas de apoyo van aparte a propósito: `registrar_intento` antes (para que el contador no se deshaga si la RPC falla) y `marcar_correo` después del envío.

---

## R2 · Límites sin carreras (plazas, jugadores por equipo, jugador único)

**Decisión**: los tres límites los comprueba la RPC **dentro de la misma transacción que inserta**, con nivel `READ COMMITTED` (el de Postgres por defecto) y bloqueos explícitos de fila. No hace falta `SERIALIZABLE`.

| Límite | Mecanismo |
|---|---|
| **Plazas de equipos por categoría** (FR-005, FR-019) | La RPC bloquea la fila de la categoría (`categoria_torneo ... FOR UPDATE`), cuenta los equipos y solo entonces inserta. Dos capitanes simultáneos se ponen en cola: el segundo cuenta *después* de que el primero haya confirmado y ve la categoría llena. |
| **Jugadores por equipo** (FR-006, FR-034, FR-051) | Todo camino que haga contable a un jugador (el alta de un juvenil/sénior y la verificación de un menor; marcar un pago no cambia quién cuenta) bloquea la fila del equipo (`equipo ... FOR UPDATE`), cuenta los jugadores contables y solo entonces inserta o cambia el estado. |
| **Jugador único** (FR-004) | Índices únicos parciales. No se comprueba con un `SELECT` previo: se intenta insertar y se traduce la violación de unicidad al error `jugador_duplicado`. Es la única forma de que dos envíos simultáneos no pasen los dos. |
| **Nombre de equipo repetido** (FR-010) | Índice único sobre el nombre normalizado. Mismo patrón. |
| **Código de equipo único** (FR-020) | Índice único. La RPC genera un candidato y, ante una violación de unicidad, genera otro (hasta 10 veces). |
| **Doble envío** (FR-018) | Cada formulario genera un `clave_envio` (UUID) al cargarse. Con la misma clave, la RPC devuelve el resultado ya guardado y marca `reutilizado`, así que no se crea nada ni se envía otro correo. |

**Orden de bloqueo** (evita interbloqueos): *identidad del menor → categoría → equipo*. `inscribir_menor` y `verificar_inscripcion` toman primero el bloqueo consultivo por identidad del menor (así una sustitución y la verificación del mismo menor no se cruzan) y después, si hace falta, el equipo. Ninguna RPC toma una fila de categoría estando ya bloqueado un equipo.

**Dónde está el estado del equipo**: **no se guarda**. `creado / inscrito / completo` se calcula contando jugadores contables (función `estado_equipo`). Así no puede quedar desfasado (RN-19: *se actualiza solo*; baja solo cuando sale un jugador). Con 14 equipos y unos 150 jugadores, calcularlo es gratis.

**Cómo se comprueba**: pgTAP para los invariantes y un script de concurrencia (20 envíos simultáneos sobre la última plaza, SC-003) contra la base local. Ver R12.

**Alternativas descartadas**:
- *Comprobar en la Function y luego insertar*: es justo la carrera que se quiere evitar.
- *`SERIALIZABLE` con reintentos*: más correcto en teoría, pero obliga a reintentar en la Function y complica los tests. Con bloqueo de fila basta y es predecible.
- *Bloqueos consultivos (`pg_advisory_xact_lock`)*: valen, pero un `FOR UPDATE` sobre una fila que ya existe se entiende mejor y se ve en la base.
- *Contadores desnormalizados (`equipos_actuales` guardado)*: se pueden desincronizar al borrar equipos.

---

## R3 · La consulta pública `plazas_por_categoria` y la ampliación del código de la 001

**Decisión**: se mantiene la **vista** `public.plazas_por_categoria` que ya fija el contrato de la 001, con las columnas `evento`, `categoria`, `equipos_actuales`, `inscripciones_abiertas` y `cierre_efectivo`. Es la única relación sobre la que `anon` tiene `SELECT`. Cuenta en el servidor y no devuelve filas de equipos.

`inscripciones_abiertas` **no incluye** la fecha de apertura: vale `NOT cerrada_a_mano AND ahora < cierre_efectivo`. La apertura de la web sigue siendo la del YAML (`proximament`).

**La base nace con las inscripciones cerradas a mano.** Un webmaster las abre con el botón de HU-16 cuando Montca dé la orden. Así no hay que duplicar la fecha de apertura en la base y el lanzamiento es un acto consciente. **El campo `inscripcion.cerradaAMano` del YAML deja de usarse** (decisión del 29/11/2026): el cierre manual se hace solo desde el panel y llega a la página por la vista. Se queda en `false` para que las páginas sin fuente remota (`ninguna` o `error`) sigan calculando el estado con las fechas del YAML.

**Aviso de seguridad conocido**: la vista se ejecuta con los permisos de su dueño (necesario, porque `anon` no tiene acceso a las tablas). El asesor de Supabase marca eso como aviso. Es intencionado y está cubierto por los casos de test 6 y 7 del contrato.

**Cambios en el código de la 001** (sin tocar su comportamiento cuando la fuente es `ninguna` o `prueba`; el detalle está en [contracts/plazas-publica.md](contracts/plazas-publica.md)):

| Archivo | Cambio |
|---|---|
| `src/lib/eventos/fuente-plazas.ts` | `ResultadoPlazas` con `tipo: 'ok'` añade `estado: { inscripcionesAbiertas: boolean; cierreEfectivo: string }`. La fuente `prueba` también lo da. |
| `src/lib/eventos/fuente-supabase.ts` | El `select` añade las dos columnas. Es un `error` si no son booleano y fecha válidos, o si no son iguales en todas las filas. |
| `src/lib/eventos/estado.ts` | `calcularEstado` acepta un cuarto parámetro opcional con ese estado remoto. Sin él, se comporta como hasta ahora (los tests actuales siguen valiendo). |
| `src/scripts/eventos-cliente.ts` | Tras cargar las plazas, pasa el estado remoto a `calcularEstado` y vuelve a pintar el estado y la fecha. |
| `src/components/eventos/EstatInscripcio.astro` | Deja también la plantilla con `{fecha}` en el HTML para que el script ponga la fecha remota sin escribir textos en el script. |
| `src/lib/eventos/datos-prueba.ts` | Los datos de prueba incluyen el estado (abiertas, con el cierre del YAML). |

**Orden de precedencia con estado remoto**: `proximament` (por la apertura del YAML) → `tancades` (si no está abierta o ya pasó el cierre efectivo) → `completes` → `obertes`. Sin estado remoto, queda el orden actual.

**Alternativas descartadas**: RPC en lugar de vista (obliga a `POST` y a cambiar el contrato de la 001 sin ganar nada); materializar la vista (14 filas, no hace falta); incluir la apertura en la base.

---

## R4 · Códigos y límite de intentos

**Código de equipo** (6 cifras, único, aleatorio):
- Se genera en la base con `gen_random_bytes` (pgcrypto), por **muestreo con rechazo** para que cada código del 000000 al 999999 tenga la misma probabilidad (sin sesgo de módulo). No es predecible ni consecutivo (US3 crit. 5).
- Se guarda **en claro**: hay que mostrarlo en el panel y reenviarlo en C1, y un *hash* de 6 cifras se rompería en un segundo. La protección es el límite de intentos, no el cifrado.

**Límite de intentos del código de equipo** (FR-028):
- Por IP, en ventanas fijas de 10 minutos, 10 intentos. La tabla `intento_acceso` guarda `(ip_hash, accion, ventana, contador)` con un `INSERT ... ON CONFLICT DO UPDATE` atómico.
- `ip_hash` es **HMAC-SHA-256 de la IP con un secreto del servidor** (`IP_HASH_PEPPER`), no un SHA simple: el espacio de IPv4 es de 2³², así que un SHA sin secreto se invertiría en minutos y no sería, en la práctica, "cifrado". El secreto solo está en Netlify.
- La IP la da el entorno de Netlify (`context.ip`); la Function calcula el HMAC y **la IP en claro nunca llega a la base ni a los logs**.
- Se borra con `pg_cron` cada 10 minutos todo lo que tenga más de 2 horas (hay ventanas de 1 hora): como máximo viven unas 2 h 10 min, muy por debajo de las 24 h de 8.4.
- **Solo `/api/acceso` acepta el código de equipo** (decidido el 29/11/2026): lo canjea por el token de invitación, y los formularios de unirse solo aceptan el token. Si no, se podría sondear códigos sin límite enviando formularios con un código cualquiera.
- Se aplica con la misma tabla a **«Recuperar enlace de gestión»** (5 por 10 minutos), para que esa pantalla no sirva para enviar correos a un tercero ni para averiguar códigos.
- A **crear equipos** (3 nuevos por hora) y a **enviar el formulario de tutor** (10 por hora), para que nadie llene las 14 plazas con equipos falsos ni use la web para mandar C1 o C2 a direcciones de otros (FR-106). Se consulta antes del alta y se cuenta después, solo si el alta es nueva: un doble clic con la misma `claveEnvio` no gasta el límite. Los equipos falsos que se cuelen los borra un webmaster desde el panel.
- A **introducir el código de verificación** (20 por 10 minutos) y a **pedir uno nuevo** (10 por hora) (FR-107), y a **entrar en el panel** (5 por 10 minutos, R9).
- Y a la **consulta del estado de la verificación** (FR-104), con el mismo límite que el código de equipo (10 por 10 minutos) y su propia acción, para que recargar S6 no gaste los intentos del código de equipo. El token es de 128 bits y no se puede adivinar; el límite está para que la consulta no sirva de sondeo masivo. Una recarga normal no llega a 10.
- **Rastro de verificaciones cerradas** (`verificacion_cerrada`, FR-104): para decir «caducada», «sustituida» o «verificada» cuando la fila de `verificacion` ya no existe, se guarda el token, el equipo, el motivo y la fecha, **sin nada de personas**, durante 7 días (lo que razonablemente tarda alguien en volver a un correo; es una suposición, se puede acortar). *Alternativa descartada*: no guardar nada y responder siempre `enlace_no_valido`, que es lo que pasaba antes y obligaba a escribir el código para enterarse.
- **El token de reanudación abre el formulario de su equipo** mientras la inscripción está pendiente (FR-104). Quien tenga ese enlace ya podía pedir códigos al correo del tutor; ahora también puede rellenar el formulario de tutor de ese equipo. Si el correo C2 llega a un desconocido por una errata, ese desconocido podría inscribir a otro menor en el equipo, verificándolo con su propio correo (que queda en el registro de autorización). Es el mismo actor y el mismo riesgo aceptado para la sustitución (R13); no se añade otra defensa.
- **Riesgo residual aceptado**: quien tenga muchas IPs podría sondear códigos. Adivinar uno solo da acceso al formulario de unirse a un equipo (nombre del equipo y categoría), no a datos de nadie; con 14 equipos entre un millón de códigos, el ataque es poco rentable. No se añade un límite global porque la spec no lo pide.

**Código de verificación del tutor** (30 min, 5 intentos):
- 6 cifras, generado en la Function con `crypto.randomInt` (necesita el valor en claro para el correo C2).
- Se guarda **solo su HMAC-SHA-256 con otro secreto del servidor** (`CODIGO_HASH_PEPPER`). Con 10⁶ posibilidades, un hash sin secreto se rompería sin esfuerzo si se filtrase la base. Con el secreto fuera de la base, una filtración de la base no permite recuperar códigos. Cumple *«con hash, nunca en texto plano»* (FR-045).
- La RPC compara el hash recibido con el guardado, cuenta cada fallo (se confirma aunque falle: la RPC **devuelve** el error, no lo lanza, para que el contador no se deshaga con el *rollback*), y a los 5 fallos marca el código como anulado. A los 30 minutos de su envío caduca. «Reenviar» (máximo 1 por minuto) sustituye el hash, pone los intentos del código a 0 y renueva la caducidad.
- **Tope por inscripción** (decidido el 29/11/2026, FR-107): como mucho **5 códigos y 25 intentos en total** por inscripción (`codigos_enviados`, `intentos_totales`). Sin tope, quien tiene el enlace pero no el correo del tutor podía probar unos 5 códigos por minuto durante 48 h (unos 14.400 intentos, cerca de un 1,4 % de acertar). Con el tope, la probabilidad baja a 25 entre un millón. Al superarlo, la inscripción queda bloqueada hasta que caduca o se sustituye; un tutor de verdad que se haya liado vuelve a rellenar el formulario (FR-103).

**Tokens de enlace** (invitación, gestión y reanudación de verificación):
- 128 bits aleatorios en base64url (22 caracteres). Se guardan **en claro** porque hay que poder reconstruir el enlace en C1, C3 y C8 y mostrarlo en el panel del capitán.
- Ninguno da acceso a contacto, DNI ni salud: la invitación abre el formulario de unirse; la gestión, el panel de solo nombres y estados; la reanudación, pedir un código nuevo **al correo del tutor**, que es lo único que sirve para verificar, saber el estado de la inscripción y, mientras está pendiente, abrir el formulario de tutor de su equipo (FR-104).
- **Los enlaces llevan el token en el fragmento (`#`)**, no en la ruta ni en la consulta: no se envía al servidor, no queda en los registros de Netlify ni sale en `Referer`. Además esas páginas llevan `noindex`, `Referrer-Policy: no-referrer` y `Cache-Control: no-store`.

**Alternativas descartadas**: token en la ruta con regla de reescritura (queda en logs); *hash* de los tokens (no se podría rehacer el enlace en C1/C3/C8, habría que rotarlos y las invitaciones ya compartidas dejarían de funcionar); `bcrypt`/`argon2` para el código (otra librería y no añade nada frente a un HMAC con secreto cuando hay 5 intentos).

---

## R5 · Tareas programadas

**Decisión**: tres herramientas según lo que haga cada tarea, y una tarea que **no necesita ninguna**.

| Tarea | Herramienta | Por qué |
|---|---|---|
| **Cierre automático el 20/12 23:59** | **Ninguna**: se calcula al consultar (`ahora < cierre_efectivo`) | Un cierre calculado no puede fallar ni retrasarse: a las 23:59:59 se rechaza lo siguiente, sin depender de que un proceso corra. El contrato 10 de la 001 (*«false sin intervención de nadie»*) se cumple por construcción. |
| **Borrado a las 48 h** | **`pg_cron` en Supabase** | Es SQL puro (un `DELETE` con cascada). Corre dentro de la base, sin red, sin secretos y sin depender de Netlify. Es la tarea con consecuencias legales (no conservar datos de menores sin autorización, FR-050), así que ha de ser la más fiable. Cada 5 minutos. |
| **Recordatorio a las 24 h (C3)**, reintentos de correos fallidos y avisos de borrado a los webmasters | **Función programada de Netlify** | Envían correo, y eso exige el secreto del proveedor, que está en Netlify y no debe estar en la base. Cada 10 minutos (ver la nota de abajo). |
| **Purgas** (IPs a 1 h, correos enviados a 7 días) | `pg_cron` | SQL puro. |

**Salvaguarda doble para el borrado**: además del `pg_cron`, toda RPC que toque una inscripción pendiente la trata como inexistente si han pasado 48 h desde su envío. Si el *cron* fallase, **ningún código de verificación vale después de las 48 h** (US11 caso límite: *gana el instante en que se ejecuta el borrado*) y se hace una purga oportunista en cada alta.

**Por qué no solo `pg_cron` con `pg_net` llamando a Netlify**: pondría el secreto de la Function dentro de la base (Vault) y haría el envío de correo asíncrono y sin reintento propio.
**Por qué no solo Netlify para el borrado**: las funciones programadas solo corren en el despliegue publicado, tienen un límite de 30 s y su disponibilidad es un tercero más; para el borrado legal es mejor la base.

**Notas verificadas (28/11/2026, documentación de Netlify)**: las funciones programadas están en todos los planes, usan cron en UTC, tienen un límite de 30 s y **solo corren en despliegues publicados** (no en *deploy previews* ni en ramas). La página **no dice cuál es la frecuencia mínima**; no se ha podido confirmar que `*/10` sea válido en el plan gratuito. El diseño tolera `@hourly`: el recordatorio de 24 h tiene una ventana de 24 h (de la hora 24 a la 48), así que un retraso de hasta una hora no lo estropea. Ver puntos abiertos.

**Efecto secundario útil**: un proyecto gratuito de Supabase se pausa tras una semana con poca actividad en la base. La función programada y `pg_cron` generan actividad constante mientras haya torneo. No sustituye a un plan de pago (ver riesgos en el plan).

**Alternativas descartadas**: GitHub Actions con cron (otro servicio con un secreto de la base); un `setTimeout` en una Function (no sobrevive); un servicio externo de cron (otra cuenta y un posible coste).

---

## R6 · Correo transaccional

**Decisión**: **Brevo** (plan gratuito, API REST de envío transaccional) como proveedor propuesto, detrás de una interfaz propia `ProveedorCorreo` con una sola operación (`enviar`) para que cambiarlo sea tocar un archivo.

| Criterio (spec y constitución) | Brevo | Resend | Amazon SES (UE) |
|---|---|---|---|
| Coste 0 € (constitución VI) | Sí, 300 correos/día | Sí, pero **100/día** y 3.000/mes | No es gratis; pide tarjeta |
| Pico previsto | Cubre el día de apertura | **Se queda corto**: cada inscripción de menor envía C2 + C5 y el capitán recibe C1 | Sin tope práctico |
| Servidores en la UE (constitución IV) | Hosting de datos en la UE según fuentes secundarias (OVH Francia y Alemania, Google Cloud Bélgica) | La región de envío se puede elegir (Irlanda), **pero el tratamiento principal es en EE. UU.** según su propia página de RGPD | Sí (región de la UE) |
| Garantía de transferencia | DPA dentro de los términos, con cláusulas contractuales tipo y Marco UE-EE. UU. para subencargados fuera de la UE | DPA con cláusulas contractuales tipo, firmado al registrarse | DPA de AWS |
| Dominio propio con SPF/DKIM (FR-101) | Sí | Sí | Sí |

**Por qué Brevo**: es el único que cumple a la vez el coste 0 €, el volumen del día de apertura y la preferencia por la UE. El tope de 300/día se reparte entre todos los correos; si un día se superase, los correos pasan a la cola de reintento (R7) y salen al día siguiente, sin perder ninguno.

**Condiciones de uso**:
- Cuenta **a nombre de Montca**, con nosotros como colaboradores (constitución VI). Es la tarea A-33 (A-15 ya cerró la elección del proveedor).
- Dominio propio verificado: registros **SPF y DKIM** y un **DMARC** (empezando en `p=none` y subiendo a `quarantine` cuando se vea que todo llega). El dominio `montcactiu.com` ya está comprado (A-11); los registros se ponen en OVH como parte de A-33.
- **Seguimiento de aperturas y clics en modo anónimo** (29/11/2026): en el plan gratuito no se puede desactivar el seguimiento de aperturas ni la reescritura de enlaces de los transaccionales (solo bajo petición o en Enterprise). Está activado el **seguimiento de email anónimo**: las aperturas y los clics no se asocian a cada destinatario. Se acepta: Brevo ya ve el cuerpo entero de cada correo, con los tokens y los códigos, porque es quien lo envía; que reescriba los enlaces no expone nada a nadie más que al mismo encargado, que está en la UE y tiene DPA. No cambia el diseño de los tokens (`docs/decisiones.md`, 29/11/2026).
- Remitente `inscripciones@<dominio>`; respuesta al correo de contacto público de Montca.

**Documentos legales y decisiones** (hecho en el PR #133, 28/11/2026): Brevo figura como encargado en `docs/legal/tratamientos.md` y en `docs/legal/privacidad.md`, y la decisión está anotada en `docs/decisiones.md`. **Hecho** (A-33, 29/11/2026): DPA aceptado desde la cuenta de Montca, lista de subencargados revisada y fecha del DPA anotada en `tratamientos.md`. **Queda** verificar el dominio (A-33, paso 6).

**Alternativas descartadas**: Resend (tope diario y tratamiento en EE. UU.); Amazon SES (coste y tarjeta, y salir del *sandbox* es un trámite más); la cuenta de Gmail/Google Workspace de Montca por SMTP (límites bajos, mala entregabilidad para códigos y mezcla correo personal con automático); Mailjet (parecido a Brevo, pero no se ha comprobado y no aporta nada).

---

## R7 · Cola de correos (por qué hay una tabla de correos)

**Decisión**: patrón de **buzón de salida transaccional** (*outbox*). Cada RPC que provoca un correo inserta una fila en `correo_pendiente` **en la misma transacción** que el cambio de estado. La Function intenta enviar al instante, **con un tiempo máximo de 3 segundos**, y marca la fila; si no lo consigue en ese tiempo, la deja para la función programada, que reintenta las que fallaron. Así la respuesta no se alarga ni se acerca al tiempo máximo de una Function.

**Por qué**: FR-024 y el caso límite *«el equipo se guarda aunque el correo falle»* piden que el fallo quede registrado y se pueda reenviar. Sin cola, un fallo entre guardar y enviar pierde el correo sin dejar rastro.

**La fila no lleva datos personales**: solo `tipo` (C1…C8 o aviso), `equipo_id` o `jugador_id`, estado, intentos y un código de error del proveedor. El destinatario y el contenido se **construyen al enviar** desde las tablas. Así la cola no añade ningún tratamiento ni plazo nuevo, se borra en cascada con el equipo o el jugador, y los registros técnicos no tienen datos personales (FR-091).

**Reintento**: hasta 5 intentos con espera creciente; luego queda `fallido` y aparece en el panel con el botón «Reenviar» (FR-072). Las filas enviadas se purgan a los 7 días.

**Excepción**: **C2 (código de verificación) no se reintenta**, porque el código en claro no se guarda. Si falla, la pantalla ofrece «Reenviar código» (que genera uno nuevo) y el aviso queda registrado.

**Envío único de C3, C6 y C7**: los marcan columnas atómicas (`recordatorio_enviado_en`, `confirmacion_enviada_en`) que la RPC pone de `NULL` a la fecha dentro de la transacción y devuelve «debe enviarse» solo la primera vez (FR-063, FR-049).

---

## R8 · Textos legales: una sola fuente y el texto exacto del registro

**Decisión**: la fuente única son los archivos de `docs/legal/` que ya existen (`consentimientos.md`, `capas-formularios.md`): los textos en castellano los aprobó Montca y su traducción al valenciano, Saúl, el 28/11/2026. Un script sin dependencias, `scripts/legal/generar-textos.ts`, los **lee y genera** un JSON que usan a la vez las páginas (al construir) y las Functions. Nadie copia un texto a mano.

- El script reconoce los bloques `### Título · \`id\` · obligatoria` y, debajo, el texto castellano y el bloque `**Versió en valencià · \`id-ca\`**`. Extrae para cada casilla: código (A1…A7 o nombre), identificador de versión, obligatoriedad, texto en cada idioma y si lleva la marca `BORRADOR`. Para los recuadros informativos (`capas-formularios.md`), el texto de cada formulario en cada idioma.
- **El identificador de versión** (`representacion-tutor-v2`…) es el que se guarda. El texto en valenciano lleva el sufijo `-ca` que ya tiene el documento.
- Los huecos `{evento}`, `{fechas}`, `{lugar}` los rellena una función pura con los datos del YAML del evento, por idioma, igual para la página y para el registro.
- **Puerta de calidad** (FR-098, FR-099, constitución IV): con `CONTEXT=production`, el build **falla** si alguna casilla o recuadro que use un formulario activo conserva la marca `BORRADOR` en cualquier idioma. Así, **ningún formulario sale sin sus textos legales revisados**. Hoy no queda ninguna marca (el valenciano lo aprobó Saúl el 28/11/2026, `docs/decisiones.md`); la puerta se mantiene para los textos que se añadan o cambien. En vistas previas y en local salen con un aviso visible de «texto provisional».
- **Página de privacidad publicada** (decidido el 29/11/2026, FR-099): con `CONTEXT=production`, si el build incluye las páginas de inscripción, un script posterior a `astro build` comprueba que `dist/privacitat/index.html` y `dist/es/privacitat/index.html` contienen la política (por ejemplo, su identificador `privacidad-v1` y el texto de un apartado) y no la página provisional; si no, el build falla. Se comprueba el contenido, no el título. Mientras las páginas de inscripción no estén en el build, no se comprueba, para no romper la web actual. La política la publica B-08.
- Se genera en el *build* y en `npm test` (antes de las pruebas), **no se sube al repositorio** (`.gitignore`). Un test comprueba que cada texto de `docs/legal/` aparece en el JSON y que cada casilla de la spec (A1 a A7 y las cinco de adultos) existe.

**Cómo se guarda el texto exacto (HU-10, FR-053, FR-056)**:
- La Function **no acepta texto del navegador**. Recibe, por cada casilla, su identificador y si está marcada; resuelve el texto con el idioma de la petición desde el JSON empaquetado con la Function y lo rellena con los datos del evento.
- La RPC guarda, por casilla: `codigo`, `id_texto` (con versión e idioma), **el texto renderizado completo**, su SHA-256, si es obligatoria, si se aceptó y cuándo. Se guardan **también las casillas sin marcar**, con su texto.
- Un cambio posterior de un texto en `docs/legal/` crea otro `id` de versión (la regla de ese documento) y no toca los registros antiguos, que llevan su copia.
- **Versión de la política de privacidad**: `privacidad.md` tiene en su cabecera `Versión: privacidad-v1 · Fecha: 28/11/2026` (PR #133). El script lee el **identificador** (`privacidad-v1`), que es lo que guarda cada registro según la propia política: cualquier cambio del texto publicado sube la versión (`privacidad-v2`…) con su fecha. Si la línea falta o no tiene esa forma, el generador falla.

**Diccionarios de la interfaz y de los correos**: se siguen la convención y el aviso de la 001 (*«provisional hasta B-07»*): archivos `textos-*.ts` con la forma `{ ca: {...}, es: {...} }` y `rellenar()`. Un test comprueba que ambos idiomas tienen **las mismas claves** y que los textos de formularios y correos no contienen formas de tuteo en castellano (lista de formas verbales y pronombres más frecuentes) como red de seguridad, además de la revisión humana.

**Alternativas descartadas**: copiar los textos a un YAML (dos fuentes que se desincronizan); leer el Markdown en tiempo de ejecución (más lento y frágil); guardar solo el identificador y no el texto (la prueba dependería de que el documento no cambie nunca; además el requisito pide el texto).

---

## R9 · Sesión del webmaster

**Decisión**: inicio de sesión **a través de una Function**: recibe correo y contraseña, llama al punto de acceso por contraseña de Supabase Auth con la clave pública, y deja el resultado en **cookies `HttpOnly; Secure; SameSite=Strict`** limitadas a `/api/admin`. Cada petición del panel valida el token con Supabase Auth y comprueba que el usuario figura en la tabla `webmaster`.

**Por qué**: guardar el token en `localStorage` lo deja al alcance de cualquier fallo de scripts. La cookie técnica ya está prevista en las decisiones del 19/11 (*«solo la sesión de la gestión, que es técnica»*), así que **no hace falta banner de cookies**.

- **CSRF**: `SameSite=Strict` más una cabecera propia obligatoria (`X-Montca-Panel: 1`) y `Content-Type: application/json`.
- **Cuentas**: se crean a mano en Supabase; el registro público de Auth se **desactiva** en la configuración del proyecto, y además la tabla `webmaster` es una lista de permitidos: un usuario de Auth que no esté en ella no entra.
- **Doble factor obligatorio** (decidido el 29/11/2026, FR-109): la política de privacidad promete que las cuentas están protegidas con verificación en dos pasos. Tras la contraseña, la sesión es de primer paso (`aal1`) y solo sirve para dar de alta el factor TOTP la primera vez o para introducir su código; con el código bueno pasa a `aal2`. Todas las demás rutas de `/api/admin/` exigen `aal2`. TOTP está en el plan gratuito de Supabase según su documentación; el detalle de la API se confirma al implementar.
- **Fuerza bruta en el acceso**: el límite de Supabase Auth no basta, porque todas las peticiones le llegan desde la IP de Netlify. La Function aplica su propio límite con la IP real del cliente (`context.ip`): **5 intentos cada 10 minutos** en la contraseña y en el código TOTP (acción `sesion_admin`).

---

## R10 · Páginas, rutas y enlaces

- La web sigue siendo **estática**. Las pantallas de inscripción son páginas Astro con un script pequeño que llama a `/api/...`; no hace falta un adaptador de Astro ni renderizado en servidor.
- Rutas (valenciano; el castellano repite con el prefijo `/es/`, como el resto de la web):
  - `/esdeveniments/torneig-nadal-2026/inscripcio/` — **portal**: crear equipo (un botón por categoría con su contador), «Tengo un código de equipo» y «Recuperar enlace de gestión».
  - `/esdeveniments/torneig-nadal-2026/inscripcio/crear-equip/` — formulario de crear equipo (acepta `?categoria=` como pista).
  - `/inscripcio/equip/#t=<token>` — unirse (formulario juvenil/sénior o de tutor, según el equipo). Tras escribir el código en el portal (S3 de diseno.md), `/api/acceso` lo canjea y la interfaz va a esta misma ruta con `#t=` (el código no viaja en la dirección). Con `#r=<token de reanudación>`, el formulario de tutor del equipo de esa inscripción pendiente (la salida de FR-103 desde S6, FR-104).
  - `/inscripcio/verificar/#v=<token>` — introducir/pedir el código del tutor.
  - `/inscripcio/gestio/#g=<token>` — panel del capitán.
  - `/admin/` — panel de webmaster (no enlazado desde ninguna página).
- **Tres toques como máximo** (constitución I): reel → página del torneo → «Inscriure's» (1) → portal → crear equipo (2) → formulario. El código de equipo: portal → campo de código (2).
- **Cabeceras** (en `netlify.toml`, zona de Saúl): para todas las rutas de inscripción y de administración, con y sin `/es/`: `/inscripcio/*`, `/es/inscripcio/*`, `/esdeveniments/*/inscripcio/*` (portal y crear equipo), `/es/esdeveniments/*/inscripcio/*`, `/admin/*` y `/es/admin/*`: `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`. Si se añade otra ruta de inscripción o de administración, se añade aquí. Ya existe un `noindex` global mientras la web sea una demo; estas cabeceras permanecen cuando se quite.
- `/api/*`: las Functions declaran su ruta en su propio `config.path`; no hace falta ninguna redirección.
- **Pista de categoría (`?categoria=`)**: la categoría la fija siempre la fecha de nacimiento del capitán (FR-002), no el botón. El botón por categoría (FR-078) lleva esa categoría como pista: si la fecha no corresponde, el formulario lo dice y propone la otra categoría. Con la categoría completa, el botón no está disponible.
- **Dirección de inscripción de la 001**: `inscripcion.url` del YAML pasa a ser la del portal. Hay que comprobar que `destinoInscripcion` (`src/lib/eventos/enlaces.ts`) respeta el prefijo `/es/`.

---

## R11 · Configuración y secretos

| Dato | Dónde | Por qué |
|---|---|---|
| Importe (10 €), máximos de equipos, mínimos y máximos de jugadores, años por categoría, cierre automático | Tablas `torneo` y `categoria_torneo` | No son secretos y tienen que poder cambiar sin publicar. Se **siembran desde el YAML del evento** con un script, para que no haya dos fuentes escritas a mano; un test compara ambos. Del YAML salen `precio.importeCentimos` (1000), `anioNacimientoDesde` y `anioNacimientoHasta` de cada categoría (números; sin «Desde» no hay mínimo), sus máximos y mínimos, `inscripcion.cierre`, la última jornada (`ultimo_dia`) y `nombre.ca` como nombre del torneo para confirmar los borrados. |
| **IBAN** | Variable de entorno `IBAN_ASOCIACION` de las Functions | Es el único dato privado de Montca (el repositorio es público). Un test recorre el repositorio y falla si encuentra un patrón de IBAN. |
| Secretos: `SUPABASE_SERVICE_ROLE_KEY`, `IP_HASH_PEPPER`, `CODIGO_HASH_PEPPER`, `CORREO_API_KEY` | Variables de entorno de Netlify, marcadas como secretas, **solo para Functions** | Nunca en el build ni con `PUBLIC_`. |
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `PUBLIC_FUENTE_PLAZAS` | Como ya define la 001 | La clave `anon` es pública por diseño. |
| `PUBLIC_INSCRIPCIONES_MODO` | Web (pública) | `real` (por defecto, también si está vacía) o `prueba`: el cliente de inscripciones responde con ejemplos del navegador en vez de llamar a `/api/` (`src/scripts/inscripciones-prueba.ts`). **Con `CONTEXT=production` no puede ser `prueba`**: el build falla (T035, como `PUBLIC_FUENTE_PLAZAS=prueba` en la 001). Cualquier otro valor falla en todos los entornos. |
| Remitente y correo de respuesta | `CORREO_REMITENTE`, `CORREO_RESPONDER_A` | Dependen del dominio verificado en Brevo (A-33; `montcactiu.com`, A-11). |

**Contextos de Netlify**: las claves de producción solo se asignan al contexto `production`. Las *deploy previews* **no reciben** ninguna clave de la base: sus Functions responden «no configurado» y la web usa `PUBLIC_FUENTE_PLAZAS=prueba`. Así ninguna vista previa toca datos reales. El desarrollo de los formularios se hace contra la base local (R12) o con el modo `prueba` de la API.

**Un fallo de configuración debe verse** (decidido el 29/11/2026, FR-060):
- **Sin IBAN no se abren las inscripciones.** `POST /api/admin/inscripciones` con `abrir` comprueba `IBAN_ASOCIACION` antes de llamar a la RPC y, si falta, responde `409 iban_no_configurado`. El panel recibe `ibanConfigurado` y explica por qué no se puede abrir antes de pulsar.
- **Defensa en tiempo de ejecución**: si falta el IBAN con las inscripciones abiertas (por ejemplo, se borró la variable), los endpoints que crean o completan una inscripción (`/api/equipos`, `/api/jugadores/adulto`, `/api/inscripciones/menor` y `/api/inscripciones/menor/verificar`) responden `503 no_disponible` **antes de llamar a la RPC**: no se guarda nada ni se encola ningún correo, y nadie queda inscrito sin poder recibir C4 o C5. El reintento de la cola tampoco envía un C4 o un C5 con el IBAN vacío: los deja pendientes.
- Un fallo **del proveedor de correo** es otra cosa: la inscripción se guarda y la respuesta es `200` con `avisoCorreo: true` (FR-024).

---

## R12 · Pruebas

**Unitarias** (`node --test`, sin dependencias, en `src/lib/inscripciones/**/*.test.ts`, que el `npm test` actual ya recoge): reglas puras de categoría, normalización, DNI/NIE, validaciones, códigos y *hash*, generador de textos legales, plantillas de correo, `calcularEstado` con estado remoto y las fuentes de la 001. El listado completo está en [plan.md](plan.md#estrategia-de-pruebas).

**De base de datos**: **pgTAP** con `supabase test db` (viene con la CLI de Supabase). Comprueba permisos (`anon` no lee ni ejecuta nada salvo la vista), restricciones, inmutabilidad de los registros de autorización, borrados por fecha y las reglas de límites.

**De extremo a extremo mínimas de los flujos P1** (US1 a US14): se ejecutan contra la **pila local de Supabase** (CLI y Docker) llamando a los *handlers* de las Functions como funciones (`(Request) => Response`), con un proveedor de correo en memoria. No necesitan navegador ni la CLI de Netlify. Incluyen la prueba de **concurrencia de 20 envíos simultáneos** (SC-003).

**Manuales en navegador** (como en la 001): 375 px, solo teclado, lector de pantalla y consola sin errores. Están en [quickstart.md](quickstart.md).

**Qué no se propone**: instalar Playwright u otro marco de navegador. Sería una librería nueva (constitución VI) para algo que la 001 resolvió con comprobaciones manuales; se puede plantear más adelante, con la aprobación de la otra persona.

**Herramientas nuevas que requieren la aprobación de Pablo antes de usarse** (constitución VI): la **CLI de Supabase** y **Docker** (base local y pgTAP) y, opcionalmente, la **CLI de Netlify** (`netlify dev`, para probar a mano). Son herramientas de desarrollo, no dependencias de la web. **Ninguna librería nueva en tiempo de ejecución.**

**Lector de YAML para los scripts** (decidido el 29/11/2026, **pendiente de la aprobación de Pablo**): `scripts/sembrar-torneo.ts` y `scripts/legal/generar-textos.ts` tienen que leer `src/content/eventos/torneig-nadal-2026.yaml` fuera de Astro, y Node no trae lector de YAML. La web lo lee con el cargador `glob` de Astro, que solo funciona dentro del build. Se propone **`yaml` como `devDependency`**, en la misma versión que ya instala Astro (`yaml@2.9.1`, que llega por `@astrojs/internal-helpers` y `vite`), para no depender de una dependencia indirecta. No entra en el código de la web ni en las Functions. *Alternativas descartadas*: importar la dependencia indirecta sin declararla (puede desaparecer al actualizar Astro); escribir un lector propio de YAML (más código que mantener para un formato que ya resuelve una librería); duplicar los datos en JSON (dos fuentes).

---

## R13 · Otras decisiones menores

- **Sin SDK**: ni `supabase-js` ni el SDK del proveedor de correo; todo con `fetch`, como ya hace la 001. Los tipos de las Functions se escriben a mano (el paquete `@netlify/functions` solo aporta tipos y no se instala).
- **Idioma de los correos**: el de la página desde la que se envió el formulario (se guarda `idioma` en el equipo y en el jugador o tutor).
- **Comparación de identidad (RN-15)**: nombre y apellidos normalizados (minúsculas, sin tildes, sin espacios repetidos) más fecha de nacimiento; en juvenil/sénior, **o** el mismo correo normalizado. Ver puntos abiertos.
- **Dónde se normaliza** (decidido el 29/11/2026): en la Function, con `src/lib/inscripciones/normalizar.ts`. La RPC recibe `nombre_norm`, `identidad_norm` y `correo_norm` ya calculados, igual que recibe los hashes. Así la regla vive en un solo sitio, con tests, y no hace falta la extensión `unaccent` en la base. Los índices únicos siguen en la base (R2).
- **Nombre ofensivo (RN-18)**: tabla de términos prohibidos con dos modos (palabra completa y contiene) para evitar falsos positivos en nombres corrientes. **El contenido de la lista no se inventa**: lo da Montca (puntos abiertos). Un webmaster puede renombrar un equipo.
- **Sustitución de una inscripción pendiente sin aviso al primer tutor** (FR-103): quien conozca nombre, apellidos y fecha de nacimiento de un menor pendiente puede sustituir su inscripción por otra. **Se acepta el riesgo y no se avisa** al correo del primer envío. *Alternativa descartada*: enviar un aviso a ese correo. En el caso normal, ese correo es la errata que motiva la sustitución, así que el aviso llevaría el nombre del menor y el del equipo a un desconocido (es justo la fuga que se quiere evitar). El abuso solo obliga a rellenar el formulario de nuevo: lo pendiente no ocupa plaza y quien sustituye tiene que verificar con su propio correo, que queda en el registro de autorización si llega a verificar.
- **Un tutor por jugador**: aunque un mismo tutor inscriba a varios menores, cada inscripción tiene su fila de tutor. Cada verificación y cada registro de autorización quedan independientes y el borrado de uno no afecta a otro.
- **Capitán infantil/cadete**: solo existe como contacto del equipo; no hay fila de jugador hasta que su tutor lo inscribe. La fecha de nacimiento nunca llega a la base: la Function la usa para decidir la categoría y no la reenvía.
- **Datos de salud**: tabla propia, solo con filas si se rellenó algún campo (restricción de base), y se leen solo con una RPC de detalle del panel de webmaster, no en el listado.
- **Casillas y salud del menor mientras está pendiente** (decidido el 29/11/2026): van en `autorizacion_pendiente`, no en `datos_salud` ni en el registro. `verificar_inscripcion` crea en una transacción el registro de autorización (con las casillas y la versión de la política) y después los datos de salud, así que el disparador de `datos_salud` exige A4 sin cambiar su lógica. Si la inscripción caduca o se sustituye, se borra en cascada. *Alternativa descartada*: guardar la salud en su tabla al enviar el formulario, que obligaba al disparador a mirar algo que aún no existe y dejaba datos de salud de menores sin autorización verificada.
- **Retirada del consentimiento de imagen y baja de futuras actividades**: esta feature **no incluye pantalla** para hacerlo. Las tablas conservadas (`consentimiento_imagen`, `lista_futuras_actividades`) lo permiten; hasta que exista, un webmaster lo hace desde Supabase cuando se lo pidan por correo, como dice la política.

---

## Puntos abiertos que no puede cerrar el plan

Ninguno bloquea `/speckit-tasks`; cada uno tiene dueño y un valor por defecto.

| # | Qué | Quién | Valor por defecto del plan |
|---|---|---|---|
| O1 | Lista inicial de términos ofensivos para nombres de equipo | Montca (con Saúl) | **Resuelto (20/12/2026): Montca no quiere lista.** La tabla se queda vacía en producción (los términos de `supabase/seed.sql` son solo para la base local) y el filtro, con la tabla vacía, no rechaza ningún nombre (pgTAP 10). Si un equipo se apunta con un nombre inadecuado, un webmaster lo renombra desde el panel y Montca habla con el capitán. El mecanismo del filtro se mantiene por si algún día se quiere usar. Ver `docs/decisiones.md`. |
| O2 | ~~Revisión de los textos en valenciano (FR-098)~~ | — | **Resuelto (28/11/2026):** la traducción la revisó y aprobó Saúl (`docs/decisiones.md`, PR #132). Los valores de `{fechas}` y `{lugar}` salen del YAML del evento. La marca `BORRADOR` sigue bloqueando el build de producción para los textos futuros |
| O3 | ~~Marcador de versión en `docs/legal/privacidad.md`~~ | — | **Hecho (PR #133):** `Versión: privacidad-v1 · Fecha: 28/11/2026`. Se guarda el identificador (R8) |
| O4 | ~~RN-15: «también si coincide el correo». El plan lo interpreta como duplicado **solo por correo** en juvenil/sénior~~ | — | **Confirmado por Montca (02/12/2026):** dos adultos no pueden inscribirse con el mismo correo; se mantiene el índice `jugador_correo_unico` (`docs/decisiones.md`) |
| O5 | ~~Proveedor de correo (Brevo): DPA vigente, subencargados, cuenta de Montca~~ y dominio verificado | Saúl (A-33, paso 6) | **Hecho salvo el dominio (29/11/2026):** cuenta de Montca creada, DPA aceptado y subencargados revisados (A-33, pasos 1 a 5). Falta verificar el dominio de envío (A-33, paso 6). |
| O6 | Frecuencia mínima de las funciones programadas de Netlify en el plan gratuito | Saúl, al implementar | `*/10`; si no se admite, `@hourly`. |
| O7 | Supabase en plan gratuito: sin copias de seguridad automáticas y pausa por inactividad | Montca + Saúl (coste) | **Resuelto (20/12/2026):** se sigue en el plan gratuito. Si Supabase avisa de que va a pausar el proyecto por inactividad, se reactiva desde el panel de Supabase. Ver `docs/decisiones.md`. |
| O8 | Valor del IBAN y, si se quiere, el nombre del titular | Montca | `IBAN_ASOCIACION` sin valor: las inscripciones no se pueden abrir (R11, FR-060). |
| O9 | Que `destinoInscripcion` respete el prefijo `/es/` | Pablo/Saúl, al implementar | — |
| O10 | Pantalla para retirar el consentimiento de imagen y darse de baja de futuras actividades | Otra spec | Manual desde Supabase. |
