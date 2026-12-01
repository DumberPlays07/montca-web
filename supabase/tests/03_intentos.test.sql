-- pgTAP 03: límite de intentos por IP (T037, data-model.md §7, FR-028, FR-106, FR-107, FR-109).
-- registrar_intento cuenta por ventana fija y por acción; purgar_intentos borra lo de más de 2 h;
-- pg_cron lo ejecuta cada 10 minutos.
-- El reloj no se falsea (data-model §8, principio 4): las ventanas viejas se simulan insertando
-- filas con una `ventana` anterior.
begin;
select plan(26);

-- Ayuda: llama `n` veces a registrar_intento y devuelve la respuesta de la última.
create function pg_temp.repetir(p_ip text, p_accion text, p_veces int, p_contar boolean default true)
returns jsonb
language plpgsql
as $$
declare
  v_respuesta jsonb;
begin
  for i in 1..p_veces loop
    v_respuesta := public.registrar_intento(p_ip, p_accion, p_contar);
  end loop;
  return v_respuesta;
end;
$$;

-- Ayuda: gasta los `n` intentos del límite y dice si el último pasó y si el siguiente no.
-- Va en plpgsql para que el orden de las llamadas sea el escrito (un AND de SQL no lo garantiza).
create function pg_temp.agotar(p_ip text, p_accion text, p_limite int)
returns text
language plpgsql
as $$
declare
  v_ultimo boolean;
  v_siguiente boolean;
begin
  v_ultimo := (pg_temp.repetir(p_ip, p_accion, p_limite) ->> 'permitido')::boolean;
  v_siguiente := (public.registrar_intento(p_ip, p_accion) ->> 'permitido')::boolean;
  return format('ultimo=%s siguiente=%s', v_ultimo::text, v_siguiente::text);
end;
$$;

-- 1 a 9 · Cada acción con su límite: el último intento permitido pasa y el siguiente no.
-- (acción, límite) de data-model §7.
select is(pg_temp.agotar('ip-a', 'codigo_equipo', 10), 'ultimo=true siguiente=false', 'codigo_equipo: 10 sí, el 11 no');

select is(pg_temp.agotar('ip-a', 'estado_verificacion', 10), 'ultimo=true siguiente=false', 'estado_verificacion: 10 sí, el 11 no');

select is(pg_temp.agotar('ip-a', 'recuperar_gestion', 5), 'ultimo=true siguiente=false', 'recuperar_gestion: 5 sí, el 6 no');

select is(pg_temp.agotar('ip-a', 'crear_equipo', 3), 'ultimo=true siguiente=false', 'crear_equipo: 3 sí, el 4 no');

select is(pg_temp.agotar('ip-a', 'formulario_tutor', 10), 'ultimo=true siguiente=false', 'formulario_tutor: 10 sí, el 11 no');

select is(pg_temp.agotar('ip-a', 'verificar_codigo', 20), 'ultimo=true siguiente=false', 'verificar_codigo: 20 sí, el 21 no');

select is(pg_temp.agotar('ip-a', 'reenviar_codigo', 10), 'ultimo=true siguiente=false', 'reenviar_codigo: 10 sí, el 11 no');

select is(pg_temp.agotar('ip-a', 'sesion_admin', 5), 'ultimo=true siguiente=false', 'sesion_admin: 5 sí, el 6 no');

-- 9 · La respuesta lleva el contador y el tiempo que falta para la ventana siguiente.
select is(
  (select (r ->> 'intentos')::int from (select public.registrar_intento('ip-b', 'recuperar_gestion') as r) x),
  1, 'el primer intento de una IP nueva devuelve intentos = 1');

select ok(
  (select (r ->> 'reintentar_en')::int between 1 and 600
     from (select public.registrar_intento('ip-b', 'recuperar_gestion') as r) x),
  'ventana de 10 min: reintentar_en está entre 1 y 600 segundos');

select ok(
  (select (r ->> 'reintentar_en')::int between 1 and 3600
     from (select public.registrar_intento('ip-b', 'crear_equipo') as r) x),
  'ventana de 1 h: reintentar_en está entre 1 y 3600 segundos');

-- 12 a 14 · contar = false solo consulta.
select is(
  (select (r ->> 'intentos')::int
     from (select public.registrar_intento('ip-c', 'crear_equipo', false) as r) x),
  0, 'contar false en una IP nueva: intentos = 0 y no crea fila');
select is(
  (select count(*)::int from inscripciones.intento_acceso where ip_hash = 'ip-c'),
  0, 'contar false no escribe en intento_acceso');

select is(
  (pg_temp.repetir('ip-c', 'crear_equipo', 3) ->> 'permitido')::boolean::text
  || ' ' || (pg_temp.repetir('ip-c', 'crear_equipo', 1, false) ->> 'permitido')::boolean::text,
  'true false', 'con 3 intentos ya contados, consultar dice que el siguiente no se permite');

select is(
  (select contador from inscripciones.intento_acceso where ip_hash = 'ip-c' and accion = 'crear_equipo'),
  3, 'la consulta (contar false) no ha subido el contador');

-- 15 · contar por defecto es true.
select is(
  (select (r ->> 'intentos')::int from (select public.registrar_intento('ip-d', 'codigo_equipo') as r) x),
  1, 'sin el tercer parámetro, cuenta');

-- 16 a 17 · Aislamiento entre IP y entre acciones.
select is(
  (select (r ->> 'intentos')::int from (select public.registrar_intento('ip-e', 'codigo_equipo') as r) x),
  1, 'otra IP empieza en 1 aunque ip-a agotara su límite');
select is(
  (select count(*)::int from inscripciones.intento_acceso where ip_hash = 'ip-a'),
  8, 'ip-a tiene una fila por cada una de sus ocho acciones');

-- 18 · Una ventana anterior no cuenta: la nueva empieza de cero.
insert into inscripciones.intento_acceso (ip_hash, accion, ventana, contador)
values ('ip-f', 'codigo_equipo', now() - interval '2 hours', 10);
select is(
  (select (r ->> 'intentos')::int from (select public.registrar_intento('ip-f', 'codigo_equipo') as r) x),
  1, 'una ventana vieja con 10 intentos no bloquea la ventana actual');

-- 19 · Acción desconocida y entrada vacía.
select is(
  public.registrar_intento('ip-g', 'accion_inventada') ->> 'error',
  'accion_desconocida', 'una acción que no existe devuelve ok false, no lanza');
select is(
  public.registrar_intento('', 'codigo_equipo') ->> 'error',
  'ip_hash_vacio', 'un ip_hash vacío devuelve ok false: nunca se cuenta sin IP');

-- 21 a 22 · Purga: lo de más de 2 horas se borra y lo demás se queda.
insert into inscripciones.intento_acceso (ip_hash, accion, ventana, contador) values
  ('ip-p', 'codigo_equipo', now() - interval '3 hours', 1),
  ('ip-p', 'recuperar_gestion', now() - interval '2 hours 1 minute', 1),
  ('ip-p', 'crear_equipo', now() - interval '1 hour 59 minutes', 1),
  ('ip-p', 'sesion_admin', now(), 1);
select is(
  (public.purgar_intentos() ->> 'borrados')::int >= 2, true,
  'purgar_intentos borra al menos las dos filas de más de 2 h');
select is(
  (select array_agg(accion order by accion) from inscripciones.intento_acceso where ip_hash = 'ip-p'),
  array['crear_equipo', 'sesion_admin'],
  'la purga deja las filas de menos de 2 h');

-- 23 a 25 · pg_cron y permisos.
select is(
  (select schedule from cron.job where jobname = 'purgar_intentos'),
  '*/10 * * * *', 'pg_cron purga los intentos cada 10 minutos');
select ok(
  (select command like '%purgar_intentos%' from cron.job where jobname = 'purgar_intentos'),
  'el trabajo de pg_cron llama a purgar_intentos');
select is(
  has_function_privilege('service_role', 'public.registrar_intento(text, text, boolean)', 'execute')
  and has_function_privilege('service_role', 'public.purgar_intentos()', 'execute')
  and not has_function_privilege('anon', 'public.registrar_intento(text, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.purgar_intentos()', 'execute'),
  true, 'solo service_role ejecuta registrar_intento y purgar_intentos');

select * from finish();
rollback;
