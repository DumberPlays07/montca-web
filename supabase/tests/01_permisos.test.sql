-- pgTAP 01: permisos (contracts/rpc-base-de-datos.md, prueba 1; plazas-publica.md, casos 11, 13 y 14).
-- anon y authenticated no ejecutan ninguna función ni leen ninguna tabla, salvo SELECT
-- de anon en la vista public.plazas_por_categoria.
begin;
select plan(22);

-- Ayuda: ejecuta una sentencia con otro rol y dice si se la han denegado. Vuelve siempre
-- al rol de la prueba.
create function pg_temp.como(p_rol text, p_sql text)
returns text
language plpgsql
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

-- 1 a 2 · Catálogo de funciones
select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'inscripciones')
      and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon no ejecuta ninguna función de public ni de inscripciones');

select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'inscripciones')
      and has_function_privilege('authenticated', p.oid, 'execute')),
  0, 'authenticated no ejecuta ninguna función de public ni de inscripciones');

-- 3 a 4 · Catálogo de tablas de inscripciones
select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'inscripciones' and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('anon', c.oid, 'select, insert, update, references'))),
  0, 'anon no tiene ningún permiso sobre las relaciones de inscripciones');

select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'inscripciones' and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and (has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('authenticated', c.oid, 'select, insert, update, references'))),
  0, 'authenticated no tiene ningún permiso sobre las relaciones de inscripciones');

-- 5 a 6 · Relaciones de public
select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and c.relname <> 'plazas_por_categoria'
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('anon', c.oid, 'select, insert, update, references'))),
  0, 'anon no tiene permisos sobre ninguna relación de public salvo la vista');

select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and (has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('authenticated', c.oid, 'select, insert, update, references'))),
  0, 'authenticated no tiene permisos sobre ninguna relación de public, ni la vista');

-- 7 · El esquema no se puede ni usar
select is(
  has_schema_privilege('anon', 'inscripciones', 'usage')
    or has_schema_privilege('authenticated', 'inscripciones', 'usage'),
  false, 'anon y authenticated no tienen USAGE sobre el esquema inscripciones');

-- 8 a 9 · Lo que pasa de verdad al intentar leer cada tabla (casos 13 de plazas-publica.md)
select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'inscripciones' and c.relkind = 'r'
      and pg_temp.como('anon', format('select 1 from %s limit 1', c.oid::regclass)) <> 'denegado'),
  0, 'anon recibe error de permisos al leer cualquier tabla de inscripciones');

select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'inscripciones' and c.relkind = 'r'
      and pg_temp.como('authenticated', format('select 1 from %s limit 1', c.oid::regclass)) <> 'denegado'),
  0, 'authenticated recibe error de permisos al leer cualquier tabla de inscripciones');

-- 10 a 11 · Y al llamar a una función
select is(pg_temp.como('anon', 'select inscripciones.generar_token()'), 'denegado',
  'anon no puede llamar a una función interna');
select is(pg_temp.como('authenticated', 'select inscripciones.ahora_madrid()'), 'denegado',
  'authenticated no puede llamar a una función interna');

-- 12 a 14 · La vista: lectura solo para anon, sin escritura
select is(pg_temp.como('anon', 'select * from public.plazas_por_categoria'), 'permitido',
  'anon puede leer la vista plazas_por_categoria');
select is(pg_temp.como('authenticated', 'select * from public.plazas_por_categoria'), 'denegado',
  'authenticated no puede leer la vista');
select is(
  has_table_privilege('anon', 'public.plazas_por_categoria', 'insert, update, delete, truncate'),
  false, 'anon no puede escribir en la vista');

-- 15 · Caso 14: exactamente las 5 columnas, en este orden
select is(
  (select array_agg(attname::text order by attnum)
     from pg_attribute
    where attrelid = 'public.plazas_por_categoria'::regclass and attnum > 0 and not attisdropped),
  array['evento', 'categoria', 'equipos_actuales', 'inscripciones_abiertas', 'cierre_efectivo'],
  'la vista tiene exactamente las 5 columnas del contrato');

-- 16 a 19 · Caso 11 y recuento: un torneo nuevo nace cerrado y una categoría sin equipos da 0
insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-permisos', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-permisos', 'cat-a', 4, 5, 10);

select is(
  (select cerrada_a_mano from inscripciones.torneo where id = 'torneo-permisos'),
  true, 'un torneo nuevo nace con las inscripciones cerradas a mano');
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-permisos'),
  false, 'la vista dice inscripciones_abiertas = false mientras nadie las abre');
select is(
  (select equipos_actuales from public.plazas_por_categoria where evento = 'torneo-permisos'),
  0, 'una categoría sin equipos devuelve 0 y no falta');

insert into inscripciones.equipo
  (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
   contacto_correo, contacto_telefono, idioma, clave_envio)
values ('torneo-permisos', 'cat-a', 'Equipo', 'equipo', '999999', 'tok-inv-permisos', 'tok-ges-permisos',
        'a@local.test', '600000000', 'ca', gen_random_uuid());
select is(
  (select equipos_actuales from public.plazas_por_categoria where evento = 'torneo-permisos'),
  1, 'un equipo sin jugadores ya cuenta en el recuento (RN-19)');

-- 20 a 21 · Todas las tablas con RLS y ninguna política
select is(
  (select count(*)::int
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'inscripciones' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'todas las tablas de inscripciones tienen RLS activada');
select is(
  (select count(*)::int from pg_policies where schemaname = 'inscripciones'),
  0, 'ninguna tabla de inscripciones tiene políticas');

-- 22 · El rol del servidor sí lee la vista
select is(pg_temp.como('service_role', 'select * from public.plazas_por_categoria'), 'permitido',
  'service_role puede leer la vista');

select * from finish();
rollback;
