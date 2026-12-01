-- pgTAP 12: RPC resolver_acceso, rama del token (T078, spec 002 US5, FR-025, FR-026, FR-028, FR-088).
-- Un token de invitación válido da el nombre y la categoría del equipo y el formulario que toca (`adulto` en
-- juvenil/sénior, `tutor` en infantil/cadete). Con las inscripciones cerradas o el equipo completo da el motivo en
-- `admite: false`. Un token inexistente, vacío o el de gestión dan `enlace_no_valido`. La salida nunca lleva el
-- código del equipo ni ningún token: con `token` el que llama ya tiene el suyo.
-- El reloj no se falsea (data-model §8, principio 4): lo cerrado se prepara moviendo las fechas del torneo.
begin;
select plan(34);

insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, cerrada_a_mano, importe_centimos)
values ('torneo-acceso', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', false, 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-acceso', 'juvenil-senior', 4, 5, 12),
       ('torneo-acceso', 'infantil-cadet', 4, 5, 10);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-acceso', 'juvenil-senior', 'Los Rayos', 'los rayos', '004217',
   'invitacionrayos0000001', 'gestionrayos000000001', 'capitan@ejemplo.test', '600000001', 'es', gen_random_uuid()),
  ('00000000-0000-0000-0000-0000000000e2', 'torneo-acceso', 'infantil-cadet', 'Els Xicotets', 'els xicotets', '654321',
   'invitacionxicots000002', 'gestionxicots0000002', 'tutor@ejemplo.test', '600000002', 'ca', gen_random_uuid());

-- Rellena un equipo con jugadores que cuentan (adultos de prueba: llevan correo y no necesitan registro).
create function pg_temp.rellenar(p_equipo uuid, p_cantidad int)
returns void
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
  select p_equipo, 'torneo-acceso', 'Jugador ' || n, date '1995-01-01', 'jugador ' || u.sufijo || '|1995-01-01',
         'j' || u.sufijo || '@ejemplo.test', 'j' || u.sufijo || '@ejemplo.test',
         'inscrito_pendiente_pago', 'es', gen_random_uuid()
    from generate_series(1, p_cantidad) n
    cross join lateral (select md5(random()::text || n::text) as sufijo) u;
$$;

-- 1 a 5 · Token válido de juvenil/sénior
create temp table r_juvenil as select public.resolver_acceso(p_token => 'invitacionrayos0000001') as r;
select is((select r ->> 'ok' from r_juvenil), 'true', 'juvenil/sénior: el token válido responde ok');
select is((select r -> 'equipo' ->> 'nombre' from r_juvenil), 'Los Rayos', 'lleva el nombre del equipo');
select is((select r -> 'equipo' ->> 'categoria' from r_juvenil), 'juvenil-senior', 'lleva la categoría del equipo');
select is((select r ->> 'formulario' from r_juvenil), 'adulto', 'juvenil/sénior lleva al formulario de adulto');
select is((select r ->> 'admite' from r_juvenil), 'true', 'un equipo con sitio y las inscripciones abiertas admite');

-- 6 a 8 · Token válido de infantil/cadete
create temp table r_infantil as select public.resolver_acceso(p_token => 'invitacionxicots000002') as r;
select is((select r -> 'equipo' ->> 'nombre' from r_infantil), 'Els Xicotets', 'infantil/cadete: el nombre del equipo');
select is((select r ->> 'formulario' from r_infantil), 'tutor', 'infantil/cadete lleva al formulario del tutor');
select is((select r ->> 'admite' from r_infantil), 'true', 'infantil/cadete con sitio admite');

-- 9 a 13 · La salida no lleva el código ni ningún token, ni más claves de las del contrato
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r from r_juvenil)) k),
  array['admite', 'equipo', 'formulario', 'ok'],
  'sin motivo, la salida solo tiene ok, equipo, formulario y admite');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r -> 'equipo' from r_juvenil)) k),
  array['categoria', 'nombre'],
  'el equipo solo lleva nombre y categoría');
select is(
  (select position('004217' in (r)::text) from r_juvenil), 0, 'la salida no contiene el código del equipo');
select is(
  (select position('invitacionrayos0000001' in (r)::text) + position('gestionrayos000000001' in (r)::text) from r_juvenil),
  0, 'la salida no contiene ni el token de invitación ni el de gestión');
select is((select r -> 'token_invitacion' from r_juvenil), null, 'con token no se devuelve token_invitacion');

-- 14 a 18 · Token inexistente, vacío, nulo o de gestión
select is(public.resolver_acceso(p_token => 'noexisteesteenlace0001'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'un token inexistente: enlace_no_valido');
select is(public.resolver_acceso(p_token => 'gestionrayos000000001'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'el token de gestión no abre el formulario de unirse');
select is(public.resolver_acceso(p_token => 'INVITACIONRAYOS0000001'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'el token distingue mayúsculas de minúsculas');
select is(public.resolver_acceso(p_token => ''), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'un token vacío: enlace_no_valido');
select is(public.resolver_acceso(), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'sin token ni código: enlace_no_valido');

-- 19 a 21 · Un equipo completo no da acceso al formulario (FR-026)
select pg_temp.rellenar('00000000-0000-0000-0000-0000000000e2', 10);
create temp table r_completo as select public.resolver_acceso(p_token => 'invitacionxicots000002') as r;
select is((select r ->> 'ok' from r_completo), 'true', 'un equipo completo responde ok: la persona ve su nombre');
select is(
  (select (r ->> 'admite') || ',' || (r ->> 'motivo') from r_completo), 'false,equipo_completo',
  'completo: admite false con motivo equipo_completo');
select is((select r -> 'equipo' ->> 'nombre' from r_completo), 'Els Xicotets', 'completo: sigue llevando el nombre del equipo');

-- 22 y 23 · Los pendientes de verificación no llenan el equipo (FR-006)
select pg_temp.rellenar('00000000-0000-0000-0000-0000000000e1', 11);
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000e1', 'torneo-acceso', 'Menor Pendiente', date '2012-05-05',
        'menor pendiente|2012-05-05', 'pendiente_verificacion', 'ca', gen_random_uuid());
select is(
  (select public.resolver_acceso(p_token => 'invitacionrayos0000001') ->> 'admite'), 'true',
  '11 jugadores y un pendiente de verificación en un equipo de máximo 12: admite');
select is(
  (select public.resolver_acceso(p_token => 'invitacionrayos0000001') ->> 'motivo'), null,
  'sin motivo mientras el equipo no está completo');

-- 24 · Con el equipo completo el máximo es el de su categoría (12 en juvenil/sénior)
select pg_temp.rellenar('00000000-0000-0000-0000-0000000000e1', 1);
select is(
  (select public.resolver_acceso(p_token => 'invitacionrayos0000001') ->> 'motivo'), 'equipo_completo',
  'con 12 jugadores el equipo juvenil/sénior está completo');

-- 25 a 27 · Inscripciones cerradas a mano y por fecha (FR-026)
delete from inscripciones.jugador where equipo_id = '00000000-0000-0000-0000-0000000000e1';
update inscripciones.torneo set cerrada_a_mano = true where id = 'torneo-acceso';
select is(
  (select (public.resolver_acceso(p_token => 'invitacionrayos0000001') ->> 'admite')
     || ',' || (public.resolver_acceso(p_token => 'invitacionrayos0000001') ->> 'motivo')),
  'false,inscripciones_cerradas', 'cerradas a mano: admite false con motivo inscripciones_cerradas');
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() - interval '1 minute' where id = 'torneo-acceso';
select is(
  (select public.resolver_acceso(p_token => 'invitacionxicots000002') ->> 'motivo'), 'inscripciones_cerradas',
  'pasado el cierre, con el equipo completo: gana inscripciones_cerradas');
select is(
  (select public.resolver_acceso(p_token => 'invitacionrayos0000001') -> 'equipo' ->> 'nombre'), 'Los Rayos',
  'cerradas: la respuesta sigue llevando el nombre del equipo');

-- 28 · Lo cerrado no cambia las pantallas de enlace roto
select is(public.resolver_acceso(p_token => 'noexisteesteenlace0001'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'cerradas: un token inexistente sigue siendo enlace_no_valido');

-- 29 · Solo lectura: no escribe nada
select is(
  (select count(*)::int from inscripciones.intento_acceso where ip_hash like 'acceso-%'), 0,
  'resolver_acceso no cuenta intentos: eso lo hace registrar_intento en la Function');

-- 30 a 34 · Permisos
select is(has_function_privilege('anon', 'public.resolver_acceso(text, text, text)', 'execute'), false, 'anon no ejecuta resolver_acceso');
select is(has_function_privilege('authenticated', 'public.resolver_acceso(text, text, text)', 'execute'), false, 'authenticated no ejecuta resolver_acceso');
select is(has_function_privilege('service_role', 'public.resolver_acceso(text, text, text)', 'execute'), true, 'service_role sí ejecuta resolver_acceso');
select is(
  (select p.prosecdef from pg_proc p where p.oid = 'public.resolver_acceso(text, text, text)'::regprocedure), true,
  'resolver_acceso es SECURITY DEFINER');
select is(
  (select p.proconfig from pg_proc p where p.oid = 'public.resolver_acceso(text, text, text)'::regprocedure),
  array['search_path=""'], 'con search_path vacío');

select * from finish();
rollback;
