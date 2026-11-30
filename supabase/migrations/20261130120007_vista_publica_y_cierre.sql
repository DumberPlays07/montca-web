-- Migración 7: Vista public.plazas_por_categoria y comprobación final de privilegios.
-- Spec 002 (inscripciones del torneo), contracts/plazas-publica.md §1, data-model.md §9.

-- La única relación con SELECT para anon (FR-076, FR-077). Cuenta en el servidor y no
-- devuelve ninguna fila de equipos ni ninguna otra columna, ni siquiera el id.
--
-- Parte de categoria_torneo con un LEFT JOIN agregado a equipo: una categoría sin
-- equipos devuelve 0 y no falta. Un equipo sin jugadores cuenta (RN-19).
--
-- AVISO CONOCIDO del asesor de Supabase («vista con permisos del dueño», SECURITY
-- DEFINER implícito): es intencionado. Sin eso, anon necesitaría acceso a `equipo`.
-- Está cubierto por los tests de permisos (supabase/tests/01_permisos.test.sql).
--
-- OJO: `inscripciones_abiertas` repite la regla de inscripciones.inscripciones_abiertas()
-- (migración 4) escrita a mano; si se cambia una, hay que cambiar la otra. Lo comprueba
-- supabase/tests/04_coherencia_vista.test.sql. Se repite porque las funciones que llama
-- una vista se ejecutan con los permisos de quien consulta la vista (no del dueño) y
-- anon no puede ejecutar ninguna.
create view public.plazas_por_categoria as
select
  c.torneo                                         as evento,
  c.categoria                                      as categoria,
  coalesce(n.equipos, 0)::integer                  as equipos_actuales,
  (not t.cerrada_a_mano and now() < t.cierre_efectivo) as inscripciones_abiertas,
  t.cierre_efectivo                                as cierre_efectivo
from inscripciones.categoria_torneo c
join inscripciones.torneo t
  on t.id = c.torneo
left join (
  select e.torneo, e.categoria, count(*) as equipos
    from inscripciones.equipo e
   group by e.torneo, e.categoria
) n
  on n.torneo = c.torneo and n.categoria = c.categoria;

revoke all on public.plazas_por_categoria from public, anon, authenticated;
grant select on public.plazas_por_categoria to anon;
grant select on public.plazas_por_categoria to service_role;

-- ---------------------------------------------------------------------------
-- Comprobación final: si alguien deja abierto algo que no debe, la migración falla.
-- ---------------------------------------------------------------------------
do $$
declare
  v_fallos text[] := '{}';
  v_fila   record;
begin
  -- 1. Ninguna función de public ni de inscripciones es ejecutable por anon ni authenticated.
  for v_fila in
    select n.nspname, p.proname, r.rolname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join (values ('anon'), ('authenticated')) as r (rolname)
     where n.nspname in ('public', 'inscripciones')
       and has_function_privilege(r.rolname, p.oid, 'execute')
  loop
    v_fallos := v_fallos || format('%s puede ejecutar %s.%s()', v_fila.rolname, v_fila.nspname, v_fila.proname);
  end loop;

  -- 2. anon y authenticated no pueden usar ni leer nada del esquema inscripciones.
  for v_fila in
    select r.rolname
      from (values ('anon'), ('authenticated')) as r (rolname)
     where has_schema_privilege(r.rolname, 'inscripciones', 'usage')
  loop
    v_fallos := v_fallos || format('%s tiene USAGE sobre el esquema inscripciones', v_fila.rolname);
  end loop;

  for v_fila in
    select c.relname, r.rolname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('anon'), ('authenticated')) as r (rolname)
     where n.nspname = 'inscripciones'
       and c.relkind in ('r', 'v', 'm', 'p', 'f')
       and (has_table_privilege(r.rolname, c.oid, 'select, insert, update, delete, truncate, references, trigger')
            or has_any_column_privilege(r.rolname, c.oid, 'select, insert, update, references'))
  loop
    v_fallos := v_fallos || format('%s tiene permisos sobre inscripciones.%s', v_fila.rolname, v_fila.relname);
  end loop;

  -- 3. En public, la única relación accesible es la vista, y solo con SELECT para anon.
  for v_fila in
    select c.relname, r.rolname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('anon'), ('authenticated')) as r (rolname)
     where n.nspname = 'public'
       and c.relkind in ('r', 'v', 'm', 'p', 'f')
       and (has_table_privilege(r.rolname, c.oid, 'select, insert, update, delete, truncate, references, trigger')
            or has_any_column_privilege(r.rolname, c.oid, 'select, insert, update, references'))
       and not (c.relname = 'plazas_por_categoria' and r.rolname = 'anon')
  loop
    v_fallos := v_fallos || format('%s tiene permisos sobre public.%s', v_fila.rolname, v_fila.relname);
  end loop;

  if has_table_privilege('anon', 'public.plazas_por_categoria', 'insert, update, delete, truncate') then
    v_fallos := v_fallos || 'anon puede escribir en public.plazas_por_categoria';
  end if;

  if cardinality(v_fallos) > 0 then
    raise exception E'Privilegios abiertos que no deben estarlo:\n  %',
      array_to_string(v_fallos, E'\n  ');
  end if;
end;
$$;
