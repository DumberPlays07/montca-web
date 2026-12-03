-- pgTAP 23: la consulta pública de plazas (T168, spec 002 US18; FR-076, FR-077).
-- Los casos 1 a 10 de specs/001-eventos-torneo/contracts/vista-publica.md y los 11, 13 y 14 de
-- specs/002-inscripciones-torneo/contracts/plazas-publica.md. El 12 (dos altas a la vez con una sola plaza) necesita
-- varias conexiones: está en pruebas/concurrencia/ultima-plaza.test.ts.
begin;
select plan(23);

-- Ejecuta una sentencia con otro rol y dice si se la han denegado. Vuelve siempre al rol de la prueba.
create function pg_temp.como(p_rol text, p_sql text)
returns text language plpgsql
as $$
declare
  v_resultado text;
begin
  execute format('set local role %I', p_rol);
  begin
    execute p_sql;
    v_resultado := 'permitido';
  exception when insufficient_privilege then
    v_resultado := 'denegado';
  end;
  reset role;
  return v_resultado;
end;
$$;

-- Las columnas que recibe `anon` al pedir `select *`.
create function pg_temp.columnas_para_anon() returns text[] language plpgsql
as $$
declare
  v_columnas text[];
begin
  set local role anon;
  select array(select json_object_keys(row_to_json(v))) into v_columnas
    from (select * from public.plazas_por_categoria limit 1) v;
  reset role;
  return v_columnas;
end;
$$;

-- «categoria=equipos» de un evento, en orden.
create function pg_temp.recuento(p_evento text default 'torneig-nadal-2026') returns text language sql
as $$
  select string_agg(categoria || '=' || equipos_actuales, ',' order by categoria)
    from public.plazas_por_categoria where evento = p_evento
$$;

-- «abiertas|cierre» de las filas del torneo: una sola combinación si todas coinciden.
create function pg_temp.global() returns table (abiertas boolean, cierre timestamptz, filas bigint) language sql
as $$
  select inscripciones_abiertas, cierre_efectivo, count(*)
    from public.plazas_por_categoria where evento = 'torneig-nadal-2026'
   group by 1, 2
$$;

-- Un equipo de prueba sin jugadores.
create function pg_temp.equipo(p_nombre text, p_numero int, p_torneo text default 'torneig-nadal-2026')
returns uuid language sql
as $$
  insert into inscripciones.equipo
    (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
     contacto_correo, contacto_telefono, idioma, clave_envio)
  values (p_torneo, 'infantil-cadet', p_nombre, lower(p_nombre), lpad(p_numero::text, 6, '9'),
          'tok-inv-plazas-' || p_numero, 'tok-ges-plazas-' || p_numero,
          'plazas@local.test', '600000000', 'ca', gen_random_uuid())
  returning id
$$;

-- Jugadores inscritos, con correo propio (así no piden registro de autorización).
create function pg_temp.llenar(p_equipo uuid, p_cuantos int) returns void language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
  select e.id, e.torneo, 'Plazas ' || n, date '2012-01-01', 'plazas ' || n || '|' || e.id,
         'p' || n || '.' || e.id || '@local.test', 'p' || n || '.' || e.id || '@local.test',
         'inscrito_pendiente_pago', 'es', gen_random_uuid()
    from inscripciones.equipo e, generate_series(1, p_cuantos) n
   where e.id = p_equipo
$$;

-- Punto de partida: sin los equipos del seed y con las inscripciones abiertas.
delete from inscripciones.equipo;
update inscripciones.torneo
   set cerrada_a_mano = false, cierre_efectivo = now() + interval '10 days'
 where id = 'torneig-nadal-2026';

-- 1 · Ningún equipo -------------------------------------------------------------------------------
select is(pg_temp.recuento(), 'infantil-cadet=0,juvenil-senior=0', 'caso 1: sin equipos, cada categoría da 0 y no falta');

-- 2 · Un equipo creado ----------------------------------------------------------------------------
create temp table creado as select pg_temp.equipo('Creado', 1) as id;
select is(pg_temp.recuento(), 'infantil-cadet=1,juvenil-senior=0', 'caso 2: cuenta desde que se crea (RN-19)');

-- 3 · Creado, inscrito y completo -----------------------------------------------------------------
create temp table inscrito as select pg_temp.equipo('Inscrito', 2) as id;
create temp table completo as select pg_temp.equipo('Completo', 3) as id;
select pg_temp.llenar((select id from inscrito), 5);
select pg_temp.llenar((select id from completo), 10);
select results_eq(
  $$ select inscripciones.estado_equipo(id)::text from (select id, 1 o from creado union all
       select id, 2 from inscrito union all select id, 3 from completo) e order by o $$,
  $$ values ('creado'), ('inscrito'), ('completo') $$, 'los tres equipos están en los tres estados');
select is(pg_temp.recuento(), 'infantil-cadet=3,juvenil-senior=0', 'caso 3: los tres cuentan');

-- 4 · Un equipo borrado ---------------------------------------------------------------------------
delete from inscripciones.equipo where id = (select id from creado);
select is(pg_temp.recuento(), 'infantil-cadet=2,juvenil-senior=0', 'caso 4: el borrado deja de contar');

-- 5 y 11 · Equipos de otro evento; un torneo nuevo nace cerrado ------------------------------------
insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('otro-torneo', 'Otro', date '2027-06-01', now() + interval '60 days', now() + interval '60 days', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('otro-torneo', 'infantil-cadet', 4, 5, 10);
select pg_temp.equipo('De Otro Torneo', 4, 'otro-torneo');
select is(pg_temp.recuento(), 'infantil-cadet=2,juvenil-senior=0', 'caso 5: los de otro evento no cuentan');
select is(pg_temp.recuento('otro-torneo'), 'infantil-cadet=1', 'y salen en el suyo');
select is(
  (select bool_or(inscripciones_abiertas) from public.plazas_por_categoria where evento = 'otro-torneo'),
  false, 'caso 11: un torneo recién creado sale cerrado hasta que un webmaster abre');

-- 6 y 13 · anon no llega a los datos ---------------------------------------------------------------
select is(pg_temp.como('anon', 'select * from inscripciones.equipo'), 'denegado', 'caso 6: anon no lee equipos');
select is(pg_temp.como('anon', 'select * from inscripciones.jugador'), 'denegado', 'caso 6: ni jugadores');
select is(pg_temp.como('anon', 'select * from inscripciones.tutor'), 'denegado', 'caso 13: ni tutores');
select is(pg_temp.como('anon', 'select * from inscripciones.datos_salud'), 'denegado', 'caso 13: ni datos de salud');
select is(pg_temp.como('anon', 'select * from inscripciones.registro_autorizacion'), 'denegado',
  'caso 13: ni registros de autorización');
select is(
  pg_temp.como('anon', $$select public.admin_cambiar_inscripciones(
    '00000000-0000-0000-0000-00000000aa01', 'torneig-nadal-2026', 'cerrar')$$),
  'denegado', 'caso 13: anon no llama a una RPC');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'inscripciones') and has_function_privilege('anon', p.oid, 'execute')),
  0, 'caso 13: ni a ninguna otra función');

-- 7 y 14 · Solo las columnas del contrato ----------------------------------------------------------
select is(
  pg_temp.columnas_para_anon(),
  array['evento', 'categoria', 'equipos_actuales', 'inscripciones_abiertas', 'cierre_efectivo'],
  'casos 7 y 14: anon recibe exactamente las 5 columnas');
select results_eq(
  $$ select format_type(atttypid, null) from pg_attribute
      where attrelid = 'public.plazas_por_categoria'::regclass and attnum > 0 and not attisdropped order by attnum $$,
  $$ values ('text'), ('text'), ('integer'), ('boolean'), ('timestamp with time zone') $$,
  'caso 7: con los tipos del contrato (el recuento, entero; el cierre, con zona)');

-- 8 · Cierre a mano antes de la fecha --------------------------------------------------------------
select results_eq($$ select abiertas, filas from pg_temp.global() $$, $$ values (true, 2::bigint) $$,
  'antes de cerrar, las dos filas dicen abiertas');
select public.admin_cambiar_inscripciones('00000000-0000-0000-0000-00000000aa01', 'torneig-nadal-2026', 'cerrar');
select results_eq($$ select abiertas, filas from pg_temp.global() $$, $$ values (false, 2::bigint) $$,
  'caso 8: cerrado a mano, false en todas las filas');

-- 9 · Reapertura con otra fecha --------------------------------------------------------------------
select public.admin_cambiar_inscripciones(
  '00000000-0000-0000-0000-00000000aa01', 'torneig-nadal-2026', 'abrir', now() + interval '3 days');
select results_eq($$ select * from pg_temp.global() $$,
  $$ values (true, now() + interval '3 days', 2::bigint) $$, 'caso 9: true y con la fecha nueva en todas');

-- 10 · Pasa el cierre automático, sin que nadie haga nada ------------------------------------------
update inscripciones.torneo
   set cerrada_a_mano = false,
       cierre_automatico = now() - interval '1 second', cierre_efectivo = now() - interval '1 second'
 where id = 'torneig-nadal-2026';
select results_eq($$ select * from pg_temp.global() $$,
  $$ values (false, now() - interval '1 second', 2::bigint) $$, 'caso 10: false en cuanto pasa la hora');

-- Y la puerta pública sigue abierta para lo único que tiene que estarlo.
select is(pg_temp.como('anon', 'select * from public.plazas_por_categoria'), 'permitido', 'anon lee la vista');
select is(has_table_privilege('anon', 'public.plazas_por_categoria', 'insert, update, delete, truncate'), false,
  'y no tiene permiso para escribir en ella');

select * from finish();
rollback;
