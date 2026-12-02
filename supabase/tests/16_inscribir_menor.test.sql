-- pgTAP 16: RPC inscribir_menor (T107, spec 002 US9, FR-089, FR-103, FR-105; contrato RPC, prueba 6).
-- El equipo se resuelve por el token de invitación o por un token_reanudacion vivo, nunca por el código. No se
-- comprueba el cupo (el menor pendiente aún no cuenta). Un envío nuevo del mismo menor sustituye al pendiente.
-- La casilla de salud (A4) se prueba en 17_salud.test.sql y los envíos simultáneos en pruebas/concurrencia/.
begin;
select plan(48);

delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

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

-- Las siete casillas como las prepara la Function. `p_sin` es la obligatoria que se deja sin marcar.
create function pg_temp.casillas(p_sin text default null)
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', 'hash-' || c.codigo, 'obligatoria', c.obligatoria,
             'aceptada', c.obligatoria and c.codigo is distinct from p_sin)
           order by c.codigo)
    from (values ('A1', true), ('A2', true), ('A3', true), ('A4', false), ('A5', true), ('A6', false), ('A7', false))
         as c (codigo, obligatoria);
$$;

create function pg_temp.menor(p_nombre text, p_fecha text default '2012-03-01')
returns jsonb
language sql
as $$
  select jsonb_build_object('nombre', p_nombre, 'fecha_nacimiento', p_fecha,
                            'identidad_norm', lower(p_nombre) || '|' || p_fecha);
$$;

create function pg_temp.tutor(p_correo text default 'tutora@example.test')
returns jsonb
language sql
as $$
  select jsonb_build_object('nombre', 'Tutora de Prueba', 'dni', '00000000T', 'fecha_nacimiento', '1985-05-05',
    'correo', p_correo, 'telefono', '600111222', 'relacion', 'madre',
    'contacto2_nombre', null, 'contacto2_telefono', null, 'contacto2_relacion', null);
$$;

create function pg_temp.inscribir(
  p_token text,
  p_menor jsonb,
  p_clave uuid default gen_random_uuid(),
  p_reanudacion text default null,
  p_casillas jsonb default null,
  p_hash text default 'hash-codigo-1'
)
returns jsonb
language sql
as $$
  select public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => p_clave, p_menor => p_menor, p_tutor => pg_temp.tutor(),
    p_casillas => coalesce(p_casillas, pg_temp.casillas()), p_version_privacidad => 'privacidad-v1',
    p_codigo_hash => p_hash, p_token => p_token, p_token_reanudacion => p_reanudacion);
$$;

select pg_temp.equipo('infantil-cadet', 'Els Xicotets', '200001');
select pg_temp.equipo('infantil-cadet', 'Els Altres', '200002');
select pg_temp.equipo('juvenil-senior', 'Los Rayos', '200003');

-- El caso normal -----------------------------------------------------------------------------
create temp table r1 as select pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Uno')) as r;

select is((select r ->> 'ok' from r1), 'true', 'el tutor envía el formulario');
select is((select r ->> 'sustituida' from r1), 'false', 'no había nada que sustituir');
select is((select r ->> 'reutilizado' from r1), 'false', 'es un envío nuevo');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r from r1)) k),
  array['caduca_codigo', 'caduca_inscripcion', 'correos', 'equipo', 'ok', 'reutilizado', 'sustituida', 'token_reanudacion'],
  'la salida lleva solo estas claves: ni código del equipo ni tokens del equipo');
select is((select (r ->> 'caduca_codigo')::timestamptz from r1), now() + interval '30 minutes', 'el código caduca en 30 minutos');
select is((select (r ->> 'caduca_inscripcion')::timestamptz from r1), now() + interval '48 hours', 'la inscripción, a las 48 horas');
select results_eq(
  $$ select estado::text, correo, telefono, es_capitan, imagen_aceptada from inscripciones.jugador where nombre_completo = 'Menor Uno' $$,
  $$ values ('pendiente_verificacion', null::text, null::text, false, false) $$,
  'el menor queda pendiente, sin contacto propio ni capitanía');
select is(inscripciones.estado_equipo((select id from inscripciones.equipo where nombre = 'Els Xicotets')), 'creado', 'el pendiente no cuenta');
select results_eq(
  $$ select t.nombre_completo, t.dni, t.correo, t.relacion from inscripciones.tutor t $$,
  $$ values ('Tutora de Prueba', '00000000T', 'tutora@example.test', 'madre') $$, 'se guarda el tutor');
select results_eq(
  $$ select v.codigo_hash, v.codigos_enviados, v.intentos, v.intentos_totales, v.token_reanudacion = (select r ->> 'token_reanudacion' from r1)
       from inscripciones.verificacion v $$,
  $$ values ('hash-codigo-1', 1, 0, 0, true) $$, 'la verificación guarda solo el hash, con un código enviado');
select is(
  (select jsonb_array_length(a.casillas) from inscripciones.autorizacion_pendiente a), 7,
  'autorizacion_pendiente tiene las siete casillas, también las no marcadas (FR-105)');
select is(
  (select count(*)::int from inscripciones.autorizacion_pendiente a, jsonb_array_elements(a.casillas) c
    where (c ->> 'en')::timestamptz = now() and c ? 'texto' and c ? 'sha256' and c ? 'id_texto'),
  7, 'cada una con su texto, su hash, su versión y la hora de la base');
select results_eq(
  $$ select version_privacidad, salud is null from inscripciones.autorizacion_pendiente $$,
  $$ values ('privacidad-v1', true) $$, 'con la versión de la política y sin salud');
select is((select count(*)::int from inscripciones.datos_salud), 0, 'datos_salud sin ninguna fila (FR-089)');
select is((select count(*)::int from inscripciones.consentimiento_imagen)
        + (select count(*)::int from inscripciones.lista_futuras_actividades)
        + (select count(*)::int from inscripciones.registro_autorizacion),
  0, 'nada en el grupo C ni en el D hasta verificar');
select results_eq(
  $$ select tipo::text, estado::text, equipo_id is null from inscripciones.correo_pendiente $$,
  $$ values ('C2', 'pendiente', true) $$, 'se encola C2 para el menor');
select is((select r -> 'correos' -> 0 ->> 'tipo' from r1), 'C2', 'y la respuesta dice cuál despachar');

-- Doble envío --------------------------------------------------------------------------------
create temp table r_clave as
  select pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Dos'), '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f') as r;
create temp table r_clave2 as
  select pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Dos'), '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f', p_hash => 'hash-otro') as r;
select is((select r ->> 'reutilizado' from r_clave2), 'true', 'la misma clave devuelve lo guardado');
select is((select r ->> 'token_reanudacion' from r_clave2), (select r ->> 'token_reanudacion' from r_clave), 'con el mismo token');
select is((select r -> 'correos' from r_clave2), '[]'::jsonb, 'sin otro correo');
select is((select r ->> 'sustituida' from r_clave2), 'false', 'sin sustitución');
select is((select codigo_hash from inscripciones.verificacion
            where token_reanudacion = (select r ->> 'token_reanudacion' from r_clave)), 'hash-codigo-1', 'y sin cambiar el código');

-- Sustitución en el mismo equipo (FR-103) ----------------------------------------------------
create temp table previo as
  select j.id as jugador_id, v.token_reanudacion
    from inscripciones.jugador j join inscripciones.verificacion v on v.jugador_id = j.id
   where j.nombre_completo = 'Menor Uno';
create temp table r_sus as select pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Uno'), p_hash => 'hash-codigo-2') as r;

select is((select r ->> 'sustituida' from r_sus), 'true', 'el envío nuevo sustituye al pendiente');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Menor Uno'), 1, 'queda una sola fila');
select is((select count(*)::int from inscripciones.jugador where id = (select jugador_id from previo)), 0, 'la anterior se borra');
select is(
  (select count(*)::int from inscripciones.tutor where jugador_id = (select jugador_id from previo))
  + (select count(*)::int from inscripciones.verificacion where jugador_id = (select jugador_id from previo))
  + (select count(*)::int from inscripciones.autorizacion_pendiente where jugador_id = (select jugador_id from previo))
  + (select count(*)::int from inscripciones.datos_salud where jugador_id = (select jugador_id from previo))
  + (select count(*)::int from inscripciones.correo_pendiente where jugador_id = (select jugador_id from previo)),
  0, 'sin tutor, verificación, casillas, salud ni correo sin enviar del primero');
select results_eq(
  $$ select c.motivo, e.nombre from inscripciones.verificacion_cerrada c join inscripciones.equipo e on e.id = c.equipo_id
      where c.token_reanudacion = (select token_reanudacion from previo) $$,
  $$ values ('sustituido', 'Els Xicotets') $$, 'el token anterior queda anotado como sustituido');
select is(
  pg_temp.inscribir(null, pg_temp.menor('Menor Uno'), p_reanudacion => (select token_reanudacion from previo)),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'el token anterior ya no vale');

-- Sustitución desde otro equipo, y con el token_reanudacion del propio pendiente -------------
create temp table r_otro as select pg_temp.inscribir('inv-200002', pg_temp.menor('Menor Uno')) as r;
select is((select r ->> 'sustituida' from r_otro), 'true', 'también desde otro equipo');
select results_eq(
  $$ select e.nombre from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id where j.nombre_completo = 'Menor Uno' $$,
  $$ values ('Els Altres') $$, 'y queda una sola, en el equipo nuevo');

create temp table r_rean as
  select pg_temp.inscribir(null, pg_temp.menor('Menor Uno'), '7b1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f',
                           (select r ->> 'token_reanudacion' from r_otro)) as r;
select is((select r ->> 'sustituida' from r_rean), 'true', 'con su token_reanudacion: el equipo se resuelve antes de borrar');
select is((select r -> 'equipo' ->> 'nombre' from r_rean), 'Els Altres', 'en su mismo equipo');
select is(
  (pg_temp.inscribir(null, pg_temp.menor('Menor Uno'), '7b1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f',
                     (select r ->> 'token_reanudacion' from r_otro))) ->> 'reutilizado',
  'true', 'repetir ese envío, ya con el token cerrado, devuelve lo guardado (FR-018)');

-- Cómo se resuelve el equipo ------------------------------------------------------------------
select is(pg_temp.inscribir('200001', pg_temp.menor('Menor Tres')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'el código del equipo no vale');
select is(pg_temp.inscribir('ges-200001', pg_temp.menor('Menor Tres')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'el token de gestión tampoco');
select is(pg_temp.inscribir(null, pg_temp.menor('Menor Tres')),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'sin ningún token');
update inscripciones.jugador set creado_en = now() - interval '49 hours' where nombre_completo = 'Menor Dos';
select is(pg_temp.inscribir(null, pg_temp.menor('Menor Tres'), p_reanudacion => (select r ->> 'token_reanudacion' from r_clave)),
  jsonb_build_object('ok', false, 'error', 'enlace_no_valido'), 'un token_reanudacion de hace más de 48 h no está vivo');

-- Casillas, categoría y jugador único ---------------------------------------------------------
select results_eq(
  $$ select pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Tres'), p_casillas => pg_temp.casillas(c)) ->> 'error'
       from unnest(array['A1', 'A2', 'A3', 'A5']) c $$,
  $$ values ('casilla_obligatoria'), ('casilla_obligatoria'), ('casilla_obligatoria'), ('casilla_obligatoria') $$,
  'A1, A2, A3 y A5 son obligatorias');
select is(pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Tres'), p_casillas => '[]'::jsonb) ->> 'error',
  'casilla_obligatoria', 'sin casillas');
select is(pg_temp.inscribir('inv-200003', pg_temp.menor('Menor Tres')) ->> 'error',
  'fuera_de_categoria', 'un equipo juvenil/sénior no admite este formulario');
select is(pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Tres', '2010-12-31')) ->> 'error',
  'fuera_de_categoria', '2010 ya no es infantil/cadete');
select is(pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Tres', '2015-01-01')) ->> 'error',
  'sin_categoria', '2015 no tiene categoría');

-- No se comprueba el cupo: con el equipo completo, el formulario se acepta y el menor espera.
update inscripciones.categoria_torneo set min_jugadores = 1, max_jugadores = 1 where categoria = 'infantil-cadet';
insert into inscripciones.registro_autorizacion
  (torneo, jugador_id, tutor_nombre, tutor_correo_verificado, menor_nombre, menor_fecha_nacimiento, equipo_nombre,
   categoria, autorizado_en, version_privacidad, casillas, salud_declarada, verificacion_enviada_en, verificada_en,
   verificacion_intentos)
values ('torneig-nadal-2026', '00000000-0000-0000-0000-0000000000aa', 'T', 't@example.test', 'Menor Inscrito',
        date '2012-01-01', 'Els Xicotets', 'infantil-cadet', now(), 'privacidad-v1', '[]'::jsonb, false, now(), now(), 0);
insert into inscripciones.jugador
  (id, equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000aa', (select id from inscripciones.equipo where nombre = 'Els Xicotets'),
        'torneig-nadal-2026', 'Menor Inscrito', date '2012-01-01', 'menor inscrito|2012-01-01', 'inscrito_pendiente_pago',
        'es', gen_random_uuid());
select is(pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Cuatro')) ->> 'ok', 'true', 'no comprueba el cupo');
select is(pg_temp.inscribir('inv-200002', pg_temp.menor('Menor Inscrito', '2012-01-01')) ->> 'error',
  'jugador_duplicado', 'con el menor ya inscrito: jugador_duplicado');
select is((select count(*)::int from inscripciones.jugador where identidad_norm = 'menor inscrito|2012-01-01'), 1, 'y no se guarda nada');

-- Cierre: un envío nuevo se rechaza; el reenvío de la misma clave, no.
update inscripciones.torneo set cerrada_a_mano = true;
select is(pg_temp.inscribir('inv-200001', pg_temp.menor('Menor Tres')) ->> 'error',
  'inscripciones_cerradas', 'cerradas');
select is(
  (pg_temp.inscribir(null, pg_temp.menor('Menor Uno'), '7b1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f',
                     (select r ->> 'token_reanudacion' from r_otro))) ->> 'reutilizado',
  'true', 'el mismo envío sigue devolviendo lo guardado');
select is((select count(*)::int from inscripciones.jugador where nombre_completo = 'Menor Tres'), 0, 'de Menor Tres no queda nada');

select * from finish();
rollback;
