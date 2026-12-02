-- pgTAP 20: cola de correos, lado de la función programada (T067, research R7, contracts/rpc-base-de-datos.md).
-- reclamar_correos: coge solo lo `pendiente` y vencido, respeta la reserva, ordena por antigüedad, admite un
-- máximo y un filtro de tipos, y lleva los datos del equipo para construir el correo al enviar. Con
-- marcar_correo forma el ciclo completo: error → espera creciente → quinto fallo `fallido` y ya no se coge.
-- (El detalle de marcar_correo está en 05_marcar_correo.test.sql.)
-- El reloj no se falsea (data-model §8, principio 4): lo vencido y lo reservado se preparan moviendo las
-- fechas de las filas; dentro de la transacción `now()` no avanza.
begin;
select plan(43);

-- Un torneo, dos equipos y un jugador para colgar los correos.
insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-cola', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-cola', 'cat-a', 4, 5, 10);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-cola', 'cat-a', 'Los Rayos', 'los rayos', '123456',
   'tokeninvitacion0000001', 'tokengestion00000000001', 'capitan@ejemplo.test', '600000001', 'es',
   '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000e2', 'torneo-cola', 'cat-a', 'Els Xicotets', 'els xicotets', '654321',
   'tokeninvitacion0000002', 'tokengestion00000000002', 'tutor@ejemplo.test', '600000002', 'ca',
   '00000000-0000-0000-0000-0000000000c2');
insert into inscripciones.jugador (id, equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm,
                                   correo, correo_norm, estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e2', 'torneo-cola',
        'Marta Soler', date '2012-03-14', 'marta soler|2012-03-14', 'marta@ejemplo.test', 'marta@ejemplo.test',
        'inscrito_pendiente_pago', 'ca', '00000000-0000-0000-0000-0000000000c3');

-- Una fila de la cola. `p_vence_en` es lo que falta para que toque (negativo: ya tocaba) y
-- `p_reservado_en` lo que falta para que acabe su reserva (nulo: sin reserva).
create function pg_temp.correo(
  p_id uuid,
  p_tipo text default 'C1',
  p_estado text default 'pendiente',
  p_vence_en interval default interval '-1 minute',
  p_reservado_en interval default null,
  p_equipo uuid default '00000000-0000-0000-0000-0000000000e1',
  p_jugador uuid default null
)
returns void
language sql
as $$
  insert into inscripciones.correo_pendiente
    (id, tipo, equipo_id, jugador_id, estado, proximo_intento_en, reservado_hasta)
  values (p_id, p_tipo::inscripciones.tipo_correo,
          case when p_jugador is null then p_equipo end, p_jugador,
          p_estado::inscripciones.estado_correo, now() + p_vence_en, now() + p_reservado_en);
$$;

-- Los ids de lo que devuelve reclamar_correos, ordenados como llegan.
create function pg_temp.ids(p_respuesta jsonb)
returns text[]
language sql
as $$
  select coalesce(array_agg(c ->> 'id' order by o), '{}')
    from jsonb_array_elements(p_respuesta -> 'correos') with ordinality as t(c, o);
$$;

-- 1 · Cola vacía (sin lo que haya en la base local de desarrollo)
delete from inscripciones.correo_pendiente;
select is(public.reclamar_correos() -> 'correos', '[]'::jsonb, 'cola vacía: lista vacía');
select is((public.reclamar_correos() ->> 'ok')::boolean, true, 'la respuesta lleva ok = true');

-- 3 a 8 · Un correo vencido se reclama, con los datos del equipo, y queda reservado
select pg_temp.correo('00000000-0000-0000-0000-000000000a01');
select is(
  pg_temp.ids(public.reclamar_correos()),
  array['00000000-0000-0000-0000-000000000a01'],
  'un correo pendiente y vencido se reclama');
select is(
  (select estado::text from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000a01'),
  'pendiente', 'reclamar no lo marca enviado ni fallido: sigue pendiente');
select ok(
  (select reservado_hasta > now() + interval '4 minutes' and reservado_hasta < now() + interval '6 minutes'
          and intentos = 0
     from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000a01'),
  'queda reservado unos 5 minutos y no cuenta como intento');
select is(
  pg_temp.ids(public.reclamar_correos()), '{}'::text[],
  'mientras dura la reserva, otra pasada no lo coge');
update inscripciones.correo_pendiente set reservado_hasta = now() - interval '1 second'
 where id = '00000000-0000-0000-0000-000000000a01';
select is(
  pg_temp.ids(public.reclamar_correos()),
  array['00000000-0000-0000-0000-000000000a01'],
  'con la reserva vencida (un envío que se quedó a medias) se vuelve a coger');
select is(
  public.reclamar_correos() -> 'correos', '[]'::jsonb,
  'y se vuelve a reservar');

-- 9 a 13 · Lo que lleva cada correo para poder construirlo al enviar
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a02');
create temp table respuesta_c1 as select public.reclamar_correos() -> 'correos' -> 0 as fila;
select is((select fila ->> 'tipo' from respuesta_c1), 'C1', 'lleva el tipo');
select is((select (fila ->> 'intentos')::integer from respuesta_c1), 0, 'lleva los intentos');
select is(
  (select fila -> 'equipo' from respuesta_c1),
  jsonb_build_object(
    'id', '00000000-0000-0000-0000-0000000000e1',
    'nombre', 'Los Rayos',
    'categoria', 'cat-a',
    'codigo', '123456',
    'token_invitacion', 'tokeninvitacion0000001',
    'token_gestion', 'tokengestion00000000001',
    'idioma', 'es',
    'contacto_correo', 'capitan@ejemplo.test'),
  'lleva el equipo: nombre, categoría, código, los dos tokens, idioma y destinatario');
select is((select fila -> 'jugador' from respuesta_c1), null, 'un correo de equipo no lleva jugador');
select ok(
  (select not (fila::text ~* 'fecha_nacimiento|telefono|clave_envio') from respuesta_c1),
  'no arrastra datos que el correo no necesita (teléfono, clave de envío, fecha de nacimiento)');

-- 14 a 15 · Un correo de jugador lleva el equipo del jugador, el jugador y el importe del torneo
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a03', 'C4', 'pendiente', interval '-1 minute', null,
                      null, '00000000-0000-0000-0000-0000000000a1');
create temp table respuesta_c4 as select public.reclamar_correos() -> 'correos' -> 0 as fila;
select is((select fila #>> '{equipo,nombre}' from respuesta_c4), 'Els Xicotets', 'un correo de jugador lleva el equipo del jugador');
select is(
  (select fila -> 'jugador' from respuesta_c4),
  jsonb_build_object('id', '00000000-0000-0000-0000-0000000000a1', 'nombre', 'Marta Soler',
                     'correo', 'marta@ejemplo.test', 'idioma', 'ca'),
  'y el jugador: su id, su nombre, su correo y su idioma, para C4 (T142)');
select is((select fila ->> 'importe_centimos' from respuesta_c4), '1000', 'con el importe del torneo');
select is((select fila -> 'importe_centimos' from respuesta_c1), null, 'un correo de equipo no lleva importe');

-- En un menor (sin correo propio), el destinatario y el idioma son los de su tutor (C5).
insert into inscripciones.jugador (id, equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm,
                                   estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e1', 'torneo-cola',
        'Pau Gil', date '2012-05-01', 'pau gil|2012-05-01', 'pendiente_verificacion', 'es',
        '00000000-0000-0000-0000-0000000000c4');
insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion)
values ('00000000-0000-0000-0000-0000000000a2', 'Rosa Gil', '00000000T', date '1980-01-01',
        'rosa.tutora@ejemplo.test', '600000003', 'madre');
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a12', 'C5', 'pendiente', interval '-1 minute', null,
                      null, '00000000-0000-0000-0000-0000000000a2');
select is(
  public.reclamar_correos() -> 'correos' -> 0 -> 'jugador',
  jsonb_build_object('id', '00000000-0000-0000-0000-0000000000a2', 'nombre', 'Pau Gil',
                     'correo', 'rosa.tutora@ejemplo.test', 'idioma', 'es'),
  'C5: el correo es el del tutor, y no viaja ningún otro dato suyo (ni DNI ni teléfono)');

-- 16 a 19 · Lo que no se reclama: futuro, fallido, enviado
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a04', 'C1', 'pendiente', interval '10 minutes');
select pg_temp.correo('00000000-0000-0000-0000-000000000a05', 'C1', 'fallido');
select pg_temp.correo('00000000-0000-0000-0000-000000000a06', 'C1', 'enviado');
select is(pg_temp.ids(public.reclamar_correos()), '{}'::text[], 'ni uno que aún no toca, ni un fallido, ni un enviado');
update inscripciones.correo_pendiente set proximo_intento_en = now() - interval '1 second'
 where id = '00000000-0000-0000-0000-000000000a04';
select is(
  pg_temp.ids(public.reclamar_correos()), array['00000000-0000-0000-0000-000000000a04'],
  'el que esperaba se reclama en cuanto toca');
select is(
  (select estado::text from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000a05'),
  'fallido', 'el fallido sigue fallido: solo un webmaster lo devuelve a pendiente');
select is(
  (select reservado_hasta is null from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000a05'),
  true, 'y no se le pone ninguna reserva');

-- 20 a 22 · Orden y máximo
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a07', 'C1', 'pendiente', interval '-1 minute');
select pg_temp.correo('00000000-0000-0000-0000-000000000a08', 'C1', 'pendiente', interval '-3 minutes');
select pg_temp.correo('00000000-0000-0000-0000-000000000a09', 'C1', 'pendiente', interval '-2 minutes');
select is(
  pg_temp.ids(public.reclamar_correos(2)),
  array['00000000-0000-0000-0000-000000000a08', '00000000-0000-0000-0000-000000000a09'],
  'con un máximo de 2 salen los dos más antiguos, el más antiguo primero');
select is(
  (select reservado_hasta is null from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000a07'),
  true, 'el que se quedó fuera del máximo no se reserva');
select is(
  pg_temp.ids(public.reclamar_correos(null)), array['00000000-0000-0000-0000-000000000a07'],
  'un máximo nulo usa el valor por defecto, no falla');

-- 23 a 26 · Filtro de tipos: lo que la función no sabe construir se queda como estaba
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a0a', 'C1');
select pg_temp.correo('00000000-0000-0000-0000-000000000a0b', 'C4', 'pendiente', interval '-1 minute', null,
                      null, '00000000-0000-0000-0000-0000000000a1');
select is(
  pg_temp.ids(public.reclamar_correos(20, array['C1'])), array['00000000-0000-0000-0000-000000000a0a'],
  'con tipos = {C1} solo sale el C1');
select is(
  (select reservado_hasta is null and intentos = 0 from inscripciones.correo_pendiente
    where id = '00000000-0000-0000-0000-000000000a0b'),
  true, 'el C4 que no se pidió ni se reserva ni gasta intentos');
select is(
  pg_temp.ids(public.reclamar_correos(20, array['C4'])), array['00000000-0000-0000-0000-000000000a0b'],
  'y se reclama cuando se pide su tipo');
update inscripciones.correo_pendiente set reservado_hasta = null;
select is(
  array_length(pg_temp.ids(public.reclamar_correos(20, null)), 1), 2,
  'sin filtro salen todos los tipos');

-- 27 a 34 · El ciclo completo con marcar_correo: error, espera creciente, quinto fallo y ya no vuelve
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a10');
select is(pg_temp.ids(public.reclamar_correos()), array['00000000-0000-0000-0000-000000000a10'], 'ciclo: se reclama');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000a10', 'error', 'proveedor_5xx') ->> 'estado', 'pendiente',
  'ciclo: un error reintentable lo deja pendiente');
select is(pg_temp.ids(public.reclamar_correos()), '{}'::text[], 'ciclo: con la espera de 5 minutos no se vuelve a coger');
update inscripciones.correo_pendiente set proximo_intento_en = now() - interval '1 second'
 where id = '00000000-0000-0000-0000-000000000a10';
select is(
  pg_temp.ids(public.reclamar_correos()), array['00000000-0000-0000-0000-000000000a10'],
  'ciclo: cuando vence la espera se vuelve a coger');
select is(
  (select (public.reclamar_correos() -> 'correos') = '[]'::jsonb), true, 'ciclo: y queda reservado');

-- Tres errores más (intentos 2, 3 y 4): cada vez se espera más y sigue pendiente.
select public.marcar_correo('00000000-0000-0000-0000-000000000a10', 'error', 'proveedor_5xx');
select public.marcar_correo('00000000-0000-0000-0000-000000000a10', 'error', 'proveedor_5xx');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000a10', 'error', 'proveedor_5xx') ->> 'estado', 'pendiente',
  'ciclo: el cuarto error sigue pendiente');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000a10', 'error', 'proveedor_5xx') ->> 'estado', 'fallido',
  'ciclo: el quinto error lo deja fallido');
update inscripciones.correo_pendiente set proximo_intento_en = now() - interval '1 day', reservado_hasta = null;
select is(
  pg_temp.ids(public.reclamar_correos()), '{}'::text[],
  'ciclo: un fallido no se vuelve a coger aunque su fecha haya pasado');

-- 35 · Un enviado tampoco
delete from inscripciones.correo_pendiente;
select pg_temp.correo('00000000-0000-0000-0000-000000000a11');
select public.reclamar_correos();
select public.marcar_correo('00000000-0000-0000-0000-000000000a11', 'ok');
update inscripciones.correo_pendiente set reservado_hasta = null;
select is(pg_temp.ids(public.reclamar_correos()), '{}'::text[], 'un enviado no vuelve a salir');

-- 36 a 40 · SKIP LOCKED, permisos y forma
select ok(
  (select prosrc ~* 'for update skip locked' from pg_proc where oid = 'public.reclamar_correos(integer, text[])'::regprocedure),
  'reclamar_correos usa FOR UPDATE SKIP LOCKED: dos pasadas a la vez no se llevan el mismo correo');
select is(
  has_function_privilege('service_role', 'public.reclamar_correos(integer, text[])', 'execute')
  and not has_function_privilege('anon', 'public.reclamar_correos(integer, text[])', 'execute')
  and not has_function_privilege('authenticated', 'public.reclamar_correos(integer, text[])', 'execute'),
  true, 'solo service_role ejecuta reclamar_correos');
select is(
  (select prosecdef from pg_proc where oid = 'public.reclamar_correos(integer, text[])'::regprocedure),
  true, 'reclamar_correos es SECURITY DEFINER');
select ok(
  (select 'search_path=""' = any (proconfig) from pg_proc
    where oid = 'public.reclamar_correos(integer, text[])'::regprocedure),
  'reclamar_correos tiene search_path vacío');
select is(
  (select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'reclamar_correos'),
  1, 'hay una sola función reclamar_correos (sin sobrecargas que confundan a PostgREST)');

select * from finish();
rollback;
