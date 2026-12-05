# Contrato · API pública (Netlify Functions)

Frontera entre la interfaz (formularios de Pablo) y la lógica de servidor (de Saúl): si las dos partes respetan este contrato, pueden trabajar a la vez, como con `FuentePlazas` en la 001. Archivo: `netlify/functions/api-publica.mts`. Todo bajo `/api/`.

## Reglas comunes

- **JSON** de ida y vuelta, `Content-Type: application/json`. Solo `POST`.
- **El servidor no devuelve texto para el usuario.** Devuelve un **código de error**; la interfaz lo traduce con sus diccionarios VAL/CAST y el trato de usted (FR-093, FR-094). Las **únicas** frases literales de las historias («Ya hay un equipo con este nombre», «Código no válido»…) se mantienen en el diccionario con esas palabras.
- Todas las peticiones llevan `idioma` (`ca` | `es`), que decide el idioma de los correos y el del texto guardado de cada casilla.
- Las peticiones que crean algo llevan `claveEnvio` (UUID generado al cargar el formulario): el mismo valor devuelve el resultado ya guardado con `reutilizado: true` y **no vuelve a enviar correo** (FR-018).
- **Éxito**: `200 { ok: true, ... }`. **Error de negocio**: `409`, `410` o `429` con `{ ok: false, error: "<codigo>", campos?: { <campo>: "<codigo>" } }`. **Datos mal formados**: `400` con `campos`. **No configurado o caído**: `503 { ok: false, error: "no_disponible" }`. Nunca trazas ni códigos internos (FR-100).
- Los errores de validación de campo llevan `campos` para que la interfaz marque cada uno **sin perder lo rellenado**.
- **Sin IBAN configurado** (`IBAN_ASOCIACION`), `/api/equipos`, `/api/jugadores/adulto`, `/api/inscripciones/menor` y `/api/inscripciones/menor/verificar` responden `503 no_disponible` **antes de llamar a la base**: no se guarda nada ni se encola ningún correo (FR-060, research R11). No debería pasar, porque sin IBAN no se pueden abrir las inscripciones; es una defensa.
- **Si falla el proveedor de correo**, en cambio, lo hecho se guarda y la respuesta es `200` con `avisoCorreo: true` (FR-024).
- **Ningún dato personal en los registros** de la Function: se registra el nombre del *endpoint*, el código de error y la duración (FR-091).
- La **IP** no se usa en claro: la Function calcula `HMAC(IP, IP_HASH_PEPPER)` y pasa solo eso (research R4).
- Todas validan en el servidor **todo** lo que ya validó el formulario (FR-030).

## Códigos de error (comunes)

| `error` | HTTP | Cuándo | Frase de la historia |
|---|---|---|---|
| `inscripciones_cerradas` | 409 | Cerradas a mano o pasado el cierre | — |
| `categoria_completa` | 409 | La categoría tiene su máximo de equipos | — |
| `equipo_completo` | 409 | El equipo tiene su máximo de jugadores | — |
| `nombre_repetido` | 409 | Nombre de equipo ya existente | «Ya hay un equipo con este nombre» |
| `nombre_ofensivo` | 409 | Nombre en la lista prohibida | «Este nombre no está permitido por ser ofensivo» |
| `jugador_duplicado` | 409 | Ya inscrito en otro equipo (RN-15) | «Este jugador ya está inscrito en otro equipo del torneo» |
| `sin_categoria` | 409 | Nacido en 2015 o después | — |
| `fuera_de_categoria` | 409 | Año fuera de la categoría del equipo (lleva `categoriaCorrecta`) | — |
| `codigo_no_valido` | 409 | El código de equipo no existe | «Código no válido» |
| `enlace_no_valido` | 409 | Token inexistente | — |
| `limite_intentos` | 429 | Superado un límite por IP (lleva `reintentarEnSegundos`). Límites en data-model §7 | — |
| `inscripcion_bloqueada` | 409 | La inscripción pendiente superó 5 códigos o 25 intentos (FR-107): no admite más hasta que caduque o se sustituya | — |
| `salud_sin_consentimiento` | 400 | Datos de salud sin A4 | — |
| `casilla_obligatoria` | 400 | Falta una casilla obligatoria (`campos` dice cuál) | — |
| `no_disponible` | 503 | Falta configuración (también el IBAN) o la base no está disponible. No se ha guardado nada | — |

### Códigos que solo salen del servidor (sin texto en la interfaz)

No van en la tabla de arriba porque la interfaz no les da un texto propio: el cliente los trata como el error genérico de servicio caído (`comun_servicio_caido_*`). El test de diccionarios solo exige texto para los de la tabla.

- `cuerpo_demasiado_grande` (**400**): el cuerpo pasa de 32 KB. También `cuerpo_no_valido` (400) si no es un objeto JSON y, en `/api/admin/`, `peticion_no_valida` (400) si falta `X-Montca-Panel: 1`. Los formularios reales no llegan a esto.
- `no_encontrado` (**404**) y `metodo_no_permitido` (**405**, con `Allow: POST`): ruta desconocida o método que no es `POST`.
- `no_implementado` (**501**, **temporal**): la ruta existe pero todavía no tiene caso de uso. Desaparece cuando se implemente cada endpoint; un test lista las rutas que aún lo devuelven y tiene que quedar vacío antes de abrir las inscripciones.

---

## Endpoints

### `POST /api/equipos` · crear equipo (US1, FR-012 a FR-019, FR-022, FR-057)

Petición — **el capitán juvenil/sénior**:
`{ idioma, claveEnvio, categoria: "juvenil-senior", equipo: { nombre }, capitan: { nombre, fechaNacimiento, correo, telefono, contactoEmergencia?: { nombre, telefono } }, casillas: { normas, aptitud, proteccionDatos, imagen, infoActividades } }`

Petición — **el capitán infantil/cadete** (sin su nombre ni su fecha de nacimiento: la fecha solo la usa la Function para decidir la categoría, **no se reenvía a la base**):
`{ idioma, claveEnvio, categoria: "infantil-cadet", fechaNacimientoCapitan, equipo: { nombre }, contacto: { correo, telefono }, privacidadLeida: true }`

**Una sola casilla de privacidad por formulario** (FR-043): en los formularios con casillas de consentimiento, la constancia de que se ha informado es `casillas.proteccionDatos` (adultos) o `casillas.a3` (menores), y no hay `privacidadLeida`. Solo el capitán infantil/cadete, que no da consentimientos, envía `privacidadLeida` (la casilla de `capas-formularios.md` §3). Si falta, `casilla_obligatoria` con `campos.privacidadLeida`.

Respuesta `200`: `{ ok: true, equipo: { nombre, categoria }, enlaceInvitacion, codigo, enlaceGestion, reutilizado }` (FR-023: se muestra en pantalla además de por correo). El capitán juvenil/sénior queda inscrito en el mismo paso.
Efectos: C1 siempre; C4 si es juvenil/sénior. Si un correo falla, la respuesta sigue siendo `200` con `avisoCorreo: true` (FR-024).
Errores: `inscripciones_cerradas`, `categoria_completa`, `nombre_repetido`, `nombre_ofensivo`, `jugador_duplicado`, `sin_categoria`, `fuera_de_categoria` (la categoría enviada no corresponde a la fecha del capitán; el formulario manda siempre la que sale de la fecha, así que solo pasa con peticiones manipuladas: una pista `?categoria=` que no cuadra solo informa en pantalla, diseno.md S1), `limite_intentos` (más de 3 equipos nuevos por hora desde la misma IP, FR-106; un reenvío con la misma `claveEnvio` no cuenta), `casilla_obligatoria`, `400 campos`.

### `POST /api/acceso` · entrar con enlace o código (US5, US6, FR-025 a FR-028)

Petición: `{ token }` **o** `{ codigo }` (6 cifras, con o sin espacios) **o** `{ tokenReanudacion }`. Con código, aplica el límite de intentos (10 por 10 min por IP, FR-028). **Es la única entrada que acepta el código**: lo canjea por el token de invitación.
Con `tokenReanudacion` (el enlace «Torne a emplenar el formulari» de S6, FR-104): solo vale mientras esa inscripción está **pendiente**; si no, `enlace_no_valido`. Siempre da `formulario: "tutor"`. Sin límite por IP, como el `token`: los dos son de 128 bits.
Respuesta `200`: `{ ok: true, equipo: { nombre, categoria }, formulario: "adulto" | "tutor", admite: true }`. Si el equipo no admite jugadores, el motivo va en `admite: false` y `motivo: "inscripciones_cerradas" | "equipo_completo"` (FR-026) **sin dar acceso al formulario**. **Con `codigo`, la respuesta lleva además `token`** (el de invitación): la interfaz lo usa para enviar el formulario, que no acepta el código (FR-028).
Errores: `codigo_no_valido`, `enlace_no_valido` (la interfaz ofrece introducir un código), `limite_intentos`.
Con `token` o `tokenReanudacion` no se devuelve ningún token: la interfaz ya lo tiene. El código del equipo y el enlace de gestión no se devuelven nunca.

### `POST /api/jugadores/adulto` · unirse juvenil/sénior (US8, FR-032 a FR-034, FR-041)

Petición: `{ idioma, claveEnvio, token, jugador: { nombre, fechaNacimiento, correo, telefono, contactoEmergencia?: { nombre, telefono } }, casillas: { normas, aptitud, proteccionDatos, imagen, infoActividades } }`
Respuesta `200`: `{ ok: true, jugador: { estado: "inscrito_pendiente_pago" }, equipo: { nombre } }`. Efecto: C4.
Solo acepta el `token` de invitación (FR-028): un `codigo` en la petición da `400`. Errores: `enlace_no_valido`, `inscripciones_cerradas`, `equipo_completo`, `jugador_duplicado`, `fuera_de_categoria`, `sin_categoria`, `casilla_obligatoria`.
El token de un equipo infantil/cadete se rechaza con `fuera_de_categoria`: este endpoint es solo juvenil/sénior, y un menor se inscribe por el formulario del tutor. La base lo comprueba sola (con `categoriaCorrecta`, que la Function saca de la fecha).

### `POST /api/inscripciones/menor` · formulario del tutor (US9, US10, FR-035 a FR-040, FR-045)

Petición: `{ idioma, claveEnvio, token | tokenReanudacion, tutor: { nombre, dni, fechaNacimiento, correo, telefono, relacion }, menor: { nombre, fechaNacimiento }, contacto2?: { nombre, telefono, relacion }, salud?: { alergias?, lesiones?, enfermedad?, medicacion?, observaciones? }, casillas: { a1, a2, a3, a4, a5, a6, a7 } }`
Solo acepta el `token` de invitación o el `tokenReanudacion` (FR-028, FR-104): un `codigo` da `400`. Límite de **10 formularios por hora por IP** (FR-106; un reenvío con la misma `claveEnvio` no cuenta): `limite_intentos`.
Reglas en la Function antes de la base: DNI/NIE (formato y letra), tutor mayor de 18, **si hay algún campo de salud con texto, `a4` obligatoria** y, si no hay ninguno, `salud` se descarta y no se guarda nada.
Respuesta `200`: `{ ok: true, tokenReanudacion, caduca: { codigoEn, inscripcionEn }, reutilizado, sustituida }`. Efecto: C2 con el código. El menor queda `pendiente_verificacion` y **no cuenta** ni para el cupo ni para el jugador único (FR-103). Las casillas y la salud esperan con lo pendiente y solo pasan al registro de autorización y a los datos de salud al verificar (FR-089, FR-105).
**Sustitución** (FR-103): si el mismo menor (nombre normalizado y fecha de nacimiento) ya tiene una inscripción `pendiente_verificacion` en el torneo, en este equipo o en otro, este envío la sustituye: se borra la anterior con todo lo suyo y su código y su `tokenReanudacion` dejan de valer. La respuesta lleva `sustituida: true`; la interfaz no dice nada distinto (la pantalla del código ya explica la salida). Con el mismo `claveEnvio` no hay sustitución: es `reutilizado`. Si el menor ya está `inscrito_pendiente_pago` o `pagado`: `jugador_duplicado`.
Errores: los de arriba y `salud_sin_consentimiento`, `dni_no_valido`, `tutor_menor_de_edad` (en `campos`).

### `POST /api/inscripciones/menor/verificar` · introducir el código (US11, FR-044 a FR-046, FR-051, FR-052)

Petición: `{ tokenReanudacion, codigo }`
Respuesta `200`: `{ ok: true, jugador: { estado: "inscrito_pendiente_pago" }, equipo: { nombre } }`. Efecto: se crea el **registro de autorización** y sale **C5**.
Límite de **20 intentos cada 10 minutos por IP** (acción `verificar_codigo`, FR-107): `limite_intentos`.
Errores: `codigo_incorrecto` (con `intentosRestantes`), `codigo_anulado` (5 fallos: pedir otro), `inscripcion_bloqueada` (25 intentos en total o más de 5 códigos, FR-107), `codigo_caducado` (30 min), `inscripcion_caducada` (410, más de 48 h: «empiece de nuevo»), `equipo_completo` (**y se borran los datos del menor**, FR-051), `enlace_no_valido` (también cuando la inscripción fue sustituida por un envío nuevo, FR-103; S6 ya lo distingue al cargar con `/estado`).
Sin comprobar el cierre de inscripciones: dentro de las 48 h se completa aunque hayan cerrado (FR-052, P-18).

### `POST /api/inscripciones/menor/reenviar` · «Reenviar código» (US11, FR-047, FR-048)

Petición: `{ tokenReanudacion, idioma }`. Genera un código nuevo, invalida el anterior, reinicia los intentos del código (no los totales) y la caducidad. Sale **C2**. Como mucho **5 códigos por inscripción** (FR-107) y **10 reenvíos por hora por IP** (acción `reenviar_codigo`).
Respuesta `200`: `{ ok: true, caduca: { codigoEn } }`.
Errores: `reenvio_demasiado_pronto` (429, con `reintentarEnSegundos`: como mucho 1 por minuto), `inscripcion_bloqueada` (el sexto código), `limite_intentos`, `inscripcion_caducada`, `enlace_no_valido`.
Sirve también para **volver desde el enlace del correo sin rellenar todo otra vez** (FR-048): `tokenReanudacion` identifica la inscripción pendiente.

### `POST /api/inscripciones/menor/estado` · estado del enlace de verificación (US11, FR-104)

Lo llama S6 **al cargar**, antes de enseñar el campo del código.
Petición: `{ tokenReanudacion }`. Aplica el límite de intentos por IP de la entrada por código (**10 por 10 min**, FR-028), con su propia acción `estado_verificacion` en `intento_acceso`.
Respuesta `200`: `{ ok: true, estado: "pendiente" | "bloqueado" | "caducado" | "sustituido" | "verificado", equipo: { nombre, categoria } }`. **Nada más**: ni horas, ni correo, ni nombre del menor ni del tutor, ni tokens ni el código del equipo.
- `pendiente`: la inscripción espera el código y no han pasado 48 h.
- `bloqueado`: superó 5 códigos o 25 intentos (FR-107); no admite más hasta que caduque o se sustituya.
- `caducado`: han pasado 48 h sin verificar (esté o no purgada).
- `sustituido`: un envío nuevo del mismo menor la sustituyó (FR-103).
- `verificado`: el código ya se introdujo bien.
Errores: `enlace_no_valido` (token desconocido; borrado por equipo completo, FR-051, o por un webmaster; o han pasado más de 7 días desde que la inscripción caducó, se sustituyó o se verificó), `limite_intentos`.
**No cambia nada**: no cuenta intentos del código, no reenvía y no borra; la purga sigue siendo de `pg_cron`.

### `POST /api/gestion/panel` · panel del capitán (US20, FR-073, FR-074)

Petición: `{ token, idioma }` (el token de gestión; el idioma decide el del enlace de invitación).
Respuesta `200`: `{ ok: true, equipo: { nombre, categoria, estado, codigo, enlaceInvitacion }, cierreEfectivo, inscripcionesAbiertas, jugadores: [{ nombre, estado }], minimo, maximo, faltanParaMinimo, plazasLibres }`.
**Nunca** correos, teléfonos, fechas de nacimiento, DNI ni salud. Errores: `enlace_no_valido`.

### `POST /api/gestion/recuperar` · recuperar el enlace de gestión (US20 crit. 8, FR-075)

Petición: `{ codigo, correo, idioma }`. Aplica el límite de intentos (5 por 10 min por IP).
Respuesta: **siempre `200 { ok: true }`**, coincidan o no el código y el correo, para no revelar si existen. Si coinciden, sale **C8** solo a ese correo, en el idioma guardado del equipo y **después de responder** (`context.waitUntil`), para que la demora no delate la coincidencia. Un código o un correo mal formados son un `400` con `campos` y no gastan intento.
Errores: `limite_intentos`.

---

## Cabeceras y seguridad

- Sin `Access-Control-Allow-Origin` (todo es del mismo origen).
- `Cache-Control: no-store` en todas las respuestas.
- Cuerpo máximo de 32 KB.
- Las páginas que usan estos endpoints llevan el token en el fragmento de la dirección (`#`), que no se envía al servidor.
