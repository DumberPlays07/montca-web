-- pgTAP 19: la prueba de la autorización (T137 y T138, spec 002 US12, HU-10, FR-053 a FR-055, SC-005;
-- data-model §2 y §5). El registro se crea con las RPC de verdad: inscribir_menor y verificar_inscripcion.
begin;
select plan(25);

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

create function pg_temp.casillas(p_a4 boolean, p_a6 boolean, p_a7 boolean)
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', encode(sha256(convert_to('Texto ' || c.codigo, 'utf8')), 'hex'),
             'obligatoria', c.obligatoria, 'aceptada', c.aceptada)
           order by c.codigo)
    from (values ('A1', true, true), ('A2', true, true), ('A3', true, true), ('A4', false, p_a4),
                 ('A5', true, true), ('A6', false, p_a6), ('A7', false, p_a7))
         as c (codigo, obligatoria, aceptada);
$$;

-- Un menor pendiente. El DNI del tutor es inconfundible para poder buscarlo después. Devuelve su token.
create function pg_temp.pendiente(p_menor text, p_a6 boolean default false, p_a7 boolean default false)
returns text
language sql
as $$
  select public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_menor => jsonb_build_object('nombre', p_menor, 'fecha_nacimiento', '2012-03-01',
                                  'identidad_norm', lower(p_menor) || '|2012-03-01'),
    p_tutor => jsonb_build_object('nombre', 'Tutora de Prueba', 'dni', '11111111H', 'fecha_nacimiento', '1985-05-05',
      'correo', 'tutora@example.test', 'telefono', '600111222', 'relacion', 'madre',
      'contacto2_nombre', null, 'contacto2_telefono', null, 'contacto2_relacion', null),
    p_casillas => pg_temp.casillas(false, p_a6, p_a7), p_version_privacidad => 'privacidad-v1',
    p_codigo_hash => 'bueno', p_token => 'inv-400001') ->> 'token_reanudacion';
$$;

create function pg_temp.jugador(p_menor text)
returns uuid
language sql
as $$ select id from inscripciones.jugador where nombre_completo = p_menor; $$;

-- Ejecuta una sentencia con otro rol y dice qué ha pasado. Vuelve siempre al rol de la prueba.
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
  exception
    when insufficient_privilege then
      v_resultado := 'denegado';
    when check_violation then
      v_resultado := 'rechazado';
  end;
  reset role;
  return v_resultado;
end;
$$;

select pg_temp.equipo('infantil-cadet', 'Els Provats', '400001');
select pg_temp.equipo('juvenil-senior', 'Els Majors', '400002');

-- T137 · El registro -------------------------------------------------------------------------

create temp table t as select pg_temp.pendiente('Menor Registrado', p_a6 => true) as token;
create temp table enviadas as
  select casillas from inscripciones.autorizacion_pendiente where jugador_id = pg_temp.jugador('Menor Registrado');
update inscripciones.verificacion set enviado_en = now() - interval '1 hour' where token_reanudacion = (select token from t);
select public.verificar_inscripcion((select token from t), 'malo');
select public.verificar_inscripcion((select token from t), 'bueno');

create temp view reg as select * from inscripciones.registro_autorizacion where menor_nombre = 'Menor Registrado';

select results_eq(
  $$ select tutor_nombre, tutor_correo_verificado from reg $$,
  $$ values ('Tutora de Prueba', 'tutora@example.test') $$, 'nombre del tutor y correo verificado');
select col_type_is('inscripciones', 'registro_autorizacion', 'autorizado_en', 'timestamp with time zone',
  'la hora de la autorización lleva zona');
select is((select autorizado_en from reg), now(), 'y es la de la verificación');
select results_eq(
  $$ select menor_nombre, menor_fecha_nacimiento::text, equipo_nombre, categoria from reg $$,
  $$ values ('Menor Registrado', '2012-03-01', 'Els Provats', 'infantil-cadet') $$, 'menor, equipo y categoría');
select is((select version_privacidad from reg), 'privacidad-v1', 'versión de la política');
select is((select casillas from reg), (select casillas from enviadas),
  'las casillas son idénticas a las que se guardaron al enviar');
select results_eq(
  $$ select string_agg(c ->> 'codigo' || ':' || (c ->> 'aceptada'), ',' order by c ->> 'codigo')
       from reg, jsonb_array_elements(casillas) c $$,
  $$ values ('A1:true,A2:true,A3:true,A4:false,A5:true,A6:true,A7:false') $$, 'las siete, también las no marcadas');
select is(
  (select count(*)::int from reg, jsonb_array_elements(casillas) c
    where c ->> 'texto' = 'Texto ' || (c ->> 'codigo')
      and c ->> 'sha256' = encode(sha256(convert_to(c ->> 'texto', 'utf8')), 'hex')),
  7, 'cada una con su texto y su sha256');
select results_eq(
  $$ select verificacion_enviada_en = now() - interval '1 hour', verificada_en = now(), verificacion_intentos from reg $$,
  $$ values (true, true, 2) $$, 'cuándo se envió, cuándo se verificó y los intentos');
select ok(
  not exists (select 1 from information_schema.columns
               where table_schema = 'inscripciones' and table_name = 'registro_autorizacion' and column_name ilike '%dni%')
  and not exists (select 1 from reg r where to_jsonb(r)::text like '%11111111H%'),
  'sin DNI: ni columna ni el número en ningún campo');

-- Solo A6 / A7 llevan a las listas del grupo D (el menor de arriba marcó A6 y no A7).
create temp table s as select pg_temp.pendiente('Menor Sin Listas') as token;
select public.verificar_inscripcion((select token from s), 'bueno');
create temp table a7 as select pg_temp.pendiente('Menor Solo Actividades', p_a7 => true) as token;
select public.verificar_inscripcion((select token from a7), 'bueno');

select results_eq(
  $$ select persona_nombre from inscripciones.consentimiento_imagen where persona_nombre like 'Menor %' $$,
  $$ values ('Menor Registrado') $$, 'consentimiento_imagen solo con A6');
select results_eq(
  $$ select count(*)::int, min(id_texto) from inscripciones.lista_futuras_actividades where correo = 'tutora@example.test' $$,
  $$ values (1, 'A7-v2') $$, 'lista_futuras_actividades solo con A7');

-- Inmutable también con la clave del servidor, y cerrado al público.
select is(pg_temp.como('service_role', $q$ update inscripciones.registro_autorizacion set tutor_nombre = 'Otro' $q$),
  'denegado', 'service_role no puede modificarlo');
select is(pg_temp.como('service_role', $q$ delete from inscripciones.registro_autorizacion $q$),
  'denegado', 'ni borrarlo');
select is(pg_temp.como('anon', $q$ select * from inscripciones.registro_autorizacion $q$),
  'denegado', 'anon no lo lee');

-- T138 · Ningún camino inscribe a un menor sin registro (SC-005) -------------------------------

create temp table p as select pg_temp.pendiente('Menor Pendiente') as token;

select throws_ok(
  $$ update inscripciones.jugador set estado = 'inscrito_pendiente_pago' where id = pg_temp.jugador('Menor Pendiente') $$,
  '23514', null, 'UPDATE directo a inscrito: lo impide el disparador');
select throws_ok(
  $$ update inscripciones.jugador set estado = 'pagado' where id = pg_temp.jugador('Menor Pendiente') $$,
  '23514', null, 'UPDATE directo a pagado: también');
select throws_ok(
  $$ insert into inscripciones.jugador
       (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
     select id, torneo, 'Menor Colado', date '2012-03-01', 'menor colado|2012-03-01', 'inscrito_pendiente_pago', 'es',
            gen_random_uuid()
       from inscripciones.equipo where codigo = '400001' $$,
  '23514', null, 'INSERT directo ya inscrito: tampoco');

select is(
  public.admin_marcar_pago('00000000-0000-0000-0000-00000000aa01', pg_temp.jugador('Menor Pendiente'), true) ->> 'error',
  'jugador_no_verificado', 'admin_marcar_pago sobre un pendiente de verificación: rechazado');
select is((select estado::text from inscripciones.jugador where id = pg_temp.jugador('Menor Pendiente')),
  'pendiente_verificacion', 'y sigue pendiente');

-- Con la clave del servidor, darle correo en el mismo UPDATE no lo convierte en adulto.
select is(pg_temp.como('service_role', format(
    $q$ update inscripciones.jugador set correo = 'colado@example.test', correo_norm = 'colado@example.test',
               estado = 'inscrito_pendiente_pago' where id = %L $q$, pg_temp.jugador('Menor Pendiente'))),
  'rechazado', 'UPDATE con service_role que pone correo y estado a la vez: rechazado');
select is((select estado::text || ',' || coalesce(correo, '-') from inscripciones.jugador where id = pg_temp.jugador('Menor Pendiente')),
  'pendiente_verificacion,-', 'y no cambia nada');

-- La RPC de adultos con los datos de un menor, por el enlace de su equipo y por el de un equipo de adultos.
create function pg_temp.como_adulto(p_token text)
returns jsonb
language sql
as $$
  select public.inscribir_jugador_adulto(
    p_token => p_token, p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_jugador => jsonb_build_object('nombre', 'Menor Disfrazado', 'fecha_nacimiento', '2012-03-01',
      'identidad_norm', 'menor disfrazado|2012-03-01', 'correo', 'm@example.test', 'correo_norm', 'm@example.test',
      'telefono', '600111222', 'emergencia_nombre', 'X', 'emergencia_telefono', '600111333',
      'casillas', jsonb_build_array(
        jsonb_build_object('codigo', 'normas', 'id_texto', 'n', 'idioma', 'es', 'texto', 't', 'sha256', 'h', 'obligatoria', true, 'aceptada', true),
        jsonb_build_object('codigo', 'aptitud', 'id_texto', 'a', 'idioma', 'es', 'texto', 't', 'sha256', 'h', 'obligatoria', true, 'aceptada', true),
        jsonb_build_object('codigo', 'proteccion_datos', 'id_texto', 'p', 'idioma', 'es', 'texto', 't', 'sha256', 'h', 'obligatoria', true, 'aceptada', true))));
$$;

select is(pg_temp.como_adulto('inv-400001') ->> 'error', 'fuera_de_categoria',
  'inscribir_jugador_adulto con el enlace de un equipo infantil: rechazado');
select is(pg_temp.como_adulto('inv-400002') ->> 'error', 'fuera_de_categoria',
  'y con el de un equipo de adultos, por la fecha');

select is(
  (select count(*)::int from inscripciones.jugador j
    where j.fecha_nacimiento = date '2012-03-01' and j.estado <> 'pendiente_verificacion'
      and not exists (select 1 from inscripciones.registro_autorizacion r where r.jugador_id = j.id)),
  0, 'después de todo, ningún menor inscrito sin registro');

select * from finish();
rollback;
