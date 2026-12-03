-- Migración 5: RPC del panel de webmaster y de los dos borrados.
-- Spec 002 (inscripciones del torneo), data-model.md §9.
--
-- Todas las RPC reciben `p_webmaster` (lo pone la Function a partir de la sesión) y empiezan comprobando que está en
-- `webmaster`. Las que cambian algo anotan en `registro_administracion` solo identificadores, salvo
-- `admin_marcar_pago`, que anota en `pago_historial` (FR-071). SECURITY DEFINER, search_path vacío y EXECUTE solo
-- para service_role.

create function inscripciones.es_webmaster(p_usuario uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from inscripciones.webmaster w where w.usuario_id = p_usuario);
$$;

-- Un equipo como lo ve el panel: lo usan el listado y las escrituras que devuelven el equipo actualizado.
-- El recuento (`inscritos`, `pagados`) es del equipo entero, también cuando `p_solo_pendientes` oculta jugadores.
-- El contacto (el del jugador o, en un menor, el de su tutor) solo va con `p_solo_pendientes` (FR-065).
-- Ni DNI, ni salud, ni fechas de nacimiento (FR-090).
create function inscripciones.admin_equipo(p_equipo uuid, p_solo_pendientes boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'nombre', e.nombre,
    'categoria', e.categoria,
    'estado', inscripciones.estado_equipo(e.id),
    'minimo', c.min_jugadores,
    'maximo', c.max_jugadores,
    'inscritos', (select count(*) from inscripciones.jugador j
                   where j.equipo_id = e.id and j.estado <> 'pendiente_verificacion'),
    'pagados', (select count(*) from inscripciones.jugador j where j.equipo_id = e.id and j.estado = 'pagado'),
    -- Con las inscripciones cerradas, los que no llegaron al mínimo (FR-069).
    'destacado', inscripciones.estado_equipo(e.id) = 'creado' and not inscripciones.inscripciones_abiertas(e.torneo),
    'jugadores', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', j.id, 'nombre', j.nombre_completo, 'estado', j.estado, 'pagado', j.estado = 'pagado',
                 'es_capitan', j.es_capitan,
                 -- Si es falso, marcar el pago manda un correo: el panel pide confirmación (diseno.md S8).
                 'confirmacion_enviada', j.confirmacion_enviada_en is not null)
               || case when p_solo_pendientes then
                    jsonb_build_object('contacto', jsonb_build_object(
                      'correo', coalesce(j.correo, t.correo),
                      'telefono', coalesce(j.telefono, t.telefono),
                      'tutor', j.correo is null))
                  else '{}'::jsonb end
               order by j.creado_en, j.nombre_completo)
        from inscripciones.jugador j
        left join inscripciones.tutor t on t.jugador_id = j.id
       where j.equipo_id = e.id
         and (not p_solo_pendientes or j.estado = 'inscrito_pendiente_pago')), '[]'::jsonb))
    from inscripciones.equipo e
    join inscripciones.categoria_torneo c on c.torneo = e.torneo and c.categoria = e.categoria
   where e.id = p_equipo;
$$;

-- ---------------------------------------------------------------------------
-- admin_panel (T146, FR-065, FR-069)
-- ---------------------------------------------------------------------------
-- Un solo filtro. `p_busqueda` llega ya normalizada (research R13) y se busca como texto, sin comodines, en el
-- nombre del equipo y en el concepto de pago «equipo - jugador» (diseno.md S8). Las plazas usadas de cada categoría
-- no dependen del filtro.
create function public.admin_panel(
  p_webmaster uuid,
  p_torneo text,
  p_filtro text default 'todos',
  p_busqueda text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_filtro     text := coalesce(p_filtro, 'todos');
  v_busqueda   text := nullif(btrim(p_busqueda), '');
  v_pendientes boolean;
  v_torneo     inscripciones.torneo%rowtype;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  if v_filtro not in ('todos', 'creado', 'inscrito', 'completo', 'pendiente_pago') then
    return jsonb_build_object('ok', false, 'error', 'peticion_no_valida');
  end if;
  v_pendientes := v_filtro = 'pendiente_pago';
  select t.* into v_torneo from inscripciones.torneo t where t.id = p_torneo;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;

  return jsonb_build_object(
    'ok', true,
    'torneo', jsonb_build_object(
      'nombre', v_torneo.nombre,
      'inscripciones_abiertas', inscripciones.inscripciones_abiertas(p_torneo),
      'cierre_efectivo', v_torneo.cierre_efectivo,
      'cerrada_a_mano', v_torneo.cerrada_a_mano),
    'categorias', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', c.categoria,
                 'equipos', (select count(*) from inscripciones.equipo e
                              where e.torneo = c.torneo and e.categoria = c.categoria),
                 'max_equipos', c.max_equipos,
                 'equipos_lista', coalesce((
                   select jsonb_agg(inscripciones.admin_equipo(e.id, v_pendientes) order by e.nombre_norm)
                     from inscripciones.equipo e
                    where e.torneo = c.torneo and e.categoria = c.categoria
                      and (v_filtro not in ('creado', 'inscrito', 'completo')
                           or inscripciones.estado_equipo(e.id) = v_filtro)
                      and (not v_pendientes or exists (
                        select 1 from inscripciones.jugador j
                         where j.equipo_id = e.id and j.estado = 'inscrito_pendiente_pago'))
                      and (v_busqueda is null
                           or position(v_busqueda in e.nombre_norm) > 0
                           or exists (
                             select 1 from inscripciones.jugador j
                              where j.equipo_id = e.id
                                and (not v_pendientes or j.estado = 'inscrito_pendiente_pago')
                                -- identidad_norm es «nombre|fecha»: se quita la fecha.
                                and position(v_busqueda in
                                      e.nombre_norm || ' - ' || regexp_replace(j.identidad_norm, '\|[^|]*$', '')) > 0))
                 ), '[]'::jsonb))
               -- Infantil/cadete primero: la de nacidos más tarde.
               order by c.anio_nacimiento_hasta desc nulls last, c.categoria)
        from inscripciones.categoria_torneo c
       where c.torneo = p_torneo), '[]'::jsonb),
    'avisos_borrado', (
      select jsonb_agg(
               jsonb_build_object('tipo', b.tipo, 'fecha', b.fecha, 'disponible', inscripciones.ahora_madrid() >= b.fecha)
               order by b.fecha)
        from (values ('inscripciones', inscripciones.fecha_borrado_inscripciones(p_torneo)),
                     ('registros', inscripciones.fecha_borrado_registros(p_torneo))) as b (tipo, fecha)),
    'correos_fallidos', (
      select count(*)
        from inscripciones.correo_pendiente m
        left join inscripciones.jugador j on j.id = m.jugador_id
        join inscripciones.equipo e on e.id = coalesce(m.equipo_id, j.equipo_id)
       where e.torneo = p_torneo and m.estado = 'fallido'));
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_detalle_jugador (T146, FR-089, FR-090)
-- ---------------------------------------------------------------------------
-- El único camino por el que salen el DNI del tutor y los datos de salud. De un pendiente de verificación no hay
-- salud que enseñar: espera en autorizacion_pendiente (FR-105).
create function public.admin_detalle_jugador(p_webmaster uuid, p_jugador uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_jugador jsonb;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  select jsonb_build_object(
           'id', j.id, 'nombre', j.nombre_completo, 'fecha_nacimiento', j.fecha_nacimiento, 'estado', j.estado,
           'es_capitan', j.es_capitan, 'equipo', e.nombre, 'categoria', e.categoria, 'correo', j.correo,
           'telefono', j.telefono, 'contacto_emergencia_nombre', j.contacto_emergencia_nombre,
           'contacto_emergencia_telefono', j.contacto_emergencia_telefono, 'imagen_aceptada', j.imagen_aceptada)
    into v_jugador
    from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
   where j.id = p_jugador;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;

  return jsonb_build_object(
    'ok', true,
    'jugador', v_jugador,
    'tutor', (select to_jsonb(t) - 'jugador_id' from inscripciones.tutor t where t.jugador_id = p_jugador),
    'salud', (select to_jsonb(s) - 'jugador_id' from inscripciones.datos_salud s where s.jugador_id = p_jugador));
end;
$$;

-- ---------------------------------------------------------------------------
-- datos_confirmacion (T158 y T161, FR-061, FR-062)
-- ---------------------------------------------------------------------------
-- Lo que llevan C6 y C7, para el envío al marcar el pago y para el reintento de la cola: así son el mismo correo.
-- Un menor (sin correo propio) lleva `registro`: lo que guarda `registro_autorizacion`, con las casillas como las vio
-- el tutor. Nunca datos de salud, ni DNI, ni teléfonos. Un adulto lleva `consentimientos`: la clave de cada casilla
-- aceptada, en el orden del formulario (C7 pone su título corto, no el texto). Sin jugador, `{}`.
create function inscripciones.datos_confirmacion(p_jugador uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when j.correo is null then coalesce((
        select jsonb_build_object('registro', jsonb_build_object(
                 'tutor_correo', r.tutor_correo_verificado,
                 'menor_nombre', r.menor_nombre,
                 'menor_fecha_nacimiento', r.menor_fecha_nacimiento,
                 'equipo', r.equipo_nombre,
                 'categoria', r.categoria,
                 'autorizado_en', r.autorizado_en,
                 'version_privacidad', r.version_privacidad,
                 'casillas', (
                   select jsonb_agg(jsonb_build_object('texto', c.casilla ->> 'texto', 'aceptada', c.casilla -> 'aceptada')
                                    order by c.orden)
                     from jsonb_array_elements(r.casillas) with ordinality as c (casilla, orden))))
          from inscripciones.registro_autorizacion r
         where r.jugador_id = j.id), '{}'::jsonb)
      else jsonb_build_object('consentimientos', coalesce((
        select jsonb_agg(jsonb_build_object('casilla', k.codigo, 'aceptada', k.aceptada)
                         order by array_position(
                           array['normas', 'aptitud', 'proteccion_datos', 'imagen', 'info_actividades'], k.codigo))
          from inscripciones.jugador_consentimiento k
         where k.jugador_id = j.id and k.aceptada), '[]'::jsonb))
    end
      from inscripciones.jugador j
     where j.id = p_jugador), '{}'::jsonb);
$$;

-- ---------------------------------------------------------------------------
-- admin_marcar_pago (T146, FR-063, FR-066, FR-071)
-- ---------------------------------------------------------------------------
-- Marcar lo que ya está como se pide no cambia nada ni deja historial (un doble clic no cuenta). La primera vez
-- que se marca se encola C6 (menor) o C7 (adulto) y `enviar_confirmacion` es true; nunca más.
create function public.admin_marcar_pago(p_webmaster uuid, p_jugador uuid, p_pagado boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_equipo_id uuid;
  v_jugador   inscripciones.jugador%rowtype;
  v_estado    inscripciones.estado_jugador;
  v_enviar    boolean := false;
  v_correo_id uuid;
  v_tipo      inscripciones.tipo_correo;
  v_correos   jsonb := '[]'::jsonb;
  v_ahora     timestamptz := inscripciones.ahora_madrid();
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  if p_pagado is null then
    return jsonb_build_object('ok', false, 'error', 'peticion_no_valida');
  end if;

  -- Equipo antes que jugador, como en las demás RPC.
  select j.equipo_id into v_equipo_id from inscripciones.jugador j where j.id = p_jugador;
  perform 1 from inscripciones.equipo e where e.id = v_equipo_id for update;
  select j.* into v_jugador from inscripciones.jugador j where j.id = p_jugador for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  if v_jugador.estado = 'pendiente_verificacion' then
    return jsonb_build_object('ok', false, 'error', 'jugador_no_verificado');
  end if;

  v_estado := case when p_pagado then 'pagado' else 'inscrito_pendiente_pago' end;
  if v_jugador.estado <> v_estado then
    v_enviar := p_pagado and v_jugador.confirmacion_enviada_en is null;
    update inscripciones.jugador j
       set estado = v_estado,
           pagado_en = case when p_pagado then v_ahora end,
           pagado_por = case when p_pagado then p_webmaster end,
           confirmacion_enviada_en = case when v_enviar then v_ahora else j.confirmacion_enviada_en end
     where j.id = p_jugador;
    insert into inscripciones.pago_historial (jugador_id, pagado, webmaster_id)
    values (p_jugador, p_pagado, p_webmaster);
  end if;

  if v_enviar then
    -- Un menor no tiene correo propio.
    v_tipo := case when v_jugador.correo is null then 'C6' else 'C7' end;
    insert into inscripciones.correo_pendiente (tipo, jugador_id)
    values (v_tipo, p_jugador)
    returning id into v_correo_id;
    -- Con lo necesario para enviarlo ya, con la misma forma que en `reclamar_correos`.
    v_correos := jsonb_build_array(
      jsonb_build_object(
        'id', v_correo_id,
        'tipo', v_tipo,
        'equipo', (select jsonb_build_object('nombre', e.nombre, 'categoria', e.categoria)
                     from inscripciones.equipo e where e.id = v_equipo_id),
        'jugador', jsonb_build_object(
          'nombre', v_jugador.nombre_completo,
          'correo', coalesce(v_jugador.correo, (select t.correo from inscripciones.tutor t where t.jugador_id = p_jugador)),
          'idioma', v_jugador.idioma))
      || inscripciones.datos_confirmacion(p_jugador));
  end if;

  return jsonb_build_object(
    'ok', true,
    'enviar_confirmacion', v_enviar,
    'jugador', jsonb_build_object('id', p_jugador, 'nombre', v_jugador.nombre_completo, 'estado', v_estado,
                                  'pagado', p_pagado,
                                  -- Si ya salió C6 o C7, el panel no vuelve a pedir confirmación (diseno.md S8, O5).
                                  'confirmacion_enviada', v_enviar or v_jugador.confirmacion_enviada_en is not null),
    'correos', v_correos);
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_renombrar_equipo (T146, FR-067, FR-010)
-- ---------------------------------------------------------------------------
create function public.admin_renombrar_equipo(p_webmaster uuid, p_equipo uuid, p_nombre text, p_nombre_norm text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_torneo      text;
  v_restriccion text;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  select e.torneo into v_torneo from inscripciones.equipo e where e.id = p_equipo for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  if inscripciones.nombre_ofensivo(p_nombre_norm) then
    return jsonb_build_object('ok', false, 'error', 'nombre_ofensivo');
  end if;

  -- El repetido lo decide el índice único, que también cubre dos cambios a la vez.
  begin
    update inscripciones.equipo e set nombre = p_nombre, nombre_norm = p_nombre_norm where e.id = p_equipo;
  exception when unique_violation then
    get stacked diagnostics v_restriccion = constraint_name;
    if v_restriccion <> 'equipo_nombre_unico' then
      raise;
    end if;
    return jsonb_build_object('ok', false, 'error', 'nombre_repetido');
  end;

  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id, detalle)
  values (v_torneo, 'renombrar_equipo', p_webmaster, jsonb_build_object('equipo_id', p_equipo));
  return jsonb_build_object('ok', true, 'equipo', inscripciones.admin_equipo(p_equipo));
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_sacar_jugador (T146, FR-068)
-- ---------------------------------------------------------------------------
-- La cascada se lleva sus datos (tutor, salud, verificación, casillas, pagos, correos). El registro de
-- autorización y las listas con otra vida se quedan.
create function public.admin_sacar_jugador(p_webmaster uuid, p_jugador uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_equipo_id uuid;
  v_torneo    text;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  select j.equipo_id, j.torneo into v_equipo_id, v_torneo from inscripciones.jugador j where j.id = p_jugador;
  perform 1 from inscripciones.equipo e where e.id = v_equipo_id for update;
  delete from inscripciones.jugador j where j.id = p_jugador;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;

  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id, detalle)
  values (v_torneo, 'sacar_jugador', p_webmaster,
          jsonb_build_object('jugador_id', p_jugador, 'equipo_id', v_equipo_id));
  return jsonb_build_object('ok', true, 'equipo', inscripciones.admin_equipo(v_equipo_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_borrar_equipo (T146, FR-069)
-- ---------------------------------------------------------------------------
-- Borrar la fila libera la plaza y deja sin efecto el código y los dos enlaces. Bloquea categoría y después
-- equipo, el mismo orden que crear_equipo.
create function public.admin_borrar_equipo(p_webmaster uuid, p_equipo uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_torneo    text;
  v_categoria text;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  select e.torneo, e.categoria into v_torneo, v_categoria from inscripciones.equipo e where e.id = p_equipo;
  perform 1 from inscripciones.categoria_torneo c
    where c.torneo = v_torneo and c.categoria = v_categoria for update;
  delete from inscripciones.equipo e where e.id = p_equipo;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;

  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id, detalle)
  values (v_torneo, 'borrar_equipo', p_webmaster, jsonb_build_object('equipo_id', p_equipo));
  return jsonb_build_object(
    'ok', true,
    'equipo_id', p_equipo,
    'categoria', (
      select jsonb_build_object(
               'id', c.categoria,
               'equipos', (select count(*) from inscripciones.equipo e
                            where e.torneo = c.torneo and e.categoria = c.categoria),
               'max_equipos', c.max_equipos)
        from inscripciones.categoria_torneo c
       where c.torneo = v_torneo and c.categoria = v_categoria));
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_correos_fallidos (T146, FR-072)
-- ---------------------------------------------------------------------------
-- `listar` o `reenviar`. Reenviar devuelve el correo a la cola (intentos a 0, para ya); lo manda la tarea
-- programada. C2 no se reenvía: el código no se guarda, el tutor pide uno nuevo.
create function public.admin_correos_fallidos(
  p_webmaster uuid,
  p_torneo text,
  p_accion text,
  p_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tipo inscripciones.tipo_correo;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;

  if p_accion = 'listar' then
    return jsonb_build_object('ok', true, 'correos', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', m.id, 'tipo', m.tipo, 'equipo', e.nombre, 'jugador', j.nombre_completo, 'intentos', m.intentos,
                 'error', m.error, 'creado_en', m.creado_en, 'reenviable', m.tipo <> 'C2')
               order by m.creado_en, m.id)
        from inscripciones.correo_pendiente m
        left join inscripciones.jugador j on j.id = m.jugador_id
        join inscripciones.equipo e on e.id = coalesce(m.equipo_id, j.equipo_id)
       where e.torneo = p_torneo and m.estado = 'fallido'), '[]'::jsonb));
  end if;

  if p_accion is distinct from 'reenviar' then
    return jsonb_build_object('ok', false, 'error', 'peticion_no_valida');
  end if;
  select m.tipo into v_tipo
    from inscripciones.correo_pendiente m
    left join inscripciones.jugador j on j.id = m.jugador_id
    join inscripciones.equipo e on e.id = coalesce(m.equipo_id, j.equipo_id)
   where m.id = p_id and e.torneo = p_torneo and m.estado = 'fallido'
     for update of m;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  if v_tipo = 'C2' then
    return jsonb_build_object('ok', false, 'error', 'correo_no_reenviable');
  end if;

  update inscripciones.correo_pendiente m
     set estado = 'pendiente', intentos = 0, error = null, reservado_hasta = null,
         proximo_intento_en = inscripciones.ahora_madrid()
   where m.id = p_id;
  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id, detalle)
  values (p_torneo, 'reenviar_correo', p_webmaster, jsonb_build_object('correo_id', p_id));
  return jsonb_build_object('ok', true, 'correo', jsonb_build_object('id', p_id, 'tipo', v_tipo, 'estado', 'pendiente'));
end;
$$;

revoke all on function inscripciones.es_webmaster(uuid) from public, anon, authenticated;
revoke all on function inscripciones.datos_confirmacion(uuid) from public, anon, authenticated;
revoke all on function inscripciones.admin_equipo(uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_panel(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_detalle_jugador(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_marcar_pago(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_renombrar_equipo(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_sacar_jugador(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_borrar_equipo(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_correos_fallidos(uuid, text, text, uuid) from public, anon, authenticated;

grant execute on function inscripciones.es_webmaster(uuid) to service_role;
grant execute on function inscripciones.datos_confirmacion(uuid) to service_role;
grant execute on function inscripciones.admin_equipo(uuid, boolean) to service_role;
grant execute on function public.admin_panel(uuid, text, text, text) to service_role;
grant execute on function public.admin_detalle_jugador(uuid, uuid) to service_role;
grant execute on function public.admin_marcar_pago(uuid, uuid, boolean) to service_role;
grant execute on function public.admin_renombrar_equipo(uuid, uuid, text, text) to service_role;
grant execute on function public.admin_sacar_jugador(uuid, uuid) to service_role;
grant execute on function public.admin_borrar_equipo(uuid, uuid) to service_role;
grant execute on function public.admin_correos_fallidos(uuid, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- admin_sin_imagen (T151, FR-108, T5)
-- ---------------------------------------------------------------------------
-- La lista que se pasa a quienes llevan las redes sociales: solo nombre y equipo de los inscritos o pagados que
-- no dieron el permiso de imagen. Los pendientes de verificación no aparecen.
create function public.admin_sin_imagen(p_webmaster uuid, p_torneo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  return jsonb_build_object('ok', true, 'jugadores', coalesce((
    select jsonb_agg(jsonb_build_object('nombre', j.nombre_completo, 'equipo', e.nombre)
                     order by e.nombre_norm, j.nombre_completo)
      from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
     where j.torneo = p_torneo and j.estado <> 'pendiente_verificacion' and not j.imagen_aceptada), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_sin_imagen(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_sin_imagen(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- admin_es_webmaster (T147, research R9)
-- ---------------------------------------------------------------------------
-- La comprobación de la sesión: la Function la llama con el id que da Supabase Auth, al entrar y en cada petición
-- del panel, antes de dejar ver o cambiar nada. Las demás RPC de administración lo vuelven a comprobar.
create function public.admin_es_webmaster(p_webmaster uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when inscripciones.es_webmaster(p_webmaster) then jsonb_build_object('ok', true)
              else jsonb_build_object('ok', false, 'error', 'no_autorizado') end;
$$;

revoke all on function public.admin_es_webmaster(uuid) from public, anon, authenticated;
grant execute on function public.admin_es_webmaster(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- admin_cambiar_inscripciones (T164, FR-070, FR-071)
-- ---------------------------------------------------------------------------
-- `cerrar` cierra al momento y no toca la fecha. `abrir` quita el cierre a mano; con `p_cierre_efectivo`, esa pasa
-- a ser la fecha de cierre, y sin ella vale la que haya. En los dos casos la fecha que quede tiene que ser futura:
-- si ya pasó el cierre, hace falta una nueva. Que haya IBAN lo comprueba la Function antes de llamar (FR-060): la
-- base no lo conoce.
create function public.admin_cambiar_inscripciones(
  p_webmaster uuid,
  p_torneo text,
  p_accion text,
  p_cierre_efectivo timestamptz default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_torneo inscripciones.torneo%rowtype;
  v_abrir  boolean;
  v_ahora  timestamptz := inscripciones.ahora_madrid();
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  if p_accion is null or p_accion not in ('abrir', 'cerrar') then
    return jsonb_build_object('ok', false, 'error', 'peticion_no_valida');
  end if;
  v_abrir := p_accion = 'abrir';

  select t.* into v_torneo from inscripciones.torneo t where t.id = p_torneo for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  if v_abrir and coalesce(p_cierre_efectivo, v_torneo.cierre_efectivo) <= v_ahora then
    return jsonb_build_object('ok', false, 'error', 'cierre_en_el_pasado');
  end if;

  update inscripciones.torneo t
     set cerrada_a_mano = not v_abrir,
         cierre_efectivo = case when v_abrir then coalesce(p_cierre_efectivo, t.cierre_efectivo)
                                else t.cierre_efectivo end,
         actualizado_en = v_ahora
   where t.id = p_torneo
   returning t.* into v_torneo;

  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id)
  values (p_torneo,
          (case when v_abrir then 'abrir_inscripciones' else 'cerrar_inscripciones' end)::inscripciones.accion_admin,
          p_webmaster);

  return jsonb_build_object(
    'ok', true,
    'torneo', jsonb_build_object(
      'inscripciones_abiertas', inscripciones.inscripciones_abiertas(p_torneo),
      'cierre_efectivo', v_torneo.cierre_efectivo,
      'cerrada_a_mano', v_torneo.cerrada_a_mano));
end;
$$;

revoke all on function public.admin_cambiar_inscripciones(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_cambiar_inscripciones(uuid, text, text, timestamptz) to service_role;
