-- pgTAP 25: panel del capitán y recuperación de su enlace (T186, spec 002 US20, FR-073 a FR-075).
-- `panel_capitan` entra solo con el token de gestión y devuelve nombres, estados, estado del equipo, mínimo,
-- máximo, faltan y quedan (más el código, la invitación y el cierre): ningún correo, teléfono, fecha de
-- nacimiento ni dato de salud. `recuperar_gestion` responde ok coincidan o no el código y el correo, y solo
-- encola C8 si coinciden. El límite de intentos no está aquí: lo aplica `registrar_intento`, que la Function
-- llama antes. Los jugadores contables son adultos para no necesitar registro de autorización.
begin;
select plan(34);

insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, cerrada_a_mano, importe_centimos)
values ('torneo-panel', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', false, 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-panel', 'juvenil-senior', 4, 5, 12),
       ('torneo-panel', 'infantil-cadet', 4, 5, 10);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-panel', 'juvenil-senior', 'Los Rayos', 'los rayos', '004217',
   'invitacionrayos0000001', 'gestionrayos0000000001', 'capitan@ejemplo.test', '600000001', 'es', gen_random_uuid()),
  ('00000000-0000-0000-0000-0000000000e2', 'torneo-panel', 'infantil-cadet', 'Els Xicotets', 'els xicotets', '123456',
   'invitacionxicots000002', 'gestionxicots000000002', 'tutor@ejemplo.test', '600000002', 'ca', gen_random_uuid());

-- Tres adultos (uno pagado) y un menor pendiente, en este orden de alta.
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, telefono, estado,
   pagado_en, idioma, clave_envio, creado_en)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-panel', 'Marta García', date '1995-01-01', 'marta garcia|1995-01-01',
   'marta@ejemplo.test', 'marta@ejemplo.test', '600111111', 'pagado', now(), 'es', gen_random_uuid(), now() - interval '3 hours'),
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-panel', 'Pau Llinares', date '1996-02-02', 'pau llinares|1996-02-02',
   'pau@ejemplo.test', 'pau@ejemplo.test', '600222222', 'inscrito_pendiente_pago', null, 'ca', gen_random_uuid(), now() - interval '2 hours'),
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-panel', 'Joan Ferrer', date '1997-03-03', 'joan ferrer|1997-03-03',
   'joan@ejemplo.test', 'joan@ejemplo.test', '600333333', 'inscrito_pendiente_pago', null, 'ca', gen_random_uuid(), now() - interval '1 hour');
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, estado, idioma, clave_envio)
values ('00000000-0000-0000-0000-0000000000e1', 'torneo-panel', 'Laia Soler', date '2012-05-05',
        'laia soler|2012-05-05', 'pendiente_verificacion', 'ca', gen_random_uuid());

-- 1 a 12 · El panel de un equipo en `creado`
create temp table r_panel as select public.panel_capitan('gestionrayos0000000001') as r;
select is((select r ->> 'ok' from r_panel), 'true', 'el token de gestión abre el panel');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r from r_panel)) k),
  array['cierre_efectivo', 'equipo', 'faltan', 'inscripciones_abiertas', 'jugadores', 'maximo', 'minimo', 'ok', 'quedan'],
  'la salida lleva exactamente las claves del contrato');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r -> 'equipo' from r_panel)) k),
  array['categoria', 'codigo', 'estado', 'nombre', 'token_invitacion'], 'el equipo no lleva contacto ni token de gestión');
select is(
  (select r -> 'equipo' from r_panel),
  '{"nombre": "Los Rayos", "categoria": "juvenil-senior", "estado": "creado", "codigo": "004217", "token_invitacion": "invitacionrayos0000001"}'::jsonb,
  'nombre, categoría, estado, código e invitación del equipo');
select is(
  (select r -> 'jugadores' from r_panel),
  '[{"nombre": "Marta García", "estado": "pagado"},
    {"nombre": "Pau Llinares", "estado": "inscrito_pendiente_pago"},
    {"nombre": "Joan Ferrer", "estado": "inscrito_pendiente_pago"},
    {"nombre": "Laia Soler", "estado": "pendiente_verificacion"}]'::jsonb,
  'cada jugador lleva solo nombre y estado, por orden de alta');
select is((select (r ->> 'minimo') || ',' || (r ->> 'maximo') from r_panel), '5,12', 'mínimo y máximo de su categoría');
select is((select r ->> 'faltan' from r_panel), '2', 'faltan 2: el pendiente de verificación no cuenta');
select is((select r ->> 'quedan' from r_panel), '9', 'quedan 9 de 12');
select is((select r ->> 'inscripciones_abiertas' from r_panel), 'true', 'abiertas');
select is(
  (select (r ->> 'cierre_efectivo')::timestamptz from r_panel),
  (select cierre_efectivo from inscripciones.torneo where id = 'torneo-panel'), 'lleva el cierre efectivo');
select ok(
  (select r::text !~ '@|600[0-9]{6}|19[0-9]{2}-[0-9]{2}-[0-9]{2}|2012-05-05' from r_panel),
  'ni correos, ni teléfonos, ni fechas de nacimiento en ningún sitio de la salida');
select is((select position('gestionrayos0000000001' in r::text) from r_panel), 0, 'el token de gestión no se devuelve');

-- 13 a 15 · Equipo sin jugadores y cierre a mano
select is(public.panel_capitan('gestionxicots000000002') -> 'jugadores', '[]'::jsonb, 'sin jugadores: lista vacía');
select is(
  (select (p ->> 'faltan') || ',' || (p ->> 'quedan') from public.panel_capitan('gestionxicots000000002') p),
  '5,10', 'sin jugadores: faltan 5 y quedan 10');
update inscripciones.torneo set cerrada_a_mano = true where id = 'torneo-panel';
select is(public.panel_capitan('gestionrayos0000000001') ->> 'inscripciones_abiertas', 'false',
  'cerradas a mano: el panel se abre igual y lo dice');
update inscripciones.torneo set cerrada_a_mano = false where id = 'torneo-panel';

-- 16 a 19 · Solo el token de gestión entra (FR-074: la invitación no lleva al panel)
select is(public.panel_capitan('invitacionrayos0000001'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb,
  'el token de invitación no abre el panel');
select is(public.panel_capitan('004217'), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'el código tampoco');
select is(public.panel_capitan(''), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'vacío: enlace no válido');
select is(public.panel_capitan(null), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'nulo: enlace no válido');

-- 20 a 24 · Recuperar sin coincidencia: ok, sin correos y sin encolar nada
select is(public.recuperar_gestion('004217', 'tutor@ejemplo.test'), '{"ok": true, "correos": []}'::jsonb,
  'el correo de otro equipo no coincide');
select is(public.recuperar_gestion('999999', 'capitan@ejemplo.test'), '{"ok": true, "correos": []}'::jsonb,
  'un código que no existe responde igual');
select is(public.recuperar_gestion('004217', 'marta@ejemplo.test'), '{"ok": true, "correos": []}'::jsonb,
  'el correo de un jugador que no creó el equipo no vale');
select is(public.recuperar_gestion(null, null), '{"ok": true, "correos": []}'::jsonb, 'nulos: responde igual');
select is((select count(*)::int from inscripciones.correo_pendiente where tipo = 'C8'), 0,
  'sin coincidencia no se encola ningún C8');

-- 25 a 29 · Con coincidencia (mayúsculas y espacios aparte): encola C8 y da lo justo para construirlo
create temp table r_recuperar as select public.recuperar_gestion(' 004 217 ', ' Capitan@Ejemplo.TEST ') as r;
select is((select r ->> 'ok' from r_recuperar), 'true', 'coinciden');
select is(
  (select count(*)::int from inscripciones.correo_pendiente
    where tipo = 'C8' and equipo_id = '00000000-0000-0000-0000-0000000000e1' and jugador_id is null),
  1, 'encola un C8 del equipo');
select is(
  (select r -> 'correos' from r_recuperar),
  (select jsonb_build_array(jsonb_build_object('id', id, 'tipo', 'C8'))
     from inscripciones.correo_pendiente where tipo = 'C8'),
  'devuelve la fila encolada');
select is(
  (select r -> 'equipo' from r_recuperar),
  '{"nombre": "Los Rayos", "idioma": "es", "token_gestion": "gestionrayos0000000001", "contacto_correo": "capitan@ejemplo.test"}'::jsonb,
  'el destinatario es el correo guardado, no el escrito');
select is(
  (select c ->> 'tipo' from jsonb_array_elements(public.reclamar_correos(10, array['C8']) -> 'correos') c),
  'C8', 'la función programada puede reclamarlo');

-- 30 a 34 · Permisos
select is(has_function_privilege('anon', 'public.panel_capitan(text)', 'execute'), false, 'anon no abre paneles');
select is(has_function_privilege('authenticated', 'public.panel_capitan(text)', 'execute'), false, 'authenticated tampoco');
select is(has_function_privilege('anon', 'public.recuperar_gestion(text, text)', 'execute'), false, 'anon no recupera enlaces');
select is(has_function_privilege('authenticated', 'public.recuperar_gestion(text, text)', 'execute'), false, 'authenticated tampoco');
select ok(
  has_function_privilege('service_role', 'public.panel_capitan(text)', 'execute')
  and has_function_privilege('service_role', 'public.recuperar_gestion(text, text)', 'execute'),
  'service_role ejecuta las dos');

select * from finish();
rollback;
