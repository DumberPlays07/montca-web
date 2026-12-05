-- US20: panel del capitán y recuperación de su enlace (T188, FR-073 a FR-075, contracts/rpc-base-de-datos.md).
--
-- Va en una migración aparte porque las inscripciones ya están abiertas en producción: las anteriores no se editan.
-- SOLO AÑADE dos funciones y sus permisos. No crea, cambia ni borra tablas ni datos: la acción `recuperar_gestion`
-- del límite de intentos y el tipo `C8` de la cola ya existían.

-- ---------------------------------------------------------------------------
-- panel_capitan
-- ---------------------------------------------------------------------------
-- Entra solo con el token de gestión (el de invitación no abre nada, FR-074). Solo lectura. Devuelve del equipo el
-- nombre, la categoría, el estado, el código y el token de invitación (para compartirlos); de cada jugador, el
-- nombre y el estado; y el mínimo, el máximo, cuántos faltan, cuántos quedan, el cierre y si siguen abiertas.
-- NUNCA correos, teléfonos, fechas de nacimiento, DNI ni salud: si se añade una columna aquí, que no sea de esas.
-- No lleva límite de intentos: el token es de 128 bits (research R4).
create function public.panel_capitan(
  p_token_gestion text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_equipo    inscripciones.equipo%rowtype;
  v_min       integer;
  v_max       integer;
  v_cierre    timestamptz;
  v_contables integer;
  v_jugadores jsonb;
begin
  select e.* into v_equipo
    from inscripciones.equipo e
   where e.token_gestion = nullif(btrim(p_token_gestion), '');
  if not found then
    return jsonb_build_object('ok', false, 'error', 'enlace_no_valido');
  end if;

  select ct.min_jugadores, ct.max_jugadores
    into v_min, v_max
    from inscripciones.categoria_torneo ct
   where ct.torneo = v_equipo.torneo and ct.categoria = v_equipo.categoria;

  select t.cierre_efectivo into v_cierre
    from inscripciones.torneo t
   where t.id = v_equipo.torneo;

  select count(*) filter (where j.estado in ('inscrito_pendiente_pago', 'pagado')),
         coalesce(
           jsonb_agg(jsonb_build_object('nombre', j.nombre_completo, 'estado', j.estado)
                     order by j.creado_en, j.nombre_completo),
           '[]'::jsonb)
    into v_contables, v_jugadores
    from inscripciones.jugador j
   where j.equipo_id = v_equipo.id;

  return jsonb_build_object(
    'ok', true,
    'equipo', jsonb_build_object(
      'nombre', v_equipo.nombre,
      'categoria', v_equipo.categoria,
      'estado', inscripciones.estado_equipo(v_equipo.id),
      'codigo', v_equipo.codigo,
      'token_invitacion', v_equipo.token_invitacion),
    'jugadores', v_jugadores,
    'minimo', v_min,
    'maximo', v_max,
    'faltan', greatest(v_min - v_contables, 0),
    'quedan', greatest(v_max - v_contables, 0),
    'cierre_efectivo', v_cierre,
    'inscripciones_abiertas', inscripciones.inscripciones_abiertas(v_equipo.torneo));
end;
$$;

revoke all on function public.panel_capitan(text) from public, anon, authenticated;
grant execute on function public.panel_capitan(text) to service_role;

-- ---------------------------------------------------------------------------
-- recuperar_gestion
-- ---------------------------------------------------------------------------
-- Con el código del equipo y el correo con el que se creó, encola C8. Responde `ok` coincidan o no (FR-075): sin
-- coincidencia, `correos` va vacío. Con coincidencia devuelve además lo justo para que la Function construya C8 al
-- momento; la API no reenvía nada de eso. El destinatario es el correo guardado, nunca el escrito.
-- El límite de intentos no está aquí: lo aplica `registrar_intento`, que la Function llama antes.
create function public.recuperar_gestion(
  p_codigo text,
  p_correo text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_equipo inscripciones.equipo%rowtype;
  v_correo uuid;
begin
  select e.* into v_equipo
    from inscripciones.equipo e
   where e.codigo = regexp_replace(p_codigo, '\s', '', 'g')
     and lower(btrim(e.contacto_correo)) = lower(btrim(p_correo));
  if not found then
    return jsonb_build_object('ok', true, 'correos', '[]'::jsonb);
  end if;

  insert into inscripciones.correo_pendiente (tipo, equipo_id)
  values ('C8', v_equipo.id)
  returning id into v_correo;

  return jsonb_build_object(
    'ok', true,
    'correos', jsonb_build_array(jsonb_build_object('id', v_correo, 'tipo', 'C8')),
    'equipo', jsonb_build_object(
      'nombre', v_equipo.nombre,
      'idioma', v_equipo.idioma,
      'token_gestion', v_equipo.token_gestion,
      'contacto_correo', v_equipo.contacto_correo));
end;
$$;

revoke all on function public.recuperar_gestion(text, text) from public, anon, authenticated;
grant execute on function public.recuperar_gestion(text, text) to service_role;
