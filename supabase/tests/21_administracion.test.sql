-- pgTAP 21: las RPC del panel de webmaster (T144, spec 002 US14; contrato RPC, prueba 2; contracts/api-admin.md,
-- FR-065 a FR-072). El webmaster es el de supabase/seed.sql.
begin;
select plan(83);

delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

create function pg_temp.wm() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000aa01'::uuid $$;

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

-- Adultos ya inscritos (tienen correo propio, así que no piden registro de autorización).
create function pg_temp.adulto(p_equipo text, p_nombre text, p_imagen boolean default true)
returns uuid
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, telefono, estado,
     imagen_aceptada, idioma, clave_envio)
  select e.id, e.torneo, p_nombre, date '2000-01-01', lower(p_nombre) || '|2000-01-01',
         replace(lower(p_nombre), ' ', '.') || '@example.test', replace(lower(p_nombre), ' ', '.') || '@example.test',
         '600123123', 'inscrito_pendiente_pago', p_imagen, 'es', gen_random_uuid()
    from inscripciones.equipo e where e.nombre = p_equipo
  returning id;
$$;

create function pg_temp.casillas(p_a4 boolean, p_a6 boolean)
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', 'h', 'obligatoria', c.obligatoria, 'aceptada', c.aceptada)
           order by c.codigo)
    from (values ('A1', true, true), ('A2', true, true), ('A3', true, true), ('A4', false, p_a4),
                 ('A5', true, true), ('A6', false, p_a6), ('A7', false, false))
         as c (codigo, obligatoria, aceptada);
$$;

-- Un menor por las RPC de verdad. Con p_verificar = false se queda pendiente. Devuelve su id.
create function pg_temp.menor(p_equipo text, p_nombre text, p_verificar boolean default true, p_a6 boolean default true)
returns uuid
language plpgsql
as $$
declare
  v_token text;
  v_id    uuid;
begin
  v_token := public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_menor => jsonb_build_object('nombre', p_nombre, 'fecha_nacimiento', '2012-03-01',
                                  'identidad_norm', lower(p_nombre) || '|2012-03-01'),
    p_tutor => jsonb_build_object('nombre', 'Tutora Panel', 'dni', '22222222J', 'fecha_nacimiento', '1985-05-05',
      'correo', 'tutora.panel@example.test', 'telefono', '600999000', 'relacion', 'madre',
      'contacto2_nombre', null, 'contacto2_telefono', null, 'contacto2_relacion', null),
    p_casillas => pg_temp.casillas(true, p_a6), p_version_privacidad => 'privacidad-v1',
    p_codigo_hash => 'bueno', p_token => (select token_invitacion from inscripciones.equipo where nombre = p_equipo),
    p_salud => '{"alergias": "marcador-salud"}') ->> 'token_reanudacion';
  select jugador_id into v_id from inscripciones.verificacion where token_reanudacion = v_token;
  if p_verificar then
    perform public.verificar_inscripcion(v_token, 'bueno');
  end if;
  return v_id;
end;
$$;

create function pg_temp.id_equipo(p_nombre text) returns uuid language sql
as $$ select id from inscripciones.equipo where nombre = p_nombre $$;
create function pg_temp.id_jugador(p_nombre text) returns uuid language sql
as $$ select id from inscripciones.jugador where nombre_completo = p_nombre $$;

create function pg_temp.panel(p_filtro text default 'todos', p_busqueda text default null)
returns jsonb language sql
as $$ select public.admin_panel(pg_temp.wm(), 'torneig-nadal-2026', p_filtro, p_busqueda) $$;

-- Los nombres de los equipos que salen en un panel, y los de sus jugadores.
create function pg_temp.equipos(p_panel jsonb) returns text language sql
as $$
  select coalesce(string_agg(e ->> 'nombre', ',' order by e ->> 'nombre'), '')
    from jsonb_array_elements(p_panel -> 'categorias') c, jsonb_array_elements(c -> 'equipos_lista') e
$$;
create function pg_temp.jugadores(p_panel jsonb) returns text language sql
as $$
  select coalesce(string_agg(j ->> 'nombre', ',' order by j ->> 'nombre'), '')
    from jsonb_array_elements(p_panel -> 'categorias') c, jsonb_array_elements(c -> 'equipos_lista') e,
         jsonb_array_elements(e -> 'jugadores') j
$$;
create function pg_temp.fila(p_panel jsonb, p_equipo text) returns jsonb language sql
as $$
  select e from jsonb_array_elements(p_panel -> 'categorias') c, jsonb_array_elements(c -> 'equipos_lista') e
   where e ->> 'nombre' = p_equipo
$$;

-- Els Creats: 1 pagado y 1 menor pendiente de verificar. Els Inscrits: 5. Els Plens: 12 pagados.
select pg_temp.equipo('infantil-cadet', 'Els Creats', '500001');
select pg_temp.equipo('juvenil-senior', 'Els Inscrits', '500002');
select pg_temp.equipo('juvenil-senior', 'Els Plens', '500003');
select pg_temp.menor('Els Creats', 'Menor Verificado');
select pg_temp.menor('Els Creats', 'Menor Pendiente', false);
select pg_temp.adulto('Els Inscrits', 'Pau Llinares');
select pg_temp.adulto('Els Inscrits', 'Adulto ' || n) from generate_series(1, 4) n;
select pg_temp.adulto('Els Plens', 'Pleno ' || n) from generate_series(1, 12) n;
update inscripciones.jugador set estado = 'pagado'
 where equipo_id = pg_temp.id_equipo('Els Plens') or nombre_completo = 'Menor Verificado';
delete from inscripciones.correo_pendiente;
delete from inscripciones.pago_historial;

-- Quién puede ------------------------------------------------------------------------------------
create temp table llamadas (orden int, rpc text, sql text);
insert into llamadas values
  (1, 'admin_panel', $q$ select public.admin_panel('%s', 'torneig-nadal-2026') $q$),
  (2, 'admin_detalle_jugador', $q$ select public.admin_detalle_jugador('%s', gen_random_uuid()) $q$),
  (3, 'admin_marcar_pago', $q$ select public.admin_marcar_pago('%s', pg_temp.id_jugador('Pau Llinares'), true) $q$),
  (4, 'admin_renombrar_equipo', $q$ select public.admin_renombrar_equipo('%s', pg_temp.id_equipo('Els Creats'), 'X', 'x') $q$),
  (5, 'admin_sacar_jugador', $q$ select public.admin_sacar_jugador('%s', pg_temp.id_jugador('Pau Llinares')) $q$),
  (6, 'admin_borrar_equipo', $q$ select public.admin_borrar_equipo('%s', pg_temp.id_equipo('Els Creats')) $q$),
  (7, 'admin_correos_fallidos', $q$ select public.admin_correos_fallidos('%s', 'torneig-nadal-2026', 'listar') $q$);

create function pg_temp.ejecutar(p_sql text) returns jsonb language plpgsql
as $$ declare v jsonb; begin execute p_sql into v; return v; end $$;

select is(pg_temp.ejecutar(format(sql, gen_random_uuid())), '{"ok": false, "error": "no_autorizado"}'::jsonb,
          rpc || ': quien no está en webmaster no pasa')
  from llamadas order by orden;
select is(
  (select count(*)::int from inscripciones.registro_administracion)
    + (select count(*)::int from inscripciones.pago_historial)
    + (select count(*)::int from inscripciones.equipo where nombre = 'X'),
  0, 'y no ha cambiado nada');

-- Marcar el pago (FR-066, FR-063) ----------------------------------------------------------------
select is(public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Menor Pendiente'), true) ->> 'error',
  'jugador_no_verificado', 'un pendiente de verificación no se puede marcar');
select is((select estado::text from inscripciones.jugador where nombre_completo = 'Menor Pendiente'),
  'pendiente_verificacion', 'y sigue pendiente');

create temp table p1 as select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Pau Llinares'), true) as r;
select is((select r - 'correos' from p1),
  jsonb_build_object('ok', true, 'enviar_confirmacion', true,
    'jugador', jsonb_build_object('id', pg_temp.id_jugador('Pau Llinares'), 'nombre', 'Pau Llinares',
                                  'estado', 'pagado', 'pagado', true, 'confirmacion_enviada', true)),
  'marcar: devuelve el jugador actualizado y pide la confirmación');
select is((select r -> 'correos' -> 0 ->> 'tipo' from p1), 'C7', 'a un adulto, C7');
select results_eq(
  $$ select pagado_en = now(), pagado_por = pg_temp.wm(), confirmacion_enviada_en = now()
       from inscripciones.jugador where nombre_completo = 'Pau Llinares' $$,
  $$ values (true, true, true) $$, 'queda quién y cuándo');

select is(public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Pau Llinares'), true) ->> 'enviar_confirmacion',
  'false', 'marcar lo ya marcado no hace nada');
select is(public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Pau Llinares'), false) -> 'jugador' ->> 'confirmacion_enviada',
  'true', 'al desmarcar sigue constando que la confirmación ya salió');
select results_eq(
  $$ select estado::text, pagado_en is null, pagado_por is null from inscripciones.jugador where nombre_completo = 'Pau Llinares' $$,
  $$ values ('inscrito_pendiente_pago', true, true) $$, 'desmarcar vuelve a pendiente de pago');
create temp table p2 as select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Pau Llinares'), true) as r;
select results_eq($$ select r ->> 'enviar_confirmacion', r -> 'correos' from p2 $$,
  $$ values ('false', '[]'::jsonb) $$, 'volver a marcar no reenvía');
select results_eq(
  $$ select string_agg(pagado::text, ',' order by ctid), count(*)::int, bool_and(webmaster_id = pg_temp.wm())
       from inscripciones.pago_historial where jugador_id = pg_temp.id_jugador('Pau Llinares') $$,
  $$ values ('true,false,true', 3, true) $$, 'pago_historial guarda cada cambio, sin el repetido');
select is((select count(*)::int from inscripciones.correo_pendiente where jugador_id = pg_temp.id_jugador('Pau Llinares')),
  1, 'un solo correo en la cola');

select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Menor Verificado'), false);
update inscripciones.torneo set cerrada_a_mano = true;
select is(public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Menor Verificado'), true) -> 'correos' -> 0 ->> 'tipo',
  'C6', 'a un menor, C6; y con las inscripciones cerradas se marca igual');
select is((select count(*)::int from inscripciones.registro_administracion), 0,
  'las marcas de pago no van a registro_administracion (FR-071)');
select is(public.admin_marcar_pago(pg_temp.wm(), gen_random_uuid(), true) ->> 'error', 'no_encontrado', 'jugador que no existe');
update inscripciones.torneo set cerrada_a_mano = false;

-- El listado (FR-065, FR-069) ---------------------------------------------------------------------
select is(pg_temp.equipos(pg_temp.panel()), 'Els Creats,Els Inscrits,Els Plens', 'todos');
select is(pg_temp.equipos(pg_temp.panel('creado')), 'Els Creats', 'filtro creado');
select is(pg_temp.equipos(pg_temp.panel('inscrito')), 'Els Inscrits', 'filtro inscrito');
select is(pg_temp.equipos(pg_temp.panel('completo')), 'Els Plens', 'filtro completo');
select results_eq(
  $$ select pg_temp.equipos(p), pg_temp.jugadores(p) from (select pg_temp.panel('pendiente_pago') as p) x $$,
  $$ values ('Els Inscrits', 'Adulto 1,Adulto 2,Adulto 3,Adulto 4') $$,
  'pendiente_pago: solo los equipos con alguno, y en ellos solo esos jugadores');
select is(pg_temp.panel('otro') ->> 'error', 'peticion_no_valida', 'un filtro que no existe');
select results_eq(
  $$ select f ->> 'estado', (f ->> 'inscritos')::int, (f ->> 'pagados')::int, (f ->> 'minimo')::int, (f ->> 'maximo')::int
       from (select pg_temp.fila(pg_temp.panel('pendiente_pago'), 'Els Inscrits') as f) x $$,
  $$ values ('inscrito', 5, 1, 5, 12) $$, 'el recuento es del equipo entero aunque el filtro oculte jugadores');
select results_eq(
  $$ select c ->> 'id', (c ->> 'equipos')::int, (c ->> 'max_equipos')::int
       from jsonb_array_elements(pg_temp.panel('creado') -> 'categorias') c $$,
  $$ values ('infantil-cadet', 1, 8), ('juvenil-senior', 2, 6) $$, 'las plazas usadas no dependen del filtro');

select ok(not jsonb_path_exists(pg_temp.panel(), '$.**.contacto'), 'sin el filtro de pago no sale ningún contacto');
select is(
  (select j -> 'contacto' from jsonb_array_elements(pg_temp.fila(pg_temp.panel('pendiente_pago'), 'Els Inscrits') -> 'jugadores') j
    where j ->> 'nombre' = 'Adulto 1'),
  '{"correo": "adulto.1@example.test", "telefono": "600123123", "tutor": false}'::jsonb, 'con él, el del jugador');
select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Menor Verificado'), false);
select is(
  pg_temp.fila(pg_temp.panel('pendiente_pago'), 'Els Creats') -> 'jugadores' -> 0 -> 'contacto',
  '{"correo": "tutora.panel@example.test", "telefono": "600999000", "tutor": true}'::jsonb, 'y en un menor, el del tutor');
select ok(
  not (pg_temp.panel()::text || pg_temp.panel('pendiente_pago')::text) ~ '22222222J|marcador-salud|2012-03-01',
  'el listado no lleva DNI, salud ni fechas de nacimiento (FR-090)');

select is(pg_temp.equipos(pg_temp.panel('todos', 'llinar')), 'Els Inscrits', 'búsqueda por nombre de jugador');
select is(pg_temp.equipos(pg_temp.panel('todos', 'els plens')), 'Els Plens', 'por nombre de equipo');
select is(pg_temp.equipos(pg_temp.panel('todos', 'inscrits - pau')), 'Els Inscrits', 'y por un trozo del concepto de pago');

select is(pg_temp.fila(pg_temp.panel(), 'Els Creats') ->> 'destacado', 'false', 'abiertas: nada destacado');
update inscripciones.torneo set cerrada_a_mano = true;
select results_eq(
  $$ select pg_temp.fila(p, 'Els Creats') ->> 'destacado', pg_temp.fila(p, 'Els Inscrits') ->> 'destacado',
            p -> 'torneo' ->> 'inscripciones_abiertas', p -> 'torneo' ->> 'cerrada_a_mano'
       from (select pg_temp.panel() as p) x $$,
  $$ values ('true', 'false', 'false', 'true') $$, 'cerradas: se destacan los que siguen en «creado»');
update inscripciones.torneo set cerrada_a_mano = false;

-- El detalle: el único sitio con DNI y salud (FR-089, FR-090) -------------------------------------
create temp table d as select public.admin_detalle_jugador(pg_temp.wm(), pg_temp.id_jugador('Menor Verificado')) as r;
select results_eq(
  $$ select r -> 'jugador' ->> 'nombre', r -> 'tutor' ->> 'dni', r -> 'salud' ->> 'alergias' from d $$,
  $$ values ('Menor Verificado', '22222222J', 'marcador-salud') $$, 'jugador, tutor con DNI y salud');
select ok(
  (select r -> 'salud' = 'null'::jsonb from
     (select public.admin_detalle_jugador(pg_temp.wm(), pg_temp.id_jugador('Menor Pendiente')) as r) x),
  'de un pendiente no sale la salud: aún no está en datos_salud (FR-105)');
select is(public.admin_detalle_jugador(pg_temp.wm(), gen_random_uuid()) ->> 'error', 'no_encontrado', 'no existe');

-- Renombrar, con las reglas de crear (FR-067, FR-010) ---------------------------------------------
create function pg_temp.renombrar(p_equipo text, p_nombre text) returns jsonb language sql
as $$ select public.admin_renombrar_equipo(pg_temp.wm(), pg_temp.id_equipo(p_equipo), p_nombre, lower(p_nombre)) $$;

select is(pg_temp.renombrar('Els Creats', 'ELS PLENS') ->> 'error', 'nombre_repetido', 'nombre de otro equipo');
select is(pg_temp.renombrar('Els Creats', 'Los Insultoejemplo') ->> 'error', 'nombre_ofensivo', 'nombre ofensivo');
select is((select count(*)::int from inscripciones.registro_administracion), 0, 'los rechazos no se anotan');
create temp table equipo_creado as select pg_temp.id_equipo('Els Creats') as id;
select is(pg_temp.renombrar('Els Creats', 'Els Nous') -> 'equipo' ->> 'nombre', 'Els Nous', 'devuelve el equipo actualizado');
select results_eq(
  $$ select accion::text, webmaster_id = pg_temp.wm(), en = now(), detalle from inscripciones.registro_administracion $$,
  $$ select 'renombrar_equipo', true, true, jsonb_build_object('equipo_id', id) from equipo_creado $$,
  'anotado quién y cuándo, solo con el identificador');
select is(pg_temp.renombrar('Els Nous', 'Els Nous') ->> 'ok', 'true', 'su propio nombre no choca');

-- Sacar a un jugador (FR-068) ---------------------------------------------------------------------
create temp table fuera as select pg_temp.id_jugador('Pau Llinares') as id, pg_temp.id_equipo('Els Inscrits') as equipo;
create temp table sacado as select public.admin_sacar_jugador(pg_temp.wm(), (select id from fuera)) as r;
select results_eq(
  $$ select r -> 'equipo' ->> 'estado', (r -> 'equipo' ->> 'inscritos')::int from sacado $$,
  $$ values ('creado', 4) $$, 'el equipo baja de estado');
select is(
  (select count(*)::int from inscripciones.jugador where id = (select id from fuera))
    + (select count(*)::int from inscripciones.pago_historial where jugador_id = (select id from fuera))
    + (select count(*)::int from inscripciones.correo_pendiente where jugador_id = (select id from fuera)),
  0, 'con él se van sus pagos y sus correos');
select is(
  (select detalle from inscripciones.registro_administracion where accion = 'sacar_jugador'),
  (select jsonb_build_object('jugador_id', id, 'equipo_id', equipo) from fuera), 'anotado solo con identificadores');
select is(public.admin_sacar_jugador(pg_temp.wm(), gen_random_uuid()) ->> 'error', 'no_encontrado', 'no existe');

-- Borrar un equipo (FR-069) -----------------------------------------------------------------------
create temp table borrado as select public.admin_borrar_equipo(pg_temp.wm(), (select id from equipo_creado)) as r;
select is((select r - 'ok' from borrado),
  (select jsonb_build_object('equipo_id', id,
            'categoria', jsonb_build_object('id', 'infantil-cadet', 'equipos', 0, 'max_equipos', 8)) from equipo_creado),
  'libera la plaza');
select results_eq(
  $$ select public.resolver_acceso(p_codigo => '500001') ->> 'error',
            public.resolver_acceso(p_token => 'inv-500001') ->> 'error',
            (select count(*)::int from inscripciones.equipo where token_gestion = 'ges-500001') $$,
  $$ values ('codigo_no_valido', 'enlace_no_valido', 0) $$, 'su código y sus enlaces dejan de valer');
select is((select count(*)::int from inscripciones.registro_autorizacion where menor_nombre = 'Menor Verificado'), 1,
  'el registro de autorización se conserva');
select is(
  (select detalle from inscripciones.registro_administracion where accion = 'borrar_equipo'),
  (select jsonb_build_object('equipo_id', id) from equipo_creado), 'anotado solo con el identificador');
select is(public.admin_borrar_equipo(pg_temp.wm(), gen_random_uuid()) ->> 'error', 'no_encontrado', 'no existe');

-- Correos fallidos (FR-072) -----------------------------------------------------------------------
delete from inscripciones.correo_pendiente;
insert into inscripciones.correo_pendiente (tipo, equipo_id, estado, intentos, error)
values ('C1', pg_temp.id_equipo('Els Plens'), 'fallido', 5, 'error_proveedor'),
       ('C1', pg_temp.id_equipo('Els Inscrits'), 'enviado', 1, null);
insert into inscripciones.correo_pendiente (tipo, jugador_id, estado, intentos, error)
values ('C2', pg_temp.id_jugador('Adulto 1'), 'fallido', 5, 'error_proveedor');

create function pg_temp.correos(p_accion text, p_id uuid default null) returns jsonb language sql
as $$ select public.admin_correos_fallidos(pg_temp.wm(), 'torneig-nadal-2026', p_accion, p_id) $$;
create temp table c1 as select id from inscripciones.correo_pendiente where tipo = 'C1' and estado = 'fallido';
create temp table c2 as select id from inscripciones.correo_pendiente where tipo = 'C2';

select results_eq(
  $$ select c ->> 'tipo', c ->> 'equipo', c ->> 'jugador', c ->> 'reenviable'
       from jsonb_array_elements(pg_temp.correos('listar') -> 'correos') c order by 1 $$,
  $$ values ('C1', 'Els Plens', null::text, 'true'), ('C2', 'Els Inscrits', 'Adulto 1', 'false') $$,
  'lista solo los fallidos y dice cuáles se pueden reenviar');
select is((pg_temp.panel() ->> 'correos_fallidos')::int, 2, 'el panel los cuenta');
select is(pg_temp.correos('reenviar', (select id from c2)) ->> 'error', 'correo_no_reenviable', 'C2 no se reenvía');
select is(pg_temp.correos('reenviar', (select id from c1)) -> 'correo' ->> 'estado', 'pendiente', 'reenviar lo devuelve a la cola');
select results_eq(
  $$ select estado::text, intentos, error, proximo_intento_en = now() from inscripciones.correo_pendiente
      where id = (select id from c1) $$,
  $$ values ('pendiente', 0, null::text, true) $$, 'con los intentos a cero y para ya');
select is(
  (select detalle from inscripciones.registro_administracion where accion = 'reenviar_correo'),
  (select jsonb_build_object('correo_id', id) from c1), 'anotado solo con el identificador');
select is(pg_temp.correos('reenviar', (select id from c1)) ->> 'error', 'no_encontrado', 'lo que no está fallido no se reenvía');

-- La lista «Sin permiso de imagen» (T151, FR-108) ------------------------------------------------
delete from inscripciones.equipo;
select pg_temp.equipo('infantil-cadet', 'Zeta Foto', '500011');
select pg_temp.equipo('juvenil-senior', 'Alfa Foto', '500012');
select pg_temp.menor('Zeta Foto', 'Menor Sin Foto', p_a6 => false);
select pg_temp.menor('Zeta Foto', 'Menor Con Foto');
select pg_temp.menor('Zeta Foto', 'Menor Sin Verificar', false, false);
select pg_temp.adulto('Alfa Foto', 'Bruno Sin Foto', false);
select pg_temp.adulto('Alfa Foto', 'Ana Sin Foto', false);
select pg_temp.adulto('Alfa Foto', 'Carla Con Foto');
update inscripciones.jugador set estado = 'pagado' where nombre_completo = 'Bruno Sin Foto';

create function pg_temp.sin_imagen(p_webmaster uuid default pg_temp.wm()) returns jsonb language sql
as $$ select public.admin_sin_imagen(p_webmaster, 'torneig-nadal-2026') $$;

select is(pg_temp.sin_imagen(gen_random_uuid()), '{"ok": false, "error": "no_autorizado"}'::jsonb,
  'admin_sin_imagen: quien no está en webmaster no pasa');
select is(pg_temp.sin_imagen() -> 'jugadores',
  '[{"nombre": "Ana Sin Foto", "equipo": "Alfa Foto"}, {"nombre": "Bruno Sin Foto", "equipo": "Alfa Foto"},
    {"nombre": "Menor Sin Foto", "equipo": "Zeta Foto"}]'::jsonb,
  'inscritos y pagados sin permiso, solo nombre y equipo, por equipo; sin pendientes');
select results_eq(
  $$ select k from jsonb_object_keys(pg_temp.sin_imagen()) k order by 1 $$,
  $$ values ('jugadores'), ('ok') $$, 'la respuesta no lleva nada más');
select is((select count(*)::int from inscripciones.registro_administracion where accion not in
    ('renombrar_equipo', 'sacar_jugador', 'borrar_equipo', 'reenviar_correo')), 0, 'es de solo lectura');
select ok(not has_function_privilege('anon', 'public.admin_sin_imagen(uuid, text)', 'execute'), 'anon no la ejecuta');

-- La comprobación de la sesión (T147) --------------------------------------------------------------
select is(public.admin_es_webmaster(pg_temp.wm()), '{"ok": true}'::jsonb, 'admin_es_webmaster: el de la tabla, sí');
select is(public.admin_es_webmaster(gen_random_uuid()), '{"ok": false, "error": "no_autorizado"}'::jsonb, 'otro usuario, no');

-- Lo que llevan C6 y C7 (T158 y T161, US15 y US16; FR-061, FR-062) ----------------------------------
delete from inscripciones.correo_pendiente;
select pg_temp.equipo('infantil-cadet', 'Els Justificants', '500021');
select pg_temp.equipo('juvenil-senior', 'Els Confirmats', '500022');
select pg_temp.menor('Els Justificants', 'Menor Justificant', p_a6 => false);
select pg_temp.adulto('Els Confirmats', 'Adulta Confirmada');
insert into inscripciones.jugador_consentimiento (jugador_id, codigo, id_texto, idioma, texto, sha256, obligatoria, aceptada)
select pg_temp.id_jugador('Adulta Confirmada'), c.codigo, c.codigo || '-v1', 'es', 'Texto ' || c.codigo, 'h', c.obligatoria, c.aceptada
  from (values ('info_actividades', false, true), ('imagen', false, false), ('proteccion_datos', true, true),
               ('aptitud', true, true), ('normas', true, true)) as c (codigo, obligatoria, aceptada);
-- El equipo cambia de nombre después de autorizar: el justificante dice el que se autorizó.
update inscripciones.equipo set nombre = 'Els Renombrats', nombre_norm = 'els renombrats' where nombre = 'Els Justificants';
delete from inscripciones.correo_pendiente;

create temp table c6 as
  select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Menor Justificant'), true) -> 'correos' -> 0 as fila;
create temp table c7 as
  select public.admin_marcar_pago(pg_temp.wm(), pg_temp.id_jugador('Adulta Confirmada'), true) -> 'correos' -> 0 as fila;

select is((select fila ->> 'tipo' from c6) || ',' || (select fila ->> 'tipo' from c7), 'C6,C7', 'menor C6, adulto C7');
select is((select fila -> 'jugador' from c6),
  '{"nombre": "Menor Justificant", "correo": "tutora.panel@example.test", "idioma": "es"}'::jsonb,
  'C6: el destinatario es el tutor');
select is((select (fila -> 'registro') - 'casillas' - 'autorizado_en' from c6),
  '{"tutor_correo": "tutora.panel@example.test", "menor_nombre": "Menor Justificant",
    "menor_fecha_nacimiento": "2012-03-01", "equipo": "Els Justificants", "categoria": "infantil-cadet",
    "version_privacidad": "privacidad-v1"}'::jsonb,
  'C6: los datos salen del registro de autorización, y nada más');
select ok((select (fila -> 'registro' ->> 'autorizado_en')::timestamptz = now() from c6), 'C6: con cuándo se autorizó');
select is(
  (select string_agg((c ->> 'texto') || ':' || (c ->> 'aceptada'), ' · ' order by o)
     from c6, jsonb_array_elements(fila -> 'registro' -> 'casillas') with ordinality as t (c, o)),
  'Texto A1:true · Texto A2:true · Texto A3:true · Texto A4:true · Texto A5:true · Texto A6:false · Texto A7:false',
  'C6: las siete casillas en su orden, marcadas o no, con su texto guardado');
select ok((select fila::text !~ 'marcador-salud|alergias|22222222J|600999000' from c6),
  'C6: ni datos de salud, ni DNI, ni teléfono');
select is((select fila -> 'consentimientos' from c7),
  '[{"casilla": "normas", "aceptada": true}, {"casilla": "aptitud", "aceptada": true},
    {"casilla": "proteccion_datos", "aceptada": true}, {"casilla": "info_actividades", "aceptada": true}]'::jsonb,
  'C7: la clave de cada casilla aceptada, en el orden del formulario, sin su texto');
select is((select fila -> 'equipo' from c7), '{"nombre": "Els Confirmats", "categoria": "juvenil-senior"}'::jsonb,
  'C7: su equipo y su categoría');

-- El reintento de la cola lleva lo mismo.
update inscripciones.correo_pendiente set proximo_intento_en = now() - interval '1 minute';
create temp table reclamados as
  select c from jsonb_array_elements(public.reclamar_correos(p_tipos => array['C6', 'C7']) -> 'correos') as t (c);
select is((select c -> 'registro' from reclamados where c ->> 'tipo' = 'C6'), (select fila -> 'registro' from c6),
  'reclamar_correos: C6 con el mismo registro');
select is((select c -> 'consentimientos' from reclamados where c ->> 'tipo' = 'C7'), (select fila -> 'consentimientos' from c7),
  'reclamar_correos: C7 con el mismo resumen');
select is((select count(*)::int from reclamados where c ->> 'tipo' = 'C6' and c ? 'consentimientos'), 0,
  'cada uno lleva solo lo suyo');
select ok(not has_function_privilege('anon', 'inscripciones.datos_confirmacion(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'inscripciones.datos_confirmacion(uuid)', 'execute'),
  'datos_confirmacion: ni anon ni authenticated');

select * from finish();
rollback;
