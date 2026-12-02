-- pgTAP 18: verificación del código del tutor (T123, spec 002 US11, FR-044 a FR-052; contrato RPC,
-- «verificar_inscripcion en detalle»). El reloj no se falsea: se mueven las fechas de los datos.
-- Parte 1: verificar_inscripcion. Los envíos simultáneos van en pruebas/concurrencia/.
begin;
select plan(42);

delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

create function pg_temp.equipo(p_nombre text, p_codigo text)
returns uuid
language sql
as $$
  insert into inscripciones.equipo
    (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
     contacto_correo, contacto_telefono, idioma, clave_envio)
  values ('torneig-nadal-2026', 'infantil-cadet', p_nombre, lower(p_nombre), p_codigo,
          'inv-' || p_codigo, 'ges-' || p_codigo, p_codigo || '@local.test', '600000000',
          'es', gen_random_uuid())
  returning id;
$$;

-- Las siete casillas. A4 va aceptada si se da salud; A6 y A7 según se pidan.
create function pg_temp.casillas(p_a4 boolean, p_a6 boolean, p_a7 boolean)
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', 'hash-' || c.codigo, 'obligatoria', c.obligatoria,
             'aceptada', c.aceptada)
           order by c.codigo)
    from (values ('A1', true, true), ('A2', true, true), ('A3', true, true), ('A4', false, p_a4),
                 ('A5', true, true), ('A6', false, p_a6), ('A7', false, p_a7))
         as c (codigo, obligatoria, aceptada);
$$;

-- Un menor pendiente de verdad (con la RPC del formulario). Devuelve su token de reanudación; el hash es «bueno».
create function pg_temp.pendiente(
  p_equipo text, p_menor text, p_salud jsonb default null, p_a6 boolean default false, p_a7 boolean default false
)
returns text
language sql
as $$
  select public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_menor => jsonb_build_object('nombre', p_menor, 'fecha_nacimiento', '2012-03-01',
                                  'identidad_norm', lower(p_menor) || '|2012-03-01'),
    p_tutor => jsonb_build_object('nombre', 'Tutora de Prueba', 'dni', '00000000T', 'fecha_nacimiento', '1985-05-05',
      'correo', 'tutora@example.test', 'telefono', '600111222', 'relacion', 'madre',
      'contacto2_nombre', null, 'contacto2_telefono', null, 'contacto2_relacion', null),
    p_casillas => pg_temp.casillas(p_salud is not null, p_a6, p_a7), p_version_privacidad => 'privacidad-v1',
    p_codigo_hash => 'bueno', p_token => p_equipo, p_salud => p_salud) ->> 'token_reanudacion';
$$;

create function pg_temp.verificar(p_token text, p_hash text default 'bueno')
returns jsonb
language sql
as $$ select public.verificar_inscripcion(p_token_reanudacion => p_token, p_codigo_hash => p_hash); $$;

create function pg_temp.jugador(p_token text)
returns uuid
language sql
as $$ select jugador_id from inscripciones.verificacion where token_reanudacion = p_token; $$;

create function pg_temp.llenar(p_equipo uuid, p_cantidad int)
returns void
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
  select p_equipo, 'torneig-nadal-2026', 'Relleno ' || n, date '2012-01-01', 'relleno ' || n || '|' || p_equipo,
         'r' || n || '.' || p_equipo || '@example.test', 'r' || n || '.' || p_equipo || '@example.test',
         'inscrito_pendiente_pago', 'es', gen_random_uuid()
    from generate_series(1, p_cantidad) n;
$$;

select pg_temp.equipo('Els Verificats', '300001');
select pg_temp.equipo('Els Plens', '300002');

select ok(not has_function_privilege('anon', 'public.verificar_inscripcion(text, text)', 'execute'), 'anon no la ejecuta');
select ok(has_function_privilege('service_role', 'public.verificar_inscripcion(text, text)', 'execute'), 'service_role sí');

-- Paso 0 -------------------------------------------------------------------------------------
select is(pg_temp.verificar('no-existe'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'token desconocido');

-- Paso 3: el fallo se confirma ----------------------------------------------------------------
create temp table t as select pg_temp.pendiente('inv-300001', 'Menor Fallos') as token;

select is(pg_temp.verificar((select token from t), 'malo'),
  '{"ok": false, "error": "codigo_incorrecto", "intentos_restantes": 4}'::jsonb, 'código incorrecto: quedan 4');
select results_eq(
  $$ select intentos, intentos_totales, anulado_en is null from inscripciones.verificacion where token_reanudacion = (select token from t) $$,
  $$ values (1, 1, true) $$, 'el intento queda anotado');
select pg_temp.verificar((select token from t), 'malo') from generate_series(1, 3);
select is(pg_temp.verificar((select token from t), 'malo') ->> 'error', 'codigo_anulado', 'al quinto fallo se anula');
select results_eq(
  $$ select intentos, intentos_totales, anulado_en is not null, bloqueada_en is null from inscripciones.verificacion where token_reanudacion = (select token from t) $$,
  $$ values (5, 5, true, true) $$, 'anulado, sin bloquear');
select is(pg_temp.verificar((select token from t)) ->> 'error', 'codigo_anulado', 'ni con el código bueno');

-- Caducidad de 30 minutos, desde el último envío ------------------------------------------------
update inscripciones.verificacion set intentos = 0, anulado_en = null, ultimo_envio_en = now() - interval '30 minutes'
 where token_reanudacion = (select token from t);
select is(pg_temp.verificar((select token from t)) ->> 'error', 'codigo_caducado', 'a los 30 minutos caduca');
select is((select intentos_totales from inscripciones.verificacion where token_reanudacion = (select token from t)), 5,
  'un código caducado no cuenta intentos');

-- El intento 25 de la inscripción bloquea -------------------------------------------------------
update inscripciones.verificacion set ultimo_envio_en = now(), intentos = 0, intentos_totales = 24
 where token_reanudacion = (select token from t);
select is(pg_temp.verificar((select token from t), 'malo') ->> 'error', 'inscripcion_bloqueada', 'el intento 25 bloquea');
select is((select bloqueada_en from inscripciones.verificacion where token_reanudacion = (select token from t)), now(), 'queda la fecha');
select is(pg_temp.verificar((select token from t)) ->> 'error', 'inscripcion_bloqueada', 'ni con el código bueno');

-- Paso 1: 48 horas desde el formulario, no desde el último código -------------------------------
create temp table c as select pg_temp.pendiente('inv-300001', 'Menor Caducado', '{"alergias": "marcador"}') as token;
update inscripciones.jugador set creado_en = now() - interval '48 hours' where id = pg_temp.jugador((select token from c));
create temp table c_id as select pg_temp.jugador((select token from c)) as id;

select is(pg_temp.verificar((select token from c)) ->> 'error', 'inscripcion_caducada', 'a las 48 h el código bueno ya no vale');
select is((select count(*)::int from inscripciones.jugador where id = (select id from c_id)), 0, 'se borra sin esperar al cron');
select is((select count(*)::int from inscripciones.autorizacion_pendiente where jugador_id = (select id from c_id)), 0,
  'con sus casillas y su salud');
select is((select motivo from inscripciones.verificacion_cerrada where token_reanudacion = (select token from c)), 'caducado',
  'y el enlace queda como caducado');
select is(pg_temp.verificar((select token from c)) ->> 'error', 'enlace_no_valido', 'la segunda vez ya no existe');

-- Paso 5: el éxito, con las inscripciones cerradas (P-18) ---------------------------------------
create temp table s as
  select pg_temp.pendiente('inv-300001', 'Menor Salud', '{"alergias": "marcador-alergias"}', true, true) as token;
create temp table s_id as select pg_temp.jugador((select token from s)) as id;
update inscripciones.verificacion
   set enviado_en = now() - interval '2 hours', intentos = 2, intentos_totales = 7 where token_reanudacion = (select token from s);
update inscripciones.torneo set cerrada_a_mano = true;
delete from inscripciones.correo_pendiente;

create temp table r as select pg_temp.verificar((select token from s)) as r;

select is((select r - 'correos' from r),
  jsonb_build_object('ok', true,
    'jugador', jsonb_build_object('estado', 'inscrito_pendiente_pago'),
    'equipo', jsonb_build_object('nombre', 'Els Verificats'),
    'importe_centimos', (select importe_centimos from inscripciones.torneo where id = 'torneig-nadal-2026'),
    'destinatario', jsonb_build_object('correo', 'tutora@example.test', 'idioma', 'es', 'menor', 'Menor Salud')),
  'verifica con las inscripciones cerradas y devuelve lo que necesita C5, sin tokens ni código');
select is((select r -> 'correos' -> 0 ->> 'tipo' from r), 'C5', 'dice qué despachar');
select results_eq(
  $$ select estado::text, imagen_aceptada from inscripciones.jugador where id = (select id from s_id) $$,
  $$ values ('inscrito_pendiente_pago', true) $$, 'el menor queda inscrito, con su permiso de imagen');
select results_eq(
  $$ select torneo, tutor_nombre, tutor_correo_verificado, menor_nombre, menor_fecha_nacimiento::text, equipo_nombre, categoria
       from inscripciones.registro_autorizacion where jugador_id = (select id from s_id) $$,
  $$ values ('torneig-nadal-2026', 'Tutora de Prueba', 'tutora@example.test', 'Menor Salud', '2012-03-01', 'Els Verificats', 'infantil-cadet') $$,
  'registro: tutor, menor y equipo');
select results_eq(
  $$ select version_privacidad, jsonb_array_length(casillas), salud_declarada, autorizado_en = now(),
            verificacion_enviada_en = now() - interval '2 hours', verificada_en = now(), verificacion_intentos
       from inscripciones.registro_autorizacion where jugador_id = (select id from s_id) $$,
  $$ values ('privacidad-v1', 7, true, true, true, true, 8) $$,
  'registro: versión, casillas y los tres datos de la verificación (el intento bueno también cuenta)');
select is((select casillas from inscripciones.registro_autorizacion where jugador_id = (select id from s_id)),
  (select jsonb_agg(c.casilla || jsonb_build_object('en', now()) order by c.orden)
     from jsonb_array_elements(pg_temp.casillas(true, true, true)) with ordinality as c (casilla, orden)),
  'las casillas son las que se guardaron al enviar');
select results_eq(
  $$ select alergias, lesiones is null from inscripciones.datos_salud where jugador_id = (select id from s_id) $$,
  $$ values ('marcador-alergias', true) $$, 'la salud pasa a datos_salud');
select is((select count(*)::int from inscripciones.verificacion where jugador_id = (select id from s_id)), 0, 'sin verificación');
select is((select count(*)::int from inscripciones.autorizacion_pendiente where jugador_id = (select id from s_id)), 0, 'sin autorización pendiente');
select is((select motivo from inscripciones.verificacion_cerrada where token_reanudacion = (select token from s)), 'verificado',
  'el enlace queda como verificado');
select results_eq(
  $$ select persona_nombre, contacto_correo, es_menor, id_texto from inscripciones.consentimiento_imagen $$,
  $$ values ('Menor Salud', 'tutora@example.test', true, 'A6-v2') $$, 'A6: la imagen del menor, con el correo del tutor');
select results_eq(
  $$ select nombre, correo, idioma::text, id_texto from inscripciones.lista_futuras_actividades $$,
  $$ values ('Tutora de Prueba', 'tutora@example.test', 'es', 'A7-v2') $$, 'A7: el tutor, que es quien la marca');
select results_eq(
  $$ select tipo::text, estado::text, jugador_id = (select id from s_id) from inscripciones.correo_pendiente $$,
  $$ values ('C5', 'pendiente', true) $$, 'se encola C5');
select is(pg_temp.verificar((select token from s)) ->> 'error', 'enlace_no_valido', 'el token no vale dos veces');

-- Sin salud, sin A6 ni A7 -----------------------------------------------------------------------
update inscripciones.torneo set cerrada_a_mano = false;
create temp table n as select pg_temp.pendiente('inv-300001', 'Menor Simple') as token;
create temp table n_id as select pg_temp.jugador((select token from n)) as id;
select is(pg_temp.verificar((select token from n)) ->> 'ok', 'true', 'verifica sin salud');
select is((select count(*)::int from inscripciones.datos_salud where jugador_id = (select id from n_id)), 0, 'sin fila de salud');
select is((select salud_declarada from inscripciones.registro_autorizacion where jugador_id = (select id from n_id)), false, 'no declaró salud');
select is((select count(*)::int from inscripciones.consentimiento_imagen)
        + (select count(*)::int from inscripciones.lista_futuras_actividades), 2, 'sin A6 ni A7 no hay filas nuevas');
select is((select imagen_aceptada from inscripciones.jugador where id = (select id from n_id)), false, 'sin permiso de imagen');

-- Paso 4: equipo completo -----------------------------------------------------------------------
create temp table p as
  select pg_temp.pendiente('inv-300002', 'Menor Tarde', '{"alergias": "marcador"}', true, true) as token;
create temp table p_id as select pg_temp.jugador((select token from p)) as id;
select pg_temp.llenar((select id from inscripciones.equipo where nombre = 'Els Plens'),
  (select max_jugadores from inscripciones.categoria_torneo where torneo = 'torneig-nadal-2026' and categoria = 'infantil-cadet'));

select is(pg_temp.verificar((select token from p), 'malo') ->> 'error', 'codigo_incorrecto',
  'con el equipo completo, un código malo sigue siendo un código malo');
select is(pg_temp.verificar((select token from p)), '{"ok": false, "error": "equipo_completo"}'::jsonb, 'equipo completo');
select is((select count(*)::int from inscripciones.jugador where id = (select id from p_id))
        + (select count(*)::int from inscripciones.tutor where jugador_id = (select id from p_id))
        + (select count(*)::int from inscripciones.verificacion where jugador_id = (select id from p_id))
        + (select count(*)::int from inscripciones.autorizacion_pendiente where jugador_id = (select id from p_id))
        + (select count(*)::int from inscripciones.datos_salud where jugador_id = (select id from p_id))
        + (select count(*)::int from inscripciones.registro_autorizacion where jugador_id = (select id from p_id))
        + (select count(*)::int from inscripciones.correo_pendiente where jugador_id = (select id from p_id)),
  0, 'no queda nada del menor');
select is((select count(*)::int from inscripciones.verificacion_cerrada where token_reanudacion = (select token from p)), 0,
  'ni rastro del enlace');
select is((select count(*)::int from inscripciones.consentimiento_imagen)
        + (select count(*)::int from inscripciones.lista_futuras_actividades), 2, 'ni en las listas de D');

select * from finish();
rollback;
