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
