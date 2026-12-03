-- pgTAP 22: abrir y cerrar las inscripciones (T163, spec 002 US17; FR-070, FR-071, FR-102; contracts/api-admin.md).
-- El webmaster es el de supabase/seed.sql. El reloj no se falsea (data-model §8, principio 4): para el cierre por
-- fecha se mueve `torneo.cierre_efectivo`; dentro de la transacción `now()` no avanza.
begin;
select plan(29);

create function pg_temp.wm() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000aa01'::uuid $$;

create function pg_temp.cambiar(p_accion text, p_cierre timestamptz default null)
returns jsonb language sql
as $$ select public.admin_cambiar_inscripciones(pg_temp.wm(), 'torneig-nadal-2026', p_accion, p_cierre) $$;

-- Lo que dice la vista pública: una sola fila si las dos categorías coinciden.
create function pg_temp.vista() returns text language sql
as $$
  select string_agg(distinct inscripciones_abiertas::text, ',')
    from public.plazas_por_categoria where evento = 'torneig-nadal-2026'
$$;

create function pg_temp.torneo() returns table (cerrada boolean, cierre timestamptz) language sql
as $$ select cerrada_a_mano, cierre_efectivo from inscripciones.torneo where id = 'torneig-nadal-2026' $$;

create function pg_temp.anotadas() returns integer language sql
as $$
  select count(*)::int from inscripciones.registro_administracion
   where accion in ('abrir_inscripciones', 'cerrar_inscripciones')
$$;

-- La última anotación de esta transacción (todas llevan el mismo `now()`, así que se ordena por posición).
create function pg_temp.ultima() returns table (accion text, de_wm boolean, ahora boolean, torneo text, detalle jsonb)
language sql
as $$
  select r.accion::text, r.webmaster_id = pg_temp.wm(), r.en = now(), r.torneo, r.detalle
    from inscripciones.registro_administracion r
   where r.accion in ('abrir_inscripciones', 'cerrar_inscripciones')
   order by r.ctid desc limit 1
$$;

update inscripciones.torneo
   set cerrada_a_mano = false, cierre_efectivo = now() + interval '10 days'
 where id = 'torneig-nadal-2026';
create temp table partida as select cierre_automatico from inscripciones.torneo where id = 'torneig-nadal-2026';

-- Quién puede ------------------------------------------------------------------------------------
select is(public.admin_cambiar_inscripciones(gen_random_uuid(), 'torneig-nadal-2026', 'cerrar'),
  '{"ok": false, "error": "no_autorizado"}'::jsonb, 'quien no está en webmaster no pasa');
select results_eq($$ select (select cerrada from pg_temp.torneo()), pg_temp.anotadas() $$,
  $$ values (false, 0) $$, 'y no cambia ni anota nada');
select ok(
  has_function_privilege('service_role', 'public.admin_cambiar_inscripciones(uuid, text, text, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.admin_cambiar_inscripciones(uuid, text, text, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.admin_cambiar_inscripciones(uuid, text, text, timestamptz)', 'execute'),
  'solo service_role la ejecuta');

-- Cerrar es inmediato (FR-070) -------------------------------------------------------------------
create temp table c1 as select pg_temp.cambiar('cerrar') as r;
select is((select r from c1),
  jsonb_build_object('ok', true, 'torneo', jsonb_build_object(
    'inscripciones_abiertas', false, 'cierre_efectivo', now() + interval '10 days', 'cerrada_a_mano', true)),
  'cerrar devuelve el estado actualizado');
select is(pg_temp.vista(), 'false', 'la vista pública lo ve al momento');
select ok(not inscripciones.inscripciones_abiertas('torneig-nadal-2026'), 'y las RPC también');
select results_eq($$ select * from pg_temp.ultima() $$,
  $$ values ('cerrar_inscripciones', true, true, 'torneig-nadal-2026', '{}'::jsonb) $$,
  'queda quién y cuándo, sin datos (FR-071)');

-- Abrir reabre -----------------------------------------------------------------------------------
select is(pg_temp.cambiar('abrir') -> 'torneo' ->> 'inscripciones_abiertas', 'true', 'abrir reabre');
select results_eq($$ select * from pg_temp.torneo() $$,
  $$ select false, now() + interval '10 days' $$, 'sin fecha nueva, el cierre no cambia');
select is(pg_temp.vista(), 'true', 'la vista pública vuelve a true');
select results_eq($$ select accion, detalle from pg_temp.ultima() $$,
  $$ values ('abrir_inscripciones', '{}'::jsonb) $$, 'la apertura queda anotada');

-- Con fecha nueva aunque el cierre no haya pasado: «vigente hasta la fecha que se indique».
select is(pg_temp.cambiar('abrir', now() + interval '3 days') -> 'torneo' ->> 'inscripciones_abiertas', 'true',
  'abrir con otra fecha futura');
select results_eq($$ select * from pg_temp.torneo() $$,
  $$ select false, now() + interval '3 days' $$, 'el cierre pasa a ser el indicado');

-- Una fecha que no es futura no vale, ni cambia nada.
select pg_temp.cambiar('cerrar');
create temp table antes as select pg_temp.anotadas() as n;
select is(pg_temp.cambiar('abrir', now() - interval '1 second'),
  '{"ok": false, "error": "cierre_en_el_pasado"}'::jsonb, 'una fecha pasada da cierre_en_el_pasado');
select is(pg_temp.cambiar('abrir', now()) ->> 'error', 'cierre_en_el_pasado', 'ahora mismo tampoco es futuro');
select results_eq($$ select * from pg_temp.torneo() $$,
  $$ select true, now() + interval '3 days' $$, 'sigue cerrada y con su fecha');
select is(pg_temp.anotadas(), (select n from antes), 'los rechazos no se anotan');

-- El cierre por fecha, sin ejecutar nada (FR-102) -------------------------------------------------
update inscripciones.torneo
   set cerrada_a_mano = false, cierre_efectivo = now() - interval '1 second'
 where id = 'torneig-nadal-2026';
select is(pg_temp.vista(), 'false', 'con el cierre en el pasado la vista da false sin llamar a nada');
select ok(not inscripciones.inscripciones_abiertas('torneig-nadal-2026'), 'y las RPC rechazan');

-- Reabrir después de la fecha exige una nueva ----------------------------------------------------
select is(pg_temp.cambiar('abrir') ->> 'error', 'cierre_en_el_pasado', 'si ya pasó el cierre, abrir sin fecha no vale');
select pg_temp.cambiar('cerrar');
select is(pg_temp.cambiar('abrir') ->> 'error', 'cierre_en_el_pasado', 'tampoco si además se cerró a mano');
select is(pg_temp.cambiar('abrir', now() + interval '2 days') -> 'torneo' ->> 'inscripciones_abiertas', 'true',
  'con una fecha futura reabre');
select results_eq($$ select * from pg_temp.torneo() $$,
  $$ select false, now() + interval '2 days' $$, 'con la fecha nueva');
select is(pg_temp.vista(), 'true', 'y la vista lo ve');

select results_eq(
  $$ select t.cierre_automatico = p.cierre_automatico, t.actualizado_en = now()
       from inscripciones.torneo t, partida p where t.id = 'torneig-nadal-2026' $$,
  $$ values (true, true) $$, 'el cierre automático no se toca y queda la hora del cambio');

-- Peticiones que no valen ------------------------------------------------------------------------
select is(pg_temp.cambiar('otra') ->> 'error', 'peticion_no_valida', 'una acción que no existe');
select is(pg_temp.cambiar(null) ->> 'error', 'peticion_no_valida', 'sin acción');
select is(public.admin_cambiar_inscripciones(pg_temp.wm(), 'otro-torneo', 'cerrar') ->> 'error', 'no_encontrado',
  'un torneo que no existe');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_cambiar_inscripciones'),
  1, 'una sola función, sin sobrecargas que confundan a PostgREST');

select * from finish();
rollback;
