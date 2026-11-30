-- pgTAP 02: restricciones de las tablas (contracts/rpc-base-de-datos.md, prueba 3).
-- Formato del código, tokens, únicos, CHECK de tutor, salud y contacto 2, categoría
-- inmutable, fecha de nacimiento dentro de la categoría, un menor no inscrito sin
-- registro, y la inmutabilidad de los registros conservados también con service_role.
begin;
select plan(41);

-- ---------------------------------------------------------------------------
-- Ayudas (solo existen durante esta transacción)
-- ---------------------------------------------------------------------------

-- Ejecuta una sentencia con un rol y devuelve «SQLSTATE: mensaje» o 'ok'.
create function pg_temp.resultado_como(p_rol text, p_sql text)
returns text
language plpgsql
as $$
declare
  v_resultado text;
begin
  execute format('set local role %I', p_rol);
  begin
    execute p_sql;
    v_resultado := 'ok';
  exception when others then
    v_resultado := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  return v_resultado;
end;
$$;

create function pg_temp.equipo(p_categoria text, p_nombre text, p_codigo text)
returns uuid
language sql
as $$
  insert into inscripciones.equipo
    (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
     contacto_correo, contacto_telefono, idioma, clave_envio)
  values ('torneo-restricciones', p_categoria, p_nombre, lower(p_nombre), p_codigo,
          'inv-' || p_codigo, 'ges-' || p_codigo, p_codigo || '@local.test', '600000000',
          'ca', gen_random_uuid())
  returning id;
$$;

-- Jugador. Con correo = adulto (juvenil/sénior); sin correo = menor (infantil/cadete).
create function pg_temp.jugador(p_equipo uuid, p_identidad text, p_nacimiento date,
                                p_estado inscripciones.estado_jugador, p_correo text default null)
returns uuid
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm,
     estado, idioma, clave_envio)
  values (p_equipo, 'torneo-restricciones', p_identidad, p_nacimiento,
          p_identidad || '|' || p_nacimiento, p_correo, lower(p_correo),
          p_estado, 'ca', gen_random_uuid())
  returning id;
$$;

create function pg_temp.registro(p_jugador uuid, p_casillas jsonb)
returns void
language sql
as $$
  insert into inscripciones.registro_autorizacion
    (torneo, jugador_id, tutor_nombre, tutor_correo_verificado, menor_nombre,
     menor_fecha_nacimiento, equipo_nombre, categoria, autorizado_en, version_privacidad,
     casillas, salud_declarada, verificacion_enviada_en, verificada_en, verificacion_intentos)
  values ('torneo-restricciones', p_jugador, 'Tutor', 'tutor@local.test', 'Menor',
          date '2012-05-05', 'Equipo', 'infantil-cadet', now(), 'privacidad-v1',
          p_casillas, false, now(), now(), 0);
$$;

-- ---------------------------------------------------------------------------
-- Datos de la prueba
-- ---------------------------------------------------------------------------
insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-restricciones', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo
  (torneo, categoria, max_equipos, min_jugadores, max_jugadores, anio_nacimiento_desde, anio_nacimiento_hasta)
values ('torneo-restricciones', 'infantil-cadet', 8, 5, 10, 2011, 2014),
       ('torneo-restricciones', 'juvenil-senior', 6, 5, 12, null, 2010);

select pg_temp.equipo('infantil-cadet', 'Linces', '000001');
select pg_temp.equipo('juvenil-senior', 'Lobos', '000002');

-- 1 a 4 · Código de equipo
select throws_ok(
  $$select pg_temp.equipo('juvenil-senior', 'Corto', '12345')$$, '23514', null,
  'el código de 5 cifras se rechaza');
select throws_ok(
  $$select pg_temp.equipo('juvenil-senior', 'Letras', 'abc123')$$, '23514', null,
  'un código con letras se rechaza');
select is(
  (select codigo::text from inscripciones.equipo where nombre = 'Linces'),
  '000001', 'un código con ceros a la izquierda se conserva como texto');
select throws_ok(
  $$select pg_temp.equipo('juvenil-senior', 'Repetido', '000001')$$, '23505', null,
  'el código de equipo es único');

-- 5 a 8 · Tokens, nombre y clave de envío
select throws_ok(
  $$update inscripciones.equipo set token_gestion = token_invitacion where nombre = 'Lobos'$$,
  '23514', null, 'los dos tokens de un equipo no pueden ser iguales');

-- 9 a 12 · Únicos (nombre normalizado, token, clave de envío)
select throws_ok(
  $$insert into inscripciones.equipo
      (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
       contacto_correo, contacto_telefono, idioma, clave_envio)
    values ('torneo-restricciones', 'infantil-cadet', 'LINCES', 'linces', '000003', 'i3', 'g3',
            'a@local.test', '600000000', 'ca', gen_random_uuid())$$,
  '23505', null, 'el nombre normalizado del equipo es único por torneo');
select throws_ok(
  $$insert into inscripciones.equipo
      (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
       contacto_correo, contacto_telefono, idioma, clave_envio)
    values ('torneo-restricciones', 'infantil-cadet', 'Otro', 'otro', '000004', 'inv-000001', 'g4',
            'a@local.test', '600000000', 'ca', gen_random_uuid())$$,
  '23505', null, 'el token de invitación es único');
select throws_ok(
  $$insert into inscripciones.equipo
      (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
       contacto_correo, contacto_telefono, idioma, clave_envio)
    select 'torneo-restricciones', 'infantil-cadet', 'Otro2', 'otro2', '000005', 'i5', 'g5',
           'a@local.test', '600000000', 'ca', clave_envio from inscripciones.equipo limit 1$$,
  '23505', null, 'la clave de envío es única (doble envío, FR-018)');
select throws_ok(
  $$insert into inscripciones.equipo
      (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
       contacto_correo, contacto_telefono, idioma, clave_envio)
    values ('torneo-restricciones', 'no-existe', 'X', 'x', '000006', 'i6', 'g6',
            'a@local.test', '600000000', 'ca', gen_random_uuid())$$,
  '23503', null, 'la categoría tiene que existir en el torneo');

-- 13 · Categoría inmutable
select throws_ok(
  $$update inscripciones.equipo set categoria = 'juvenil-senior' where nombre = 'Linces'$$,
  '23514', 'La categoría de un equipo no se puede cambiar', 'la categoría de un equipo no cambia');

-- 14 a 19 · Fecha de nacimiento dentro de los años de la categoría
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
                           'Menor 2011', date '2011-01-01', 'pendiente_verificacion')$$,
  'infantil/cadete admite el año 2011 (límite inferior)');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
                           'Menor 2014', date '2014-12-31', 'pendiente_verificacion')$$,
  'infantil/cadete admite el año 2014 (límite superior)');
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
                           'Menor 2010', date '2010-12-31', 'pendiente_verificacion')$$,
  '23514', 'La fecha de nacimiento está fuera de los años de la categoría',
  'infantil/cadete rechaza 2010');
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
                           'Menor 2015', date '2015-01-01', 'pendiente_verificacion')$$,
  '23514', 'La fecha de nacimiento está fuera de los años de la categoría',
  'infantil/cadete rechaza 2015');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Lobos'),
                           'Adulto 2010', date '2010-06-06', 'inscrito_pendiente_pago', 'a2010@local.test')$$,
  'juvenil/sénior admite el año 2010 (límite)');
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Lobos'),
                           'Adulto 2011', date '2011-01-01', 'inscrito_pendiente_pago', 'a2011@local.test')$$,
  '23514', 'La fecha de nacimiento está fuera de los años de la categoría',
  'juvenil/sénior rechaza 2011');

-- 20 a 22 · Jugador único
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Lobos'),
                           'Adulto 2010', date '2010-06-06', 'pagado', 'otro-correo@local.test')$$,
  '23505', null, 'el mismo jugador no puede estar inscrito dos veces en el torneo');
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Lobos'),
                           'Adulto Otro', date '2000-01-01', 'inscrito_pendiente_pago', 'A2010@local.test')$$,
  '23505', null, 'el mismo correo (normalizado) no puede repetirse entre adultos');
select throws_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
                           'Menor 2011', date '2011-01-01', 'pendiente_verificacion')$$,
  '23505', null, 'como mucho una inscripción pendiente por menor');

-- 23 a 27 · Tutor: mayor de 18, contacto 2 completo o ausente, relación
select lives_ok(
  $$insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion)
    select id, 'Tutor', '12345678Z', current_date - interval '18 years', 't@local.test', '600000001', 'madre'
      from inscripciones.jugador where nombre_completo = 'Menor 2011'$$,
  'un tutor que cumple 18 años hoy es válido');
select throws_ok(
  $$insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion)
    select id, 'Tutor', '12345678Z', current_date - interval '18 years' + interval '1 day', 't@local.test', '600000001', 'padre'
      from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  '23514', null, 'un tutor que cumple 18 años mañana se rechaza');
select throws_ok(
  $$insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion, contacto2_nombre)
    select id, 'Tutor', '12345678Z', date '1980-01-01', 't@local.test', '600000001', 'padre', 'Solo nombre'
      from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  '23514', null, 'el contacto 2 con solo uno de sus tres datos se rechaza');
select throws_ok(
  $$insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion)
    select id, 'Tutor', '12345678Z', date '1980-01-01', 't@local.test', '600000001', 'abuelo'
      from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  '23514', null, 'la relación con el menor solo admite padre, madre o tutor_legal');
select lives_ok(
  $$insert into inscripciones.tutor (jugador_id, nombre_completo, dni, fecha_nacimiento, correo, telefono, relacion,
                                     contacto2_nombre, contacto2_telefono, contacto2_relacion)
    select id, 'Tutor', '12345678Z', date '1980-01-01', 't@local.test', '600000001', 'padre',
           'Abuela', '600000009', 'otro'
      from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  'el contacto 2 con sus tres datos es válido');

-- 28 a 29 · Un menor no queda inscrito sin su registro de autorización
select throws_ok(
  $$update inscripciones.jugador set estado = 'inscrito_pendiente_pago' where nombre_completo = 'Menor 2011'$$,
  '23514', 'Un menor no puede quedar inscrito sin su registro de autorización',
  'un menor no pasa a inscrito sin su registro de autorización');
select throws_ok(
  $$update inscripciones.jugador set estado = 'pagado' where nombre_completo = 'Menor 2011'$$,
  '23514', 'Un menor no puede quedar inscrito sin su registro de autorización',
  'un menor tampoco pasa a pagado sin su registro de autorización');

-- 30 a 33 · Datos de salud: solo con A4 aceptada, y con algún campo
select pg_temp.registro(
  (select id from inscripciones.jugador where nombre_completo = 'Menor 2011'),
  '[{"codigo":"A4","aceptada":false}]');
select throws_ok(
  $$insert into inscripciones.datos_salud (jugador_id, alergias)
    select id, 'Polen' from inscripciones.jugador where nombre_completo = 'Menor 2011'$$,
  '23514', 'Los datos de salud exigen el registro de autorización con A4 aceptada',
  'no hay datos de salud si el registro tiene A4 sin aceptar');

select pg_temp.registro(
  (select id from inscripciones.jugador where nombre_completo = 'Menor 2014'),
  '[{"codigo":"A3","aceptada":true},{"codigo":"A4","aceptada":true}]');
select throws_ok(
  $$insert into inscripciones.datos_salud (jugador_id)
    select id from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  '23514', null, 'una fila de salud sin ningún campo se rechaza (con A4 aceptada)');
select lives_ok(
  $$insert into inscripciones.datos_salud (jugador_id, alergias)
    select id, 'Polen' from inscripciones.jugador where nombre_completo = 'Menor 2014'$$,
  'con A4 aceptada y un campo, los datos de salud se guardan');
select lives_ok(
  $$update inscripciones.jugador set estado = 'inscrito_pendiente_pago' where nombre_completo = 'Menor 2014'$$,
  'con su registro de autorización, el menor pasa a inscrito');

-- 34 · salud pendiente: solo con A4 aceptada
select throws_ok(
  $$insert into inscripciones.autorizacion_pendiente (jugador_id, casillas, version_privacidad, salud)
    select id, '[{"codigo":"A4","aceptada":false}]'::jsonb, 'privacidad-v1', '{"alergias":"Polen"}'::jsonb
      from inscripciones.jugador where nombre_completo = 'Menor 2011'$$,
  '23514', null, 'la salud pendiente solo se guarda con A4 aceptada');

-- 35 a 36 · Verificación y correo
select throws_ok(
  $$insert into inscripciones.verificacion (jugador_id, token_reanudacion, codigo_hash, caduca_en, codigos_enviados)
    select id, 'tok-rean', 'hash', now(), 6 from inscripciones.jugador where nombre_completo = 'Menor 2011'$$,
  '23514', null, 'no se admiten más de 5 códigos enviados por inscripción (FR-107)');
select throws_ok(
  $$insert into inscripciones.correo_pendiente (tipo) values ('C1')$$,
  '23514', null, 'un correo pendiente tiene que apuntar a un equipo o a un jugador');

-- 37 a 42 · Inmutabilidad de los registros, también con service_role
insert into inscripciones.registro_administracion (torneo, accion, webmaster_id)
values ('torneo-restricciones', 'abrir_inscripciones', gen_random_uuid());

select matches(
  pg_temp.resultado_como('service_role', $$update inscripciones.registro_autorizacion set tutor_nombre = 'Otro'$$),
  '^42501: .*registro conservado', 'service_role no puede modificar un registro de autorización');
select matches(
  pg_temp.resultado_como('service_role', $$delete from inscripciones.registro_autorizacion$$),
  '^42501: .*registro conservado', 'service_role no puede borrar un registro de autorización');
select matches(
  pg_temp.resultado_como('service_role', $$truncate inscripciones.registro_autorizacion$$),
  '^42501: .*registro conservado', 'service_role no puede vaciar registro_autorizacion con TRUNCATE');
select matches(
  pg_temp.resultado_como('service_role', $$update inscripciones.registro_administracion set accion = 'cerrar_inscripciones'$$),
  '^42501: .*registro conservado', 'service_role no puede modificar el registro de administración');
select matches(
  pg_temp.resultado_como('service_role',
    $$select set_config('inscripciones.permitir_borrado', 'on', true);
      delete from inscripciones.registro_administracion$$),
  '^42501: .*registro conservado', 'service_role no se salta la protección activando el interruptor');
select matches(
  pg_temp.resultado_como('postgres', $$delete from inscripciones.registro_administracion$$),
  '^42501: .*registro conservado', 'ni el dueño borra un registro sin el interruptor de la RPC de borrado');

-- Y el camino legítimo: el dueño con el interruptor local activado (lo que hará la RPC de borrado).
select is(
  pg_temp.resultado_como('postgres',
    $$select set_config('inscripciones.permitir_borrado', 'on', true);
      delete from inscripciones.registro_administracion$$),
  'ok', 'con el interruptor local de la RPC de borrado, el dueño sí puede borrar');
select is(
  (select count(*)::int from inscripciones.registro_administracion where torneo = 'torneo-restricciones'),
  0, 'y el registro de administración queda borrado');

select * from finish();
rollback;
