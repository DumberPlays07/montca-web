-- Migración 4: Funciones internas y RPC públicas (las llama una Function con la clave del servidor).
-- Spec 002 (inscripciones del torneo), data-model.md §3, §8 y §9.
--
-- Esta migración se va completando historia a historia (tasks.md). Ahora solo lleva
-- las funciones internas de T010; las RPC públicas llegan con cada historia.
--
-- Las funciones internas viven en el esquema `inscripciones`, que PostgREST no expone:
-- nadie puede llamarlas desde fuera. Las RPC públicas irán en `public`, que es el
-- esquema que sí se expone, y solo con EXECUTE para service_role.
--
-- Todas: SECURITY DEFINER, search_path vacío y EXECUTE solo para service_role.
-- Las RPC devolverán jsonb {ok: true, ...} o {ok: false, error}; estas internas
-- devuelven el tipo natural de lo que calculan (un booleano, un texto, una fecha),
-- porque las usan otras funciones SQL y la vista pública.

-- Todo el tiempo sale de aquí: los tests no falsean el reloj, mueven fechas de los
-- datos (data-model §8, principio 4).
create function inscripciones.ahora_madrid()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select now();
$$;

-- Es lo único que decide si se acepta una inscripción; ningún proceso «cierra».
-- OJO: la vista public.plazas_por_categoria (migración 7) repite esta regla escrita a
-- mano. Si se cambia aquí, hay que cambiarla allí; lo comprueba
-- supabase/tests/04_coherencia_vista.test.sql.
create function inscripciones.inscripciones_abiertas(p_torneo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select not t.cerrada_a_mano and inscripciones.ahora_madrid() < t.cierre_efectivo
       from inscripciones.torneo t
      where t.id = p_torneo),
    false);
$$;

-- creado (menos del mínimo de la categoría) → inscrito → completo (el máximo).
-- Cuentan los jugadores inscrito_pendiente_pago y pagado; los pendientes de
-- verificación no (FR-006). No se guarda: así nunca queda desfasado (RN-19).
-- Devuelve null si el equipo no existe.
create function inscripciones.estado_equipo(p_equipo uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when c.contables >= c.max_jugadores then 'completo'
           when c.contables >= c.min_jugadores then 'inscrito'
           else 'creado'
         end
    from (
      select ct.max_jugadores,
             ct.min_jugadores,
             (select count(*)
                from inscripciones.jugador j
               where j.equipo_id = e.id
                 and j.estado in ('inscrito_pendiente_pago', 'pagado')) as contables
        from inscripciones.equipo e
        join inscripciones.categoria_torneo ct
          on ct.torneo = e.torneo and ct.categoria = e.categoria
       where e.id = p_equipo
    ) c;
$$;

-- Las fechas no están escritas en el código: salen de torneo.ultimo_dia (FR-086).
-- A las 00:00 de Madrid del día que toca.
create function inscripciones.fecha_borrado_inscripciones(p_torneo text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select ((t.ultimo_dia + interval '3 months')::date)::timestamp at time zone 'Europe/Madrid'
    from inscripciones.torneo t
   where t.id = p_torneo;
$$;

create function inscripciones.fecha_borrado_registros(p_torneo text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select ((t.ultimo_dia + interval '1 year')::date)::timestamp at time zone 'Europe/Madrid'
    from inscripciones.torneo t
   where t.id = p_torneo;
$$;

-- Código de equipo de 6 cifras, de 000000 a 999999, todos con la misma probabilidad.
-- Muestreo con rechazo: se toman 4 bytes (0 a 2^32 - 1) y se descartan los valores
-- que no caben en un múltiplo exacto de 10^6; así no hay sesgo de módulo (research R4).
-- No comprueba si ya existe: lo hace el índice único, y crear_equipo reintenta.
create function inscripciones.generar_codigo_equipo()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_rango constant bigint := 1000000;
  -- Mayor múltiplo de 10^6 que cabe en 2^32: por debajo de él no hay sesgo.
  c_limite constant bigint := (4294967296 / c_rango) * c_rango;
  v_bytes bytea;
  v_valor bigint;
begin
  loop
    v_bytes := extensions.gen_random_bytes(4);
    v_valor := (get_byte(v_bytes, 0)::bigint << 24)
             + (get_byte(v_bytes, 1)::bigint << 16)
             + (get_byte(v_bytes, 2)::bigint << 8)
             +  get_byte(v_bytes, 3)::bigint;
    if v_valor < c_limite then
      return lpad((v_valor % c_rango)::text, 6, '0');
    end if;
  end loop;
end;
$$;

-- Token de 128 bits (16 bytes aleatorios) en base64url, sin relleno: 22 caracteres.
create function inscripciones.generar_token()
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select translate(
           rtrim(encode(extensions.gen_random_bytes(16), 'base64'), '='),
           '+/', '-_');
$$;

-- Las casillas obligatorias de un formulario (FR-033, FR-039): todas las de `p_obligatorias` presentes y aceptadas,
-- y ninguna marcada como obligatoria sin aceptar. La lista la pone cada RPC (adultos y menores no exigen las
-- mismas): con una lista de casillas vacía no hay ninguna «obligatoria sin marcar» que encontrar, y no se puede
-- dejar pasar. Lo que no sea una lista (o no venga) es false; el `case` evita recorrerlo.
-- Sin SECURITY DEFINER, a diferencia de las demás: solo lee sus argumentos y no necesita privilegios de nadie.
create function inscripciones.casillas_obligatorias_aceptadas(p_casillas jsonb, p_obligatorias text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_casillas) = 'array' then
    not exists (
      select 1
        from jsonb_array_elements(p_casillas) c
       where (c ->> 'obligatoria')::boolean and not (c ->> 'aceptada')::boolean)
    and not exists (
      select 1
        from unnest(p_obligatorias) o (codigo)
       where not exists (
         select 1
           from jsonb_array_elements(p_casillas) c
          where c ->> 'codigo' = o.codigo and (c ->> 'aceptada')::boolean))
  else false end;
$$;

-- El filtro de nombres de equipo (FR-010): «palabra» busca la palabra entera; «contiene», el término dentro de
-- cualquier palabra. El nombre llega normalizado (minúsculas, sin tildes). Lo usan crear_equipo y
-- admin_renombrar_equipo, para que las reglas sean las mismas.
create function inscripciones.nombre_ofensivo(p_nombre_norm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from inscripciones.termino_prohibido t,
           (select ' ' || btrim(regexp_replace(p_nombre_norm, '[^[:alnum:]]+', ' ', 'g')) || ' ' as limpio) n
     where (t.modo = 'palabra' and position(' ' || t.termino_norm || ' ' in n.limpio) > 0)
        or (t.modo = 'contiene' and position(t.termino_norm in p_nombre_norm) > 0));
$$;

-- Solo service_role las ejecuta (data-model §8, principio 3).
revoke all on function inscripciones.nombre_ofensivo(text) from public, anon, authenticated;
revoke all on function inscripciones.ahora_madrid() from public, anon, authenticated;
revoke all on function inscripciones.inscripciones_abiertas(text) from public, anon, authenticated;
revoke all on function inscripciones.estado_equipo(uuid) from public, anon, authenticated;
revoke all on function inscripciones.fecha_borrado_inscripciones(text) from public, anon, authenticated;
revoke all on function inscripciones.fecha_borrado_registros(text) from public, anon, authenticated;
revoke all on function inscripciones.generar_codigo_equipo() from public, anon, authenticated;
revoke all on function inscripciones.generar_token() from public, anon, authenticated;
revoke all on function inscripciones.casillas_obligatorias_aceptadas(jsonb, text[]) from public, anon, authenticated;

grant execute on function inscripciones.nombre_ofensivo(text) to service_role;
grant execute on function inscripciones.ahora_madrid() to service_role;
grant execute on function inscripciones.inscripciones_abiertas(text) to service_role;
grant execute on function inscripciones.estado_equipo(uuid) to service_role;
grant execute on function inscripciones.fecha_borrado_inscripciones(text) to service_role;
grant execute on function inscripciones.fecha_borrado_registros(text) to service_role;
grant execute on function inscripciones.generar_codigo_equipo() to service_role;
grant execute on function inscripciones.generar_token() to service_role;
grant execute on function inscripciones.casillas_obligatorias_aceptadas(jsonb, text[]) to service_role;

-- ---------------------------------------------------------------------------
-- registrar_intento (T037, data-model §7, research R4)
-- ---------------------------------------------------------------------------
-- Límite de intentos por IP (su HMAC, nunca la IP) y acción, en ventanas fijas. La usan US1,
-- US6, US9, US11 y US14; por eso vive en la base y no en una Function (FR-028, FR-106,
-- FR-107, FR-109).
--
-- Con `p_contar` (por defecto) suma 1 al contador de la ventana de la acción de forma atómica
-- (`INSERT ... ON CONFLICT DO UPDATE`: dos llamadas a la vez no pierden ninguna cuenta) y deja
-- pasar mientras el contador no supere el límite: con límite 10, el intento 11 es el primero
-- que se rechaza. Sin `p_contar` solo consulta, sin escribir: deja pasar mientras los intentos
-- ya contados sean menos que el límite. `crear_equipo` y `inscribir_menor` consultan antes y
-- cuentan después solo si el alta es nueva, para que un doble clic no gaste el límite (FR-106).
--
-- Devuelve {ok, permitido, intentos, reintentar_en}; `reintentar_en` son los segundos que
-- faltan para que empiece la ventana siguiente. Una acción desconocida o un `ip_hash` vacío
-- devuelven {ok: false, error}, no lanzan: así una Function nunca cuenta «sin IP».
create function public.registrar_intento(
  p_ip_hash text,
  p_accion text,
  p_contar boolean default true
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_limite   integer;
  v_segundos integer;
  v_ahora    timestamptz := inscripciones.ahora_madrid();
  v_ventana  timestamptz;
  v_intentos integer;
  v_cuenta   boolean := coalesce(p_contar, true);
begin
  if p_ip_hash is null or btrim(p_ip_hash) = '' then
    return jsonb_build_object('ok', false, 'error', 'ip_hash_vacio');
  end if;

  -- Límite y duración de la ventana de cada acción (data-model §7).
  select l.limite, l.segundos
    into v_limite, v_segundos
    from (values
           ('codigo_equipo',       10,  600),
           ('estado_verificacion', 10,  600),
           ('recuperar_gestion',    5,  600),
           ('crear_equipo',         3, 3600),
           ('formulario_tutor',    10, 3600),
           ('verificar_codigo',    20,  600),
           ('reenviar_codigo',     10, 3600),
           ('sesion_admin',         5,  600)
         ) as l (accion, limite, segundos)
   where l.accion = p_accion;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'accion_desconocida');
  end if;

  -- Ventana fija: el inicio del tramo de `v_segundos` en el que cae ahora.
  v_ventana := to_timestamp(floor(extract(epoch from v_ahora) / v_segundos) * v_segundos);

  if v_cuenta then
    insert into inscripciones.intento_acceso as i (ip_hash, accion, ventana, contador)
    values (p_ip_hash, p_accion, v_ventana, 1)
    on conflict (ip_hash, accion, ventana)
      do update set contador = i.contador + 1
    returning i.contador into v_intentos;
  else
    select i.contador
      into v_intentos
      from inscripciones.intento_acceso i
     where i.ip_hash = p_ip_hash and i.accion = p_accion and i.ventana = v_ventana;
    v_intentos := coalesce(v_intentos, 0);
  end if;

  return jsonb_build_object(
    'ok', true,
    'permitido', case when v_cuenta then v_intentos <= v_limite else v_intentos < v_limite end,
    'intentos', v_intentos,
    'reintentar_en', ceil(extract(epoch from (v_ventana + make_interval(secs => v_segundos) - v_ahora)))::integer
  );
end;
$$;

revoke all on function public.registrar_intento(text, text, boolean) from public, anon, authenticated;
grant execute on function public.registrar_intento(text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- crear_equipo (T051, US1, contracts/rpc-base-de-datos.md, research R2)
-- ---------------------------------------------------------------------------
-- Una llamada = una transacción. Lo primero es bloquear la fila de la categoría (`FOR UPDATE`): dos
-- altas de la misma categoría hacen cola, así que el cupo de equipos se cuenta sin que nadie lo cambie
-- por debajo (FR-019, FR-031). El orden de bloqueos del contrato es categoría → equipo; aquí el equipo
-- aún no existe.
--
-- Entra (todo ya validado y normalizado por la Function; la base repite lo que protege un máximo o un
-- dato guardado):
--   p_nombre / p_nombre_norm      lo escrito y su versión normalizada (research R13)
--   p_correo / p_telefono         contacto del equipo: el del capitán o el de su tutor
--   p_clave_envio                 el mismo valor devuelve lo ya guardado (FR-018)
--   p_capitan                     solo juvenil/sénior: {nombre, fecha_nacimiento, identidad_norm,
--                                 correo_norm, emergencia_nombre, emergencia_telefono, casillas: [...]}.
--                                 Con infantil/cadete va nulo: el capitán no se inscribe y su fecha de
--                                 nacimiento no llega a esta función (FR-014).
-- Sale {ok: true, equipo: {nombre, categoria}, codigo, token_invitacion, token_gestion, reutilizado,
-- correos: [{id, tipo}]} o {ok: false, error}. `correos` son las filas que la Function tiene que despachar:
-- vacío si el envío ya existía, para que un doble clic no mande dos correos.
create function public.crear_equipo(
  p_torneo text,
  p_categoria text,
  p_nombre text,
  p_nombre_norm text,
  p_correo text,
  p_telefono text,
  p_idioma text,
  p_clave_envio uuid,
  p_capitan jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Cuántas veces se intenta un código de 6 cifras antes de rendirse: con unos pocos equipos, chocar una
  -- vez ya es raro, y diez seguidas no pasan salvo error de programación.
  c_intentos_codigo constant integer := 10;
  v_categoria   inscripciones.categoria_torneo%rowtype;
  v_equipo      inscripciones.equipo%rowtype;
  v_jugador     uuid;
  v_fecha       date;
  v_anio        integer;
  v_restriccion text;
  v_intento     integer;
  v_imagen      boolean := false;
  v_info        boolean := false;
  v_correos     jsonb := '[]'::jsonb;
  v_correo_id   uuid;
begin
  -- 1 · Bloqueo de la categoría: todo lo que sigue cuenta con la categoría quieta.
  select c.*
    into v_categoria
    from inscripciones.categoria_torneo c
   where c.torneo = p_torneo and c.categoria = p_categoria
     for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'sin_categoria');
  end if;

  -- 2 · Doble envío: la misma clave devuelve lo ya guardado, sin equipo ni correo nuevos. Va dentro del
  -- bloqueo para que cinco envíos a la vez vean el equipo que acaba de crear el primero. Va antes que la
  -- comprobación de «abiertas»: un reenvío no debe fallar porque el plazo cerrara entre medias.
  select e.* into v_equipo from inscripciones.equipo e where e.clave_envio = p_clave_envio;
  if found then
    return jsonb_build_object(
      'ok', true,
      'equipo', jsonb_build_object('nombre', v_equipo.nombre, 'categoria', v_equipo.categoria),
      'codigo', v_equipo.codigo,
      'token_invitacion', v_equipo.token_invitacion,
      'token_gestion', v_equipo.token_gestion,
      'reutilizado', true,
      'correos', '[]'::jsonb);
  end if;

  -- 3 · Inscripciones abiertas.
  if not inscripciones.inscripciones_abiertas(p_torneo) then
    return jsonb_build_object('ok', false, 'error', 'inscripciones_cerradas');
  end if;

  -- 4 · El capitán juvenil/sénior: casillas obligatorias y años de la categoría (FR-030).
  if p_capitan is not null then
    if not inscripciones.casillas_obligatorias_aceptadas(
             p_capitan -> 'casillas', array['normas', 'aptitud', 'proteccion_datos']) then
      return jsonb_build_object('ok', false, 'error', 'casilla_obligatoria');
    end if;
    v_fecha := (p_capitan ->> 'fecha_nacimiento')::date;
    v_anio := extract(year from v_fecha)::integer;
    if (v_categoria.anio_nacimiento_desde is not null and v_anio < v_categoria.anio_nacimiento_desde)
       or (v_categoria.anio_nacimiento_hasta is not null and v_anio > v_categoria.anio_nacimiento_hasta) then
      return jsonb_build_object('ok', false, 'error', 'fuera_de_categoria');
    end if;
  end if;

  -- 5 · Cupo de equipos: un equipo ocupa plaza desde que se crea (RN-19).
  if (select count(*)
        from inscripciones.equipo e
       where e.torneo = p_torneo and e.categoria = p_categoria) >= v_categoria.max_equipos then
    return jsonb_build_object('ok', false, 'error', 'categoria_completa');
  end if;

  -- 6 · Nombre: ni ofensivo ni repetido (FR-010).
  if inscripciones.nombre_ofensivo(p_nombre_norm) then
    return jsonb_build_object('ok', false, 'error', 'nombre_ofensivo');
  end if;
  if exists (
    select 1 from inscripciones.equipo e
     where e.torneo = p_torneo and e.nombre_norm = p_nombre_norm) then
    return jsonb_build_object('ok', false, 'error', 'nombre_repetido');
  end if;

  -- 7 · Jugador único (RN-15): por nombre y fecha, o por correo (research O4). Un menor pendiente de
  -- verificación no cuenta (FR-103), pero un capitán adulto no puede coincidir con ninguno.
  if p_capitan is not null and exists (
    select 1
      from inscripciones.jugador j
     where j.torneo = p_torneo
       and ((j.identidad_norm = p_capitan ->> 'identidad_norm' and j.estado <> 'pendiente_verificacion')
            or j.correo_norm = p_capitan ->> 'correo_norm')) then
    return jsonb_build_object('ok', false, 'error', 'jugador_duplicado');
  end if;

  -- 8 · El equipo, con su código (reintento si choca con otro) y sus dos tokens.
  for v_intento in 1..c_intentos_codigo loop
    begin
      insert into inscripciones.equipo
        (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
         contacto_correo, contacto_telefono, idioma, clave_envio)
      values
        (p_torneo, p_categoria, p_nombre, p_nombre_norm, inscripciones.generar_codigo_equipo(),
         inscripciones.generar_token(), inscripciones.generar_token(),
         p_correo, p_telefono, p_idioma::inscripciones.idioma, p_clave_envio)
      returning * into v_equipo;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      if v_restriccion = 'equipo_nombre_unico' then
        -- Otro alta del mismo nombre en la otra categoría (su bloqueo es distinto) llegó antes.
        return jsonb_build_object('ok', false, 'error', 'nombre_repetido');
      elsif v_restriccion <> 'equipo_codigo_unico' then
        raise;
      end if;
    end;
  end loop;
  if v_equipo.id is null then
    raise exception 'No se ha podido generar un código de equipo único tras % intentos', c_intentos_codigo;
  end if;

  -- 9 · El capitán juvenil/sénior queda inscrito como primer jugador, con la prueba de sus casillas.
  if p_capitan is not null then
    select coalesce(bool_or((c ->> 'aceptada')::boolean) filter (where c ->> 'codigo' = 'imagen'), false),
           coalesce(bool_or((c ->> 'aceptada')::boolean) filter (where c ->> 'codigo' = 'info_actividades'), false)
      into v_imagen, v_info
      from jsonb_array_elements(p_capitan -> 'casillas') c;

    insert into inscripciones.jugador
      (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, telefono, correo_norm,
       contacto_emergencia_nombre, contacto_emergencia_telefono, es_capitan, estado, imagen_aceptada,
       idioma, clave_envio)
    values
      (v_equipo.id, p_torneo, p_capitan ->> 'nombre', v_fecha, p_capitan ->> 'identidad_norm', p_correo,
       p_telefono, p_capitan ->> 'correo_norm', p_capitan ->> 'emergencia_nombre',
       p_capitan ->> 'emergencia_telefono', true, 'inscrito_pendiente_pago', v_imagen,
       p_idioma::inscripciones.idioma, gen_random_uuid())
    returning id into v_jugador;

    insert into inscripciones.jugador_consentimiento
      (jugador_id, codigo, id_texto, idioma, texto, sha256, obligatoria, aceptada)
    select v_jugador, c ->> 'codigo', c ->> 'id_texto', (c ->> 'idioma')::inscripciones.idioma,
           c ->> 'texto', c ->> 'sha256', (c ->> 'obligatoria')::boolean, (c ->> 'aceptada')::boolean
      from jsonb_array_elements(p_capitan -> 'casillas') c;

    -- Grupo D: solo si se marcó la casilla (data-model §6).
    if v_imagen then
      insert into inscripciones.consentimiento_imagen
        (torneo, persona_nombre, contacto_correo, es_menor, id_texto)
      select p_torneo, p_capitan ->> 'nombre', p_correo, false, c ->> 'id_texto'
        from jsonb_array_elements(p_capitan -> 'casillas') c
       where c ->> 'codigo' = 'imagen';
    end if;
    if v_info then
      insert into inscripciones.lista_futuras_actividades
        (nombre, correo, idioma, id_texto, token_baja)
      select p_capitan ->> 'nombre', p_correo, p_idioma::inscripciones.idioma, c ->> 'id_texto',
             inscripciones.generar_token()
        from jsonb_array_elements(p_capitan -> 'casillas') c
       where c ->> 'codigo' = 'info_actividades';
    end if;
  end if;

  -- 10 · Correos: C1 siempre (al capitán o al tutor) y C4 si hay capitán inscrito. Se encolan en esta
  -- misma transacción; la Function los despacha después y, si falla, queda la fila para reintentar.
  insert into inscripciones.correo_pendiente (tipo, equipo_id)
  values ('C1', v_equipo.id)
  returning id into v_correo_id;
  v_correos := v_correos || jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C1'));
  if v_jugador is not null then
    insert into inscripciones.correo_pendiente (tipo, jugador_id)
    values ('C4', v_jugador)
    returning id into v_correo_id;
    v_correos := v_correos || jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C4'));
  end if;

  return jsonb_build_object(
    'ok', true,
    'equipo', jsonb_build_object('nombre', v_equipo.nombre, 'categoria', v_equipo.categoria),
    'codigo', v_equipo.codigo,
    'token_invitacion', v_equipo.token_invitacion,
    'token_gestion', v_equipo.token_gestion,
    'reutilizado', false,
    -- Lo que necesita C4 para decir cuánto hay que pagar (FR-058).
    'importe_centimos', (select t.importe_centimos from inscripciones.torneo t where t.id = p_torneo),
    'correos', v_correos);
end;
$$;

revoke all on function public.crear_equipo(text, text, text, text, text, text, text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.crear_equipo(text, text, text, text, text, text, text, uuid, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- resolver_acceso (T080, US5, contracts/rpc-base-de-datos.md, FR-025, FR-026, FR-028, FR-088)
-- ---------------------------------------------------------------------------
-- Solo lectura. Dice a qué formulario lleva un enlace y si el equipo admite jugadores. Recibe UNO de:
--   p_token              el token de invitación del enlace (esta rama).
--   p_codigo             el código de equipo (T089, FR-028): se canjea por el token de invitación. Se compara
--                        como texto («004217» conserva sus ceros; «4217» no vale) y se ignoran los espacios
--                        («123 456»). Con un código, la respuesta lleva además `token_invitacion`.
--   p_token_reanudacion  el enlace de verificación del tutor (T127): hasta entonces no resuelve nada.
-- Sale {ok: true, equipo: {nombre, categoria}, formulario: 'adulto' | 'tutor', admite, motivo?} o
-- {ok: false, error}. `motivo` solo con `admite: false`: `inscripciones_cerradas` o `equipo_completo`
-- (con las dos cosas, gana la primera). Con las inscripciones cerradas o el equipo completo la respuesta
-- sigue llevando el nombre: la persona ve de qué equipo se trata, pero no se le da el formulario (FR-026).
-- Nunca devuelve el código del equipo ni el token de gestión; con `p_token` tampoco el de invitación, que
-- quien llama ya tiene; con `p_codigo` sí lo devuelve: es el canje del código por el enlace, porque los
-- formularios de unirse solo aceptan el token (FR-028). El límite de intentos del código no está aquí sino en
-- `registrar_intento`, que la
-- Function llama antes (FR-028). El nombre del equipo solo sale por aquí: no está en ningún HTML (FR-088).
create function public.resolver_acceso(
  p_token text default null,
  p_codigo text default null,
  p_token_reanudacion text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_equipo inscripciones.equipo%rowtype;
  v_motivo text;
  v_codigo text;
  v_canje boolean := false;
begin
  -- Exactamente una entrada: con dos no se sabe cuál manda y con ninguna no hay nada que resolver.
  if num_nonnulls(nullif(btrim(p_token), ''), nullif(btrim(p_codigo), ''), nullif(btrim(p_token_reanudacion), '')) <> 1 then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  if nullif(btrim(p_token), '') is not null then
    select e.* into v_equipo from inscripciones.equipo e where e.token_invitacion = btrim(p_token);
    if not found then
      return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
    end if;
  elsif nullif(btrim(p_codigo), '') is not null then
    -- Solo cifras, sin espacios: lo demás no es un código y no hace falta buscarlo.
    v_codigo := regexp_replace(p_codigo, '\s', '', 'g');
    if v_codigo !~ '^[0-9]{6}$' then
      return jsonb_build_object('ok', false, 'error', 'codigo_no_valido');
    end if;
    select e.* into v_equipo from inscripciones.equipo e where e.codigo = v_codigo;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'codigo_no_valido');
    end if;
    v_canje := true;
  else
    -- El enlace de reanudación (FR-104): solo mientras la inscripción está pendiente y dentro de las 48 horas, haya
    -- corrido o no la purga. Una bloqueada también entra: el formulario nuevo es su salida (FR-107).
    select e.* into v_equipo
      from inscripciones.verificacion v
      join inscripciones.jugador j on j.id = v.jugador_id
      join inscripciones.equipo e on e.id = j.equipo_id
     where v.token_reanudacion = btrim(p_token_reanudacion)
       and j.creado_en > inscripciones.ahora_madrid() - interval '48 hours';
    if not found then
      return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
    end if;
  end if;

  if not inscripciones.inscripciones_abiertas(v_equipo.torneo) then
    v_motivo := 'inscripciones_cerradas';
  elsif inscripciones.estado_equipo(v_equipo.id) = 'completo' then
    v_motivo := 'equipo_completo';
  end if;

  return jsonb_build_object(
    'ok', true,
    'equipo', jsonb_build_object('nombre', v_equipo.nombre, 'categoria', v_equipo.categoria),
    'formulario', case v_equipo.categoria when 'juvenil-senior' then 'adulto' else 'tutor' end,
    'admite', v_motivo is null)
    || case when v_motivo is null then '{}'::jsonb else jsonb_build_object('motivo', v_motivo) end
    || case when v_canje then jsonb_build_object('token_invitacion', v_equipo.token_invitacion) else '{}'::jsonb end;
end;
$$;

revoke all on function public.resolver_acceso(text, text, text) from public, anon, authenticated;
grant execute on function public.resolver_acceso(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- inscribir_jugador_adulto (T100, US8, contracts/rpc-base-de-datos.md, FR-028, FR-032 a FR-034, SC-003)
-- ---------------------------------------------------------------------------
-- Un jugador juvenil/sénior se une a su equipo. Una llamada = una transacción. El equipo se resuelve SOLO por
-- su token de invitación (FR-028): ni el código ni el token de gestión valen, y un token que no existe es
-- `enlace_no_valido`. Lo primero es bloquear la fila del equipo (`FOR UPDATE`): dos altas del mismo equipo hacen
-- cola, así que el cupo se cuenta sin que nadie lo cambie por debajo (FR-034, research R2). Esta RPC no toma la
-- fila de la categoría: el orden de bloqueo es categoría → equipo y aquí solo hay equipo.
--
-- Entra (todo ya validado y normalizado por la Function; la base repite lo que protege un máximo o un dato):
--   p_token         el token de invitación del enlace
--   p_idioma        el idioma de la petición
--   p_clave_envio   el mismo valor devuelve lo ya guardado (FR-018), también con las inscripciones cerradas
--   p_jugador       {nombre, fecha_nacimiento, identidad_norm, correo, correo_norm, telefono, emergencia_nombre,
--                   emergencia_telefono, casillas: [...]} con las cinco casillas y su texto renderizado
-- Esta RPC es la de los adultos: ella misma comprueba que el equipo del token es juvenil/sénior, sin que nadie se
-- lo diga, porque sin tutor un menor no puede quedar inscrito (FR-011); un token de equipo infantil/cadete es
-- `fuera_de_categoria`.
-- Comprueba, por este orden: abiertas, casillas obligatorias, cupo, categoría por año y jugador único. La
-- violación de un índice único de `jugador` (dos altas del mismo jugador en equipos distintos pasan las dos la
-- comprobación y solo las separa el índice) también es `jugador_duplicado`.
-- Sale {ok: true, jugador: {estado}, equipo: {nombre}, reutilizado, correos: [{id, tipo}]} o {ok: false, error}.
-- `correos` van vacíos si el envío ya existía, para que un doble clic no mande dos correos.
create function public.inscribir_jugador_adulto(
  p_token text,
  p_idioma text,
  p_clave_envio uuid,
  p_jugador jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- La única categoría que se inscribe por aquí (los años salen de `categoria_torneo`, no de este literal).
  c_categoria   constant text := 'juvenil-senior';
  v_equipo      inscripciones.equipo%rowtype;
  v_categoria   inscripciones.categoria_torneo%rowtype;
  v_existente   inscripciones.jugador%rowtype;
  v_jugador     uuid;
  v_fecha       date;
  v_anio        integer;
  v_ultimo_anio integer;
  v_restriccion text;
  v_imagen      boolean := false;
  v_info        boolean := false;
  v_correo_id   uuid;
begin
  -- 1 · El equipo, solo por token, y su bloqueo: todo lo que sigue cuenta con el equipo quieto.
  if nullif(btrim(p_token), '') is null then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;
  select e.*
    into v_equipo
    from inscripciones.equipo e
   where e.token_invitacion = btrim(p_token)
     for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  -- 2 · Doble envío: la misma clave en este equipo devuelve lo ya guardado, sin jugador ni correo nuevos. Va
  -- dentro del bloqueo para que cinco envíos a la vez vean el jugador que acaba de crear el primero, y antes de
  -- «abiertas»: un reenvío no debe fallar porque el plazo cerrara entre medias.
  select j.*
    into v_existente
    from inscripciones.jugador j
   where j.clave_envio = p_clave_envio and j.equipo_id = v_equipo.id;
  if found then
    return jsonb_build_object(
      'ok', true,
      'jugador', jsonb_build_object('estado', v_existente.estado),
      'equipo', jsonb_build_object('nombre', v_equipo.nombre),
      'reutilizado', true,
      'correos', '[]'::jsonb);
  end if;

  -- 3 · Inscripciones abiertas.
  if not inscripciones.inscripciones_abiertas(v_equipo.torneo) then
    return jsonb_build_object('ok', false, 'error', 'inscripciones_cerradas');
  end if;

  -- 4 · Casillas obligatorias marcadas (FR-033): las mismas que exige crear_equipo.
  -- `null` (la clave no viene) también cae aquí: la función devuelve false.
  if not inscripciones.casillas_obligatorias_aceptadas(
           p_jugador -> 'casillas', array['normas', 'aptitud', 'proteccion_datos']) then
    return jsonb_build_object('ok', false, 'error', 'casilla_obligatoria');
  end if;

  -- 5 · Cupo del equipo: cuentan los inscritos y los pagados, no los pendientes de verificación (FR-006).
  if inscripciones.estado_equipo(v_equipo.id) = 'completo' then
    return jsonb_build_object('ok', false, 'error', 'equipo_completo');
  end if;

  -- 6 · Categoría: el equipo tiene que ser juvenil/sénior, y el año tiene que caer en sus años (FR-029, FR-030).
  -- Con un año posterior al último de todas las categorías no hay categoría.
  if v_equipo.categoria <> c_categoria then
    return jsonb_build_object('ok', false, 'error', 'fuera_de_categoria');
  end if;
  select c.*
    into v_categoria
    from inscripciones.categoria_torneo c
   where c.torneo = v_equipo.torneo and c.categoria = v_equipo.categoria;
  v_fecha := (p_jugador ->> 'fecha_nacimiento')::date;
  v_anio := extract(year from v_fecha)::integer;
  select max(c.anio_nacimiento_hasta)
    into v_ultimo_anio
    from inscripciones.categoria_torneo c
   where c.torneo = v_equipo.torneo;
  if v_ultimo_anio is not null and v_anio > v_ultimo_anio then
    return jsonb_build_object('ok', false, 'error', 'sin_categoria');
  end if;
  if (v_categoria.anio_nacimiento_desde is not null and v_anio < v_categoria.anio_nacimiento_desde)
     or (v_categoria.anio_nacimiento_hasta is not null and v_anio > v_categoria.anio_nacimiento_hasta) then
    return jsonb_build_object('ok', false, 'error', 'fuera_de_categoria');
  end if;

  -- 7 · Jugador único (RN-15): por nombre y fecha, o por correo (research O4). Un menor pendiente de
  -- verificación no cuenta (FR-103).
  if exists (
    select 1
      from inscripciones.jugador j
     where j.torneo = v_equipo.torneo
       and ((j.identidad_norm = p_jugador ->> 'identidad_norm' and j.estado <> 'pendiente_verificacion')
            or j.correo_norm = p_jugador ->> 'correo_norm')) then
    return jsonb_build_object('ok', false, 'error', 'jugador_duplicado');
  end if;

  -- 8 · El jugador, inscrito y pendiente de pago. Si dos altas del mismo jugador llegan a la vez a equipos
  -- distintos, pasan las dos el paso 7 y solo las separa el índice único: la segunda es `jugador_duplicado`.
  select coalesce(bool_or((c ->> 'aceptada')::boolean) filter (where c ->> 'codigo' = 'imagen'), false),
         coalesce(bool_or((c ->> 'aceptada')::boolean) filter (where c ->> 'codigo' = 'info_actividades'), false)
    into v_imagen, v_info
    from jsonb_array_elements(p_jugador -> 'casillas') c;

  begin
    insert into inscripciones.jugador
      (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, telefono, correo_norm,
       contacto_emergencia_nombre, contacto_emergencia_telefono, es_capitan, estado, imagen_aceptada,
       idioma, clave_envio)
    values
      (v_equipo.id, v_equipo.torneo, p_jugador ->> 'nombre', v_fecha, p_jugador ->> 'identidad_norm',
       p_jugador ->> 'correo', p_jugador ->> 'telefono', p_jugador ->> 'correo_norm',
       p_jugador ->> 'emergencia_nombre', p_jugador ->> 'emergencia_telefono', false,
       'inscrito_pendiente_pago', v_imagen, p_idioma::inscripciones.idioma, p_clave_envio)
    returning id into v_jugador;
  exception when unique_violation then
    get stacked diagnostics v_restriccion = constraint_name;
    if v_restriccion in ('jugador_identidad_inscrito_unica', 'jugador_identidad_pendiente_unica', 'jugador_correo_unico') then
      return jsonb_build_object('ok', false, 'error', 'jugador_duplicado');
    end if;
    raise;
  end;

  -- 9 · La prueba de las cinco casillas (marcadas o no) y, solo si se marcaron, las filas del grupo D.
  insert into inscripciones.jugador_consentimiento
    (jugador_id, codigo, id_texto, idioma, texto, sha256, obligatoria, aceptada)
  select v_jugador, c ->> 'codigo', c ->> 'id_texto', (c ->> 'idioma')::inscripciones.idioma,
         c ->> 'texto', c ->> 'sha256', (c ->> 'obligatoria')::boolean, (c ->> 'aceptada')::boolean
    from jsonb_array_elements(p_jugador -> 'casillas') c;

  if v_imagen then
    insert into inscripciones.consentimiento_imagen
      (torneo, persona_nombre, contacto_correo, es_menor, id_texto)
    select v_equipo.torneo, p_jugador ->> 'nombre', p_jugador ->> 'correo', false, c ->> 'id_texto'
      from jsonb_array_elements(p_jugador -> 'casillas') c
     where c ->> 'codigo' = 'imagen';
  end if;
  if v_info then
    insert into inscripciones.lista_futuras_actividades
      (nombre, correo, idioma, id_texto, token_baja)
    select p_jugador ->> 'nombre', p_jugador ->> 'correo', p_idioma::inscripciones.idioma, c ->> 'id_texto',
           inscripciones.generar_token()
      from jsonb_array_elements(p_jugador -> 'casillas') c
     where c ->> 'codigo' = 'info_actividades';
  end if;

  -- 10 · C4 (cómo pagar) en la misma transacción; la Function lo despacha después y, si falla, queda la fila.
  insert into inscripciones.correo_pendiente (tipo, jugador_id)
  values ('C4', v_jugador)
  returning id into v_correo_id;

  return jsonb_build_object(
    'ok', true,
    'jugador', jsonb_build_object('estado', 'inscrito_pendiente_pago'),
    'equipo', jsonb_build_object('nombre', v_equipo.nombre),
    'reutilizado', false,
    'importe_centimos', (select t.importe_centimos from inscripciones.torneo t where t.id = v_equipo.torneo),
    'correos', jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C4')));
end;
$$;

revoke all on function public.inscribir_jugador_adulto(text, text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.inscribir_jugador_adulto(text, text, uuid, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- inscribir_menor (T110, US9, contracts/rpc-base-de-datos.md, FR-028, FR-089, FR-103 a FR-105)
-- ---------------------------------------------------------------------------
-- El tutor inscribe a un menor en un equipo infantil/cadete. El menor queda `pendiente_verificacion`: no cuenta
-- para el cupo (por eso no se comprueba) ni para el jugador único, y lo que autoriza el tutor espera en
-- `autorizacion_pendiente` hasta que verifique el correo.
--
-- El equipo se resuelve por UNO de: el token de invitación, o el `token_reanudacion` de una inscripción viva
-- (con menos de 48 h). Nunca por el código ni por el token de gestión. Se resuelve ANTES de borrar el pendiente,
-- así que el enlace del propio pendiente sirve para volver a rellenar el formulario.
--
-- Entra (ya validado, normalizado y renderizado por la Function):
--   p_menor      {nombre, fecha_nacimiento, identidad_norm}
--   p_tutor      {nombre, dni, fecha_nacimiento, correo, telefono, relacion, contacto2_nombre,
--                 contacto2_telefono, contacto2_relacion}
--   p_casillas   las siete casillas A1 a A7, marcadas o no (la hora `en` la pone la base)
--   p_codigo_hash  HMAC del código de verificación: la base nunca ve el código
--   p_salud      {alergias, lesiones, enfermedad, medicacion, observaciones} o nulo. Sin ningún texto no se guarda
--                nada; con alguno hace falta A4 (`salud_sin_consentimiento`). Espera en `autorizacion_pendiente`.
-- Sale {ok: true, token_reanudacion, caduca_codigo, caduca_inscripcion, sustituida, reutilizado,
-- equipo: {nombre}, correos: [{id, tipo}]} o {ok: false, error}. El nombre del equipo es solo para el correo C2.
create function public.inscribir_menor(
  p_idioma text,
  p_clave_envio uuid,
  p_menor jsonb,
  p_tutor jsonb,
  p_casillas jsonb,
  p_version_privacidad text,
  p_codigo_hash text,
  p_token text default null,
  p_token_reanudacion text default null,
  p_salud jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_categoria        constant text := 'infantil-cadet';
  c_validez_codigo   constant interval := interval '30 minutes';
  c_plazo            constant interval := interval '48 hours';
  v_token            text := nullif(btrim(p_token), '');
  v_reanudacion      text := nullif(btrim(p_token_reanudacion), '');
  v_equipo           inscripciones.equipo%rowtype;
  v_categoria        inscripciones.categoria_torneo%rowtype;
  v_identidad        text := p_menor ->> 'identidad_norm';
  v_fecha            date;
  v_anio             integer;
  v_ultimo_anio      integer;
  v_previo           record;
  v_pendiente        uuid;
  v_sustituida       boolean := false;
  v_jugador          uuid;
  v_creado           timestamptz;
  v_nuevo_token      text;
  v_caduca           timestamptz;
  v_correo_id        uuid;
  v_ahora            timestamptz := inscripciones.ahora_madrid();
  v_salud            jsonb;
begin
  -- 1 · El equipo. Con las dos entradas o con ninguna no se sabe cuál manda. Un `token_reanudacion` ya cerrado
  -- por una sustitución solo sirve para reconocer el reenvío de ese mismo envío (paso 3).
  if num_nonnulls(v_token, v_reanudacion) <> 1 then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;
  if v_token is not null then
    select e.* into v_equipo from inscripciones.equipo e where e.token_invitacion = v_token;
  else
    select e.* into v_equipo
      from inscripciones.equipo e
     where e.id = coalesce(
       (select j.equipo_id
          from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
         where v.token_reanudacion = v_reanudacion),
       (select c.equipo_id
          from inscripciones.verificacion_cerrada c
         where c.token_reanudacion = v_reanudacion and c.motivo = 'sustituido'));
  end if;
  if v_equipo.id is null then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  -- 2 · Un menor, una cola: dos envíos del mismo menor (en cualquier equipo) se atienden de uno en uno, así que
  -- el segundo ve y sustituye lo que guardó el primero. El bloqueo se suelta al acabar la transacción.
  perform pg_advisory_xact_lock(hashtextextended(v_equipo.torneo || '|' || v_identidad, 0));

  -- 3 · Doble envío: la misma clave en este equipo devuelve lo ya guardado, sin sustituir ni enviar nada. Va antes
  -- que «abiertas»: un reenvío no debe fallar porque el plazo cerrara entre medias (FR-018).
  select v.token_reanudacion, v.caduca_en, j.creado_en
    into v_previo
    from inscripciones.jugador j join inscripciones.verificacion v on v.jugador_id = j.id
   where j.clave_envio = p_clave_envio and j.equipo_id = v_equipo.id;
  if found then
    return jsonb_build_object(
      'ok', true,
      'token_reanudacion', v_previo.token_reanudacion,
      'caduca_codigo', v_previo.caduca_en,
      'caduca_inscripcion', v_previo.creado_en + c_plazo,
      'sustituida', false,
      'reutilizado', true,
      'equipo', jsonb_build_object('nombre', v_equipo.nombre),
      'correos', '[]'::jsonb);
  end if;

  -- 4 · El enlace de reanudación tiene que seguir vivo (se mira dentro del bloqueo).
  if v_reanudacion is not null and not exists (
    select 1
      from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
     where v.token_reanudacion = v_reanudacion and j.creado_en > v_ahora - c_plazo) then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  -- 5 · Inscripciones abiertas.
  if not inscripciones.inscripciones_abiertas(v_equipo.torneo) then
    return jsonb_build_object('ok', false, 'error', 'inscripciones_cerradas');
  end if;

  -- 6 · Casillas. Primero A4, con su comprobación propia (FR-040): solo se exige si algún campo de salud tiene algo
  -- más que espacios; sin ninguno, no se guarda nada. El `case` evita recorrer lo que no es un objeto.
  if jsonb_typeof(p_salud) = 'object' then
    if exists (select 1 from jsonb_each_text(p_salud) d where d.value ~ '[^[:space:]]') then
      v_salud := p_salud;
    end if;
  end if;
  if v_salud is not null and not coalesce(
       jsonb_path_exists(p_casillas, '$[*] ? (@.codigo == "A4" && @.aceptada == true)'), false) then
    return jsonb_build_object('ok', false, 'error', 'salud_sin_consentimiento');
  end if;

  -- Las obligatorias de menores (FR-039). A4 no va en la lista.
  if not inscripciones.casillas_obligatorias_aceptadas(p_casillas, array['A1', 'A2', 'A3', 'A5']) then
    return jsonb_build_object('ok', false, 'error', 'casilla_obligatoria');
  end if;

  -- 7 · Categoría: el equipo tiene que ser infantil/cadete y el año, caer en sus años (FR-029, FR-030).
  if v_equipo.categoria <> c_categoria then
    return jsonb_build_object('ok', false, 'error', 'fuera_de_categoria');
  end if;
  select c.* into v_categoria
    from inscripciones.categoria_torneo c
   where c.torneo = v_equipo.torneo and c.categoria = v_equipo.categoria;
  v_fecha := (p_menor ->> 'fecha_nacimiento')::date;
  v_anio := extract(year from v_fecha)::integer;
  select max(c.anio_nacimiento_hasta) into v_ultimo_anio
    from inscripciones.categoria_torneo c
   where c.torneo = v_equipo.torneo;
  if v_ultimo_anio is not null and v_anio > v_ultimo_anio then
    return jsonb_build_object('ok', false, 'error', 'sin_categoria');
  end if;
  if (v_categoria.anio_nacimiento_desde is not null and v_anio < v_categoria.anio_nacimiento_desde)
     or (v_categoria.anio_nacimiento_hasta is not null and v_anio > v_categoria.anio_nacimiento_hasta) then
    return jsonb_build_object('ok', false, 'error', 'fuera_de_categoria');
  end if;

  -- 8 · Jugador único, solo contra inscritos y pagados: los pendientes no cuentan (FR-103).
  if exists (
    select 1 from inscripciones.jugador j
     where j.torneo = v_equipo.torneo and j.identidad_norm = v_identidad
       and j.estado <> 'pendiente_verificacion') then
    return jsonb_build_object('ok', false, 'error', 'jugador_duplicado');
  end if;

  -- 9 · Sustitución: el pendiente del mismo menor, en este equipo o en otro, se borra con todo lo suyo (la cascada
  -- lleva tutor, salud, verificación, casillas y correos) y su enlace queda anotado como `sustituido`.
  select j.id into v_pendiente
    from inscripciones.jugador j
   where j.torneo = v_equipo.torneo and j.identidad_norm = v_identidad and j.estado = 'pendiente_verificacion'
     for update;
  if found then
    insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
    select v.token_reanudacion, j.equipo_id, 'sustituido'
      from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
     where j.id = v_pendiente;
    delete from inscripciones.jugador j where j.id = v_pendiente;
    v_sustituida := true;
  end if;

  -- 10 · El menor pendiente, su tutor, la verificación y lo que espera a verificar. Nada en `datos_salud`.
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, es_capitan, estado, idioma, clave_envio)
  values
    (v_equipo.id, v_equipo.torneo, p_menor ->> 'nombre', v_fecha, v_identidad, false, 'pendiente_verificacion',
     p_idioma::inscripciones.idioma, p_clave_envio)
  returning id, creado_en into v_jugador, v_creado;

  insert into inscripciones.tutor
    (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion, contacto2_nombre,
     contacto2_telefono, contacto2_relacion)
  values
    (v_jugador, p_tutor ->> 'nombre', p_tutor ->> 'dni', (p_tutor ->> 'fecha_nacimiento')::date, p_tutor ->> 'correo',
     p_tutor ->> 'telefono', p_tutor ->> 'relacion', p_tutor ->> 'contacto2_nombre',
     p_tutor ->> 'contacto2_telefono', p_tutor ->> 'contacto2_relacion');

  v_nuevo_token := inscripciones.generar_token();
  v_caduca := v_ahora + c_validez_codigo;
  insert into inscripciones.verificacion
    (jugador_id, token_reanudacion, codigo_hash, enviado_en, ultimo_envio_en, caduca_en, codigos_enviados,
     intentos_totales)
  values (v_jugador, v_nuevo_token, p_codigo_hash, v_ahora, v_ahora, v_caduca, 1, 0);

  insert into inscripciones.autorizacion_pendiente (jugador_id, casillas, version_privacidad, salud)
  select v_jugador, jsonb_agg(c.casilla || jsonb_build_object('en', v_ahora) order by c.orden), p_version_privacidad,
         v_salud
    from jsonb_array_elements(p_casillas) with ordinality as c (casilla, orden);

  insert into inscripciones.correo_pendiente (tipo, jugador_id)
  values ('C2', v_jugador)
  returning id into v_correo_id;

  return jsonb_build_object(
    'ok', true,
    'token_reanudacion', v_nuevo_token,
    'caduca_codigo', v_caduca,
    'caduca_inscripcion', v_creado + c_plazo,
    'sustituida', v_sustituida,
    'reutilizado', false,
    'equipo', jsonb_build_object('nombre', v_equipo.nombre),
    'correos', jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C2')));
end;
$$;

revoke all on function public.inscribir_menor(text, uuid, jsonb, jsonb, jsonb, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.inscribir_menor(text, uuid, jsonb, jsonb, jsonb, text, text, text, text, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- verificar_inscripcion (T126, US11, FR-044 a FR-053; contrato, «verificar_inscripcion en detalle»)
-- ---------------------------------------------------------------------------
-- El tutor introduce el código: llega como HMAC, igual que se guardó. Un código incorrecto se devuelve como
-- resultado, no como excepción, para que el intento quede anotado. No mira si las inscripciones siguen
-- abiertas (P-18). La salida lleva lo que necesita C5 y ni tokens ni el código del equipo.
create function public.verificar_inscripcion(
  p_token_reanudacion text,
  p_codigo_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_plazo           constant interval := interval '48 hours';
  c_validez_codigo  constant interval := interval '30 minutes';
  c_max_intentos    constant integer := 5;
  c_max_totales     constant integer := 25;
  v_token           text := nullif(btrim(p_token_reanudacion), '');
  v_torneo          text;
  v_identidad       text;
  v_jugador_id      uuid;
  v_equipo          inscripciones.equipo%rowtype;
  v_jugador         inscripciones.jugador%rowtype;
  v_verificacion    inscripciones.verificacion%rowtype;
  v_autorizacion    inscripciones.autorizacion_pendiente%rowtype;
  v_tutor           inscripciones.tutor%rowtype;
  v_imagen          boolean;
  v_restriccion     text;
  v_correo_id       uuid;
  v_ahora           timestamptz := inscripciones.ahora_madrid();
begin
  -- Primero la identidad del menor, con el mismo bloqueo que inscribir_menor: una sustitución y una verificación
  -- del mismo menor se atienden de una en una. Para saber quién es se lee sin bloquear y se vuelve a leer después.
  select j.torneo, j.identidad_norm, j.id, j.equipo_id
    into v_torneo, v_identidad, v_jugador_id, v_equipo.id
    from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
   where v.token_reanudacion = v_token;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_torneo || '|' || v_identidad, 0));

  -- Después el equipo (el cupo) y la verificación.
  select e.* into v_equipo from inscripciones.equipo e where e.id = v_equipo.id for update;
  select v.* into v_verificacion
    from inscripciones.verificacion v
   where v.jugador_id = v_jugador_id and v.token_reanudacion = v_token
     for update;
  -- 0 · Pudo sustituirse o borrarse mientras se esperaba el turno.
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;
  select j.* into v_jugador from inscripciones.jugador j where j.id = v_jugador_id;

  -- 1 · 48 horas desde el formulario: se borra aunque la purga no haya pasado todavía.
  if v_jugador.creado_en <= v_ahora - c_plazo then
    insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
    values (v_token, v_equipo.id, 'caducado');
    delete from inscripciones.jugador j where j.id = v_jugador_id;
    return jsonb_build_object('ok', false, 'error', 'inscripcion_caducada');
  end if;

  -- 2 · Lo que impide probar un código. No cuenta como intento.
  if v_verificacion.bloqueada_en is not null then
    return jsonb_build_object('ok', false, 'error', 'inscripcion_bloqueada');
  end if;
  if v_verificacion.anulado_en is not null then
    return jsonb_build_object('ok', false, 'error', 'codigo_anulado');
  end if;
  if v_verificacion.ultimo_envio_en <= v_ahora - c_validez_codigo then
    return jsonb_build_object('ok', false, 'error', 'codigo_caducado');
  end if;

  -- 3 · Código incorrecto (FR-046, FR-107).
  if v_verificacion.codigo_hash is distinct from p_codigo_hash then
    update inscripciones.verificacion v
       set intentos = v.intentos + 1,
           intentos_totales = v.intentos_totales + 1,
           anulado_en = case when v.intentos + 1 >= c_max_intentos then v_ahora end,
           bloqueada_en = case when v.intentos_totales + 1 >= c_max_totales then v_ahora end
     where v.jugador_id = v_jugador_id
    returning v.* into v_verificacion;
    if v_verificacion.bloqueada_en is not null then
      return jsonb_build_object('ok', false, 'error', 'inscripcion_bloqueada');
    end if;
    if v_verificacion.anulado_en is not null then
      return jsonb_build_object('ok', false, 'error', 'codigo_anulado');
    end if;
    return jsonb_build_object(
      'ok', false, 'error', 'codigo_incorrecto',
      -- Los del código o los de la inscripción, lo que se acabe antes (FR-107).
      'intentos_restantes', least(c_max_intentos - v_verificacion.intentos, c_max_totales - v_verificacion.intentos_totales));
  end if;

  -- 4 · Equipo completo: se borra al menor y todo lo suyo, sin dejar rastro del enlace (FR-051).
  if inscripciones.estado_equipo(v_equipo.id) = 'completo' then
    delete from inscripciones.jugador j where j.id = v_jugador_id;
    return jsonb_build_object('ok', false, 'error', 'equipo_completo');
  end if;

  -- 5 · El registro va antes que la salud y que el cambio de estado: sus disparadores lo exigen.
  select a.* into v_autorizacion from inscripciones.autorizacion_pendiente a where a.jugador_id = v_jugador_id;
  select t.* into v_tutor from inscripciones.tutor t where t.jugador_id = v_jugador_id;
  v_imagen := jsonb_path_exists(v_autorizacion.casillas, '$[*] ? (@.codigo == "A6" && @.aceptada == true)');
  begin
    insert into inscripciones.registro_autorizacion
      (torneo, jugador_id, tutor_nombre, tutor_correo_verificado, menor_nombre, menor_fecha_nacimiento,
       equipo_nombre, categoria, autorizado_en, version_privacidad, casillas, salud_declarada,
       verificacion_enviada_en, verificada_en, verificacion_intentos)
    values
      (v_jugador.torneo, v_jugador_id, v_tutor.nombre_completo, v_tutor.correo, v_jugador.nombre_completo,
       v_jugador.fecha_nacimiento, v_equipo.nombre, v_equipo.categoria, v_ahora, v_autorizacion.version_privacidad,
       v_autorizacion.casillas, v_autorizacion.salud is not null, v_verificacion.enviado_en, v_ahora,
       -- Los fallidos y el que acaba de acertar.
       v_verificacion.intentos_totales + 1);

    if v_autorizacion.salud is not null then
      insert into inscripciones.datos_salud (jugador_id, alergias, lesiones, enfermedad, medicacion, observaciones)
      values (v_jugador_id, v_autorizacion.salud ->> 'alergias', v_autorizacion.salud ->> 'lesiones',
              v_autorizacion.salud ->> 'enfermedad', v_autorizacion.salud ->> 'medicacion',
              v_autorizacion.salud ->> 'observaciones');
    end if;

    update inscripciones.jugador j
       set estado = 'inscrito_pendiente_pago', imagen_aceptada = v_imagen
     where j.id = v_jugador_id;
  exception when unique_violation then
    get stacked diagnostics v_restriccion = constraint_name;
    if v_restriccion <> 'jugador_identidad_inscrito_unica' then
      raise;
    end if;
    -- El bloque deshace lo suyo (también el registro); el pendiente se borra aparte.
    delete from inscripciones.jugador j where j.id = v_jugador_id;
    return jsonb_build_object('ok', false, 'error', 'jugador_duplicado');
  end;

  -- D: la imagen es del menor; la lista de actividades, del tutor, que es quien marca la casilla (data-model §6).
  if v_imagen then
    insert into inscripciones.consentimiento_imagen (torneo, persona_nombre, contacto_correo, es_menor, id_texto)
    select v_jugador.torneo, v_jugador.nombre_completo, v_tutor.correo, true, c ->> 'id_texto'
      from jsonb_array_elements(v_autorizacion.casillas) c
     where c ->> 'codigo' = 'A6';
  end if;
  insert into inscripciones.lista_futuras_actividades (nombre, correo, idioma, id_texto, token_baja)
  select v_tutor.nombre_completo, v_tutor.correo, v_jugador.idioma, c ->> 'id_texto', inscripciones.generar_token()
    from jsonb_array_elements(v_autorizacion.casillas) c
   where c ->> 'codigo' = 'A7' and (c -> 'aceptada') = 'true'::jsonb;

  delete from inscripciones.verificacion v where v.jugador_id = v_jugador_id;
  -- Un recordatorio que aún no había salido ya no tiene sentido.
  delete from inscripciones.correo_pendiente c
   where c.jugador_id = v_jugador_id and c.tipo = 'C3' and c.estado <> 'enviado';
  delete from inscripciones.autorizacion_pendiente a where a.jugador_id = v_jugador_id;
  insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
  values (v_token, v_equipo.id, 'verificado');
  insert into inscripciones.correo_pendiente (tipo, jugador_id)
  values ('C5', v_jugador_id)
  returning id into v_correo_id;

  return jsonb_build_object(
    'ok', true,
    'jugador', jsonb_build_object('estado', 'inscrito_pendiente_pago'),
    'equipo', jsonb_build_object('nombre', v_equipo.nombre),
    'importe_centimos', (select t.importe_centimos from inscripciones.torneo t where t.id = v_equipo.torneo),
    -- A quién y sobre quién es C5 (FR-058). Es solo para la Function: la respuesta de la API no lo lleva.
    'destinatario', jsonb_build_object('correo', v_tutor.correo, 'idioma', v_jugador.idioma, 'menor', v_jugador.nombre_completo),
    'correos', jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C5')));
end;
$$;

revoke all on function public.verificar_inscripcion(text, text) from public, anon, authenticated;
grant execute on function public.verificar_inscripcion(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- renovar_codigo (T127, US11, FR-047, FR-048, FR-107)
-- ---------------------------------------------------------------------------
-- «Enviar un codi nou»: cambia el hash, reinicia los intentos del código (no los de la inscripción) y su
-- caducidad. Como mucho uno por minuto y 5 códigos por inscripción: pedir el sexto la bloquea.
create function public.renovar_codigo(
  p_token_reanudacion text,
  p_codigo_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_plazo          constant interval := interval '48 hours';
  c_validez_codigo constant interval := interval '30 minutes';
  c_espera         constant interval := interval '1 minute';
  c_max_codigos    constant integer := 5;
  v_token          text := nullif(btrim(p_token_reanudacion), '');
  v_torneo         text;
  v_identidad      text;
  v_jugador_id     uuid;
  v_equipo_id      uuid;
  v_creado         timestamptz;
  v_verificacion   inscripciones.verificacion%rowtype;
  v_correo_id      uuid;
  v_ahora          timestamptz := inscripciones.ahora_madrid();
begin
  select j.torneo, j.identidad_norm, j.id, j.equipo_id, j.creado_en
    into v_torneo, v_identidad, v_jugador_id, v_equipo_id, v_creado
    from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
   where v.token_reanudacion = v_token;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;
  -- El mismo bloqueo que inscribir_menor y verificar_inscripcion: sin él, un envío que sustituye a la vez se
  -- cruzaría con este.
  perform pg_advisory_xact_lock(hashtextextended(v_torneo || '|' || v_identidad, 0));
  select v.* into v_verificacion
    from inscripciones.verificacion v
   where v.jugador_id = v_jugador_id and v.token_reanudacion = v_token
     for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  -- 48 horas desde el formulario: se borra aunque la purga no haya pasado todavía.
  if v_creado <= v_ahora - c_plazo then
    insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
    values (v_token, v_equipo_id, 'caducado');
    delete from inscripciones.jugador j where j.id = v_jugador_id;
    return jsonb_build_object('ok', false, 'error', 'inscripcion_caducada');
  end if;
  if v_verificacion.bloqueada_en is not null then
    return jsonb_build_object('ok', false, 'error', 'inscripcion_bloqueada');
  end if;
  if v_verificacion.ultimo_envio_en > v_ahora - c_espera then
    return jsonb_build_object('ok', false, 'error', 'reenvio_demasiado_pronto',
      'reintentar_en', ceil(extract(epoch from (v_verificacion.ultimo_envio_en + c_espera - v_ahora)))::integer);
  end if;
  if v_verificacion.codigos_enviados >= c_max_codigos then
    update inscripciones.verificacion v set bloqueada_en = v_ahora where v.jugador_id = v_jugador_id;
    return jsonb_build_object('ok', false, 'error', 'inscripcion_bloqueada');
  end if;

  update inscripciones.verificacion v
     set codigo_hash = p_codigo_hash,
         codigos_enviados = v.codigos_enviados + 1,
         intentos = 0,
         anulado_en = null,
         ultimo_envio_en = v_ahora,
         caduca_en = v_ahora + c_validez_codigo
   where v.jugador_id = v_jugador_id;
  insert into inscripciones.correo_pendiente (tipo, jugador_id)
  values ('C2', v_jugador_id)
  returning id into v_correo_id;

  return jsonb_build_object(
    'ok', true,
    'caduca_codigo', v_ahora + c_validez_codigo,
    'equipo', jsonb_build_object('nombre', (select e.nombre from inscripciones.equipo e where e.id = v_equipo_id)),
    -- A quién va C2. Es solo para la Function: la respuesta de la API no lo lleva.
    'destinatario', jsonb_build_object('correo', (select t.correo from inscripciones.tutor t where t.jugador_id = v_jugador_id)),
    'correos', jsonb_build_array(jsonb_build_object('id', v_correo_id, 'tipo', 'C2')));
end;
$$;

revoke all on function public.renovar_codigo(text, text) from public, anon, authenticated;
grant execute on function public.renovar_codigo(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- estado_verificacion (T127, US11, FR-104)
-- ---------------------------------------------------------------------------
-- Lo que S6 pregunta al cargar. Solo lectura (`stable`): no cuenta intentos, no reenvía y no borra. Devuelve el
-- estado y el nombre y la categoría del equipo, y nada más.
create function public.estado_verificacion(
  p_token_reanudacion text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token     text := nullif(btrim(p_token_reanudacion), '');
  v_ahora     timestamptz := inscripciones.ahora_madrid();
  v_estado    text;
  v_equipo_id uuid;
begin
  select case
           when j.creado_en <= v_ahora - interval '48 hours' then 'caducado'
           when v.bloqueada_en is not null then 'bloqueado'
           else 'pendiente'
         end,
         j.equipo_id
    into v_estado, v_equipo_id
    from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
   where v.token_reanudacion = v_token;
  if not found then
    -- El rastro dura 7 días, lo haya borrado ya la purga o no.
    select c.motivo, c.equipo_id
      into v_estado, v_equipo_id
      from inscripciones.verificacion_cerrada c
     where c.token_reanudacion = v_token and c.cerrado_en > v_ahora - interval '7 days';
    if not found then
      return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'estado', v_estado,
    'equipo', (select jsonb_build_object('nombre', e.nombre, 'categoria', e.categoria)
                 from inscripciones.equipo e where e.id = v_equipo_id));
end;
$$;

revoke all on function public.estado_verificacion(text) from public, anon, authenticated;
grant execute on function public.estado_verificacion(text) to service_role;
