-- pgTAP 18: verificación del código del tutor (T123, spec 002 US11, FR-044 a FR-052; contrato RPC,
-- «verificar_inscripcion en detalle»). El reloj no se falsea: se mueven las fechas de los datos.
-- verificar_inscripcion, renovar_codigo, estado_verificacion y la entrada por enlace de reanudación. Los envíos simultáneos van en pruebas/concurrencia/.
begin;
select plan(98);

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

-- Cerca del tope, los que quedan son los de la inscripción, no los del código (FR-107) ----------
update inscripciones.verificacion set ultimo_envio_en = now(), intentos = 0, intentos_totales = 22
 where token_reanudacion = (select token from t);
select is(pg_temp.verificar((select token from t), 'malo') ->> 'intentos_restantes', '2',
  'código nuevo que deja el total en 23: quedan 2, no 4');
update inscripciones.verificacion set intentos = 0, intentos_totales = 23 where token_reanudacion = (select token from t);
select is(pg_temp.verificar((select token from t), 'malo') ->> 'intentos_restantes', '1',
  'código nuevo con el total ya en 23: tras fallar queda 1');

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

-- renovar_codigo (FR-047, FR-048, FR-107) ------------------------------------------------------
delete from inscripciones.equipo;
select pg_temp.equipo('Els Reenviats', '300003');
delete from inscripciones.correo_pendiente;

create function pg_temp.renovar(p_token text, p_hash text default 'nuevo')
returns jsonb
language sql
as $$ select public.renovar_codigo(p_token_reanudacion => p_token, p_codigo_hash => p_hash); $$;

-- Como si hubiera pasado más de un minuto desde el último envío.
create function pg_temp.esperar(p_token text)
returns void
language sql
as $$ update inscripciones.verificacion set ultimo_envio_en = now() - interval '2 minutes' where token_reanudacion = p_token; $$;

create function pg_temp.estado(p_token text)
returns jsonb
language sql
as $$ select public.estado_verificacion(p_token_reanudacion => p_token); $$;

select ok(not has_function_privilege('anon', 'public.renovar_codigo(text, text)', 'execute')
      and not has_function_privilege('anon', 'public.estado_verificacion(text)', 'execute'), 'anon no ejecuta ninguna');
select ok(has_function_privilege('service_role', 'public.renovar_codigo(text, text)', 'execute')
      and has_function_privilege('service_role', 'public.estado_verificacion(text)', 'execute'), 'service_role las dos');
select is(pg_temp.renovar('no-existe'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'reenvío de un token desconocido');

create temp table v as select pg_temp.pendiente('inv-300003', 'Menor Reenvio') as token;
delete from inscripciones.correo_pendiente;

select is(pg_temp.renovar((select token from v)),
  '{"ok": false, "error": "reenvio_demasiado_pronto", "reintentar_en": 60}'::jsonb, 'como mucho uno por minuto');
update inscripciones.verificacion
   set ultimo_envio_en = now() - interval '40 seconds', enviado_en = now() - interval '3 hours'
 where token_reanudacion = (select token from v);
select is(pg_temp.renovar((select token from v)) ->> 'reintentar_en', '20', 'dice los segundos que faltan');

update inscripciones.verificacion
   set ultimo_envio_en = now() - interval '1 minute', intentos = 5, anulado_en = now(), intentos_totales = 5,
       caduca_en = now() - interval '1 minute'
 where token_reanudacion = (select token from v);
create temp table rv as select pg_temp.renovar((select token from v)) as r;

select is((select r - 'correos' from rv),
  jsonb_build_object('ok', true, 'caduca_codigo', now() + interval '30 minutes',
    'equipo', jsonb_build_object('nombre', 'Els Reenviats'),
    'destinatario', jsonb_build_object('correo', 'tutora@example.test')),
  'devuelve la caducidad y lo que necesita C2');
select is((select r -> 'correos' -> 0 ->> 'tipo' from rv), 'C2', 'dice qué despachar');
select results_eq(
  $$ select codigo_hash, codigos_enviados, intentos, intentos_totales, anulado_en is null, ultimo_envio_en = now(),
            caduca_en = now() + interval '30 minutes', enviado_en = now() - interval '3 hours'
       from inscripciones.verificacion where token_reanudacion = (select token from v) $$,
  $$ values ('nuevo', 2, 0, 5, true, true, true, true) $$,
  'código nuevo, intentos del código a 0, los totales y el primer envío se quedan');
select results_eq(
  $$ select tipo::text, estado::text from inscripciones.correo_pendiente $$,
  $$ values ('C2', 'pendiente') $$, 'se encola C2');
select is(pg_temp.verificar((select token from v), 'bueno') ->> 'error', 'codigo_incorrecto', 'el código anterior ya no vale');

-- El sexto código bloquea (contrato, prueba 8) --------------------------------------------------
select pg_temp.esperar((select token from v));
select pg_temp.renovar((select token from v));
select pg_temp.esperar((select token from v));
select pg_temp.renovar((select token from v));
select pg_temp.esperar((select token from v));
select is(pg_temp.renovar((select token from v)) ->> 'ok', 'true', 'el quinto código sale');
select pg_temp.esperar((select token from v));
select is(pg_temp.renovar((select token from v), 'sexto'), '{"ok": false, "error": "inscripcion_bloqueada"}'::jsonb, 'el sexto no');
select results_eq(
  $$ select codigos_enviados, codigo_hash, bloqueada_en = now() from inscripciones.verificacion where token_reanudacion = (select token from v) $$,
  $$ values (5, 'nuevo', true) $$, 'queda bloqueada, con el código que tenía');
select is(pg_temp.renovar((select token from v)) ->> 'error', 'inscripcion_bloqueada', 'sigue bloqueada para reenviar');
select is(pg_temp.verificar((select token from v), 'nuevo') ->> 'error', 'inscripcion_bloqueada', 'y para verificar con el código bueno');
select is(pg_temp.estado((select token from v)),
  '{"ok": true, "estado": "bloqueado", "equipo": {"nombre": "Els Reenviats", "categoria": "infantil-cadet"}}'::jsonb,
  'estado: bloqueado');
select is(public.resolver_acceso(p_token_reanudacion => (select token from v)) ->> 'ok', 'true',
  'una bloqueada puede volver al formulario');

-- La sustitución: sustituido, y la nueva no está bloqueada ---------------------------------------
create temp table v2 as select pg_temp.pendiente('inv-300003', 'Menor Reenvio') as token;
select is(pg_temp.estado((select token from v)),
  '{"ok": true, "estado": "sustituido", "equipo": {"nombre": "Els Reenviats", "categoria": "infantil-cadet"}}'::jsonb,
  'estado: sustituido');
select is(pg_temp.estado((select token from v2)) ->> 'estado', 'pendiente', 'estado: pendiente');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.estado((select token from v2))) k),
  array['equipo', 'estado', 'ok'], 'y no lleva nada más');
select is((select bloqueada_en from inscripciones.verificacion where token_reanudacion = (select token from v2)), null,
  'la nueva no hereda el bloqueo');
select is(public.resolver_acceso(p_token_reanudacion => (select token from v)) ->> 'error', 'enlace_no_valido',
  'un enlace sustituido no entra');

-- resolver_acceso con token_reanudacion (FR-104) -------------------------------------------------
select is(public.resolver_acceso(p_token_reanudacion => (select token from v2)),
  '{"ok": true, "equipo": {"nombre": "Els Reenviats", "categoria": "infantil-cadet"}, "formulario": "tutor", "admite": true}'::jsonb,
  'pendiente: entra al formulario del tutor, sin tokens ni código');
update inscripciones.torneo set cerrada_a_mano = true;
select is(public.resolver_acceso(p_token_reanudacion => (select token from v2)) ->> 'motivo', 'inscripciones_cerradas',
  'con las inscripciones cerradas lo dice');
update inscripciones.torneo set cerrada_a_mano = false;
select is(public.resolver_acceso(p_token_reanudacion => 'no-existe') ->> 'error', 'enlace_no_valido', 'desconocido');

-- Verificada --------------------------------------------------------------------------------------
select pg_temp.verificar((select token from v2));
select is(pg_temp.estado((select token from v2)) ->> 'estado', 'verificado', 'estado: verificado');
select is(public.resolver_acceso(p_token_reanudacion => (select token from v2)) ->> 'error', 'enlace_no_valido',
  'una verificada ya no entra');
select is(pg_temp.renovar((select token from v2)) ->> 'error', 'enlace_no_valido', 'ni pide códigos');
update inscripciones.verificacion_cerrada set cerrado_en = now() - interval '7 days' where token_reanudacion = (select token from v2);
select is(pg_temp.estado((select token from v2)), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'a los 7 días el rastro ya no cuenta, aunque no se haya purgado');
select is(pg_temp.estado('no-existe') ->> 'error', 'enlace_no_valido', 'estado de un token desconocido');

-- 48 horas sin que haya corrido el cron: desde el formulario, aunque se haya reenviado --------------
create temp table x as select pg_temp.pendiente('inv-300003', 'Menor Viejo') as token;
create temp table x_id as select pg_temp.jugador((select token from x)) as id;
update inscripciones.jugador set creado_en = now() - interval '47 hours' where id = (select id from x_id);
select pg_temp.esperar((select token from x));
select is(pg_temp.renovar((select token from x)) ->> 'ok', 'true', 'a las 47 horas aún se puede pedir otro');
update inscripciones.jugador set creado_en = now() - interval '48 hours' where id = (select id from x_id);
select is(pg_temp.estado((select token from x)) ->> 'estado', 'caducado', 'estado: caducado, aunque no esté purgada');
select is((select count(*)::int from inscripciones.jugador where id = (select id from x_id)), 1, 'y la consulta no borra nada');
select is(public.resolver_acceso(p_token_reanudacion => (select token from x)) ->> 'error', 'enlace_no_valido',
  'a las 48 horas no entra al formulario');
select pg_temp.esperar((select token from x));
select is(pg_temp.renovar((select token from x)), '{"ok": false, "error": "inscripcion_caducada"}'::jsonb, 'ni pide códigos');
select is((select count(*)::int from inscripciones.jugador where id = (select id from x_id)), 0, 'pedir uno la borra');
select is(pg_temp.estado((select token from x)) ->> 'estado', 'caducado', 'y queda como caducada');

-- encolar_recordatorios y purgar_caducados (FR-049, FR-050, FR-102) ----------------------------
delete from inscripciones.equipo;
delete from inscripciones.verificacion_cerrada;
select pg_temp.equipo('Els Terminis', '300004');

create function pg_temp.hace(p_token text, p_horas int)
returns void
language sql
as $$
  update inscripciones.jugador set creado_en = now() - make_interval(hours => p_horas)
   where id = pg_temp.jugador(p_token);
$$;

create function pg_temp.c3(p_id uuid)
returns int
language sql
as $$ select count(*)::int from inscripciones.correo_pendiente where tipo = 'C3' and jugador_id = p_id; $$;

select ok(not has_function_privilege('anon', 'public.encolar_recordatorios()', 'execute')
      and not has_function_privilege('anon', 'public.purgar_caducados()', 'execute'), 'anon no ejecuta ninguna de las dos');
select results_eq(
  $$ select schedule, command from cron.job where jobname = 'purgar_caducados' $$,
  $$ values ('*/5 * * * *', 'select public.purgar_caducados()') $$, 'pg_cron purga cada 5 minutos');

create temp table z as
  select pg_temp.pendiente('inv-300004', 'Menor Reciente') as reciente,
         pg_temp.pendiente('inv-300004', 'Menor Dia') as dia,
         pg_temp.pendiente('inv-300004', 'Menor Fuera', '{"alergias": "marcador"}') as fuera;
create temp table z_id as
  select pg_temp.jugador(reciente) as reciente, pg_temp.jugador(dia) as dia, pg_temp.jugador(fuera) as fuera from z;
select pg_temp.hace((select reciente from z), 23);
select pg_temp.hace((select dia from z), 25);
select pg_temp.hace((select fuera from z), 49);
-- Un reenvío de hace un momento no mueve ningún plazo.
update inscripciones.verificacion set ultimo_envio_en = now(), enviado_en = now();
delete from inscripciones.correo_pendiente;

select is(public.encolar_recordatorios(), '{"ok": true, "encolados": 1}'::jsonb, 'solo el que lleva entre 24 y 48 horas');
select is(array[pg_temp.c3((select reciente from z_id)), pg_temp.c3((select dia from z_id)), pg_temp.c3((select fuera from z_id))],
  array[0, 1, 0], 'un C3, para él');
select is((select recordatorio_enviado_en from inscripciones.verificacion where jugador_id = (select dia from z_id)), now(),
  'queda marcado');
select is(public.encolar_recordatorios() ->> 'encolados', '0', 'la segunda vez no encola nada');

create temp table reclamados as select public.reclamar_correos(p_tipos => array['C3']) -> 'correos' as c;
select is((select jsonb_array_length(c) from reclamados), 1, 'el reintento lo coge');
select is((select c -> 0 -> 'verificacion' from reclamados),
  jsonb_build_object('token_reanudacion', (select dia from z), 'borrado_en', now() - interval '25 hours' + interval '48 hours'),
  'con el enlace y la fecha del borrado');

-- Un C3 que ya no tiene sentido no se reclama.
update inscripciones.correo_pendiente set reservado_hasta = null;
select pg_temp.hace((select dia from z), 48);
select is(public.reclamar_correos(p_tipos => array['C3']) -> 'correos', '[]'::jsonb, 'pasadas las 48 horas no sale');
select pg_temp.hace((select dia from z), 25);
select pg_temp.verificar((select dia from z));
select is(pg_temp.c3((select dia from z_id)), 0, 'al verificar se quita el recordatorio sin enviar');

insert into inscripciones.correo_pendiente (tipo, equipo_id, estado, enviado_en)
select 'C1', id, 'enviado', now() - make_interval(days => d)
  from inscripciones.equipo, (values (6), (8)) as x (d) where nombre = 'Els Terminis';
insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo, cerrado_en)
select 'viejo-' || d, id, 'sustituido', now() - make_interval(days => d)
  from inscripciones.equipo, (values (6), (8)) as x (d) where nombre = 'Els Terminis';

select is(public.purgar_caducados(), '{"ok": true, "inscripciones": 1, "correos": 1, "rastros": 1}'::jsonb, 'purga lo vencido');
select is((select count(*)::int from inscripciones.jugador where id = (select fuera from z_id))
        + (select count(*)::int from inscripciones.tutor where jugador_id = (select fuera from z_id))
        + (select count(*)::int from inscripciones.verificacion where jugador_id = (select fuera from z_id))
        + (select count(*)::int from inscripciones.autorizacion_pendiente where jugador_id = (select fuera from z_id)),
  0, 'de la caducada no queda nada');
select is((select motivo from inscripciones.verificacion_cerrada where token_reanudacion = (select fuera from z)), 'caducado',
  'su enlace queda como caducado');
select is((select count(*)::int from inscripciones.jugador
            where id in ((select reciente from z_id), (select dia from z_id))), 2, 'la reciente y la verificada se quedan');
select is((select count(*)::int from inscripciones.correo_pendiente where tipo = 'C1' and estado = 'enviado'), 1,
  'los correos enviados duran 7 días');
select results_eq(
  $$ select token_reanudacion from inscripciones.verificacion_cerrada where token_reanudacion like 'viejo-%' $$,
  $$ values ('viejo-6') $$, 'el rastro también');
select is(public.purgar_caducados(), '{"ok": true, "inscripciones": 0, "correos": 0, "rastros": 0}'::jsonb, 'repetirla no hace nada');

select * from finish();
rollback;
