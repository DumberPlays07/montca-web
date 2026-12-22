# Modelo de datos y migraciones · Inscripciones del Torneo de Navidad

**Spec**: [spec.md](spec.md) · **Decisiones**: [research.md](research.md) R1, R2, R4, R5, R7, R8

Base: Supabase (Postgres, región UE). Todas las tablas están en el esquema **`inscripciones`**, que PostgREST no expone. Todas tienen **RLS activada, ninguna política** y todos los permisos revocados a `anon` y `authenticated`: solo el rol del servidor (`service_role`, a través de las RPC) las toca. La única relación pública es la vista `public.plazas_por_categoria`.

Los nombres siguen el criterio de la 001: tablas y columnas en `snake_case` y en castellano, sin tildes ni `ñ`.

---

## 1. Los cuatro grupos de datos, separados por cuándo se borran

El requisito más importante del modelo es que **borrar un grupo no se lleve por delante otro**. Por eso los grupos B, C y D **no tienen claves foráneas hacia el grupo A/B** (guardan copias de lo imprescindible), y el borrado de B es un `DELETE` con cascada que no alcanza a los demás.

| Grupo | Qué contiene | Se borra | Cómo |
|---|---|---|---|
| **A · Configuración** | `torneo`, `categoria_torneo`, `webmaster`, `termino_prohibido` | No se borra con el torneo | — |
| **B · Datos de inscripción** (T2, T3, T9) | `equipo`, `jugador`, `tutor`, `datos_salud`, `verificacion`, `autorizacion_pendiente`, `jugador_consentimiento`, `pago_historial`, `correo_pendiente` | **A las 48 h** (los menores sin verificar). **Desde el 03/04/2027** (todo lo demás), con el botón «Borrar datos de inscripción» | `DELETE FROM equipo` / `jugador` con `ON DELETE CASCADE` |
| **C · Registros conservados hasta 2028** (T4, T8) | `registro_autorizacion`, `registro_administracion` | **Desde el 03/01/2028**, con el botón «Borrar registros de autorización» | RPC de borrado que levanta la protección de inmutabilidad dentro de su transacción |
| **D · Listas con otra vida** (T5, T6) | `consentimiento_imagen`, `lista_futuras_actividades` | **No** con el torneo: mientras la persona no retire el consentimiento o no se dé de baja | A mano (fuera de esta feature, ver research R13) |
| *Técnicas* | `intento_acceso`, `aviso_borrado`, `verificacion_cerrada` | `intento_acceso`: a las 2 horas (hash de IP, máximo 24 h). `aviso_borrado`: no se borra (sin datos personales; sin él los avisos volverían a salir). `verificacion_cerrada`: a los 7 días, y antes si se borra el equipo | `pg_cron` / botón / cascada |

> **Lo que sobrevive al botón de 03/04/2027** (FR-082): los registros de autorización (C), los consentimientos de imagen vigentes y la lista de futuras actividades (D) y el registro de administración (C). Lo prueba un test de base de datos.
> **Lo que se borra el 03/04/2027 y es fácil olvidar**: los **equipos sin jugadores**, la lista de quién no puede salir en fotos (que no es una tabla: son los jugadores con `imagen_aceptada = false`, así que se borra con ellos), los datos de salud y el historial de pagos.

Las fechas **no están escritas en el código**: se calculan desde `torneo.ultimo_dia` (03/01/2027): inscripciones = +3 meses (03/04/2027), registros = +1 año (03/01/2028). Si cambia la fecha del torneo, cambian las dos (FR-086, caso límite «cambio de la fecha del torneo»).

---

## 2. Tipos

| Tipo | Valores |
|---|---|
| `estado_jugador` | `pendiente_verificacion`, `inscrito_pendiente_pago`, `pagado` |
| `estado_equipo` (**no se guarda**: lo devuelve la función `estado_equipo()`) | `creado`, `inscrito`, `completo` |
| `tipo_correo` | `C1`, `C2`, `C3`, `C4`, `C5`, `C6`, `C7`, `C8` (el aviso de borrado no pasa por la cola: ver `aviso_borrado`) |
| `estado_correo` | `pendiente`, `enviado`, `fallido` |
| `accion_admin` (las marcas de pago **no** van aquí: solo en `pago_historial`, FR-071) | `abrir_inscripciones`, `cerrar_inscripciones`, `renombrar_equipo`, `sacar_jugador`, `borrar_equipo`, `reenviar_correo`, `borrar_datos_inscripcion`, `borrar_registros_autorizacion` |
| `idioma` | `ca`, `es` |

El **estado de un jugador** solo cambia por estas vías (no hay otra): alta juvenil/sénior → `inscrito_pendiente_pago`; alta de tutor → `pendiente_verificacion`; verificación correcta → `inscrito_pendiente_pago`; webmaster → `pagado` ↔ `inscrito_pendiente_pago`. **Ninguna RPC puede pasar un menor a inscrito sin una verificación correcta** (constitución IV, SC-005); un test lo intenta por todos los caminos.

---

## 3. Grupo A · Configuración

### `torneo`
| Columna | Tipo | Notas |
|---|---|---|
| `id` | text PK | `id` del evento en el YAML: `torneig-nadal-2026` |
| `nombre` | text | El que escribe el webmaster para confirmar los borrados (FR-084): `nombre.ca` del YAML («Torneig de Nadal»), como en diseno.md |
| `ultimo_dia` | date | `2027-01-03`. De él salen todos los plazos de conservación |
| `cierre_automatico` | timestamptz | `2026-12-20 23:59:59+01`, del YAML |
| `cierre_efectivo` | timestamptz | Empieza igual que `cierre_automatico`. Lo cambia el webmaster al reabrir con otra fecha |
| `cerrada_a_mano` | boolean | **Empieza en `true`**: la web se abre con el botón de HU-16 |
| `importe_centimos` | integer | `1000`, de `precio.importeCentimos` del YAML |
| `actualizado_en` | timestamptz | |

Función `inscripciones_abiertas(torneo)` = `NOT cerrada_a_mano AND ahora < cierre_efectivo`. **Es lo único que decide si se acepta una inscripción**; no hay ningún proceso que "cierre".
Funciones `fecha_borrado_inscripciones(torneo)` y `fecha_borrado_registros(torneo)` devuelven `ultimo_dia + 3 meses` y `ultimo_dia + 1 año`, a las 00:00 de Madrid.

### `categoria_torneo`
`torneo` + `categoria` (PK compuesta, los `id` del YAML: `infantil-cadet`, `juvenil-senior`), `max_equipos`, `min_jugadores`, `max_jugadores`, `anio_nacimiento_desde` (nullable), `anio_nacimiento_hasta` (nullable). Valores: infantil/cadete 6 / 5 / 10, años 2011 a 2014; juvenil/sénior 8 / 5 / 12, años hasta 2010 (hasta el 20/12/2026, 8 y 6 equipos). Se **siembra desde el YAML** con un script (`scripts/sembrar-torneo`), nunca a mano: los años salen de `anioNacimientoDesde` y `anioNacimientoHasta` de cada categoría, y el importe de `torneo`, de `precio.importeCentimos` (research R11); un test compara el YAML con la semilla. Esta fila es la que se bloquea para contar plazas (research R2).

### `webmaster`
`usuario_id` uuid PK → `auth.users(id) ON DELETE CASCADE`, `alta_en`. Lista de permitidos: estar en Supabase Auth no basta.

### `termino_prohibido`
`termino_norm` text PK, `modo` (`palabra` o `contiene`). Vacía hasta que Montca dé la lista (research, O1).

---

## 4. Grupo B · Datos de inscripción

### `equipo`
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `torneo`, `categoria` | FK → `categoria_torneo` | La categoría la fija el capitán y **no cambia** (sin `UPDATE` posible: un disparador lo impide) |
| `nombre` | text | Se guarda tal cual lo escribió (tildes, `ñ`, comillas) |
| `nombre_norm` | text | Minúsculas, sin tildes, espacios colapsados. Lo calcula la Function con `normalizar.ts` y llega a la RPC (research R13) |
| `codigo` | char(6) | `^[0-9]{6}$`, **único** |
| `token_invitacion`, `token_gestion` | text | 128 bits en base64url, únicos y distintos |
| `contacto_correo`, `contacto_telefono` | text | El del capitán juvenil/sénior o el del tutor del capitán infantil/cadete |
| `idioma` | `idioma` | Para el idioma de los correos |
| `clave_envio` | uuid, único | Contra el doble envío (FR-018) |
| `creado_en` | timestamptz | |

Restricciones: **único `(torneo, nombre_norm)`**; único `(codigo)`; `CHECK` de formato del código y de que los dos tokens difieren.
**Un equipo ocupa plaza desde que se crea** (RN-19) y la libera al borrarse (el recuento es en vivo).

### `jugador`
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `equipo_id` | uuid FK → `equipo` `ON DELETE CASCADE` | |
| `torneo` | text | Desnormalizado para poder hacer únicos los índices por torneo |
| `nombre_completo` | text | Nombre y apellidos |
| `fecha_nacimiento` | date | Siempre dentro de los años de la categoría del equipo (RPC y `CHECK` por disparador) |
| `identidad_norm` | text | `nombre normalizado + '|' + fecha_nacimiento`. Como `correo_norm`, lo calcula la Function |
| `correo`, `telefono` | text | Solo juvenil/sénior. **Nulos en infantil/cadete** (el menor no tiene contacto propio) |
| `correo_norm` | text | Para el índice único (solo juvenil/sénior) |
| `contacto_emergencia_nombre`, `contacto_emergencia_telefono` | text | Opcionales. En infantil/cadete, el teléfono del tutor es el contacto por defecto y el segundo contacto va en `tutor` |
| `es_capitan` | boolean | Solo el capitán juvenil/sénior. El capitán infantil/cadete no tiene fila hasta que su tutor lo inscribe, y entonces no se marca |
| `estado` | `estado_jugador` | |
| `imagen_aceptada` | boolean | De la casilla de imagen (en los menores se pone al verificar, desde `autorizacion_pendiente`). **Es la «lista de quién no puede salir»** (T5, FR-108): los `false` de jugadores inscritos o pagados |
| `confirmacion_enviada_en` | timestamptz | Marca el envío único de C6/C7 (FR-063) |
| `idioma`, `clave_envio` | | Idem equipo |
| `creado_en`, `pagado_en`, `pagado_por` | | `pagado_por` → webmaster (uuid, sin FK, para poder borrar al usuario) |

Restricciones e índices:
- **Único `(torneo, identidad_norm)` donde `estado <> 'pendiente_verificacion'`** → «mismo jugador en otro equipo» (FR-004). Los menores pendientes **no cuentan** (FR-103).
- **Único `(torneo, identidad_norm)` donde `estado = 'pendiente_verificacion'`** → como mucho una inscripción pendiente por menor. `inscribir_menor` borra la anterior antes de insertar la nueva (sustitución, FR-103) bajo un bloqueo por identidad, así que este índice solo salta ante un error de programación.
- **Único `(torneo, correo_norm)` donde `correo_norm` no es nulo** → misma persona por correo en juvenil/sénior (research O4).
- Índice `(equipo_id, estado)` para contar contables.
- *Contable* = `estado IN ('inscrito_pendiente_pago','pagado')`. `pendiente_verificacion` **no cuenta** (FR-006).
- `CHECK`: un menor (sin `correo`) no puede estar en `pagado` ni en `inscrito` sin pasar por la RPC de verificación. Se refuerza con un disparador que exige que exista el registro de autorización para el paso a `inscrito` de un menor.

### `tutor`
`jugador_id` uuid PK/FK → `jugador` `ON DELETE CASCADE` (**una fila por menor**), `nombre_completo`, `dni` (normalizado en mayúsculas, validado), `fecha_nacimiento` (mayor de 18 años, `CHECK`), `correo`, `telefono`, `relacion` (`padre`, `madre`, `tutor_legal`), `contacto2_nombre`, `contacto2_telefono`, `contacto2_relacion` (los tres juntos o ninguno).

### `datos_salud`
`jugador_id` uuid PK/FK → `jugador` `ON DELETE CASCADE`, `alergias`, `lesiones`, `enfermedad`, `medicacion`, `observaciones` (todos texto, nulos si no se dieron). **`CHECK`: al menos un campo no nulo** (si no hay nada, no hay fila: FR-040). Disparador: solo se inserta si el registro de autorización del jugador (`registro_autorizacion.jugador_id`) incluye A4 marcada; **la RPC lo comprueba también** y devuelve `salud_sin_consentimiento`.

**Solo tiene filas de menores ya verificados.** Mientras la inscripción está pendiente, los datos de salud esperan en `autorizacion_pendiente`; `verificar_inscripcion` crea en la misma transacción el registro de autorización (con A4) y, después, la fila de `datos_salud`. Así el disparador funciona sin cambiar su lógica y ningún dato de salud llega a esta tabla sin una autorización verificada.

### `verificacion`
| Columna | Notas |
|---|---|
| `jugador_id` | PK/FK `ON DELETE CASCADE` (una verificación viva por menor) |
| `token_reanudacion` | Único. Para volver desde el correo (FR-048) |
| `codigo_hash` | HMAC-SHA-256 del código (research R4). **Nunca el código** |
| `enviado_en`, `caduca_en` | `enviado_en` = **primer** envío de código (no cambia al reenviar); `caduca_en` = `ultimo_envio_en + 30 min`. Las 24 h y las 48 h **no** cuentan desde aquí, sino desde `jugador.creado_en` (envío del formulario, FR-049, FR-050) |
| `intentos` | Intentos del código vivo. Se anula al llegar a 5 (`anulado_en`) |
| `codigos_enviados` | Códigos enviados a esta inscripción, del 1 al 5 (`CHECK`). El sexto envío se rechaza (FR-107) |
| `intentos_totales` | Intentos de todos los códigos, del 0 al 25 (`CHECK`). No se pone a 0 al reenviar |
| `bloqueada_en` | Se pone al superar 5 envíos o 25 intentos: desde entonces no se admiten más códigos ni intentos hasta que la inscripción caduca o se sustituye (FR-107) |
| `ultimo_envio_en` | **Último** envío de código: para el límite de 1 por minuto y la caducidad de 30 min |
| `recordatorio_enviado_en` | Envío único de C3 |

Al verificar con éxito, **estos hechos se copian al registro de autorización** (enviado, verificado, intentos) y la fila se borra.

### `autorizacion_pendiente`
Lo que el tutor ha enviado y todavía no vale porque no ha verificado. **Una fila por menor pendiente.**

| Columna | Notas |
|---|---|
| `jugador_id` | PK/FK → `jugador` `ON DELETE CASCADE` |
| `casillas` | JSON con las siete casillas A1 a A7, **marcadas o no**, con la misma forma que `registro_autorizacion.casillas`: `{codigo, id_texto, idioma, texto (renderizado completo), sha256, obligatoria, aceptada, en}` |
| `version_privacidad` | Identificador de la versión de la política que vio el tutor (`privacidad-v1`) |
| `salud` | JSON con los cinco campos de salud (`alergias`, `lesiones`, `enfermedad`, `medicacion`, `observaciones`), o nulo si no se rellenó ninguno. Solo puede tener valor si A4 está aceptada en `casillas` (`CHECK` y RPC) |

La crea `inscribir_menor` en la misma transacción que el jugador pendiente. `verificar_inscripcion` la lee, pasa las casillas y la versión al `registro_autorizacion`, crea `datos_salud` si hay salud y la borra. Si la inscripción caduca (48 h), se sustituye (FR-103) o se borra por equipo completo (FR-051), **desaparece en cascada con el jugador**, con las casillas y la salud. Ningún listado ni RPC de administración la devuelve.

### `jugador_consentimiento`
Una fila por casilla de un adulto: `jugador_id` FK `ON DELETE CASCADE`, `codigo` (`normas`, `aptitud`, `proteccion_datos`, `imagen`, `info_actividades`), `id_texto` (con versión e idioma), `idioma`, `texto` (renderizado completo), `sha256`, `obligatoria`, `aceptada`, `en` ([textos-legales.md](contracts/textos-legales.md), «Cómo se guarda», punto 3). **Es la prueba de los adultos** (FR-056) y se borra con el jugador el 03/04/2027. La prueba de los menores es el registro de autorización (grupo C); mientras están pendientes, sus casillas están en `autorizacion_pendiente`.

### `pago_historial`
`id`, `jugador_id` FK `ON DELETE CASCADE`, `pagado` (boolean), `webmaster_id` (uuid), `en`. Solo se inserta (cada marcar/desmarcar, FR-066). El estado actual está en `jugador.estado`.

### `correo_pendiente`
`id`, `tipo`, `equipo_id` y `jugador_id` (FKs `ON DELETE CASCADE`, una de las dos), `estado`, `intentos`, `proximo_intento_en`, `reservado_hasta` (la reserva evita que el reintento pise un envío en curso), `error` (código del proveedor, sin texto libre), `creado_en`, `enviado_en`. **Sin ningún dato personal** (research R7). Los avisos de borrado a los webmasters no se enlazan a un equipo: se controlan con `aviso_borrado`.

---

## 5. Grupo C · Registros conservados

### `registro_autorizacion` (HU-10, T4)
**Inmutable.** Lo crea la RPC de verificación correcta, en la misma transacción que inscribe al menor.

| Columna | Contenido |
|---|---|
| `id`, `torneo` | `torneo` es texto sin FK |
| `jugador_id` | uuid **sin FK** (el jugador se borra el 03/04/2027 y el registro sigue). Solo sirve para que los disparadores de `jugador` y `datos_salud` encuentren el registro de su menor en la misma transacción; no es un dato personal |
| `tutor_nombre`, `tutor_correo_verificado` | Copiados. **Sin el DNI**: solo está en `tutor` (T3) y se borra el 03/04/2027 |
| `menor_nombre`, `menor_fecha_nacimiento`, `equipo_nombre`, `categoria` | **Copiados** (no hay FK: el equipo se borra el 03/04/2027) |
| `autorizado_en` | timestamptz (con zona) |
| `version_privacidad` | Identificador de versión de `docs/legal/privacidad.md` (`privacidad-v1`), copiado de `autorizacion_pendiente` |
| `casillas` | JSON: por cada A1 a A7, `{codigo, id_texto, idioma, texto (renderizado completo), sha256, obligatoria, aceptada, en}`. **Incluye las no marcadas**. Se copia tal cual de `autorizacion_pendiente`: es lo que el tutor vio al enviar |
| `salud_declarada` | boolean (si se dieron datos de salud; **no** el contenido) |
| `verificacion_enviada_en`, `verificada_en`, `verificacion_intentos` | Los tres datos de la verificación |

Inmutabilidad: un disparador `BEFORE UPDATE OR DELETE` lanza una excepción **salvo** que la transacción haya activado el interruptor local de borrado, que solo activa la RPC `admin_borrar_registros_autorizacion` tras comprobar fecha y webmaster. Los disparadores se aplican también a `service_role`, así que **ni siquiera la clave del servidor puede editar o borrar un registro por otra vía** (FR-054; lo prueba pgTAP).

### `registro_administracion` (T8)
`id`, `torneo`, `accion`, `webmaster_id`, `en`, `detalle` (JSON mínimo: solo identificadores, nunca nombres de personas ni datos borrados; las marcas de pago no se anotan aquí). Mismo disparador de inmutabilidad. El borrado del 03/01/2028 lo vacía **y a continuación inserta su propia anotación**.

---

## 6. Grupo D · Listas con otra vida

### `consentimiento_imagen` (T5)
`id`, `torneo`, `persona_nombre`, `contacto_correo` (el del jugador adulto o el del tutor), `es_menor`, `id_texto`, `aceptado_en`. Una fila **solo si la casilla se marcó**. Es lo mínimo para poder atender una retirada. Sin FK al jugador, así sobrevive al botón de 03/04/2027 (FR-082).

### `lista_futuras_actividades` (T6)
`id`, `nombre` (el del jugador adulto o, si es menor, el de su tutor, que es quien marca la casilla), `correo` (el del jugador o el del tutor), `idioma`, `id_texto`, `aceptado_en`, `token_baja` (único). Una fila solo si se marcó la casilla; sin FK. El envío de esa información **no** es de esta spec.

---

## 7. Tablas técnicas

- **`intento_acceso`**: `ip_hash`, `accion` y su límite: `codigo_equipo` (10 / 10 min), `estado_verificacion` (10 / 10 min), `recuperar_gestion` (5 / 10 min), `crear_equipo` (3 / 1 h), `formulario_tutor` (10 / 1 h), `verificar_codigo` (20 / 10 min), `reenviar_codigo` (10 / 1 h) y `sesion_admin` (5 / 10 min); `ventana` (inicio de la ventana de la acción: 10 min o 1 h), `contador`; PK `(ip_hash, accion, ventana)`. `pg_cron` cada 10 min borra lo de más de 2 h (como máximo 24 h, FR-028).
- **`aviso_borrado`**: `torneo`, `tipo` (`inscripciones`, `registros`), `enviado_en`; PK `(torneo, tipo)`. Marca que el aviso del día de la fecha ya salió (se envía una vez, FR-081). La escribe `marcar_aviso_borrado` **después** de enviar el correo, así que un envío fallido se repite en la siguiente pasada de la función programada sin pasar por `correo_pendiente`. No la borra ningún botón: no tiene datos personales y, sin ella, los avisos volverían a salir.
- **`verificacion_cerrada`** (FR-104): rastro mínimo de un enlace de verificación que ya no está vivo, para que S6 diga qué pasó en vez de «enlace no válido». `token_reanudacion` (PK), `equipo_id` FK → `equipo` `ON DELETE CASCADE` (para dar nombre y categoría), `motivo` (`caducado`, `sustituido`, `verificado`), `cerrado_en`. **Ninguna columna de personas**: ni el menor, ni el tutor, ni su correo, ni `jugador_id`. La escriben `purgar_caducados` y `verificar_inscripcion` (`caducado`), `inscribir_menor` (`sustituido`) y `verificar_inscripcion` (`verificado`); el borrado por equipo completo (FR-051) no la escribe. `purgar_caducados` borra las filas de más de 7 días.

---

## 8. Funciones de Postgres

**Interfaz completa de las RPC** en [contracts/rpc-base-de-datos.md](contracts/rpc-base-de-datos.md). Aquí, la agrupación y los principios:

- **Públicas** (las llama una Function con la clave del servidor): `crear_equipo`, `resolver_acceso`, `inscribir_jugador_adulto`, `inscribir_menor`, `verificar_inscripcion`, `renovar_codigo`, `estado_verificacion`, `panel_capitan`, `recuperar_gestion`, `registrar_intento`.
- **De administración** (llevan el `webmaster_id` que la Function ya validó; **cada una vuelve a comprobar que está en `webmaster`**): `admin_panel`, `admin_detalle_jugador` (con salud), `admin_marcar_pago`, `admin_renombrar_equipo`, `admin_sacar_jugador`, `admin_borrar_equipo`, `admin_cambiar_inscripciones`, `admin_borrar_datos_inscripcion`, `admin_borrar_registros_autorizacion`, `admin_correos_fallidos`.
- **De tareas** (las llama la función programada): `reclamar_correos`, `marcar_correo`, `encolar_recordatorios`, `avisos_borrado_vencidos`, `marcar_aviso_borrado`.
- **Internas** (nadie las llama de fuera): `estado_equipo`, `inscripciones_abiertas`, `ahora_madrid`, `purgar_caducados` (la que ejecuta `pg_cron`), los disparadores.

Principios:
1. **Un cambio de negocio, una RPC, una transacción** (research R1, R2). Las llamadas de apoyo van aparte a propósito: `registrar_intento` (para que el contador no se deshaga si la RPC falla) y `marcar_correo`.
2. **Las RPC devuelven un `jsonb` `{ok: true, ...}` o `{ok: false, error: '<codigo>'}`**; solo lanzan ante un error inesperado. Es necesario para que un intento de código fallido se *confirme* (si lanzase, se desharía el contador).
3. Todas hacen `SET search_path = ''` y nombran los objetos completos; todas son `SECURITY DEFINER` con propietario sin privilegios extra, `EXECUTE` solo a `service_role`.
4. **Todo el tiempo se lee de `ahora_madrid()`**, que es `now()`. Los tests no falsean el reloj: mueven fechas de los datos (por ejemplo, `creado_en` 25 horas atrás o `cierre_efectivo` en el pasado).

---

## 9. Migraciones

Se aplican con la CLI de Supabase (`supabase/migrations/`), numeradas por fecha, y se **prueban siempre sobre una base vacía** (`supabase db reset`), como pide CLAUDE.md §5. Una migración por intención, para que cada una sea revisable:

| # | Archivo | Contenido |
|---|---|---|
| 1 | `…_base_y_configuracion.sql` | Extensiones (`pgcrypto`, `pg_cron`), esquema `inscripciones`, tipos, `torneo`, `categoria_torneo`, `webmaster`, `termino_prohibido`; privilegios por defecto cerrados (nada de `EXECUTE` ni `SELECT` automáticos a `anon`/`authenticated`) |
| 2 | `…_datos_de_inscripcion.sql` | `equipo`, `jugador`, `tutor`, `datos_salud`, `verificacion`, `autorizacion_pendiente`, `jugador_consentimiento`, `pago_historial`, `correo_pendiente`; índices únicos; disparadores; RLS activada sin políticas |
| 3 | `…_registros_conservados.sql` | `registro_autorizacion`, `registro_administracion`, disparadores de inmutabilidad, `consentimiento_imagen`, `lista_futuras_actividades`, tablas técnicas |
| 4 | `…_rpc_publicas.sql` | Funciones de acceso, alta, verificación y panel del capitán |
| 5 | `…_rpc_administracion.sql` | Funciones del panel de webmaster y de los dos borrados |
| 6 | `…_rpc_tareas.sql` | Cola de correos, recordatorios y avisos; `purgar_caducados` |
| 7 | `…_vista_publica_y_cierre.sql` | Vista `plazas_por_categoria` y sus permisos, y **comprobación final de privilegios** |
| 8 | `…_programacion_cron.sql` | `cron.schedule` de `purgar_caducados` (cada 5 min) y de la purga de IPs (cada 10 min) |

- `supabase/seed.sql` (solo desarrollo local, **nunca producción**): el torneo de prueba, términos ofensivos de ejemplo y un webmaster local. La semilla real del torneo la produce el script desde el YAML.
- **Revertir**: son migraciones hacia adelante (el estilo de Supabase). Una equivocación se corrige con otra migración; antes de abrir las inscripciones no hay datos reales, y después **no se cambia el esquema sin avisar** (CLAUDE.md §1: es el error caro).
- **Pruebas** (`supabase/tests/`, pgTAP): permisos, restricciones, inmutabilidad, límites y borrados. Ver [plan.md](plan.md#estrategia-de-pruebas).

---

## 10. Transiciones y reglas que viven en la base

```
Menor:   (formulario del tutor) ──► pendiente_verificacion ──[código correcto ≤30 min, <5 fallos,
                                     equipo no completo, ≤48 h]──► inscrito_pendiente_pago ◄──► pagado
                                              │ 24 h: C3 (una vez)
                                              ├ 48 h: se borra todo (pg_cron + salvaguarda al leer)
                                              └ envío nuevo del mismo menor: se borra todo y lo
                                                sustituye el nuevo pendiente (FR-103)

Adulto:  (formulario) ───────────────► inscrito_pendiente_pago ◄──► pagado

Equipo (calculado):  creado (<5 contables) → inscrito (≥5, <máx.) → completo (=máx.) ; baja si sale un jugador
Inscripciones:       abiertas = no cerrada a mano  Y  ahora < cierre_efectivo
```

| Regla | Dónde se impone |
|---|---|
| Categoría por año de nacimiento; 2015 o después sin categoría | RPC (y la Function antes de llamar, para dar el mensaje) |
| Plazas, jugadores por equipo | Bloqueo de fila + recuento en la RPC |
| Jugador único (solo inscritos y pagados), nombre único, código único | Índices únicos |
| Un solo pendiente por menor; el envío nuevo sustituye al anterior (FR-103) | `inscribir_menor` (bloqueo por identidad + borrado) + índice único parcial |
| Datos de salud solo con A4 y solo si se rellenó algo | RPC + `CHECK` + disparador. Mientras la inscripción está pendiente, en `autorizacion_pendiente.salud`; pasan a `datos_salud` solo al verificar |
| Casillas del menor pendiente con su texto exacto | `autorizacion_pendiente.casillas`; pasan al registro al verificar y se borran con la inscripción si caduca o se sustituye |
| Menor inscrito solo con verificación | RPC + disparador |
| Verificación tras el cierre dentro de 48 h (P-18) | `verificar_inscripcion` no comprueba el cierre, sí las 48 h y que el equipo no esté completo |
| Verificación con equipo completo: no se inscribe y **se borran los datos** | `verificar_inscripcion` |
| Borrados por fecha | RPC de borrado compara con `fecha_borrado_*()`; el botón también se deshabilita en el panel |
| El borrado de registros exige el de inscripciones | `admin_borrar_registros_autorizacion` comprueba su anotación |
| Registros inmutables | Disparador |
| Fecha de nacimiento del capitán infantil/cadete | **No llega a la base**: la Function solo manda la categoría resultante |

---

## 11. Datos que salen de la web

| Salida | Qué contiene | Quién |
|---|---|---|
| `plazas_por_categoria` | Recuento por categoría y los dos campos globales | Cualquiera |
| Respuesta de `acceso` | Nombre del equipo, categoría y si admite jugadores | Quien tenga el enlace o el código |
| Panel del capitán | Nombres de jugadores y su estado | Quien tenga el token de gestión |
| Panel de webmaster | Todo, incluidos DNI y salud (esta, solo en el detalle) | Webmaster con sesión |
| Correos C1 a C8 | Lo de sus plantillas ([contracts/correos.md](contracts/correos.md)) | El destinatario |
