-- pgTAP 10: RPC crear_equipo (T048, spec 002 US1, FR-005, FR-010, FR-016, FR-018, FR-019).
-- Cupo de equipos, inscripciones cerradas, nombre repetido u ofensivo, jugador único, doble envío
-- (misma clave_envio), capitán infantil/cadete sin fila de jugador y correos C1 y C4 encolados.
-- El reloj no se falsea (data-model §8, principio 4): lo cerrado se prepara moviendo las fechas del torneo.
begin;
select plan(52);

-- El punto de partida no depende de la semilla: ningún equipo, el torneo abierto y los dos términos
-- prohibidos de ejemplo (uno por modo).
delete from inscripciones.equipo;
delete from inscripciones.consentimiento_imagen;
delete from inscripciones.lista_futuras_actividades;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';
delete from inscripciones.termino_prohibido;
-- O1 (20/12/2026): Montca no quiere lista de términos, así que en producción la tabla está vacía.
-- Con ella vacía, ningún nombre es ofensivo (ni los de ejemplo de abajo).
select is(inscripciones.nombre_ofensivo('palabrota insultoejemplo'), false, 'sin términos, el filtro no rechaza ningún nombre (O1)');
insert into inscripciones.termino_prohibido (termino_norm, modo) values
  ('palabrota', 'palabra'),
  ('insultoejemplo', 'contiene');

-- Las cinco casillas del capitán adulto, como las prepara la Function (textos ya renderizados).
create function pg_temp.casillas(
  p_imagen boolean default false,
  p_info boolean default false,
  p_normas boolean default true
)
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
      'texto', 'Texto de actividades', 'sha256', 'a5', 'obligatoria', false, 'aceptada', p_info)
  );
$$;

-- Capitán juvenil/sénior. La identidad y el correo normalizados llegan ya calculados (research R13).
create function pg_temp.capitan(
  p_nombre text,
  p_correo text,
  p_fecha text default '1995-03-01',
  p_casillas jsonb default null
)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'nombre', p_nombre,
    'fecha_nacimiento', p_fecha,
    'identidad_norm', lower(p_nombre) || '|' || p_fecha,
    'correo_norm', lower(p_correo),
    'emergencia_nombre', null,
    'emergencia_telefono', null,
    'casillas', coalesce(p_casillas, pg_temp.casillas())
  );
$$;

-- Crea un equipo con los datos mínimos. `p_capitan` nulo es el equipo infantil/cadete.
create function pg_temp.crear(
  p_categoria text,
  p_nombre text,
  p_capitan jsonb default null,
  p_clave uuid default gen_random_uuid()
)
returns jsonb
language sql
as $$
  select public.crear_equipo(
    'torneig-nadal-2026', p_categoria, p_nombre,
    lower(regexp_replace(btrim(p_nombre), '\s+', ' ', 'g')),
    coalesce(p_capitan ->> 'correo_norm', 'tutor@example.test'), '600000000', 'es',
    p_clave, p_capitan);
$$;

-- 1 a 8 · Capitán juvenil/sénior: equipo, capitán inscrito, consentimientos y datos del equipo.
create temp table r1 as
  select pg_temp.crear('juvenil-senior', 'Los Rayos', pg_temp.capitan('Ana Pérez', 'ana@example.test')) as r;

select is((select r ->> 'ok' from r1), 'true', 'juvenil/sénior: el equipo se crea');
select is(
  (select e.categoria from inscripciones.equipo e where e.nombre = 'Los Rayos'),
  'juvenil-senior', 'el equipo queda en la categoría pedida');
select is(
  (select inscripciones.estado_equipo(e.id) from inscripciones.equipo e where e.nombre = 'Los Rayos'),
  'creado', 'con un solo jugador el equipo está «creado»');
select results_eq(
  $$ select j.es_capitan, j.estado::text, j.nombre_completo
       from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
      where e.nombre = 'Los Rayos' $$,
  $$ values (true, 'inscrito_pendiente_pago', 'Ana Pérez') $$,
  'el capitán es el primer jugador, inscrito pendiente de pago');
select is(
  (select count(*)::int from inscripciones.jugador_consentimiento c
     join inscripciones.jugador j on j.id = c.jugador_id join inscripciones.equipo e on e.id = j.equipo_id
    where e.nombre = 'Los Rayos'),
  5, 'se guardan las cinco casillas, marcadas o no');
select is(
  (select j.imagen_aceptada from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
    where e.nombre = 'Los Rayos'),
  false, 'sin marcar imagen, imagen_aceptada es false');
select is(
  (select count(*)::int from inscripciones.consentimiento_imagen)
  + (select count(*)::int from inscripciones.lista_futuras_actividades),
  0, 'sin marcar imagen ni actividades no se crea ninguna fila de los grupos D');
select results_eq(
  $$ select e.codigo ~ '^[0-9]{6}$', length(e.token_invitacion), length(e.token_gestion),
            e.token_invitacion <> e.token_gestion
       from inscripciones.equipo e where e.nombre = 'Los Rayos' $$,
  $$ values (true, 22, 22, true) $$,
  'código de 6 cifras y dos tokens distintos de 22 caracteres');

-- 9 a 11 · La respuesta lleva lo que la pantalla necesita y los correos encolados.
select results_eq(
  $$ select r -> 'equipo' ->> 'nombre', r ->> 'codigo' ~ '^[0-9]{6}$', r ->> 'reutilizado'
       from r1 $$,
  $$ values ('Los Rayos', true, 'false') $$,
  'la respuesta lleva el nombre, el código y reutilizado = false');
select results_eq(
  $$ select tipo::text, estado::text from inscripciones.correo_pendiente order by tipo $$,
  $$ values ('C1', 'pendiente'), ('C4', 'pendiente') $$,
  'el capitán juvenil/sénior encola C1 (al equipo) y C4 (a su jugador)');
select is(
  (select jsonb_array_length(r -> 'correos') from r1), 2,
  'la respuesta lista los dos correos encolados para que la Function los despache');
select is(
  (select r ->> 'importe_centimos' from r1),
  (select importe_centimos::text from inscripciones.torneo where id = (select torneo from inscripciones.equipo where nombre = 'Los Rayos')),
  'y el importe del torneo, para montar C4 (T142)');

-- 12 a 15 · Casillas opcionales marcadas: filas de los grupos D y lista de imagen.
create temp table r2 as
  select pg_temp.crear('juvenil-senior', 'Los Lobos',
    pg_temp.capitan('Luis Gil', 'luis@example.test', '1990-06-10', pg_temp.casillas(true, true))) as r;
select is(
  (select j.imagen_aceptada from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
    where e.nombre = 'Los Lobos'),
  true, 'con la imagen marcada, imagen_aceptada es true');
select results_eq(
  $$ select persona_nombre, contacto_correo, es_menor from inscripciones.consentimiento_imagen $$,
  $$ values ('Luis Gil', 'luis@example.test', false) $$,
  'consentimiento_imagen: nombre y correo del capitán, no es menor');
select results_eq(
  $$ select nombre, correo, idioma::text, length(token_baja) from inscripciones.lista_futuras_actividades $$,
  $$ values ('Luis Gil', 'luis@example.test', 'es', 22) $$,
  'lista de futuras actividades: con su token de baja');
select is(
  (select count(*)::int from inscripciones.jugador_consentimiento c
     join inscripciones.jugador j on j.id = c.jugador_id join inscripciones.equipo e on e.id = j.equipo_id
    where e.nombre = 'Los Lobos' and c.aceptada),
  5, 'las cinco casillas constan como aceptadas');

-- 16 a 21 · Capitán infantil/cadete: sin fila de jugador, solo C1, y la fecha no tiene por dónde entrar.
create temp table r3 as select pg_temp.crear('infantil-cadet', 'Los Peques') as r;
select is((select r ->> 'ok' from r3), 'true', 'infantil/cadete: el equipo se crea sin capitán');
select results_eq(
  $$ select categoria, contacto_correo, contacto_telefono from inscripciones.equipo where nombre = 'Los Peques' $$,
  $$ values ('infantil-cadet', 'tutor@example.test', '600000000') $$,
  'el contacto del equipo es el del tutor');
select is(
  (select count(*)::int from inscripciones.jugador j join inscripciones.equipo e on e.id = j.equipo_id
    where e.nombre = 'Los Peques'),
  0, 'el capitán infantil/cadete no tiene fila en jugador');
select results_eq(
  $$ select c.tipo::text from inscripciones.correo_pendiente c
       join inscripciones.equipo e on e.id = c.equipo_id where e.nombre = 'Los Peques' $$,
  $$ values ('C1') $$,
  'solo se encola C1 (el tutor recibe el aviso del capitán)');
select is(
  (select count(*)::int from inscripciones.correo_pendiente c
     join inscripciones.equipo e on e.id = c.equipo_id where e.nombre = 'Los Peques' and c.tipo = 'C4'),
  0, 'no hay C4: nadie se ha inscrito todavía');
-- Un capitán nacido en 2000 no puede entrar en infantil/cadete, y no deja nada.
select is(
  pg_temp.crear('infantil-cadet', 'Falso Infantil', pg_temp.capitan('Pepe Mayor', 'pepe@example.test', '2000-01-01')) ->> 'error',
  'fuera_de_categoria', 'una fecha fuera de los años de la categoría se rechaza en la RPC');

-- 22 a 25 · Doble envío: la misma clave devuelve lo guardado, sin segundo equipo ni segundo correo.
create temp table r4 as
  select gen_random_uuid() as clave;
create temp table r5 as
  select pg_temp.crear('infantil-cadet', 'Los Gemelos', null, (select clave from r4)) as r;
select is((select r ->> 'reutilizado' from r5), 'false', 'el primer envío no es reutilizado');
create temp table r6 as
  select pg_temp.crear('infantil-cadet', 'Los Gemelos', null, (select clave from r4)) as r;
select results_eq(
  $$ select a.r ->> 'reutilizado', a.r ->> 'codigo' = b.r ->> 'codigo',
            a.r ->> 'token_invitacion' = b.r ->> 'token_invitacion',
            a.r ->> 'token_gestion' = b.r ->> 'token_gestion'
       from r6 a, r5 b $$,
  $$ values ('true', true, true, true) $$,
  'el mismo envío devuelve el mismo código y los mismos tokens, con reutilizado = true');
select is(
  (select count(*)::int from inscripciones.equipo where nombre = 'Los Gemelos'),
  1, 'la misma clave_envio no crea un segundo equipo');
select results_eq(
  $$ select count(*)::int, (select jsonb_array_length(r -> 'correos') from r6)
       from inscripciones.correo_pendiente c join inscripciones.equipo e on e.id = c.equipo_id
      where e.nombre = 'Los Gemelos' $$,
  $$ values (1, 0) $$,
  'ni segundo correo en la cola ni correos que despachar en la respuesta reutilizada');

-- 26 a 29 · Nombre repetido (normalizado) y ofensivo (los dos modos).
select is(
  pg_temp.crear('infantil-cadet', '  LOS   rayos ') ->> 'error',
  'nombre_repetido', 'un nombre repetido distinguiendo solo mayúsculas y espacios se rechaza (en otra categoría también)');
select is(
  pg_temp.crear('infantil-cadet', 'Palabrota FC') ->> 'error',
  'nombre_ofensivo', 'modo palabra: la palabra entera prohibida se rechaza');
select is(
  pg_temp.crear('infantil-cadet', 'Palabrotas Unidos') ->> 'ok',
  'true', 'modo palabra: una palabra que solo la contiene sí se admite');
select is(
  pg_temp.crear('infantil-cadet', 'Xinsultoejemploy') ->> 'error',
  'nombre_ofensivo', 'modo contiene: el término dentro de otra palabra se rechaza');

-- 30 a 33 · Jugador único (RN-15): ni por identidad ni por correo; el rechazo no deja equipo a medias.
create temp table antes as select count(*)::int as n from inscripciones.equipo;
select is(
  pg_temp.crear('juvenil-senior', 'Otro Equipo', pg_temp.capitan('Ana Pérez', 'otra@example.test')) ->> 'error',
  'jugador_duplicado', 'el mismo nombre y fecha de nacimiento en otro equipo es el mismo jugador');
select is(
  pg_temp.crear('juvenil-senior', 'Otro Equipo B', pg_temp.capitan('Persona Distinta', 'ana@example.test', '1980-02-02')) ->> 'error',
  'jugador_duplicado', 'el mismo correo en otro equipo juvenil/sénior es el mismo jugador (research O4)');
select is(
  (select count(*)::int from inscripciones.equipo), (select n from antes),
  'un jugador duplicado no deja ningún equipo creado');
select is(
  pg_temp.crear('juvenil-senior', 'Sin Normas', pg_temp.capitan('Eva Sola', 'eva@example.test', '1999-09-09', pg_temp.casillas(false, false, false))) ->> 'error',
  'casilla_obligatoria', 'una casilla obligatoria sin marcar se rechaza también en la base');

-- Con la lista vacía no hay ninguna «obligatoria sin marcar»: las tres tienen que venir (FR-033).
select is(
  pg_temp.crear('juvenil-senior', 'Sin Casillas', pg_temp.capitan('Iris Vacia', 'iris@example.test', '1998-08-08', '[]'::jsonb)) ->> 'error',
  'casilla_obligatoria', 'sin casillas: casilla_obligatoria');
select is(
  pg_temp.crear('juvenil-senior', 'Sin Aptitud', pg_temp.capitan('Joel Falta', 'joel@example.test', '1997-07-07',
    (select jsonb_agg(c) from jsonb_array_elements(pg_temp.casillas()) c where c ->> 'codigo' <> 'aptitud'))) ->> 'error',
  'casilla_obligatoria', 'con solo dos de las tres obligatorias (falta aptitud): casilla_obligatoria');
select is(
  pg_temp.crear('juvenil-senior', 'Sin Clave', pg_temp.capitan('Nora Nada', 'nora@example.test', '1996-06-06') - 'casillas') ->> 'error',
  'casilla_obligatoria', 'sin la clave casillas: casilla_obligatoria');
select is(
  (select count(*)::int from inscripciones.equipo where nombre in ('Sin Casillas', 'Sin Aptitud', 'Sin Clave'))
  + (select count(*)::int from inscripciones.jugador where nombre_completo in ('Iris Vacia', 'Joel Falta', 'Nora Nada')),
  0, 'y no se crea ni el equipo ni el jugador');

-- 34 a 35 · Categoría desconocida y permisos.
select is(
  pg_temp.crear('no-existe', 'Fantasma') ->> 'error',
  'sin_categoria', 'una categoría que el torneo no tiene se rechaza');
select results_eq(
  $$ select has_function_privilege('service_role', 'public.crear_equipo(text,text,text,text,text,text,text,uuid,jsonb)', 'execute'),
            has_function_privilege('anon', 'public.crear_equipo(text,text,text,text,text,text,text,uuid,jsonb)', 'execute'),
            has_function_privilege('authenticated', 'public.crear_equipo(text,text,text,text,text,text,text,uuid,jsonb)', 'execute') $$,
  $$ values (true, false, false) $$,
  'solo service_role puede ejecutar crear_equipo');

-- 36 a 39 · Cupo de equipos: 8 en juvenil/sénior y 6 en infantil/cadete; el siguiente ya no cabe.
delete from inscripciones.equipo;
create function pg_temp.llenar_juvenil(p_cuantos int)
returns void
language plpgsql
as $$
begin
  for i in 1..p_cuantos loop
    perform pg_temp.crear('juvenil-senior', 'Juvenil ' || i,
      pg_temp.capitan('Capitan Juvenil ' || i, 'juvenil' || i || '@example.test'));
  end loop;
end;
$$;
create function pg_temp.llenar_infantil(p_cuantos int)
returns void
language plpgsql
as $$
begin
  for i in 1..p_cuantos loop
    perform pg_temp.crear('infantil-cadet', 'Infantil ' || i);
  end loop;
end;
$$;
select pg_temp.llenar_juvenil(8);
select pg_temp.llenar_infantil(6);
select is(
  (select count(*)::int from inscripciones.equipo where categoria = 'juvenil-senior'), 8,
  'juvenil/sénior admite 8 equipos');
select is(
  pg_temp.crear('juvenil-senior', 'Juvenil 9', pg_temp.capitan('Capitan Juvenil 9', 'juvenil9@example.test')) ->> 'error',
  'categoria_completa', 'el equipo 9 de juvenil/sénior ya no cabe');
select is(
  (select count(*)::int from inscripciones.equipo where categoria = 'infantil-cadet'), 6,
  'infantil/cadete admite 6 equipos');
select is(
  pg_temp.crear('infantil-cadet', 'Infantil 7') ->> 'error',
  'categoria_completa', 'el equipo 7 de infantil/cadete ya no cabe');

-- 40 a 43 · Inscripciones cerradas, a mano y por fecha (la RPC lee su propio reloj).
delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = true;
select is(
  pg_temp.crear('infantil-cadet', 'Tarde Uno') ->> 'error',
  'inscripciones_cerradas', 'cerradas a mano: no se crea el equipo');
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() - interval '1 hour';
select is(
  pg_temp.crear('infantil-cadet', 'Tarde Dos') ->> 'error',
  'inscripciones_cerradas', 'pasada la fecha de cierre: no se crea el equipo');
select is(
  (select count(*)::int from inscripciones.equipo), 0,
  'con las inscripciones cerradas no queda ningún equipo');
update inscripciones.torneo set cierre_efectivo = now() + interval '30 days';
select is(
  pg_temp.crear('infantil-cadet', 'A Tiempo') ->> 'ok',
  'true', 'reabiertas, el equipo se crea');

-- 44 a 46 · Un reenvío de un equipo ya creado se devuelve aunque las inscripciones se hayan cerrado después.
create temp table r7 as select gen_random_uuid() as clave;
select pg_temp.crear('infantil-cadet', 'Antes Del Cierre', null, (select clave from r7));
update inscripciones.torneo set cerrada_a_mano = true;
select is(
  pg_temp.crear('infantil-cadet', 'Antes Del Cierre', null, (select clave from r7)) ->> 'reutilizado',
  'true', 'el reenvío de un equipo ya creado devuelve lo guardado aunque se haya cerrado');
select is(
  (select count(*)::int from inscripciones.equipo where nombre = 'Antes Del Cierre'), 1,
  'y sigue habiendo un solo equipo');
select is(
  pg_temp.crear('infantil-cadet', 'Despues Del Cierre') ->> 'error',
  'inscripciones_cerradas', 'pero un equipo nuevo con las inscripciones cerradas se rechaza');

select * from finish();
rollback;
