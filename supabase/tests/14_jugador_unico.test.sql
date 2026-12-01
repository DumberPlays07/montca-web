-- pgTAP 14: jugador único (T095, spec 002 US7, FR-004, FR-103, RN-15, research O4).
-- Una persona solo puede estar inscrita una vez en el torneo: mismo nombre normalizado y fecha de nacimiento en otro
-- equipo, o (en juvenil/sénior) mismo correo. Un menor `pendiente_verificacion` no bloquea a nadie (FR-103).
-- El correo único entre adultos es la interpretación actual de O4 («también si coincide el correo»): dos adultos
-- que compartan correo no pueden inscribirse. Si Montca la relaja, basta con quitar el índice jugador_correo_unico
-- y los tests marcados con «O4».
-- Se prueba el índice (con el nombre de la restricción, que es lo que traduce comprobaciones.ts) y las RPC.
begin;
select plan(20);

delete from inscripciones.equipo;
delete from inscripciones.consentimiento_imagen;
delete from inscripciones.lista_futuras_actividades;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------
create function pg_temp.equipo(p_categoria text, p_nombre text, p_codigo text)
returns uuid
language sql
as $$
  insert into inscripciones.equipo
    (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
     contacto_correo, contacto_telefono, idioma, clave_envio)
  values ('torneig-nadal-2026', p_categoria, p_nombre, lower(p_nombre), p_codigo,
          'inv-' || p_codigo, 'ges-' || p_codigo, p_codigo || '@local.test', '600000000',
          'es', gen_random_uuid())
  returning id;
$$;

-- Inserta un jugador. Con correo = adulto; sin correo = menor.
create function pg_temp.jugador(p_equipo uuid, p_nombre text, p_nacimiento date,
                                p_estado inscripciones.estado_jugador, p_correo text default null)
returns uuid
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm,
     estado, idioma, clave_envio)
  values (p_equipo, 'torneig-nadal-2026', p_nombre, p_nacimiento,
          lower(p_nombre) || '|' || p_nacimiento, p_correo, lower(p_correo),
          p_estado, 'es', gen_random_uuid())
  returning id;
$$;

-- Nombre del índice único que salta al ejecutar una sentencia, o 'ninguna' si se ejecuta.
create function pg_temp.restriccion(p_sql text)
returns text
language plpgsql
as $$
declare
  v_nombre text;
begin
  execute p_sql;
  return 'ninguna';
exception when unique_violation then
  get stacked diagnostics v_nombre = constraint_name;
  return v_nombre;
end;
$$;

-- Un menor que ya está inscrito: pendiente, con su registro de autorización, y luego inscrito.
create function pg_temp.menor_inscrito(p_equipo uuid, p_nombre text, p_nacimiento date)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := pg_temp.jugador(p_equipo, p_nombre, p_nacimiento, 'pendiente_verificacion');
begin
  insert into inscripciones.registro_autorizacion
    (torneo, jugador_id, tutor_nombre, tutor_correo_verificado, menor_nombre,
     menor_fecha_nacimiento, equipo_nombre, categoria, autorizado_en, version_privacidad,
     casillas, salud_declarada, verificacion_enviada_en, verificada_en, verificacion_intentos)
  values ('torneig-nadal-2026', v_id, 'Tutor', 'tutor@local.test', p_nombre,
          p_nacimiento, 'Equipo', 'infantil-cadet', now(), 'privacidad-v1',
          '[]'::jsonb, false, now(), now(), 0);
  update inscripciones.jugador set estado = 'inscrito_pendiente_pago' where id = v_id;
  return v_id;
end;
$$;

select pg_temp.equipo('juvenil-senior', 'Rayos', '100001');
select pg_temp.equipo('juvenil-senior', 'Truenos', '100002');
select pg_temp.equipo('infantil-cadet', 'Linces', '100003');
select pg_temp.equipo('infantil-cadet', 'Lobos', '100004');

select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Rayos'),
                       'Ana Pérez', date '1995-03-01', 'inscrito_pendiente_pago', 'ana@local.test');

-- 1 a 4 · Mismo nombre y fecha en otro equipo
select is(
  pg_temp.restriccion($$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Ana Pérez', date '1995-03-01', 'inscrito_pendiente_pago', 'otro-correo@local.test')$$),
  'jugador_identidad_inscrito_unica', 'mismo nombre y fecha en otro equipo: rechazo por la identidad');
select is(
  pg_temp.restriccion($$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Ana Pérez', date '1995-03-01', 'pagado', 'otro-correo@local.test')$$),
  'jugador_identidad_inscrito_unica', 'también si el otro alta llega ya como pagado');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Ana Pérez', date '1995-03-02', 'inscrito_pendiente_pago', 'ana2@local.test')$$,
  'mismo nombre con otra fecha de nacimiento es otra persona');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Ana Pérez Gil', date '1995-03-01', 'inscrito_pendiente_pago', 'ana3@local.test')$$,
  'otra fecha o otro nombre completo es otra persona');

-- 5 a 7 · Mismo correo en juvenil/sénior (O4)
select is(
  pg_temp.restriccion($$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Berta Ruiz', date '1996-01-01', 'inscrito_pendiente_pago', 'ana@local.test')$$),
  'jugador_correo_unico', 'O4: mismo correo con otra persona en otro equipo: rechazo por el correo');
select is(
  pg_temp.restriccion($$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Rayos'),
    'Berta Ruiz', date '1996-01-01', 'inscrito_pendiente_pago', 'ANA@local.test')$$),
  'jugador_correo_unico', 'O4: el correo se compara normalizado, también dentro del mismo equipo');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Berta Ruiz', date '1996-01-01', 'inscrito_pendiente_pago', 'berta@local.test')$$,
  'otra persona con otro correo se inscribe');

-- 8 a 12 · Menores: la identidad cuenta, el correo no existe, y un pendiente no bloquea (FR-103)
select pg_temp.menor_inscrito((select id from inscripciones.equipo where nombre = 'Linces'), 'Marc Soler', date '2012-05-05');

select is(
  pg_temp.restriccion($$select pg_temp.menor_inscrito((select id from inscripciones.equipo where nombre = 'Lobos'),
    'Marc Soler', date '2012-05-05')$$),
  'jugador_identidad_inscrito_unica', 'un menor inscrito no puede inscribirse también en otro equipo');
select is(
  (select count(*)::int from inscripciones.jugador where nombre_completo = 'Marc Soler'),
  1, 'el intento fallido no deja ninguna fila de más');
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Lobos'),
    'Marc Soler', date '2012-05-05', 'pendiente_verificacion')$$,
  'FR-103: una inscripción pendiente de verificación no choca con la del inscrito');
select is(
  pg_temp.restriccion($$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Linces'),
    'Marc Soler', date '2012-05-05', 'pendiente_verificacion')$$),
  'jugador_identidad_pendiente_unica', 'como mucho una inscripción pendiente por menor');
select is(
  (select count(*)::int from inscripciones.jugador where correo_norm is null and nombre_completo = 'Marc Soler'),
  2, 'los menores no llevan correo: dos menores sin correo no chocan por el índice del correo');

-- 13 · Sacar a un jugador libera su identidad y su correo
delete from inscripciones.jugador where nombre_completo = 'Ana Pérez' and fecha_nacimiento = date '1995-03-01';
select lives_ok(
  $$select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Truenos'),
    'Ana Pérez', date '1995-03-01', 'inscrito_pendiente_pago', 'ana@local.test')$$,
  'si se saca a un jugador, puede inscribirse en otro equipo con el mismo nombre, fecha y correo');

-- 14 a 20 · La RPC crear_equipo (el capitán juvenil/sénior es un jugador más)
create function pg_temp.casillas()
returns jsonb
language sql
as $$
  select jsonb_build_array(
    jsonb_build_object('codigo', 'normas', 'id_texto', 'normas-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de normas', 'sha256', 'a1', 'obligatoria', true, 'aceptada', true),
    jsonb_build_object('codigo', 'aptitud', 'id_texto', 'aptitud-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de aptitud', 'sha256', 'a2', 'obligatoria', true, 'aceptada', true),
    jsonb_build_object('codigo', 'proteccion_datos', 'id_texto', 'proteccion-datos-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de protección de datos', 'sha256', 'a3', 'obligatoria', true, 'aceptada', true),
    jsonb_build_object('codigo', 'imagen', 'id_texto', 'imagen-adulto-v2', 'idioma', 'es',
      'texto', 'Texto de imagen', 'sha256', 'a4', 'obligatoria', false, 'aceptada', false),
    jsonb_build_object('codigo', 'info_actividades', 'id_texto', 'info-actividades-v2', 'idioma', 'es',
      'texto', 'Texto de actividades', 'sha256', 'a5', 'obligatoria', false, 'aceptada', false));
$$;

create function pg_temp.crear(p_nombre_equipo text, p_nombre text, p_fecha text, p_correo text)
returns jsonb
language sql
as $$
  select public.crear_equipo(
    'torneig-nadal-2026', 'juvenil-senior', p_nombre_equipo, lower(p_nombre_equipo), p_correo, '600000000', 'es',
    gen_random_uuid(),
    jsonb_build_object('nombre', p_nombre, 'fecha_nacimiento', p_fecha,
      'identidad_norm', lower(p_nombre) || '|' || p_fecha, 'correo_norm', lower(p_correo),
      'emergencia_nombre', null, 'emergencia_telefono', null, 'casillas', pg_temp.casillas()));
$$;

select is(
  pg_temp.crear('Nuevo A', 'Ana Pérez', '1995-03-01', 'distinto@local.test'),
  jsonb_build_object('ok', false, 'error', 'jugador_duplicado'),
  'crear_equipo: un capitán que ya está inscrito en otro equipo no puede crear otro');
select is(
  (select count(*)::int from inscripciones.equipo where nombre = 'Nuevo A'),
  0, 'y no deja el equipo a medias');
select is(
  pg_temp.crear('Nuevo B', 'Carla Mir', '1990-01-01', 'berta@local.test'),
  jsonb_build_object('ok', false, 'error', 'jugador_duplicado'),
  'O4: crear_equipo con el correo de otro jugador inscrito: jugador_duplicado');
select is(
  (select count(*)::int from inscripciones.equipo where nombre = 'Nuevo B'),
  0, 'y tampoco deja el equipo a medias');

-- Una fila `pendiente_verificacion` con la identidad del capitán (artificial: en la práctica es un menor) no lo bloquea.
select pg_temp.jugador((select id from inscripciones.equipo where nombre = 'Rayos'),
                       'Dani Roca', date '1991-02-02', 'pendiente_verificacion');
select is(
  (pg_temp.crear('Nuevo C', 'Dani Roca', '1991-02-02', 'dani@local.test')) ->> 'ok',
  'true', 'FR-103: crear_equipo no se bloquea por una fila pendiente_verificacion con la misma identidad');
select is(
  (select count(*)::int from inscripciones.jugador where nombre_completo = 'Dani Roca'),
  2, 'quedan la pendiente y el capitán inscrito');
select is(
  (pg_temp.crear('Nuevo D', 'Elena Sanz', '1992-03-03', 'elena@local.test')) ->> 'ok',
  'true', 'un capitán nuevo se inscribe con normalidad');

select * from finish();
rollback;
