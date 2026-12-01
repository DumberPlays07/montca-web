-- pgTAP 05: marcar_correo (T034, research R7, contracts/rpc-base-de-datos.md).
-- Sube intentos con espera creciente; a los 5, `fallido`; un error no reintentable es `fallido` a la
-- primera. La cola nunca guarda texto libre: el error es un código del proveedor.
-- (T067 añadirá en 20_cola_correos.test.sql lo de reclamar_correos.)
begin;
select plan(25);

-- Un equipo mínimo para colgar los correos (equipo_id es obligatorio si no hay jugador_id).
insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-correos', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-correos', 'cat-a', 4, 5, 10);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000e1', 'torneo-correos', 'cat-a', 'Los Rayos', 'los rayos',
        '123456', 'tokeninvitacion0000001', 'tokengestion00000000001', 'a@b.es', '600000000', 'es',
        '00000000-0000-0000-0000-0000000000c1');

create function pg_temp.nuevo_correo(p_id uuid)
returns void
language sql
as $$
  insert into inscripciones.correo_pendiente (id, tipo, equipo_id, reservado_hasta)
  values (p_id, 'C1', '00000000-0000-0000-0000-0000000000e1', now() + interval '5 minutes');
$$;

select pg_temp.nuevo_correo('00000000-0000-0000-0000-000000000001');

-- 1 a 4 · Éxito
select is(public.marcar_correo('00000000-0000-0000-0000-000000000001', 'ok') ->> 'estado', 'enviado',
  'ok: la respuesta dice enviado');
select is(
  (select estado::text from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000001'),
  'enviado', 'ok: la fila queda enviada');
select ok(
  (select enviado_en is not null and reservado_hasta is null and error is null
     from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000001'),
  'ok: pone enviado_en y quita la reserva y el error');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000001', 'error', 'timeout') ->> 'estado', 'enviado',
  'un correo ya enviado no vuelve atrás aunque llegue un error tardío');

-- 5 a 12 · Fallos reintentables: espera creciente y fallido al quinto
select pg_temp.nuevo_correo('00000000-0000-0000-0000-000000000002');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000002', 'error', 'proveedor_5xx') ->> 'estado',
  'pendiente', 'primer fallo: sigue pendiente');
select is(
  (select intentos from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  1, 'primer fallo: intentos = 1');
select ok(
  (select proximo_intento_en > now() + interval '4 minutes' and proximo_intento_en < now() + interval '6 minutes'
          and reservado_hasta is null and error = 'proveedor_5xx'
     from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  'primer fallo: reintento en unos 5 minutos, sin reserva y con el código guardado');

select public.marcar_correo('00000000-0000-0000-0000-000000000002', 'error', 'proveedor_5xx');
select ok(
  (select proximo_intento_en > now() + interval '14 minutes' and proximo_intento_en < now() + interval '16 minutes'
     from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  'segundo fallo: la espera sube a unos 15 minutos');

select public.marcar_correo('00000000-0000-0000-0000-000000000002', 'error', 'proveedor_5xx');
select ok(
  (select proximo_intento_en > now() + interval '44 minutes' and proximo_intento_en < now() + interval '46 minutes'
     from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  'tercer fallo: unos 45 minutos');

select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000002', 'error', 'proveedor_5xx') ->> 'estado',
  'pendiente', 'cuarto fallo: todavía pendiente');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000002', 'error', 'proveedor_5xx') ->> 'estado',
  'fallido', 'quinto fallo: fallido definitivo');
select is(
  (select intentos from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  5, 'quinto fallo: intentos = 5');

-- 13 a 14 · Fallo no reintentable
select pg_temp.nuevo_correo('00000000-0000-0000-0000-000000000003');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000003', 'error', 'direccion_rechazada', false) ->> 'estado',
  'fallido', 'error no reintentable: fallido a la primera');
select is(
  (select intentos from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000003'),
  1, 'error no reintentable: cuenta un intento');

-- 15 a 16 · Sin texto libre en la cola (FR-091): lo que no parece un código se sustituye
select pg_temp.nuevo_correo('00000000-0000-0000-0000-000000000004');
select public.marcar_correo('00000000-0000-0000-0000-000000000004', 'error', 'No se pudo enviar a marta@ejemplo.es');
select is(
  (select error from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000004'),
  'error_desconocido', 'un texto libre con un correo no se guarda: queda error_desconocido');
select public.marcar_correo('00000000-0000-0000-0000-000000000004', 'error', null);
select is(
  (select error from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000004'),
  'error_desconocido', 'un error sin código también queda error_desconocido');

-- 17 a 19 · Entradas inválidas: devuelve ok false, no lanza
select is(
  public.marcar_correo('00000000-0000-0000-0000-0000000000ff', 'ok') ->> 'error',
  'correo_no_encontrado', 'un id que no existe');
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000004', 'quizas') ->> 'error',
  'resultado_no_valido', 'un resultado que no es ok ni error');
select is(
  public.marcar_correo(null, 'ok') ->> 'error',
  'correo_no_encontrado', 'un id nulo');

-- 20 · Un fallido es final: ni un resultado tardío lo cambia (solo un webmaster lo devuelve a pendiente)
select is(
  public.marcar_correo('00000000-0000-0000-0000-000000000002', 'ok') ->> 'estado',
  'fallido', 'un fallido sigue fallido aunque llegue un ok');
select is(
  (select intentos from inscripciones.correo_pendiente where id = '00000000-0000-0000-0000-000000000002'),
  5, 'y un fallido no suma más intentos');

-- 21 a 24 · Permisos y forma
select is(
  has_function_privilege('service_role', 'public.marcar_correo(uuid, text, text, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.marcar_correo(uuid, text, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.marcar_correo(uuid, text, text, boolean)', 'execute'),
  true, 'solo service_role ejecuta marcar_correo');
select is(
  (select prosecdef from pg_proc where oid = 'public.marcar_correo(uuid, text, text, boolean)'::regprocedure),
  true, 'marcar_correo es SECURITY DEFINER');
select ok(
  (select 'search_path=""' = any (proconfig) from pg_proc
    where oid = 'public.marcar_correo(uuid, text, text, boolean)'::regprocedure),
  'marcar_correo tiene search_path vacío');
select is(
  (public.marcar_correo('00000000-0000-0000-0000-000000000001', 'ok') ->> 'ok')::boolean,
  true, 'la respuesta lleva ok = true');

select * from finish();
rollback;
