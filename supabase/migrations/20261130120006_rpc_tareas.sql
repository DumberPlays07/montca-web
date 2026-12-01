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
