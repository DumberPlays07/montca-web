-- pgTAP 24: borrado por plazos (T179, spec 002 US19; contrato RPC, prueba 4; FR-081 a FR-086, SC-013;
-- data-model §8.4). El webmaster es el de supabase/seed.sql. Las fechas se mueven en los datos (`ultimo_dia`),
-- nunca el reloj.
begin;
select plan(53);

delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

create function pg_temp.wm() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000aa01'::uuid $$;
create function pg_temp.nombre() returns text language sql
as $$ select nombre from inscripciones.torneo where id = 'torneig-nadal-2026' $$;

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

create function pg_temp.adulto(p_equipo text, p_nombre text)
returns uuid
language sql
as $$
  insert into inscripciones.jugador
    (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, telefono, estado,
     imagen_aceptada, contacto_emergencia_nombre, contacto_emergencia_telefono, idioma, clave_envio)
  select e.id, e.torneo, p_nombre, date '2000-01-01', lower(p_nombre) || '|2000-01-01',
         replace(lower(p_nombre), ' ', '.') || '@example.test', replace(lower(p_nombre), ' ', '.') || '@example.test',
         '600123123', 'inscrito_pendiente_pago', false, 'Contacto', '600111222', 'es', gen_random_uuid()
    from inscripciones.equipo e where e.nombre = p_equipo
  returning id;
$$;

create function pg_temp.casillas()
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', 'h', 'obligatoria', true, 'aceptada', true)
           order by c.codigo)
    from unnest(array['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']) as c (codigo);
$$;

-- Un menor por las RPC de verdad. Con p_verificar = false se queda pendiente.
create function pg_temp.menor(p_equipo text, p_nombre text, p_verificar boolean default true)
returns void
language plpgsql
as $$
declare
  v_token text;
begin
  v_token := public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_menor => jsonb_build_object('nombre', p_nombre, 'fecha_nacimiento', '2012-03-01',
                                  'identidad_norm', lower(p_nombre) || '|2012-03-01'),
    p_tutor => jsonb_build_object('nombre', 'Tutora Borrado', 'dni', '22222222J', 'fecha_nacimiento', '1985-05-05',
      'correo', 'tutora.borrado@example.test', 'telefono', '600999000', 'relacion', 'madre',
      'contacto2_nombre', null, 'contacto2_telefono', null, 'contacto2_relacion', null),
    p_casillas => pg_temp.casillas(), p_version_privacidad => 'privacidad-v1',
    p_codigo_hash => 'bueno', p_token => (select token_invitacion from inscripciones.equipo where nombre = p_equipo),
    p_salud => '{"alergias": "marcador-salud"}') ->> 'token_reanudacion';
  if p_verificar then
    perform public.verificar_inscripcion(v_token, 'bueno');
  end if;
end;
$$;

-- Todo lo que hay en cada tabla del esquema, como «tabla=n,…»: para comprobar que algo no ha tocado NADA.
create function pg_temp.recuento(p_tablas text[])
returns text
language plpgsql
as $$
declare
  v_tabla text;
  v_n     bigint;
  v_todo  text[] := '{}';
begin
  foreach v_tabla in array p_tablas loop
    execute format('select count(*) from inscripciones.%I', v_tabla) into v_n;
    v_todo := v_todo || (v_tabla || '=' || v_n);
  end loop;
  return array_to_string(v_todo, ',');
end;
$$;
create function pg_temp.todo() returns text language sql
as $$
  select pg_temp.recuento(array(
    select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'inscripciones' and c.relkind = 'r' order by c.relname))
$$;
-- El grupo B (data-model §1) más el rastro de enlaces, que cuelga del equipo.
create function pg_temp.grupo_b() returns text language sql
as $$
  select pg_temp.recuento(array['equipo', 'jugador', 'tutor', 'datos_salud', 'verificacion', 'autorizacion_pendiente',
    'jugador_consentimiento', 'pago_historial', 'correo_pendiente', 'verificacion_cerrada'])
$$;
create function pg_temp.conservado() returns text language sql
as $$
  select pg_temp.recuento(array['torneo', 'categoria_torneo', 'webmaster', 'termino_prohibido', 'registro_autorizacion',
    'consentimiento_imagen', 'lista_futuras_actividades', 'aviso_borrado'])
$$;

create function pg_temp.borrar_datos(p_confirmacion text default null) returns jsonb language sql
as $$ select public.admin_borrar_datos_inscripcion(pg_temp.wm(), 'torneig-nadal-2026', coalesce(p_confirmacion, pg_temp.nombre())) $$;
create function pg_temp.borrar_registros(p_confirmacion text default null) returns jsonb language sql
as $$ select public.admin_borrar_registros_autorizacion(pg_temp.wm(), 'torneig-nadal-2026', coalesce(p_confirmacion, pg_temp.nombre())) $$;

create function pg_temp.aviso(p_tipo text) returns jsonb language sql
as $$
  select a - 'fecha' from jsonb_array_elements(
    public.admin_panel(pg_temp.wm(), 'torneig-nadal-2026') -> 'avisos_borrado') a
   where a ->> 'tipo' = p_tipo
$$;
create function pg_temp.vencidos() returns text language sql
as $$
  select coalesce(string_agg(a ->> 'tipo', ',' order by a ->> 'tipo'), '')
    from jsonb_array_elements(public.avisos_borrado_vencidos('torneig-nadal-2026') -> 'avisos') a
$$;

-- Con qué error responde una sentencia ejecutada con otro rol ('ok' si no falla).
create function pg_temp.como(p_rol text, p_sql text)
returns text
language plpgsql
as $$
declare
  v_resultado text := 'ok';
begin
  execute format('set local role %I', p_rol);
  begin
    execute p_sql;
  exception when others then
    v_resultado := sqlstate;
  end;
  reset role;
  return v_resultado;
end;
$$;

-- Datos -------------------------------------------------------------------------------------------
select pg_temp.equipo('infantil-cadet', 'Els Menors', '600001');
select pg_temp.equipo('juvenil-senior', 'Els Majors', '600002');
select pg_temp.equipo('juvenil-senior', 'Sense Ningu', '600003');
select pg_temp.menor('Els Menors', 'Menor Verificado');
select pg_temp.menor('Els Menors', 'Menor Pendiente', false);
select pg_temp.adulto('Els Majors', 'Pau Llinares');
select public.admin_marcar_pago(pg_temp.wm(), (select id from inscripciones.jugador where nombre_completo = 'Pau Llinares'), true);
insert into inscripciones.jugador_consentimiento (jugador_id, codigo, id_texto, idioma, texto, sha256, obligatoria, aceptada)
select id, 'normas', 'normas-v1', 'es', 'Texto', 'h', true, true from inscripciones.jugador where nombre_completo = 'Pau Llinares';
insert into inscripciones.verificacion_cerrada (token_reanudacion, equipo_id, motivo)
select 'tok-cerrada', id, 'caducado' from inscripciones.equipo where nombre = 'Els Menors';
insert into inscripciones.consentimiento_imagen (torneo, persona_nombre, contacto_correo, es_menor, id_texto)
values ('torneig-nadal-2026', 'Menor Verificado', 'tutora.borrado@example.test', true, 'A6-v2');
insert into inscripciones.lista_futuras_actividades (nombre, correo, idioma, id_texto, token_baja)
values ('Pau Llinares', 'pau.llinares@example.test', 'es', 'info-v1', 'baja-24');
select public.admin_cambiar_inscripciones(pg_temp.wm(), 'torneig-nadal-2026', 'cerrar');

-- Lo de otro torneo no se toca con ningún borrado.
insert into inscripciones.registro_administracion (torneo, accion, webmaster_id)
values ('otro-torneo', 'abrir_inscripciones', pg_temp.wm());
insert into inscripciones.registro_autorizacion
  (torneo, jugador_id, tutor_nombre, tutor_correo_verificado, menor_nombre, menor_fecha_nacimiento, equipo_nombre,
   categoria, autorizado_en, version_privacidad, casillas, salud_declarada, verificacion_enviada_en, verificada_en,
   verificacion_intentos)
values ('otro-torneo', gen_random_uuid(), 'T', 't@example.test', 'M', '2012-01-01', 'E', 'infantil-cadet', now(), 'v1',
        '[]', false, now(), now(), 1);

create temp table antes as select pg_temp.todo() as todo, pg_temp.conservado() as conservado;
select doesnt_match(pg_temp.grupo_b(), '=0(,|$)', 'hay al menos una fila en cada tabla del grupo B antes de empezar');

-- Quién puede y con qué datos ----------------------------------------------------------------------
select is(public.admin_borrar_datos_inscripcion(gen_random_uuid(), 'torneig-nadal-2026', pg_temp.nombre()),
          '{"ok": false, "error": "no_autorizado"}'::jsonb, 'inscripciones: quien no está en webmaster no pasa');
select is(public.admin_borrar_registros_autorizacion(gen_random_uuid(), 'torneig-nadal-2026', pg_temp.nombre()),
          '{"ok": false, "error": "no_autorizado"}'::jsonb, 'registros: quien no está en webmaster no pasa');
select is(public.admin_borrar_datos_inscripcion(pg_temp.wm(), 'no-existe', 'x') ->> 'error', 'no_encontrado',
          'inscripciones: torneo que no existe');

-- Antes de su fecha no se borra NADA (FR-081, prueba 4) --------------------------------------------
update inscripciones.torneo set ultimo_dia = current_date;

select is(pg_temp.borrar_datos(),
  jsonb_build_object('ok', false, 'error', 'plazo_no_cumplido',
                     'disponible_desde', inscripciones.fecha_borrado_inscripciones('torneig-nadal-2026')),
  'inscripciones antes de su fecha: plazo_no_cumplido con disponible_desde');
select is(pg_temp.borrar_registros(),
  jsonb_build_object('ok', false, 'error', 'plazo_no_cumplido',
                     'disponible_desde', inscripciones.fecha_borrado_registros('torneig-nadal-2026')),
  'registros antes de su fecha: plazo_no_cumplido con disponible_desde');
select is(pg_temp.todo(), (select todo from antes), 'antes de su fecha no se ha borrado ni anotado nada');
select is(pg_temp.vencidos(), '', 'sin fechas cumplidas no hay avisos que enviar');
select is(pg_temp.aviso('inscripciones'),
          '{"tipo": "inscripciones", "disponible": false, "hecho": false, "hecho_en": null}'::jsonb,
          'panel: inscripciones, ni disponible ni hecho');

-- En la fecha de las inscripciones, y todavía no en la de los registros ---------------------------
update inscripciones.torneo set ultimo_dia = (current_date - interval '4 months')::date;

select is(pg_temp.aviso('inscripciones') -> 'disponible', 'true'::jsonb, 'panel: inscripciones disponible');
select is(pg_temp.aviso('registros') -> 'disponible', 'false'::jsonb, 'panel: registros todavía no');

-- Avisos: se devuelven hasta que se marcan (FR-081).
select is(pg_temp.vencidos(), 'inscripciones', 'vence solo el aviso de inscripciones');
select is(public.avisos_borrado_vencidos('torneig-nadal-2026') -> 'avisos' -> 0,
  jsonb_build_object('tipo', 'inscripciones', 'fecha', inscripciones.fecha_borrado_inscripciones('torneig-nadal-2026'),
                     'correos', jsonb_build_array('webmaster@local.test')),
  'con la fecha y los correos de los webmasters, y nada más');
select is(pg_temp.vencidos(), 'inscripciones', 'consultarlo no lo marca');
select is(public.marcar_aviso_borrado('torneig-nadal-2026', 'otra-cosa') ->> 'error', 'peticion_no_valida',
          'un tipo desconocido no se marca');
select is(public.marcar_aviso_borrado('torneig-nadal-2026', 'inscripciones'), '{"ok": true}'::jsonb, 'se marca');
select is(public.marcar_aviso_borrado('torneig-nadal-2026', 'inscripciones'), '{"ok": true}'::jsonb,
          'marcarlo dos veces no falla');
select is(pg_temp.vencidos(), '', 'ya marcado, no vuelve a salir');

update antes set todo = pg_temp.todo(), conservado = pg_temp.conservado();

-- El de los registros no se puede hacer sin el de las inscripciones, aunque su fecha haya llegado.
update inscripciones.torneo set ultimo_dia = (current_date - interval '2 years')::date;
select is(pg_temp.borrar_registros(), '{"ok": false, "error": "inscripciones_sin_borrar"}'::jsonb,
          'registros sin haber borrado las inscripciones: no se puede');
select is(pg_temp.todo(), (select todo from antes), 'y no borra ni anota nada');
update inscripciones.torneo set ultimo_dia = (current_date - interval '4 months')::date;
update antes set conservado = pg_temp.conservado();

-- La confirmación es el nombre exacto (FR-084).
select is(pg_temp.borrar_datos('Otro torneo'), '{"ok": false, "error": "confirmacion_incorrecta"}'::jsonb,
          'otro nombre: confirmacion_incorrecta');
select is(pg_temp.borrar_datos(pg_temp.nombre() || ' ') ->> 'error', 'confirmacion_incorrecta', 'con un espacio de más, no');
select is(pg_temp.borrar_datos(lower(pg_temp.nombre())) ->> 'error', 'confirmacion_incorrecta', 'en minúsculas, no');
select is(public.admin_borrar_datos_inscripcion(pg_temp.wm(), 'torneig-nadal-2026', null) ->> 'error',
          'confirmacion_incorrecta', 'sin confirmación, no');
select is(pg_temp.todo(), (select todo from antes), 'con la confirmación mal no se ha borrado nada');

-- Borrar datos de inscripción (FR-082) --------------------------------------------------------------
select is(pg_temp.borrar_datos(), '{"ok": true}'::jsonb, 'en su fecha y con el nombre exacto, borra');
select is(pg_temp.grupo_b(),
  'equipo=0,jugador=0,tutor=0,datos_salud=0,verificacion=0,autorizacion_pendiente=0,jugador_consentimiento=0,'
  'pago_historial=0,correo_pendiente=0,verificacion_cerrada=0',
  'todo el grupo B queda vacío, también el equipo sin jugadores');
select is(pg_temp.conservado(), (select conservado from antes),
  'se conservan la configuración, los registros de autorización, la imagen, las futuras actividades y los avisos');
select is(
  (select string_agg(accion::text, ',' order by accion::text) from inscripciones.registro_administracion
    where torneo = 'torneig-nadal-2026'),
  'borrar_datos_inscripcion,cerrar_inscripciones',
  'el registro de administración sigue, y se anota el borrado');
select is(
  (select jsonb_build_object('webmaster', webmaster_id, 'detalle', detalle, 'cuando', en = now())
     from inscripciones.registro_administracion where accion = 'borrar_datos_inscripcion'),
  jsonb_build_object('webmaster', pg_temp.wm(), 'detalle', '{}'::jsonb, 'cuando', true),
  'con quién y cuándo, sin ningún dato borrado (FR-084)');
select is(pg_temp.aviso('inscripciones'),
  jsonb_build_object('tipo', 'inscripciones', 'disponible', true, 'hecho', true, 'hecho_en', now()),
  'panel: inscripciones hecho, con su fecha');
select is(pg_temp.aviso('registros') -> 'hecho', 'false'::jsonb, 'panel: registros sin hacer');

-- El interruptor no sirve fuera de las RPC de borrado (FR-054) ---------------------------------------
select is(coalesce(current_setting('inscripciones.permitir_borrado', true), ''), '',
          'el borrado de inscripciones no activa el interruptor');
select is(pg_temp.como('service_role', 'delete from inscripciones.registro_autorizacion'), '42501',
          'un DELETE directo con la clave del servidor sigue fallando');
select is(pg_temp.como('service_role',
  $$select set_config('inscripciones.permitir_borrado', 'on', true); delete from inscripciones.registro_autorizacion$$),
  '42501', 'también activando el interruptor');

-- Borrar registros de autorización (FR-083) ----------------------------------------------------------
update inscripciones.torneo set ultimo_dia = (current_date - interval '2 years')::date;
select is(pg_temp.vencidos(), 'registros', 'vence el aviso de registros; el de inscripciones ya salió');
select public.marcar_aviso_borrado('torneig-nadal-2026', 'registros');
update antes set todo = pg_temp.todo(), conservado = pg_temp.conservado();
select is(pg_temp.borrar_registros('Otro') ->> 'error', 'confirmacion_incorrecta', 'registros: confirmación mal');
select is(pg_temp.todo(), (select todo from antes), 'y no borra nada');

create temp table antes_listas as
  select pg_temp.recuento(array['consentimiento_imagen', 'lista_futuras_actividades']) as listas;
select is(pg_temp.borrar_registros(), '{"ok": true}'::jsonb, 'en su fecha, con el de inscripciones hecho, borra');
select is(
  (select count(*)::int from inscripciones.registro_autorizacion where torneo = 'torneig-nadal-2026'),
  0, 'no queda ningún registro de autorización del torneo');
select is(
  (select string_agg(accion::text, ',') from inscripciones.registro_administracion where torneo = 'torneig-nadal-2026'),
  'borrar_registros_autorizacion', 'del registro de administración solo queda la anotación de este borrado');
select is(
  (select jsonb_build_object('webmaster', webmaster_id, 'detalle', detalle)
     from inscripciones.registro_administracion where torneo = 'torneig-nadal-2026'),
  jsonb_build_object('webmaster', pg_temp.wm(), 'detalle', '{}'::jsonb), 'con quién, sin ningún dato borrado');
select is(
  (select count(*)::int from inscripciones.registro_autorizacion where torneo = 'otro-torneo')
    + (select count(*)::int from inscripciones.registro_administracion where torneo = 'otro-torneo'),
  2, 'lo de otro torneo no se toca');
select is(
  pg_temp.recuento(array['consentimiento_imagen', 'lista_futuras_actividades']), (select listas from antes_listas),
  'la imagen vigente y las futuras actividades siguen');
select ok(exists (select 1 from inscripciones.consentimiento_imagen where persona_nombre = 'Menor Verificado')
          and exists (select 1 from inscripciones.lista_futuras_actividades where token_baja = 'baja-24'),
          'y son las mismas filas');
select is((select count(*)::int from inscripciones.aviso_borrado where torneo = 'torneig-nadal-2026'), 2,
          'aviso_borrado no se borra');
select is(pg_temp.vencidos(), '', 'así que los avisos no vuelven a salir');

select is(coalesce(current_setting('inscripciones.permitir_borrado', true), ''), 'off',
          'la RPC deja el interruptor apagado al terminar');
select is(pg_temp.como('postgres', 'delete from inscripciones.registro_administracion'), '42501',
          'después del borrado, ni el dueño borra sin la RPC');
select is(pg_temp.como('service_role', 'delete from inscripciones.registro_autorizacion'), '42501',
          'ni la clave del servidor');

select is(pg_temp.aviso('registros'),
  jsonb_build_object('tipo', 'registros', 'disponible', true, 'hecho', true, 'hecho_en', now()),
  'panel: registros hecho, con su fecha');
-- La anotación del primer borrado se va con el registro (FR-083), pero el segundo lo exigía: sigue hecho, sin fecha.
select is(pg_temp.aviso('inscripciones'),
  '{"tipo": "inscripciones", "disponible": true, "hecho": true, "hecho_en": null}'::jsonb,
  'panel: inscripciones sigue hecho, ya sin fecha');

-- Permisos de lo nuevo ------------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('service_role', p.oid, 'execute')
      and p.proname in ('admin_borrar_datos_inscripcion', 'admin_borrar_registros_autorizacion',
                        'avisos_borrado_vencidos', 'marcar_aviso_borrado', 'admin_panel')),
  5, 'las cinco son SECURITY DEFINER y las ejecuta service_role (anon y authenticated, en el pgTAP 01)');

select * from finish();
rollback;
