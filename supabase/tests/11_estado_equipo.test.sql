-- pgTAP 11: estado del equipo (T075, spec 002 US4, FR-006, FR-007, RN-14, RN-19).
-- `inscripciones.estado_equipo` se calcula con los jugadores `inscrito_pendiente_pago` y `pagado`; no se
-- guarda. 4 → `creado`, el 5.º → `inscrito`, el máximo (10 infantil/cadete, 12 juvenil/sénior) → `completo`.
-- Un cambio de pago no lo mueve, un `pendiente_verificacion` no cuenta y al borrar un jugador baja.
-- Los jugadores se insertan por SQL (no hay todavía formulario de unirse): son adultos para no necesitar
-- registro de autorización; el menor pendiente es la excepción y no lo necesita.
begin;
select plan(24);

insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-estado', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-estado', 'cat-10', 4, 5, 10),
       ('torneo-estado', 'cat-12', 4, 5, 12);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-estado', 'cat-10', 'Los Rayos', 'los rayos', '111111',
   'tokeninvitacion0000001', 'tokengestion00000000001', 'a@ejemplo.test', '600000001', 'es', gen_random_uuid()),
  ('00000000-0000-0000-0000-0000000000e2', 'torneo-estado', 'cat-12', 'Las Águilas', 'las aguilas', '222222',
   'tokeninvitacion0000002', 'tokengestion00000000002', 'b@ejemplo.test', '600000002', 'es', gen_random_uuid());

-- Jugador adulto de un equipo con el estado pedido (identidad y correo únicos por número).
create function pg_temp.jugador(p_equipo uuid, p_numero int, p_estado text default 'inscrito_pendiente_pago')
returns uuid
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm,
     estado, idioma, clave_envio)
  values (p_equipo, 'torneo-estado', 'Jugador ' || p_numero, date '1995-01-01',
          'jugador ' || p_numero || '|1995-01-01', 'j' || p_numero || '@ejemplo.test',
          'j' || p_numero || '@ejemplo.test', p_estado::inscripciones.estado_jugador, 'es', gen_random_uuid())
  returning id;
$$;

create function pg_temp.estado(p_equipo uuid)
returns text
language sql
as $$
  select inscripciones.estado_equipo(p_equipo);
$$;

-- 1 · Sin jugadores
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'creado', 'sin jugadores: creado');

-- 2 a 5 · Hasta 4 jugadores: creado
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e1', n) from generate_series(1, 4) n;
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'creado', '4 jugadores: creado');

-- 3 · El quinto lo pasa a inscrito
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e1', 5);
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'inscrito', 'el 5.º jugador: inscrito');

-- 4 a 6 · Un pendiente de verificación no cuenta (menor sin correo, FR-006)
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000e1', 'torneo-estado', 'Menor Pendiente', date '2012-05-05',
        'menor pendiente|2012-05-05', 'pendiente_verificacion', 'ca', gen_random_uuid());
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'inscrito',
  'un menor pendiente de verificación no cambia el estado');
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e1', n) from generate_series(6, 9) n;
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'inscrito',
  '9 jugadores contables y 1 pendiente (10 filas): sigue inscrito, el pendiente no llena el equipo');
select is(
  (select count(*)::int from inscripciones.jugador where equipo_id = '00000000-0000-0000-0000-0000000000e1'),
  10, 'el equipo tiene 10 filas de jugador');

-- 7 · El décimo contable lo completa (máximo 10)
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e1', 10);
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'completo', '10 jugadores en infantil/cadete: completo');

-- 8 a 10 · Un cambio de pago no cambia el estado
update inscripciones.jugador
   set estado = 'pagado', pagado_en = now()
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and nombre_completo in ('Jugador 1', 'Jugador 2');
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'completo', 'marcar dos pagos: sigue completo');
update inscripciones.jugador
   set estado = 'inscrito_pendiente_pago', pagado_en = null
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and nombre_completo = 'Jugador 1';
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'completo', 'desmarcar un pago: sigue completo');
update inscripciones.jugador
   set estado = 'pagado', pagado_en = now()
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and estado = 'inscrito_pendiente_pago';
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'completo', 'todos pagados: sigue completo');

-- 11 · Al borrar un jugador baja
delete from inscripciones.jugador
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and nombre_completo = 'Jugador 10';
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'inscrito', 'al salir uno del completo: inscrito');

-- 12 y 13 · Hasta el mínimo
delete from inscripciones.jugador
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and nombre_completo in ('Jugador 9', 'Jugador 8', 'Jugador 7', 'Jugador 6');
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'inscrito', 'con 5 contables: inscrito');
delete from inscripciones.jugador
 where equipo_id = '00000000-0000-0000-0000-0000000000e1' and nombre_completo = 'Jugador 5';
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'creado', 'con 4 contables: baja a creado');

-- 14 a 18 · Juvenil/sénior: el máximo es 12
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e2', n) from generate_series(20, 30) n;
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e2'), 'inscrito', '11 jugadores en juvenil/sénior: inscrito');
select pg_temp.jugador('00000000-0000-0000-0000-0000000000e2', 31);
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e2'), 'completo', '12 jugadores en juvenil/sénior: completo');
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000e1'), 'creado',
  'el estado de un equipo no depende de los jugadores de otro');

-- 17 · Un equipo que no existe
select is(pg_temp.estado('00000000-0000-0000-0000-0000000000ff'), null, 'un equipo inexistente: null');

-- 18 a 20 · No se guarda: ninguna columna de estado en `equipo`
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'inscripciones' and table_name = 'equipo' and column_name like '%estado%'),
  0, 'el estado del equipo no es una columna: no puede quedar desfasado');

-- 19 a 24 · Solo la ejecuta service_role
select is(has_function_privilege('anon', 'inscripciones.estado_equipo(uuid)', 'execute'), false, 'anon no ejecuta estado_equipo');
select is(has_function_privilege('authenticated', 'inscripciones.estado_equipo(uuid)', 'execute'), false, 'authenticated no ejecuta estado_equipo');
select is(has_function_privilege('service_role', 'inscripciones.estado_equipo(uuid)', 'execute'), true, 'service_role sí ejecuta estado_equipo');
select is(has_schema_privilege('anon', 'inscripciones', 'usage'), false, 'anon no ve el esquema inscripciones');
select is(has_schema_privilege('authenticated', 'inscripciones', 'usage'), false, 'authenticated no ve el esquema inscripciones');
select is(has_schema_privilege('service_role', 'inscripciones', 'usage'), true, 'service_role ve el esquema inscripciones');

select * from finish();
rollback;
