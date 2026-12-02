-- pgTAP 15: RPC inscribir_jugador_adulto (T098, spec 002 US8, FR-028, FR-032 a FR-034, SC-003).
-- El equipo se resuelve SOLO por el token de invitación (nunca por el código ni por el token de gestión).
-- Comprueba, por este orden: doble envío (misma clave_envio), inscripciones abiertas, casillas obligatorias,
-- cupo del equipo, categoría por año, jugador único (identidad y correo) y, si todo va bien, el jugador
-- `inscrito_pendiente_pago` con sus cinco consentimientos, las filas del grupo D solo si se marcaron y el C4 encolado.
-- El bloqueo FOR UPDATE del equipo se prueba con 20 llamadas a la vez en pruebas/concurrencia/ultima-plaza.test.ts.
-- El reloj no se falsea (data-model §8, principio 4): lo cerrado se prepara con `cerrada_a_mano`.
begin;
select plan(53);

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

-- Las cinco casillas como las prepara la Function (textos ya renderizados).
create function pg_temp.casillas(p_imagen boolean default false, p_info boolean default false,
                                 p_normas boolean default true)
returns jsonb
language sql
as $$
  select jsonb_build_array(
    jsonb_build_object('codigo', 'normas', 'id_texto', 'normas-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de normas', 'sha256', 'a1', 'obligatoria', true, 'aceptada', p_normas),
    jsonb_build_object('codigo', 'aptitud', 'id_texto', 'aptitud-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de aptitud', 'sha256', 'a2', 'obligatoria', true, 'aceptada', true),
    jsonb_build_object('codigo', 'proteccion_datos', 'id_texto', 'proteccion-datos-adulto-v1', 'idioma', 'es',
      'texto', 'Texto de protección de datos', 'sha256', 'a3', 'obligatoria', true, 'aceptada', true),
    jsonb_build_object('codigo', 'imagen', 'id_texto', 'imagen-adulto-v2', 'idioma', 'es',
      'texto', 'Texto de imagen', 'sha256', 'a4', 'obligatoria', false, 'aceptada', p_imagen),
    jsonb_build_object('codigo', 'info_actividades', 'id_texto', 'info-actividades-v2', 'idioma', 'es',
      'texto', 'Texto de actividades', 'sha256', 'a5', 'obligatoria', false, 'aceptada', p_info));
$$;

-- Los datos del jugador; la identidad y el correo normalizados llegan ya calculados (research R13).
create function pg_temp.jugador(p_nombre text, p_correo text, p_fecha text default '1995-03-01',
                                p_casillas jsonb default null)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'nombre', p_nombre, 'fecha_nacimiento', p_fecha,
    'identidad_norm', lower(p_nombre) || '|' || p_fecha,
    'correo', p_correo, 'correo_norm', lower(p_correo), 'telefono', '600111222',
    'emergencia_nombre', null, 'emergencia_telefono', null,
    'casillas', coalesce(p_casillas, pg_temp.casillas()));
$$;

create function pg_temp.inscribir(p_token text, p_jugador jsonb, p_clave uuid default gen_random_uuid())
returns jsonb
language sql
as $$
  select public.inscribir_jugador_adulto(p_token, 'es', p_clave, p_jugador);
$$;

select pg_temp.equipo('juvenil-senior', 'Los Rayos', '100001');
select pg_temp.equipo('juvenil-senior', 'Los Truenos', '100002');
select pg_temp.equipo('infantil-cadet', 'Els Xicotets', '100003');

-- 1 a 9 · El caso normal
create temp table r1 as select pg_temp.inscribir('inv-100001', pg_temp.jugador('Ana Pérez', 'ana@example.test')) as r;

select is((select r ->> 'ok' from r1), 'true', 'un adulto se une a su equipo');
select is((select r -> 'jugador' ->> 'estado' from r1), 'inscrito_pendiente_pago', 'queda inscrito, pendiente de pago');
select is((select r -> 'equipo' ->> 'nombre' from r1), 'Los Rayos', 'la respuesta lleva el nombre del equipo');
select is((select r ->> 'reutilizado' from r1), 'false', 'es un alta nueva');
select results_eq(
  $$ select j.nombre_completo, j.fecha_nacimiento::text, j.correo, j.telefono, j.es_capitan, j.estado::text,
            j.imagen_aceptada, j.idioma::text
       from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
      where e.nombre = 'Los Rayos' $$,
  $$ values ('Ana Pérez', '1995-03-01', 'ana@example.test', '600111222', false, 'inscrito_pendiente_pago', false, 'es') $$,
  'el jugador queda guardado, no es capitán y no ha aceptado la imagen');
select is(
  (select count(*)::int from inscripciones.jugador_consentimiento c
     join inscripciones.jugador j on j.id = c.jugador_id where j.nombre_completo = 'Ana Pérez'),
  5, 'se guardan las cinco casillas, marcadas o no (FR-056)');
select results_eq(
  $$ select c.codigo, c.aceptada from inscripciones.jugador_consentimiento c
       join inscripciones.jugador j on j.id = c.jugador_id where j.nombre_completo = 'Ana Pérez' order by c.codigo $$,
  $$ values ('aptitud', true), ('imagen', false), ('info_actividades', false), ('normas', true), ('proteccion_datos', true) $$,
  'las opcionales sin marcar se guardan como no aceptadas');
select results_eq(
  $$ select c.id_texto, c.texto, c.sha256, c.idioma::text from inscripciones.jugador_consentimiento c
       join inscripciones.jugador j on j.id = c.jugador_id where j.nombre_completo = 'Ana Pérez' and c.codigo = 'normas' $$,
  $$ values ('normas-adulto-v1', 'Texto de normas', 'a1', 'es') $$,
  'cada casilla guarda la versión, el texto y el hash de lo que se mostró');
select is(
  (select count(*)::int from inscripciones.consentimiento_imagen)
  + (select count(*)::int from inscripciones.lista_futuras_actividades),
  0, 'sin marcar imagen ni actividades no hay filas del grupo D');

-- 10 a 13 · C4 encolado y salida sin datos de más
select results_eq(
  $$ select c.tipo::text, c.estado::text from inscripciones.correo_pendiente c
       join inscripciones.jugador j on j.id = c.jugador_id where j.nombre_completo = 'Ana Pérez' $$,
  $$ values ('C4', 'pendiente') $$, 'se encola un C4 para el jugador, en la misma transacción');
select is((select r -> 'correos' -> 0 ->> 'tipo' from r1), 'C4', 'la respuesta dice qué correo hay que despachar');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r from r1)) k),
  array['correos', 'equipo', 'importe_centimos', 'jugador', 'ok', 'reutilizado'],
  'la salida solo lleva ok, jugador, equipo, reutilizado, correos y el importe');
select is(
  (select r ->> 'importe_centimos' from r1),
  (select t.importe_centimos::text from inscripciones.torneo t
     join inscripciones.jugador j on j.torneo = t.id where j.nombre_completo = 'Ana Pérez'),
  'el importe es el del torneo (T142)');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r -> 'equipo' from r1)) k),
  array['nombre'], 'del equipo solo sale el nombre: ni código ni tokens');

-- 14 a 16 · Imagen e información marcadas: filas del grupo D
select is(
  (pg_temp.inscribir('inv-100001', pg_temp.jugador('Berta Ruiz', 'berta@example.test', '1996-05-05',
                     pg_temp.casillas(true, true)))) ->> 'ok',
  'true', 'imagen e información marcadas: el alta va bien');
select results_eq(
  $$ select persona_nombre, contacto_correo, es_menor, id_texto from inscripciones.consentimiento_imagen $$,
  $$ values ('Berta Ruiz', 'berta@example.test', false, 'imagen-adulto-v2') $$,
  'la imagen marcada crea su fila (es_menor = false)');
select results_eq(
  $$ select nombre, correo, idioma::text, id_texto from inscripciones.lista_futuras_actividades $$,
  $$ values ('Berta Ruiz', 'berta@example.test', 'es', 'info-actividades-v2') $$,
  'las actividades marcadas crean su fila en la lista');
select is(
  (select imagen_aceptada from inscripciones.jugador where nombre_completo = 'Berta Ruiz'),
  true, 'y el jugador queda con imagen_aceptada');

-- 18 a 21 · El equipo solo se resuelve por el token de invitación (FR-028)
select is(pg_temp.inscribir('no-existe', pg_temp.jugador('Carla Mir', 'carla@example.test')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'un token que no existe: enlace_no_valido');
select is(pg_temp.inscribir('100001', pg_temp.jugador('Carla Mir', 'carla@example.test')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'el código del equipo no vale como token');
select is(pg_temp.inscribir('ges-100001', pg_temp.jugador('Carla Mir', 'carla@example.test')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'el token de gestión no vale como token de invitación');
select is(pg_temp.inscribir('', pg_temp.jugador('Carla Mir', 'carla@example.test')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'un token vacío: enlace_no_valido');
select is(pg_temp.inscribir(null, pg_temp.jugador('Carla Mir', 'carla@example.test')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'sin token: enlace_no_valido');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Carla Mir'), 0,
  'ninguno de esos intentos guarda nada');

-- 24 a 26 · Casillas obligatorias
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Carla Mir', 'carla@example.test', '1997-01-01',
                           pg_temp.casillas(false, false, false))),
  jsonb_build_object('ok', false, 'error', 'casilla_obligatoria'), 'una casilla obligatoria sin marcar: casilla_obligatoria');
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Carla Mir', 'carla@example.test', '1997-01-01', '[]'::jsonb)),
  jsonb_build_object('ok', false, 'error', 'casilla_obligatoria'), 'sin casillas: casilla_obligatoria');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Carla Mir'), 0,
  'y no se guarda nada');

-- 27 a 31 · Categoría por año (FR-029, FR-030)
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Dani Roca', 'dani@example.test', '2011-01-01')) ->> 'error',
  'fuera_de_categoria', '2011 es de infantil/cadete: fuera_de_categoria en un equipo juvenil/sénior');
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Dani Roca', 'dani@example.test', '2015-01-01')) ->> 'error',
  'sin_categoria', '2015 no tiene categoría: sin_categoria');
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Dani Roca', 'dani@example.test', '2010-12-31')) ->> 'ok',
  'true', '2010 es el último año juvenil/sénior: se admite');
select is(pg_temp.inscribir('inv-100003', pg_temp.jugador('Elena Sanz', 'elena@example.test', '2012-01-01')) ->> 'error',
  'fuera_de_categoria', 'un menor con el token de un equipo infantil/cadete no se inscribe por este camino: sin tutor no hay inscripción');
select is((select count(*)::int from inscripciones.jugador where equipo_id = (select id from inscripciones.equipo where nombre = 'Els Xicotets')),
  0, 'el equipo infantil/cadete sigue sin jugadores');

-- 32 a 34 · Jugador único (FR-004)
select is(pg_temp.inscribir('inv-100002', pg_temp.jugador('Ana Pérez', 'otro@example.test')) ->> 'error',
  'jugador_duplicado', 'el mismo nombre y fecha ya inscritos en otro equipo: jugador_duplicado');
select is(pg_temp.inscribir('inv-100002', pg_temp.jugador('Fran Gil', 'ANA@example.test', '1999-09-09')) ->> 'error',
  'jugador_duplicado', 'O4: el mismo correo (normalizado) con otra persona: jugador_duplicado');
select is((select count(*)::int from inscripciones.jugador where equipo_id = (select id from inscripciones.equipo where nombre = 'Los Truenos')),
  0, 'los dos intentos no dejan nada en el equipo');

-- 35 · Una fila pendiente_verificacion no bloquea (FR-103)
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
values ((select id from inscripciones.equipo where nombre = 'Los Truenos'), 'torneig-nadal-2026', 'Gala Vidal',
        date '1994-04-04', 'gala vidal|1994-04-04', 'pendiente_verificacion', 'es', gen_random_uuid());
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Gala Vidal', 'gala@example.test', '1994-04-04')) ->> 'ok',
  'true', 'FR-103: una inscripción pendiente de verificación no impide inscribirse');

-- 36 a 39 · Doble envío: la misma clave devuelve lo guardado, sin otro jugador ni otro correo
create temp table r_clave as
  select pg_temp.inscribir('inv-100001', pg_temp.jugador('Hugo Lara', 'hugo@example.test', '1993-03-03'),
                           '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f') as r;
select is((select r ->> 'reutilizado' from r_clave), 'false', 'el primer envío es nuevo');
select is(
  (pg_temp.inscribir('inv-100001', pg_temp.jugador('Hugo Lara', 'hugo@example.test', '1993-03-03'),
                     '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f')) ->> 'reutilizado',
  'true', 'el mismo envío otra vez devuelve lo guardado');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Hugo Lara'), 1, 'un solo jugador');
select is(
  (select count(*)::int from inscripciones.correo_pendiente c
     join inscripciones.jugador j on j.id = c.jugador_id where j.nombre_completo = 'Hugo Lara'),
  1, 'un solo C4 en la cola (un doble clic no manda dos correos)');
select is(
  (pg_temp.inscribir('inv-100001', pg_temp.jugador('Hugo Lara', 'hugo@example.test', '1993-03-03'),
                     '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f')) -> 'correos',
  '[]'::jsonb, 'y la respuesta repetida no lleva correos que despachar');

-- 41 a 44 · Cupo del equipo: cuentan los inscritos y los pagados; los pendientes de verificación no (FR-006)
update inscripciones.categoria_torneo set max_jugadores = 8 where categoria = 'juvenil-senior';
select is(
  (select count(*)::int from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where e.nombre = 'Los Rayos'
     and j.estado in ('inscrito_pendiente_pago', 'pagado')),
  5, 'punto de partida: 5 jugadores contables en Los Rayos (Ana, Berta, Dani, Gala y Hugo)');
select is(
  (select inscripciones.estado_equipo(e.id) from inscripciones.equipo e where e.nombre = 'Los Rayos'),
  'inscrito', 'con 5 jugadores el equipo está «inscrito»');
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
select (select id from inscripciones.equipo where nombre = 'Los Rayos'), 'torneig-nadal-2026', 'Relleno ' || n,
       date '1990-01-01', 'relleno ' || n || '|1990-01-01', 'relleno' || n || '@local.test', 'relleno' || n || '@local.test',
       'inscrito_pendiente_pago', 'es', gen_random_uuid()
  from generate_series(1, 3) n;
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Ines Mora', 'ines@example.test', '1992-02-02')) ->> 'error',
  'equipo_completo', 'con el máximo de jugadores: equipo_completo');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Ines Mora'), 0, 'y no se guarda nada');

-- 45 a 47 · Orden de las comprobaciones y cierre
select is(pg_temp.inscribir('inv-100001', pg_temp.jugador('Ines Mora', 'ines@example.test', '2011-01-01',
                           pg_temp.casillas(false, false, false))) ->> 'error',
  'casilla_obligatoria', 'las casillas se comprueban antes que el cupo y la categoría');
update inscripciones.torneo set cerrada_a_mano = true;
select is(pg_temp.inscribir('inv-100002', pg_temp.jugador('Ines Mora', 'ines@example.test', '1992-02-02')) ->> 'error',
  'inscripciones_cerradas', 'con las inscripciones cerradas a mano: inscripciones_cerradas');
select is(
  (pg_temp.inscribir('inv-100001', pg_temp.jugador('Hugo Lara', 'hugo@example.test', '1993-03-03'),
                     '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f')) ->> 'reutilizado',
  'true', 'un reenvío con la misma clave devuelve lo guardado aunque se hayan cerrado las inscripciones (como crear_equipo)');
update inscripciones.torneo set cerrada_a_mano = false;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() - interval '1 minute';
select is(pg_temp.inscribir('inv-100002', pg_temp.jugador('Ines Mora', 'ines@example.test', '1992-02-02')) ->> 'error',
  'inscripciones_cerradas', 'pasado el cierre: inscripciones_cerradas');
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

-- 49 a 52 · Permisos (FR-028: solo la Function, con la clave del servidor)
select is(
  has_function_privilege('anon', 'public.inscribir_jugador_adulto(text, text, uuid, jsonb)', 'execute'),
  false, 'anon no puede ejecutar la RPC');
select is(
  has_function_privilege('authenticated', 'public.inscribir_jugador_adulto(text, text, uuid, jsonb)', 'execute'),
  false, 'authenticated no puede ejecutar la RPC');
select is(
  has_function_privilege('service_role', 'public.inscribir_jugador_adulto(text, text, uuid, jsonb)', 'execute'),
  true, 'service_role sí');
select is(
  (select p.prosecdef and p.proconfig = array['search_path=""'] from pg_proc p
    where p.oid = 'public.inscribir_jugador_adulto(text, text, uuid, jsonb)'::regprocedure),
  true, 'es SECURITY DEFINER con el search_path vacío');

select * from finish();
rollback;
