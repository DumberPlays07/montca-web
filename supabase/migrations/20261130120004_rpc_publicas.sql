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

-- Solo service_role las ejecuta (data-model §8, principio 3).
revoke all on function inscripciones.ahora_madrid() from public, anon, authenticated;
revoke all on function inscripciones.inscripciones_abiertas(text) from public, anon, authenticated;
revoke all on function inscripciones.estado_equipo(uuid) from public, anon, authenticated;
revoke all on function inscripciones.fecha_borrado_inscripciones(text) from public, anon, authenticated;
revoke all on function inscripciones.fecha_borrado_registros(text) from public, anon, authenticated;
revoke all on function inscripciones.generar_codigo_equipo() from public, anon, authenticated;
revoke all on function inscripciones.generar_token() from public, anon, authenticated;

grant execute on function inscripciones.ahora_madrid() to service_role;
grant execute on function inscripciones.inscripciones_abiertas(text) to service_role;
grant execute on function inscripciones.estado_equipo(uuid) to service_role;
grant execute on function inscripciones.fecha_borrado_inscripciones(text) to service_role;
grant execute on function inscripciones.fecha_borrado_registros(text) to service_role;
grant execute on function inscripciones.generar_codigo_equipo() to service_role;
grant execute on function inscripciones.generar_token() to service_role;
