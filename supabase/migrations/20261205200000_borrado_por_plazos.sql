-- Borrado por plazos (T180, spec 002 US19; HU-18, FR-081 a FR-086, data-model §8.4, contrato RPC).
--
-- Solo añade funciones y permisos. La única función existente que se reemplaza es `admin_panel` (solo lectura), para
-- que diga de cada borrado si está hecho y cuándo. No toca tablas, tipos, disparadores ni datos.
--
-- Nada se borra solo: los dos borrados los pide un webmaster desde el panel.

-- ---------------------------------------------------------------------------
-- admin_borrar_datos_inscripcion: el grupo B, desde el 03/04/2027 (FR-082)
-- ---------------------------------------------------------------------------
-- Borra todos los equipos del torneo; la cascada se lleva jugadores, tutores, salud, verificaciones, casillas, pagos,
-- correos y rastros de enlaces. Los grupos C y D no tienen claves foráneas hacia aquí: no se tocan.
create function public.admin_borrar_datos_inscripcion(p_webmaster uuid, p_torneo text, p_confirmacion text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_nombre text;
  v_desde  timestamptz;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  -- Bloqueo de la fila del torneo: dos pulsaciones a la vez van una detrás de otra.
  select t.nombre into v_nombre from inscripciones.torneo t where t.id = p_torneo for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  v_desde := inscripciones.fecha_borrado_inscripciones(p_torneo);
  if inscripciones.ahora_madrid() < v_desde then
    return jsonb_build_object('ok', false, 'error', 'plazo_no_cumplido', 'disponible_desde', v_desde);
  end if;
  if p_confirmacion is distinct from v_nombre then
    return jsonb_build_object('ok', false, 'error', 'confirmacion_incorrecta');
  end if;

  delete from inscripciones.equipo e where e.torneo = p_torneo;
  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id)
  values (p_torneo, 'borrar_datos_inscripcion', p_webmaster);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.admin_borrar_datos_inscripcion(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_borrar_datos_inscripcion(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- admin_borrar_registros_autorizacion: el grupo C, desde el 03/01/2028 (FR-083)
-- ---------------------------------------------------------------------------
-- Exige que el borrado de inscripciones ya esté hecho: si no, quedarían menores sin su registro de autorización.
-- `aviso_borrado` no se borra: no tiene datos personales y sin él los avisos volverían a salir.
create function public.admin_borrar_registros_autorizacion(p_webmaster uuid, p_torneo text, p_confirmacion text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_nombre text;
  v_desde  timestamptz;
begin
  if not inscripciones.es_webmaster(p_webmaster) then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  select t.nombre into v_nombre from inscripciones.torneo t where t.id = p_torneo for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  v_desde := inscripciones.fecha_borrado_registros(p_torneo);
  if inscripciones.ahora_madrid() < v_desde then
    return jsonb_build_object('ok', false, 'error', 'plazo_no_cumplido', 'disponible_desde', v_desde);
  end if;
  if not exists (
    select 1 from inscripciones.registro_administracion r
     where r.torneo = p_torneo and r.accion = 'borrar_datos_inscripcion'
  ) then
    return jsonb_build_object('ok', false, 'error', 'inscripciones_sin_borrar');
  end if;
  if p_confirmacion is distinct from v_nombre then
    return jsonb_build_object('ok', false, 'error', 'confirmacion_incorrecta');
  end if;

  -- El interruptor de la migración 3: local a esta transacción y apagado en cuanto se ha borrado.
  perform set_config('inscripciones.permitir_borrado', 'on', true);
  delete from inscripciones.registro_autorizacion r where r.torneo = p_torneo;
  delete from inscripciones.registro_administracion r where r.torneo = p_torneo;
  perform set_config('inscripciones.permitir_borrado', 'off', true);

  insert into inscripciones.registro_administracion (torneo, accion, webmaster_id)
  values (p_torneo, 'borrar_registros_autorizacion', p_webmaster);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.admin_borrar_registros_autorizacion(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_borrar_registros_autorizacion(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Avisos de borrado (FR-081, FR-085): no pasan por la cola de correos
-- ---------------------------------------------------------------------------
-- Los avisos cuya fecha ya llegó y que no constan como enviados, con los correos de los webmasters. No marca nada.
-- Es el único sitio que lee auth.users.
create function public.avisos_borrado_vencidos(p_torneo text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ok', true,
    'avisos', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'tipo', b.tipo,
                 'fecha', b.fecha,
                 'correos', coalesce((
                   select jsonb_agg(u.email order by u.email)
                     from inscripciones.webmaster w join auth.users u on u.id = w.usuario_id
                    where u.email is not null), '[]'::jsonb))
               order by b.fecha)
        from (values ('inscripciones', inscripciones.fecha_borrado_inscripciones(p_torneo)),
                     ('registros', inscripciones.fecha_borrado_registros(p_torneo))) as b (tipo, fecha)
       where inscripciones.ahora_madrid() >= b.fecha
         and not exists (
           select 1 from inscripciones.aviso_borrado a where a.torneo = p_torneo and a.tipo = b.tipo)
    ), '[]'::jsonb));
$$;

revoke all on function public.avisos_borrado_vencidos(text) from public, anon, authenticated;
grant execute on function public.avisos_borrado_vencidos(text) to service_role;

create function public.marcar_aviso_borrado(p_torneo text, p_tipo text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_torneo is null or p_tipo is null or p_tipo not in ('inscripciones', 'registros') then
    return jsonb_build_object('ok', false, 'error', 'peticion_no_valida');
  end if;
  insert into inscripciones.aviso_borrado (torneo, tipo)
  values (p_torneo, p_tipo)
  on conflict (torneo, tipo) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.marcar_aviso_borrado(text, text) from public, anon, authenticated;
grant execute on function public.marcar_aviso_borrado(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- admin_panel: la de la migración 5 con `hecho` y `hecho_en` en `avisos_borrado`
-- ---------------------------------------------------------------------------
-- `hecho_en` sale de la anotación del borrado. El de registros se lleva la anotación del de inscripciones (FR-083),
-- pero lo exigía: si está hecho el de registros, el de inscripciones sigue hecho, ya sin fecha.
create or replace function public.admin_panel(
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
               jsonb_build_object(
                 'tipo', b.tipo,
                 'fecha', b.fecha,
                 'disponible', inscripciones.ahora_madrid() >= b.fecha,
                 'hecho', h.en is not null or (b.tipo = 'inscripciones' and exists (
                   select 1 from inscripciones.registro_administracion r
                    where r.torneo = p_torneo and r.accion = 'borrar_registros_autorizacion')),
                 'hecho_en', h.en)
               order by b.fecha)
        from (values ('inscripciones', inscripciones.fecha_borrado_inscripciones(p_torneo),
                      'borrar_datos_inscripcion'::inscripciones.accion_admin),
                     ('registros', inscripciones.fecha_borrado_registros(p_torneo),
                      'borrar_registros_autorizacion'::inscripciones.accion_admin)) as b (tipo, fecha, accion)
       cross join lateral (
         -- La primera vez: es cuando se borraron los datos.
         select min(r.en) as en from inscripciones.registro_administracion r
          where r.torneo = p_torneo and r.accion = b.accion) as h),
    'correos_fallidos', (
      select count(*)
        from inscripciones.correo_pendiente m
        left join inscripciones.jugador j on j.id = m.jugador_id
        join inscripciones.equipo e on e.id = coalesce(m.equipo_id, j.equipo_id)
       where e.torneo = p_torneo and m.estado = 'fallido'));
end;
$$;

revoke all on function public.admin_panel(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_panel(uuid, text, text, text) to service_role;
