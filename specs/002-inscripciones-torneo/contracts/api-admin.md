# Contrato · API de administración (panel de webmaster)

Archivo: `netlify/functions/api-admin.mts`. Todo bajo `/api/admin/`. Para el panel `/admin/` (HU-12, HU-16, HU-17, HU-18). Misma forma de respuestas y de errores que [api-publica.md](api-publica.md).

## Sesión (research R9)

| Endpoint | Hace |
|---|---|
| `POST /api/admin/sesion` `{ correo, contrasena }` | Pide a Supabase Auth el acceso por contraseña con la clave pública y deja la sesión **de primer paso** en cookies `HttpOnly; Secure; SameSite=Strict; Path=/api/admin`. Respuesta `200 { ok: true, mfa: "alta" \| "verificar" }` (`alta` si el webmaster aún no tiene segundo factor), o `401 { error: "credenciales" }` (mensaje único, sin decir cuál de los dos falla) |
| `POST /api/admin/sesion/mfa/alta` | Solo con sesión de primer paso y sin factor: da de alta un factor TOTP en Supabase Auth y devuelve `{ ok: true, factorId, uri }` (el `otpauth://` para el código QR y la clave para escribirla a mano). No se guarda nada fuera de Supabase Auth |
| `POST /api/admin/sesion/mfa` `{ codigo }` | Comprueba el código TOTP del factor (desafío y verificación de Supabase Auth). Con el código bueno, la sesión pasa a **dos pasos** (`aal2`) y se renuevan las cookies: `200 { ok: true }`. Si no, `401 { error: "codigo_mfa" }` |
| `DELETE /api/admin/sesion` | Borra las cookies |
| *(resto)* | Cada petición valida el token con Supabase Auth, **exige que la sesión sea de dos pasos** (`aal2`; si no, `403 { error: "mfa_requerida" }`) y comprueba que el usuario está en la tabla `webmaster`. Sin sesión, `401`; con sesión pero fuera de la tabla, `403`. Renueva el token con el de refresco cuando caduca |

**Verificación en dos pasos obligatoria** (FR-109): sin el segundo paso no se ve ni se cambia nada. El detalle de la API de MFA de Supabase Auth (TOTP) **se confirma con su documentación al implementar**, como el de Brevo; no se fija aquí.

**Límite de intentos** (FR-109): `POST /api/admin/sesion` y `POST /api/admin/sesion/mfa` admiten como mucho **5 intentos cada 10 minutos por IP** (acción `sesion_admin` de `intento_acceso`), con la IP real del cliente que da Netlify (`context.ip`), no la que ve Supabase. Al superarlo, `429 limite_intentos` con `reintentarEnSegundos`.

Todas las peticiones llevan la cabecera `X-Montca-Panel: 1` y `Content-Type: application/json`; sin ellas, `400`. La cookie es **técnica** (decisión del 19/11): no necesita banner.

## Lectura

### `POST /api/admin/panel` · listado (US14, FR-065)
Petición: `{ filtro?, busqueda? }`. `filtro` es uno solo: `todos` (por defecto), `creado`, `inscrito` o `completo` (equipos en ese estado) o `pendiente_pago` (equipos con algún jugador en `inscrito_pendiente_pago`, y en ellos solo esos jugadores). `busqueda` filtra por nombre de jugador o de equipo, sin distinguir tildes ni mayúsculas.
Respuesta: `{ ok: true, torneo: { nombre, inscripcionesAbiertas, cierreEfectivo, cerradaAMano, ibanConfigurado }, categorias: [{ id, equipos, maxEquipos, equiposList: [{ id, nombre, estado, jugadores: [...], minimo, maximo, destacado }] }], avisosBorrado: [{ tipo, fecha, disponible }], correosFallidos: n }`.
Cada jugador trae `{ id, nombre, estado, pagado, contacto?: { correo, telefono } }`. **El contacto solo se incluye cuando el filtro es `pendiente_pago`** (FR-065) y es el del jugador o el del tutor.
`destacado` marca los equipos en `creado` con las inscripciones cerradas (FR-069).
**No incluye DNI ni salud**: esos van en el detalle.

### `POST /api/admin/jugador` · detalle (FR-089, FR-090)
Petición: `{ jugadorId }`. Respuesta: datos del jugador, del tutor (con DNI) y de salud si existen. Es el **único** camino por el que salen DNI y salud.

### `POST /api/admin/sin-imagen` · lista «Sin permiso de imagen» (US14, FR-108)
Petición: `{}`. Respuesta: `{ ok: true, jugadores: [{ nombre, equipo }] }`, ordenada por equipo: los jugadores `inscrito_pendiente_pago` o `pagado` que no dieron el permiso de imagen. **Solo nombre y equipo**: es la lista que se pasa a quienes llevan las redes sociales (T5).

## Acciones (quedan en `registro_administracion` con webmaster, hora e identificadores, sin nombres de personas; los pagos, solo en `pago_historial`)

| Endpoint | Petición | Efecto y errores |
|---|---|---|
| `POST /api/admin/pago` | `{ jugadorId, pagado: boolean }` | Cambia entre `inscrito_pendiente_pago` y `pagado` y anota el cambio en `pago_historial` (no en `registro_administracion`, FR-071). **Primera vez que se marca**: sale **C6** (menor) o **C7** (adulto). Desmarcar y volver a marcar **no reenvía** (FR-063). Con el jugador en `pendiente_verificacion`: `jugador_no_verificado` (409) (FR-066). Permitido con las inscripciones cerradas (FR-071) |
| `POST /api/admin/equipo/renombrar` | `{ equipoId, nombre }` | Mismas reglas de nombre que al crear (`nombre_repetido`, `nombre_ofensivo`). Anota quién (FR-067) |
| `POST /api/admin/jugador/sacar` | `{ jugadorId }` | Borra al jugador del equipo y con él sus datos asociados; el estado del equipo baja solo (FR-068) |
| `POST /api/admin/equipo/borrar` | `{ equipoId }` | Borra el equipo, **libera su plaza** y deja sin efecto su código y sus enlaces (FR-069) |
| `POST /api/admin/inscripciones` | `{ accion: "abrir", cierreEfectivo? }` o `{ accion: "cerrar" }` | `cerrar` cierra de inmediato. `abrir` las reabre; si ya pasó el cierre, **exige** una nueva fecha de cierre futura (`cierre_en_el_pasado`) (FR-070). **Sin `IBAN_ASOCIACION`, `abrir` responde `409 iban_no_configurado`** sin llamar a la base (FR-060); `cerrar` funciona siempre |
| `POST /api/admin/correos` | `{ accion: "listar" }` o `{ accion: "reenviar", id }` | Lista los correos fallidos y reenvía uno (FR-072). C2 no se reenvía: se explica que el tutor debe pulsar «Reenviar código» |
| `POST /api/admin/borrado` | `{ tipo: "inscripciones" \| "registros", confirmacion }` | Borra el grupo B o el C (data-model §1). `confirmacion` debe ser exactamente el nombre del torneo. Errores: `plazo_no_cumplido` (409, con `disponibleDesde`) si no ha llegado la fecha, `confirmacion_incorrecta`. Anota la acción **sin guardar los datos borrados** (FR-082 a FR-084) |

## Reglas
- Los códigos `cuerpo_demasiado_grande` (400), `peticion_no_valida` (400), `no_encontrado` (404), `metodo_no_permitido` (405) y el temporal `no_implementado` (501) son los de [api-publica.md](api-publica.md#códigos-que-solo-salen-del-servidor-sin-texto-en-la-interfaz).
- El botón de borrado del panel está deshabilitado antes de su fecha, **y el servidor lo vuelve a comprobar** (FR-081).
- Ninguna acción acepta datos del navegador sobre quién es el webmaster: sale de la sesión.
- Las acciones de escritura devuelven el elemento ya actualizado para que el panel no tenga que volver a pedir todo.
- Los textos del panel van en valenciano y castellano con **frases neutras** (ni tuteo ni usted) (FR-094).
