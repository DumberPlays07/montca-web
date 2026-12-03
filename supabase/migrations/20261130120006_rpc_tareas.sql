-- Migración 6: RPC de las tareas programadas y purgas.
-- Spec 002 (inscripciones del torneo), data-model.md §9.

-- ---------------------------------------------------------------------------
-- purgar_intentos (T037, data-model §7)
-- ---------------------------------------------------------------------------
-- La ejecuta pg_cron cada 10 minutos (migración 8). Las ventanas duran 10 minutos o 1 hora, así
-- que 2 horas bastan para no perder ninguna cuenta viva y mantienen las IP (hasheadas) muy por
-- debajo de las 24 h de FR-028. Devuelve cuántas filas borró.
create function public.purgar_intentos()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_borrados integer;
begin
  delete from inscripciones.intento_acceso
   where ventana < inscripciones.ahora_madrid() - interval '2 hours';
  get diagnostics v_borrados = row_count;
  return jsonb_build_object('ok', true, 'borrados', v_borrados);
end;
$$;

revoke all on function public.purgar_intentos() from public, anon, authenticated;
grant execute on function public.purgar_intentos() to service_role;

-- ---------------------------------------------------------------------------
-- marcar_correo (T034, research R7)
-- ---------------------------------------------------------------------------
-- Anota el resultado de un intento de envío de una fila de correo_pendiente.
--   · 'ok'    → enviado (con su fecha); quita la reserva y el error.
--   · 'error' → suma un intento. Un error no reintentable (dirección rechazada) o el quinto
--               intento dejan el correo `fallido`, que el panel enseña con «Reenviar» (FR-072).
--               Si no, vuelve a `pendiente` con una espera creciente: 5, 15, 45 y 135 minutos.
-- `p_error` es un código del proveedor, nunca texto libre: la cola no guarda nada personal
-- (FR-091). Lo que no tenga forma de código se guarda como `error_desconocido`.
-- Un correo ya enviado no vuelve atrás: un error tardío (dos envíos a la vez) no lo toca.
-- `fallido` es final hasta que un webmaster lo reenvía desde el panel, que lo devuelve a
-- `pendiente`: reclamar_correos solo coge `pendiente`, y esta función no toca una fila
-- `fallido` (ni para enviarla ni para sumarle un intento).
create function public.marcar_correo(
  p_id uuid,
  p_resultado text,
  p_error text default null,
  p_reintentable boolean default true
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Intentos tras los cuales el correo queda fallido (research R7).
  c_max_intentos constant integer := 5;
  -- Primera espera; cada fallo la multiplica por 3.
  c_espera_base constant interval := interval '5 minutes';
  v_ahora    timestamptz := inscripciones.ahora_madrid();
  v_correo   inscripciones.correo_pendiente%rowtype;
  v_intentos integer;
  v_estado   inscripciones.estado_correo;
begin
  if p_resultado is null or p_resultado not in ('ok', 'error') then
    return jsonb_build_object('ok', false, 'error', 'resultado_no_valido');
  end if;

  select c.* into v_correo
    from inscripciones.correo_pendiente c
   where c.id = p_id
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'correo_no_encontrado');
  end if;

  if v_correo.estado in ('enviado', 'fallido') then
    return jsonb_build_object('ok', true, 'estado', v_correo.estado, 'intentos', v_correo.intentos);
  end if;

  if p_resultado = 'ok' then
    update inscripciones.correo_pendiente
       set estado = 'enviado', enviado_en = v_ahora, reservado_hasta = null, error = null
     where id = p_id;
    return jsonb_build_object('ok', true, 'estado', 'enviado', 'intentos', v_correo.intentos);
  end if;

  v_intentos := v_correo.intentos + 1;
  -- Un error no reintentable es `fallido` a la primera; uno reintentable, al quinto intento.
  if not coalesce(p_reintentable, true) or v_intentos >= c_max_intentos then
    v_estado := 'fallido';
  else
    v_estado := 'pendiente';
  end if;

  update inscripciones.correo_pendiente
     set estado = v_estado,
         intentos = v_intentos,
         error = case when p_error ~ '^[a-z0-9_]{1,60}$' then p_error else 'error_desconocido' end,
         reservado_hasta = null,
         proximo_intento_en = case
           when v_estado = 'pendiente' then v_ahora + c_espera_base * power(3, v_intentos - 1)
           else proximo_intento_en
         end
   where id = p_id;

  return jsonb_build_object('ok', true, 'estado', v_estado, 'intentos', v_intentos);
end;
$$;

revoke all on function public.marcar_correo(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.marcar_correo(uuid, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- reclamar_correos (T068, research R7)
-- ---------------------------------------------------------------------------
-- La coge la función programada para reintentar lo que no salió al momento. Devuelve hasta
-- `p_limite` correos `pendiente` cuya espera (`proximo_intento_en`) ya venció y que nadie tiene
-- reservados, y los **reserva 5 minutos** (`reservado_hasta`) para que la siguiente pasada, o un
-- envío que sigue en marcha, no los pise. La reserva se quita al anotar el resultado con
-- marcar_correo; si el envío se queda a medias, vence sola y el correo se vuelve a coger.
--   · `FOR UPDATE SKIP LOCKED`: dos pasadas a la vez no se llevan el mismo correo.
--   · Solo `pendiente`: un `fallido` es final hasta que un webmaster lo reenvía (marcar_correo
--     tampoco lo toca) y un `enviado` ya salió.
--   · `p_tipos` limita los tipos (`{C1}`): lo que la función aún no sabe construir se queda como
--     estaba, sin reserva y sin gastar intentos. Nulo: todos los tipos.
--   · `p_limite` se queda entre 1 y 100; nulo, 20.
-- Cada correo lleva lo necesario para construirlo al enviar (la cola no guarda nada personal,
-- research R7): su tipo, los intentos y el equipo (el propio, o el del jugador) con el destinatario
-- del equipo, el código y los dos tokens. Si es de un jugador, también su id, su nombre, el correo y el
-- idioma de quien lo recibe (el suyo o, en un menor, los de su tutor) y el importe del torneo (C4 y C5).
-- Nada más: ni teléfonos, ni DNI, ni fechas de nacimiento, ni claves de envío. El IBAN no está en la base.
-- C6 y C7 llevan además `inscripciones.datos_confirmacion` (migración 5); C6 sí lleva la fecha de nacimiento del
-- menor, porque su justificante la dice.
-- C3 lleva además el enlace de reanudación y cuándo se borrará la inscripción; un C3 de una inscripción que ya no
-- está pendiente, o que ha cumplido las 48 horas, no se reclama: no hay nada que recordar.
create function public.reclamar_correos(
  p_limite integer default 20,
  p_tipos text[] default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Lo que dura la reserva de un correo reclamado.
  c_reserva constant interval := interval '5 minutes';
  c_limite_por_defecto constant integer := 20;
  c_limite_maximo constant integer := 100;
  v_ahora   timestamptz := inscripciones.ahora_madrid();
  v_limite  integer := least(greatest(coalesce(p_limite, c_limite_por_defecto), 1), c_limite_maximo);
  v_correos jsonb;
begin
  with elegidos as (
    select c.id
      from inscripciones.correo_pendiente c
     where c.estado = 'pendiente'
       and c.proximo_intento_en <= v_ahora
       and (c.reservado_hasta is null or c.reservado_hasta <= v_ahora)
       and (p_tipos is null or c.tipo::text = any (p_tipos))
       and (c.tipo <> 'C3' or exists (
             select 1
               from inscripciones.verificacion v join inscripciones.jugador j on j.id = v.jugador_id
              where j.id = c.jugador_id and j.creado_en > v_ahora - interval '48 hours'))
     order by c.proximo_intento_en, c.creado_en, c.id
     limit v_limite
       for update skip locked
  ),
  reservados as (
    update inscripciones.correo_pendiente c
       set reservado_hasta = v_ahora + c_reserva
      from elegidos e
     where c.id = e.id
    returning c.id, c.tipo, c.intentos, c.equipo_id, c.jugador_id, c.proximo_intento_en, c.creado_en
  )
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', r.id,
               'tipo', r.tipo,
               'intentos', r.intentos,
               'equipo', jsonb_build_object(
                 'id', e.id,
                 'nombre', e.nombre,
                 'categoria', e.categoria,
                 'codigo', e.codigo,
                 'token_invitacion', e.token_invitacion,
                 'token_gestion', e.token_gestion,
                 'idioma', e.idioma,
                 'contacto_correo', e.contacto_correo
               )
             ) || case
               when j.id is not null then jsonb_build_object(
                 'jugador', jsonb_build_object(
                   'id', j.id,
                   'nombre', j.nombre_completo,
                   -- Un menor no tiene correo propio: el destinatario es su tutor.
                   'correo', coalesce(j.correo, t.correo),
                   'idioma', j.idioma
                 ),
                 'importe_centimos', tn.importe_centimos)
               else '{}'::jsonb
             end || case
               when r.tipo = 'C3' then jsonb_build_object(
                 'verificacion', jsonb_build_object(
                   'token_reanudacion', v.token_reanudacion,
                   'borrado_en', j.creado_en + interval '48 hours'))
               else '{}'::jsonb
             end || case
               when r.tipo in ('C6', 'C7') then inscripciones.datos_confirmacion(j.id)
               else '{}'::jsonb
             end
             order by r.proximo_intento_en, r.creado_en, r.id
           ),
           '[]'::jsonb
         )
    into v_correos
    from reservados r
    left join inscripciones.jugador j on j.id = r.jugador_id
    left join inscripciones.tutor t on t.jugador_id = j.id
    left join inscripciones.verificacion v on v.jugador_id = j.id
    join inscripciones.equipo e on e.id = coalesce(r.equipo_id, j.equipo_id)
    join inscripciones.torneo tn on tn.id = e.torneo;

  return jsonb_build_object('ok', true, 'correos', v_correos);
end;
$$;

revoke all on function public.reclamar_correos(integer, text[]) from public, anon, authenticated;
grant execute on function public.reclamar_correos(integer, text[]) to service_role;

-- ---------------------------------------------------------------------------
-- encolar_recordatorios (T128, FR-049, research R5 y R7)
-- ---------------------------------------------------------------------------
-- La llama la función programada antes de los reintentos. A las 24 horas del envío del formulario (no del último
-- código) encola un C3 por inscripción pendiente. Marcar y encolar es una sola sentencia: dos pasadas a la vez no
-- pueden encolar dos.
create function public.encolar_recordatorios()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ahora     timestamptz := inscripciones.ahora_madrid();
  v_encolados integer;
begin
  with marcadas as (
    update inscripciones.verificacion v
       set recordatorio_enviado_en = v_ahora
      from inscripciones.jugador j
     where j.id = v.jugador_id
       and v.recordatorio_enviado_en is null
       and j.creado_en <= v_ahora - interval '24 hours'
       and j.creado_en > v_ahora - interval '48 hours'
    returning v.jugador_id
  )
  insert into inscripciones.correo_pendiente (tipo, jugador_id)
  select 'C3', m.jugador_id from marcadas m;
  get diagnostics v_encolados = row_count;
  return jsonb_build_object('ok', true, 'encolados', v_encolados);
end;
$$;

revoke all on function public.encolar_recordatorios() from public, anon, authenticated;
grant execute on function public.encolar_recordatorios() to service_role;

-- ---------------------------------------------------------------------------
-- purgar_caducados (T128, FR-050, FR-102, FR-104)
-- ---------------------------------------------------------------------------
-- La ejecuta pg_cron cada 5 minutos (migración 8). Borra las inscripciones sin verificar a las 48 horas del envío
-- del formulario con todo lo suyo (en cascada) y deja su enlace como `caducado`; también los correos enviados de
-- más de 7 días y los rastros de enlaces de más de 7 días.
create function public.purgar_caducados()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ahora         timestamptz := inscripciones.ahora_madrid();
  v_inscripciones integer;
  v_correos       integer;
  v_rastros       integer;
begin
  with borradas as (
    delete from inscripciones.jugador j
     using inscripciones.verificacion v
     where v.jugador_id = j.id
       and j.estado = 'pendiente_verificacion'
       and j.creado_en <= v_ahora - interval '48 hours'
    returning v.token_reanudacion, j.equipo_id
  )
  insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
  select b.token_reanudacion, b.equipo_id, 'caducado' from borradas b;
  get diagnostics v_inscripciones = row_count;

  delete from inscripciones.correo_pendiente c
   where c.estado = 'enviado' and c.enviado_en < v_ahora - interval '7 days';
  get diagnostics v_correos = row_count;

  delete from inscripciones.verificacion_cerrada c
   where c.cerrado_en < v_ahora - interval '7 days';
  get diagnostics v_rastros = row_count;

  return jsonb_build_object('ok', true, 'inscripciones', v_inscripciones, 'correos', v_correos, 'rastros', v_rastros);
end;
$$;

revoke all on function public.purgar_caducados() from public, anon, authenticated;
grant execute on function public.purgar_caducados() to service_role;
