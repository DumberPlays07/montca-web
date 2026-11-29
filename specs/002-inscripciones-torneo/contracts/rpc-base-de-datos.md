# Contrato · Funciones de la base de datos (RPC)

La frontera entre `netlify/functions/` y Postgres. Cada una se llama con `POST {SUPABASE_URL}/rest/v1/rpc/<nombre>` y la clave del servidor. **No hay otra forma de escribir en las tablas.** Detalle de tablas en [data-model.md](../data-model.md).

## Convenciones

- **Una llamada = una transacción.** Los bloqueos están dentro (research R2): categoría → equipo.
- Devuelven `jsonb`: `{ "ok": true, ... }` o `{ "ok": false, "error": "<codigo>" }`. Solo lanzan por errores inesperados. Los códigos son los de [api-publica.md](api-publica.md) más los que se citan aquí.
- `SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` solo a `service_role`.
- **Parámetros de tiempo: ninguno.** La base lee su reloj (`ahora_madrid()`); una Function no puede mentir sobre la hora.
- **Ninguna RPC recibe la IP en claro**, solo `p_ip_hash`.
- Los **hashes de códigos llegan ya calculados** (la base nunca ve un código de verificación).
- Los **valores normalizados llegan ya calculados** (`nombre_norm`, `identidad_norm`, `correo_norm`), con `normalizar.ts` en la Function (research R13). La base guarda el nombre tal cual y su versión normalizada, y los índices únicos actúan sobre esta.

## Públicas

| RPC | Entra | Sale / hace |
|---|---|---|
| `crear_equipo` | torneo, categoría, nombre, contacto (correo, teléfono, idioma), `clave_envio`; **si juvenil/sénior**: datos del capitán, casillas con textos renderizados y su versión | Bloquea la categoría y cuenta. Comprueba abiertas, cupo, nombre (único y no prohibido) y, si procede, jugador único. Genera código (muestreo con rechazo, reintento si choca) y dos tokens. Inserta equipo, y capitán + consentimientos + `consentimiento_imagen` / `lista_futuras_actividades` si marcó. Encola C1 (y C4). Devuelve `{ equipo, codigo, token_invitacion, token_gestion, reutilizado, correos: [ids] }` |
| `registrar_intento` | `ip_hash`, `accion` | Suma al contador de la ventana de 10 min y devuelve `{ permitido, intentos, reintentar_en }`. Se llama **antes** de resolver un código, de recuperar un enlace y de consultar el estado de una verificación |
| `resolver_acceso` | `token`, `codigo` o `token_reanudacion` | `{ equipo: { nombre, categoria }, formulario, admite, motivo? }`. No devuelve ni el código ni los tokens. Con `token_reanudacion`, solo si la verificación sigue viva y con < 48 h (si no, `enlace_no_valido`), y siempre `formulario: "tutor"` (FR-104) |
| `estado_verificacion` | `token_reanudacion` | **Solo lectura.** `{ estado, equipo: { nombre, categoria } }` con `estado` `pendiente` (fila en `verificacion` con < 48 h), `caducado` (fila con ≥ 48 h aún sin purgar, o `verificacion_cerrada` con ese motivo), `sustituido` o `verificado` (de `verificacion_cerrada`). Si el token no está en ninguna de las dos, `enlace_no_valido`. Nunca devuelve horas, correo ni nombres de personas (FR-104) |
| `inscribir_jugador_adulto` | equipo (por token o código), datos, casillas con textos, `clave_envio` | Bloquea el equipo, comprueba abiertas, cupo, categoría por año y jugador único; inserta `inscrito_pendiente_pago`, sus consentimientos y las filas de D; encola C4 |
| `inscribir_menor` | equipo (por token, código o `token_reanudacion` vivo, FR-104), tutor, menor, contacto 2, salud, casillas A1 a A7 con textos, `codigo_hash`, `clave_envio` | Bloquea por identidad del menor (`pg_advisory_xact_lock` sobre torneo + `identidad_norm`). Comprueba abiertas, categoría y jugador único **solo contra inscritos y pagados** (los pendientes no cuentan, FR-103). **No** comprueba el cupo (el menor aún no cuenta). Si hay un `pendiente_verificacion` con la misma `identidad_norm` en el torneo, en cualquier equipo, **lo borra** con todo lo suyo (cascada: tutor, salud, verificación, correos sin enviar) en la misma transacción y deja su `token_reanudacion` en `verificacion_cerrada` con motivo `sustituido`. El equipo se resuelve **antes** de ese borrado, así que el `token_reanudacion` del propio pendiente sirve para entrar. Inserta `pendiente_verificacion` + tutor + `verificacion` + `autorizacion_pendiente` (las siete casillas, marcadas o no, con su texto renderizado; la versión de la política, y la salud si se rellenó y A4 está marcada). **No inserta nada en `datos_salud`**: eso lo hace `verificar_inscripcion`. Encola C2. Devuelve `{ token_reanudacion, caduca_codigo, caduca_inscripcion, sustituida }` |
| `verificar_inscripcion` | `token_reanudacion`, `codigo_hash` | Ver abajo |
| `renovar_codigo` | `token_reanudacion`, `codigo_hash` | Comprueba 48 h y 1 por minuto; sustituye el hash, intentos a 0, caducidad +30 min; encola C2 |
| `panel_capitan` | `token_gestion` | Solo nombres y estados, estado del equipo y faltan/quedan |
| `recuperar_gestion` | `codigo`, `correo` | Si coinciden, encola C8; **siempre responde igual** |

### `verificar_inscripcion` en detalle (US11, US12)

Orden de comprobaciones, dentro de una transacción que bloquea primero el equipo y luego la verificación:

0. ¿No existe el `token_reanudacion` en `verificacion`? (borrada a las 48 h por la purga, o **sustituida** por un envío nuevo del mismo menor, FR-103) → `enlace_no_valido`. S6 ya lo sabe antes por `estado_verificacion`.
1. ¿Existe y han pasado ≥ 48 h? → borra la inscripción, anota el token en `verificacion_cerrada` (`caducado`) y devuelve `inscripcion_caducada`.
2. ¿Anulada (5 fallos)? → `codigo_anulado`. ¿Caducada (30 min)? → `codigo_caducado`.
3. ¿Hash distinto? → suma un intento, **lo confirma** y devuelve `codigo_incorrecto` con `intentos_restantes`; al quinto, anula.
4. Con el hash correcto, ¿el equipo está `completo`? → **borra al menor y a todo lo suyo** y devuelve `equipo_completo` (FR-051).
5. Si no: **inserta el `registro_autorizacion`** (con `jugador_id`, tutor, menor, equipo, las casillas y la versión de la privacidad copiadas de `autorizacion_pendiente`, y los tres datos de la verificación); **después**, si `autorizacion_pendiente.salud` tiene datos, crea la fila de `datos_salud` (el disparador encuentra ya el registro con A4); pasa el jugador a `inscrito_pendiente_pago` (si el índice de jugador único choca, devuelve `jugador_duplicado` y borra al menor; no debería pasar, porque solo hay un pendiente por menor y la categoría impide que sea adulto); crea `consentimiento_imagen` / `lista_futuras_actividades` si A6/A7; borra la `verificacion` y la `autorizacion_pendiente`; anota el token en `verificacion_cerrada` (`verificado`) y encola C5. Todo en la misma transacción.
Además, en cualquier paso:

- El borrado por equipo completo (paso 4) **no** deja rastro en `verificacion_cerrada`: después, el enlace da `enlace_no_valido`.
- **No se mira si las inscripciones siguen abiertas** (P-18).

Un disparador impide que un menor pase a `inscrito` si no existe su `registro_autorizacion` en la misma transacción, y otro impide crear `datos_salud` si ese registro no tiene A4 marcada. Por eso el registro se inserta antes que la salud y antes del cambio de estado.

En los pasos 1 y 4 (caducada o equipo completo) y en la sustitución de `inscribir_menor`, la `autorizacion_pendiente` se borra en cascada con el jugador: **no queda ninguna casilla ni ningún dato de salud** de quien no verificó.

## De administración

Todas reciben `p_webmaster` y **empiezan comprobando que está en `webmaster`** (si no, `no_autorizado`). Todas insertan su fila en `registro_administracion`.

| RPC | Hace |
|---|---|
| `admin_panel` | Devuelve el listado de [api-admin.md](api-admin.md) (el contacto solo con el filtro de pago pendiente) |
| `admin_detalle_jugador` | Jugador, tutor (DNI) y salud |
| `admin_marcar_pago` | Cambia estado y anota en `pago_historial`. Devuelve `enviar_confirmacion: true` **solo** si `confirmacion_enviada_en` pasó de nulo a fecha en esta llamada. Si hay confirmación, encola C6 o C7 |
| `admin_renombrar_equipo` | Mismas reglas que al crear |
| `admin_sacar_jugador` / `admin_borrar_equipo` | `DELETE` con cascada |
| `admin_cambiar_inscripciones` | `abrir` (con fecha opcional) o `cerrar` |
| `admin_borrar_datos_inscripcion` | Comprueba `ahora ≥ fecha_borrado_inscripciones` y la confirmación. Borra **todos los `equipo`** del torneo (la cascada lleva jugadores, tutores, salud, verificaciones, consentimientos, pagos, correos). **No toca** C ni D |
| `admin_borrar_registros_autorizacion` | Comprueba `ahora ≥ fecha_borrado_registros`. Levanta la inmutabilidad en la transacción, borra `registro_autorizacion` y `registro_administracion` del torneo y **inserta su propia anotación** |
| `admin_correos_fallidos` | Lista y deja reenviar |

## De tareas programadas

| RPC | Hace |
|---|---|
| `encolar_recordatorios` | Para las verificaciones con ≥ 24 h, sin verificar y sin recordatorio, **pone `recordatorio_enviado_en` y encola C3** en una sola sentencia (envío único). Devuelve cuántos |
| `reclamar_correos` | Devuelve hasta N correos `pendiente` o `fallido` con `proximo_intento_en` vencido y `reservado_hasta` vencido, con `FOR UPDATE SKIP LOCKED`, y los reserva unos minutos. Incluye lo necesario para construir el correo (destinatario, enlaces, concepto de pago) |
| `marcar_correo` | `{ id, resultado: ok \| error(código) }`. Sube intentos con espera creciente; a los 5, `fallido` definitivo |
| `avisos_borrado_vencidos` | Para cada tipo de borrado cuya fecha ya llegó y no consta en `aviso_borrado`, devuelve los correos de los webmasters (de `auth.users`). **No lo marca**: es el único sitio que lee `auth.users` |
| `marcar_aviso_borrado` | `{ tipo }`: anota en `aviso_borrado` que el aviso salió. La función programada la llama **después** de enviarlo; si el envío falla, en la siguiente pasada `avisos_borrado_vencidos` lo vuelve a devolver. El aviso no pasa por `correo_pendiente` |
| `purgar_caducados` | La que ejecuta `pg_cron` cada 5 min: borra las inscripciones pendientes con ≥ 48 h (y anota cada token en `verificacion_cerrada` con motivo `caducado`), los correos enviados de más de 7 días y las filas de `verificacion_cerrada` de más de 7 días |
| `purgar_intentos` | `pg_cron` cada 10 min: borra `intento_acceso` de más de 1 hora |

## Qué prueba pgTAP de este contrato
1. Ni `anon` ni `authenticated` pueden ejecutar ninguna función de `public` ni leer ninguna tabla de `inscripciones` (se recorre el catálogo).
2. Cada RPC de administración rechaza a un usuario que no está en `webmaster`.
3. `registro_autorizacion` y `registro_administracion` no admiten `UPDATE` ni `DELETE` ni con `service_role`.
4. Los dos borrados no funcionan antes de su fecha y, ya en fecha, dejan intacto lo que no les toca.
5. Con la concurrencia de [plan.md](../plan.md#estrategia-de-pruebas), los máximos no se superan.
6. Sustitución (FR-103): un segundo `inscribir_menor` del mismo menor, en el mismo equipo o en otro, deja **una sola** fila `pendiente_verificacion`; el `token_reanudacion` y el código anteriores devuelven `enlace_no_valido`; no queda tutor, `autorizacion_pendiente` (casillas y salud), verificación ni correo sin enviar del primero. Mientras está pendiente, `datos_salud` no tiene ninguna fila de ese menor; tras verificar, la tiene si dio salud con A4. Con el menor ya inscrito, `jugador_duplicado`. Dos envíos simultáneos dejan una sola fila.
7. Estado del enlace (FR-104): `estado_verificacion` devuelve `pendiente`, `caducado` (antes y después de la purga), `sustituido` y `verificado` en cada caso, y `enlace_no_valido` tras equipo completo, con un token inventado y a los 7 días del cierre. La respuesta no tiene más claves que `estado` y `equipo` (`nombre`, `categoria`). `verificacion_cerrada` no tiene ninguna columna con datos de personas. `resolver_acceso` con un `token_reanudacion` ya cerrado da `enlace_no_valido`.
