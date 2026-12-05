# Contrato · API de administración (panel de webmaster)

Archivo: `netlify/functions/api-admin.mts`. Todo bajo `/api/admin/`. Para el panel `/admin/` (HU-12, HU-16, HU-17, HU-18). Misma forma de respuestas y de errores que [api-publica.md](api-publica.md).

## Sesión (research R9)

| Endpoint | Hace |
|---|---|
| `POST /api/admin/sesion` `{ correo, contrasena }` | Pide a Supabase Auth el acceso por contraseña con la clave pública y deja la sesión **de primer paso** en cookies `HttpOnly; Secure; SameSite=Strict; Path=/api/admin`. Respuesta `200 { ok: true, mfa: "alta" \| "verificar" }` (`alta` si el webmaster aún no tiene segundo factor), o `401 { error: "credenciales" }` (mensaje único, sin decir cuál de los dos falla). Quien tiene cuenta en Supabase Auth pero **no está en la tabla `webmaster`** también recibe `credenciales`, y su sesión se cierra en Auth al momento |
| `POST /api/admin/sesion/mfa/alta` | Solo con sesión de primer paso y sin factor: da de alta un factor TOTP en Supabase Auth y devuelve `{ ok: true, factorId, uri, qr? }`: `uri` es el `otpauth://` (de él sale la clave para escribirla a mano) y `qr` el código QR de Supabase Auth como data URI `data:image/svg+xml`, para un `<img>`. Auth manda el SVG en crudo y la Function lo envuelve; si no es un SVG o pasa de 1 MB, `qr` no viene y queda la clave a mano. La respuesta lleva `Cache-Control: no-store`, y ni `uri` ni `qr` se escriben en registros ni en errores. Antes borra los factores TOTP sin verificar de un alta a medias. Con un factor ya verificado: `409 { error: "mfa_ya_activa" }`. No se guarda nada fuera de Supabase Auth |
| `POST /api/admin/sesion/mfa` `{ codigo }` | Comprueba el código TOTP del factor (desafío y verificación de Supabase Auth). Con el código bueno, la sesión pasa a **dos pasos** (`aal2`) y se renuevan las cookies: `200 { ok: true }`. Si no (también si no son 6 cifras, quitados los espacios), `401 { error: "codigo_mfa" }`. Sin ningún factor dado de alta: `409 { error: "mfa_sin_alta" }` |
| `DELETE /api/admin/sesion` | Cierra la sesión en Supabase Auth (revoca el token de refresco) y borra las cookies, aunque Auth no responda: `200 { ok: true }` |
| *(resto)* | Cada petición valida el token con Supabase Auth, **exige que la sesión sea de dos pasos** (`aal2`; si no, `403 { error: "mfa_requerida" }`) y comprueba que el usuario está en la tabla `webmaster`. Sin sesión o con una que no se puede renovar, `401 { error: "sin_sesion" }` (y se borran las cookies); con sesión pero fuera de la tabla, `403 { error: "no_autorizado" }`. Renueva el token con el de refresco cuando caduca y devuelve las cookies nuevas en esa misma respuesta |

**Verificación en dos pasos obligatoria** (FR-109): sin el segundo paso no se ve ni se cambia nada. Las cookies son de sesión (sin `Max-Age`): se borran al cerrar el navegador; el token de acceso dura lo que diga Supabase Auth (`jwt_expiry`).

API HTTP de Supabase Auth que se usa (sin `supabase-js`, constitución VI), confirmada con la [guía de MFA TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp), la [referencia de `mfa.enroll`](https://supabase.com/docs/reference/javascript/auth-mfa-enroll), los [campos del JWT](https://supabase.com/docs/guides/auth/jwt-fields) (claim `aal`) y el [OpenAPI de Supabase Auth](https://raw.githubusercontent.com/supabase/auth/master/openapi.yaml), y probada contra la pila local:

| Paso | Petición a Supabase Auth |
|---|---|
| Contraseña | `POST /auth/v1/token?grant_type=password` |
| Renovar | `POST /auth/v1/token?grant_type=refresh_token` |
| Validar el token y ver los factores | `GET /auth/v1/user` (el `aal` se lee del JWT solo después de que esta llamada lo acepte) |
| Alta del factor | `POST /auth/v1/factors` `{ factor_type: "totp" }`; `DELETE /auth/v1/factors/{id}` para los sin verificar |
| Segundo paso | `POST /auth/v1/factors/{id}/challenge` y `POST /auth/v1/factors/{id}/verify` `{ challenge_id, code }` (devuelve tokens nuevos en `aal2`) |
| Salir | `POST /auth/v1/logout` |

En local, `supabase/config.toml` activa `[auth.mfa.totp]` (`enroll_enabled` y `verify_enabled`). **En el proyecto de producción hay que activarlo a mano** en el panel de Supabase antes de abrir el panel de webmaster.

**Límite de intentos** (FR-109): `POST /api/admin/sesion` y `POST /api/admin/sesion/mfa` admiten como mucho **5 intentos cada 10 minutos por IP** (acción `sesion_admin` de `intento_acceso`), con la IP real del cliente que da Netlify (`context.ip`), no la que ve Supabase. Al superarlo, `429 limite_intentos` con `reintentarEnSegundos`. Los dos comparten el contador: cinco fallos entre contraseña y código bloquean los dos.

Todas las peticiones llevan la cabecera `X-Montca-Panel: 1` y `Content-Type: application/json`; sin ellas, `400`. La cookie es **técnica** (decisión del 19/11): no necesita banner.

## Lectura

### `POST /api/admin/panel` · listado (US14, FR-065)
Petición: `{ filtro?, busqueda? }`. `filtro` es uno solo: `todos` (por defecto), `creado`, `inscrito` o `completo` (equipos en ese estado) o `pendiente_pago` (equipos con algún jugador en `inscrito_pendiente_pago`, y en ellos solo esos jugadores). `busqueda` (hasta 100 caracteres) filtra por nombre de jugador o de equipo, sin distinguir tildes ni mayúsculas. Un filtro desconocido o una búsqueda que no es texto: `400 datos_no_validos` con el campo.
Respuesta: `{ ok: true, torneo: { nombre, inscripcionesAbiertas, cierreEfectivo, cerradaAMano, ibanConfigurado }, categorias: [{ id, equipos, maxEquipos, equiposList: [{ id, nombre, estado, minimo, maximo, inscritos, pagados, destacado, jugadores: [...] }] }], avisosBorrado: [{ tipo, fecha, disponible, hecho, hechoEn }], correosFallidos: n }`.
`inscritos` cuenta los jugadores que ocupan plaza (`inscrito_pendiente_pago` y `pagado`) y `pagados`, los `pagado`, aunque el filtro solo muestre parte de los jugadores.
Cada jugador trae `{ id, nombre, estado, pagado, esCapitan, confirmacionEnviada, contacto?: { correo, telefono, tutor } }`. `confirmacionEnviada` dice si ya salió C6 o C7: si es `true`, el panel no vuelve a pedir confirmación al marcar el pago (diseno.md S8). **El contacto solo se incluye cuando el filtro es `pendiente_pago`** (FR-065) y es el del jugador o, si es menor, el del tutor (`tutor: true`).
`destacado` marca los equipos en `creado` con las inscripciones cerradas (FR-069).
**No incluye DNI ni salud**: esos van en el detalle.

### `POST /api/admin/jugador` · detalle (FR-089, FR-090)
Petición: `{ jugadorId }`. Respuesta: `{ ok: true, jugador: { id, nombre, fechaNacimiento, estado, esCapitan, equipo, categoria, correo, telefono, contactoEmergencia: { nombre, telefono } | null, imagenAceptada }, tutor: { nombre, dni, fechaNacimiento, correo, telefono, relacion, contacto2: { nombre, telefono, relacion } | null } | null, salud: { alergias, lesiones, enfermedad, medicacion, observaciones } | null }`. Un adulto trae `tutor` y `salud` a `null`. Es el **único** camino por el que salen DNI y salud. `jugadorId` que no es un uuid: `400`; que no existe: `404`.

### `POST /api/admin/sin-imagen` · lista «Sin permiso de imagen» (US14, FR-108)
Petición: `{}`. Respuesta: `{ ok: true, jugadores: [{ nombre, equipo }] }`, ordenada por equipo: los jugadores `inscrito_pendiente_pago` o `pagado` que no dieron el permiso de imagen. **Solo nombre y equipo**: es la lista que se pasa a quienes llevan las redes sociales (T5).

## Acciones (quedan en `registro_administracion` con webmaster, hora e identificadores, sin nombres de personas; los pagos, solo en `pago_historial`)

| Endpoint | Petición | Efecto y errores |
|---|---|---|
| `POST /api/admin/pago` | `{ jugadorId, pagado: boolean }` | Cambia entre `inscrito_pendiente_pago` y `pagado` y anota el cambio en `pago_historial` (no en `registro_administracion`, FR-071). **Primera vez que se marca**: sale **C6** (menor) o **C7** (adulto). Desmarcar y volver a marcar **no reenvía** (FR-063). Con el jugador en `pendiente_verificacion`: `jugador_no_verificado` (409) (FR-066). Permitido con las inscripciones cerradas (FR-071). Respuesta: `{ ok: true, jugador: { id, estado, pagado, confirmacionEnviada } }`. C6 y C7 se envían al momento; si no salen, quedan en la cola y los reintenta la tarea programada. La respuesta no cambia |
| `POST /api/admin/equipo/renombrar` | `{ equipoId, nombre }` | Mismas reglas de nombre que al crear (`nombre_repetido`, `nombre_ofensivo`, 409). Anota quién (FR-067). Respuesta: `{ ok: true, equipo }`, con la forma del listado |
| `POST /api/admin/jugador/sacar` | `{ jugadorId }` | Borra al jugador del equipo y con él sus datos asociados; el estado del equipo baja solo (FR-068). Respuesta: `{ ok: true, jugadorId, equipo }`, con el equipo ya recalculado |
| `POST /api/admin/equipo/borrar` | `{ equipoId }` | Borra el equipo, **libera su plaza** y deja sin efecto su código y sus enlaces (FR-069). Respuesta: `{ ok: true, equipoId, categoria: { id, equipos, maxEquipos } }` |
| `POST /api/admin/inscripciones` | `{ accion: "abrir", cierreEfectivo? }` o `{ accion: "cerrar" }` | `cerrar` cierra de inmediato y no cambia la fecha de cierre. `abrir` las reabre; `cierreEfectivo` (ISO 8601 **con zona**, si no `400 datos_no_validos`) pasa a ser la fecha de cierre y tiene que ser futura; si ya pasó el cierre, **es obligatoria** (`409 cierre_en_el_pasado`) (FR-070). **Sin `IBAN_ASOCIACION`, `abrir` responde `409 iban_no_configurado`** sin llamar a la base (FR-060); `cerrar` funciona siempre. Respuesta: `{ ok: true, torneo: { inscripcionesAbiertas, cierreEfectivo, cerradaAMano } }` |
| `POST /api/admin/correos` | `{ accion: "listar" }` o `{ accion: "reenviar", id }` | Lista los correos fallidos y reenvía uno (FR-072). `listar`: `{ ok: true, correos: [{ id, tipo, equipo, jugador, creadoEn, reenviable }] }`. `reenviar` devuelve el correo a la cola: `{ ok: true, correo: { id, tipo, estado: "pendiente" } }`. C2 no se reenvía (`409 correo_no_reenviable`): se explica que el tutor debe pulsar «Reenviar código» |
| `POST /api/admin/borrado` | `{ tipo: "inscripciones" \| "registros", confirmacion }` | Borra el grupo B o el C (data-model §1). `confirmacion` debe ser exactamente el nombre del torneo. Errores: `plazo_no_cumplido` (409, con `disponibleDesde`) si no ha llegado la fecha, `inscripciones_sin_borrar` (409; solo `registros`, si el borrado de inscripciones no está hecho), `confirmacion_incorrecta` (409). Anota la acción **sin guardar los datos borrados** (FR-082 a FR-084) |

## Reglas
- Los códigos `cuerpo_demasiado_grande` (400), `peticion_no_valida` (400), `no_encontrado` (404), `metodo_no_permitido` (405) y el temporal `no_implementado` (501) son los de [api-publica.md](api-publica.md#códigos-que-solo-salen-del-servidor-sin-texto-en-la-interfaz).
- El botón de borrado del panel está deshabilitado antes de su fecha, **y el servidor lo vuelve a comprobar** (FR-081).
- Ninguna acción acepta datos del navegador sobre quién es el webmaster: sale de la sesión.
- Códigos propios del panel: `credenciales` (401), `codigo_mfa` (401), `sin_sesion` (401), `mfa_requerida` (403), `no_autorizado` (403), `mfa_ya_activa` (409), `mfa_sin_alta` (409), `jugador_no_verificado` (409), `plazo_no_cumplido`, `inscripciones_sin_borrar` y `confirmacion_incorrecta` (409), `correo_no_reenviable` (409), `cierre_en_el_pasado` (409), `iban_no_configurado` (409), `nombre_repetido` y `nombre_ofensivo` (409), `limite_intentos` (429).
- Las acciones de escritura devuelven el elemento ya actualizado para que el panel no tenga que volver a pedir todo.
- Los textos del panel van en valenciano y castellano con **frases neutras** (ni tuteo ni usted) (FR-094).
