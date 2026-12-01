-- pgTAP 13: RPC resolver_acceso, rama del código de equipo (T087, spec 002 US6, FR-027, FR-028, research R4).
-- El código se compara como texto: «004217» conserva sus ceros y «4217» no vale. Un código válido da lo mismo que
-- el token (equipo, formulario, admite, motivo) y, además, `token_invitacion`: es el canje del código por el enlace,
-- porque los formularios de unirse solo aceptan el token (FR-028). Con `token` no se devuelve ninguno. Nunca
-- devuelve el código del equipo ni el token de gestión. El límite de intentos no está aquí: lo aplica
-- `registrar_intento`, que la Function llama antes.
begin;
select plan(30);

insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, cerrada_a_mano, importe_centimos)
values ('torneo-codigo', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', false, 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-codigo', 'juvenil-senior', 4, 5, 12),
       ('torneo-codigo', 'infantil-cadet', 4, 5, 10);
insert into inscripciones.equipo (id, torneo, categoria, nombre, nombre_norm, codigo, token_invitacion,
                                  token_gestion, contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('00000000-0000-0000-0000-0000000000e1', 'torneo-codigo', 'juvenil-senior', 'Los Rayos', 'los rayos', '004217',
   'invitacionrayos0000001', 'gestionrayos000000001', 'capitan@ejemplo.test', '600000001', 'es', gen_random_uuid()),
  ('00000000-0000-0000-0000-0000000000e2', 'torneo-codigo', 'infantil-cadet', 'Els Xicotets', 'els xicotets', '123456',
   'invitacionxicots000002', 'gestionxicots0000002', 'tutor@ejemplo.test', '600000002', 'ca', gen_random_uuid());

-- 1 a 6 · «004217»: el código con ceros delante, como texto
create temp table r_ceros as select public.resolver_acceso(p_codigo => '004217') as r;
select is((select r ->> 'ok' from r_ceros), 'true', '«004217» existe y responde ok');
select is((select r -> 'equipo' ->> 'nombre' from r_ceros), 'Los Rayos', 'lleva el nombre del equipo');
select is((select r -> 'equipo' ->> 'categoria' from r_ceros), 'juvenil-senior', 'lleva la categoría');
select is((select r ->> 'formulario' from r_ceros), 'adulto', 'juvenil/sénior lleva al formulario de adulto');
select is((select r ->> 'admite' from r_ceros), 'true', 'admite');
select is((select r ->> 'token_invitacion' from r_ceros), 'invitacionrayos0000001',
  'con el código devuelve el token de invitación: el canje (FR-028)');

-- 7 y 8 · «4217» no es «004217»: se compara como texto, no como número
select is(public.resolver_acceso(p_codigo => '4217'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb,
  '«4217» no vale: los ceros cuentan');
select is(public.resolver_acceso(p_codigo => '004217 '), public.resolver_acceso(p_codigo => '004217'),
  'un espacio al final no cambia el código');

-- 9 · Espacios intermedios («123 456»): la base también los quita
select is(public.resolver_acceso(p_codigo => '123 456') ->> 'token_invitacion', 'invitacionxicots000002',
  '«123 456» vale: la base ignora los espacios');

-- 10 a 13 · La salida no lleva más que lo del contrato
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r from r_ceros)) k),
  array['admite', 'equipo', 'formulario', 'ok', 'token_invitacion'],
  'con código la salida tiene ok, equipo, formulario, admite y token_invitacion');
select is(
  (select array_agg(k order by k) from jsonb_object_keys((select r -> 'equipo' from r_ceros)) k),
  array['categoria', 'nombre'], 'el equipo solo lleva nombre y categoría');
select is((select position('004217' in (r)::text) from r_ceros), 0, 'la salida no contiene el código del equipo');
select is((select position('gestionrayos000000001' in (r)::text) from r_ceros), 0, 'la salida no contiene el token de gestión');

-- 14 · Con token no se devuelve ningún token (el que llama ya lo tiene)
select is(
  public.resolver_acceso(p_token => 'invitacionrayos0000001') -> 'token_invitacion', null,
  'con token no se devuelve token_invitacion');

-- 15 a 19 · Códigos que no existen o mal formados
select is(public.resolver_acceso(p_codigo => '999999'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb, 'un código inexistente: codigo_no_valido');
select is(public.resolver_acceso(p_codigo => '12345'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb, 'cinco cifras: codigo_no_valido');
select is(public.resolver_acceso(p_codigo => '1234567'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb, 'siete cifras: codigo_no_valido');
select is(public.resolver_acceso(p_codigo => 'abcdef'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb, 'letras: codigo_no_valido');
select is(public.resolver_acceso(p_codigo => '00421%'), '{"ok": false, "error": "codigo_no_valido"}'::jsonb,
  'un comodín de LIKE no vale: la comparación es exacta');

-- 20 y 21 · Vacío o con token a la vez: no se elige por la persona
select is(public.resolver_acceso(p_codigo => '   '), '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'un código en blanco no es una entrada');
select is(public.resolver_acceso(p_token => 'invitacionrayos0000001', p_codigo => '004217'),
  '{"ok": false, "error": "enlace_no_valido"}'::jsonb, 'token y código a la vez: no se resuelve');

-- 22 a 24 · Mismas comprobaciones que el enlace: cerradas y completo dan el motivo, y el canje sigue
insert into inscripciones.jugador
  (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
select '00000000-0000-0000-0000-0000000000e2', 'torneo-codigo', 'Jugador ' || n, date '2012-03-14',
       'jugador ' || n || '|2012-03-14', 'j' || n || '@ejemplo.test', 'j' || n || '@ejemplo.test',
       'inscrito_pendiente_pago', 'es', gen_random_uuid()
  from generate_series(1, 10) n;
select is(
  (select (public.resolver_acceso(p_codigo => '123456') ->> 'admite') || ',' || (public.resolver_acceso(p_codigo => '123456') ->> 'motivo')),
  'false,equipo_completo', 'equipo completo: admite false con motivo, como con el token');
select is(public.resolver_acceso(p_codigo => '123456') ->> 'token_invitacion', 'invitacionxicots000002',
  'completo: el código se canjea igual, y la página de unirse enseñará el motivo');
update inscripciones.torneo set cerrada_a_mano = true where id = 'torneo-codigo';
select is(
  public.resolver_acceso(p_codigo => '004217') ->> 'motivo', 'inscripciones_cerradas', 'cerradas: motivo inscripciones_cerradas');

-- 25 · Las dos ramas dan lo mismo salvo el canje
select is(
  public.resolver_acceso(p_codigo => '004217') - 'token_invitacion',
  public.resolver_acceso(p_token => 'invitacionrayos0000001'),
  'el código y el token dan la misma respuesta, salvo token_invitacion');

-- 26 a 30 · Permisos y forma (una sola función para las tres entradas)
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'resolver_acceso'),
  1, 'hay una sola resolver_acceso: no queda ninguna versión antigua con otra firma');
select is(has_function_privilege('anon', 'public.resolver_acceso(text, text, text)', 'execute'), false, 'anon no la ejecuta');
select is(has_function_privilege('authenticated', 'public.resolver_acceso(text, text, text)', 'execute'), false, 'authenticated no la ejecuta');
select is(has_function_privilege('service_role', 'public.resolver_acceso(text, text, text)', 'execute'), true, 'service_role sí');
select is(
  (select p.provolatile from pg_proc p where p.oid = 'public.resolver_acceso(text, text, text)'::regprocedure), 's',
  'resolver_acceso es de solo lectura (STABLE): no cuenta intentos ni escribe');

select * from finish();
rollback;
