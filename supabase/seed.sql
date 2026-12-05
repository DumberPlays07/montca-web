-- Datos de desarrollo LOCAL. Nunca se aplica en producción: `supabase db reset` lo carga
-- en la base local y ninguna orden del flujo de producción lo ejecuta.
-- La semilla real del torneo la genera scripts/sembrar-torneo.ts desde el YAML (T015).
-- Spec 002 (inscripciones del torneo), data-model.md §9.
--
-- Los valores del torneo y de las categorías son los de
-- src/content/eventos/torneig-nadal-2026.yaml.

-- Torneo de prueba. Abierto, con el cierre siempre en el futuro, para poder probar los
-- formularios en local sin tener que mover fechas. (En producción la base nace con
-- cerrada_a_mano = true; esa regla la prueba pgTAP con sus propios datos.)
insert into inscripciones.torneo
  (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, cerrada_a_mano, importe_centimos)
values
  ('torneig-nadal-2026', 'Torneig Multiesportiu d''Hivern', date '2027-01-03',
   now() + interval '30 days', now() + interval '30 days', false, 1000);

insert into inscripciones.categoria_torneo
  (torneo, categoria, max_equipos, min_jugadores, max_jugadores,
   anio_nacimiento_desde, anio_nacimiento_hasta)
values
  ('torneig-nadal-2026', 'infantil-cadet', 8, 5, 10, 2011, 2014),
  ('torneig-nadal-2026', 'juvenil-senior', 6, 5, 12, null, 2010);

-- Términos de ejemplo del filtro de nombres de equipo (research O1: la lista real la da
-- Montca). Inventados, solo para poder probar los dos modos.
insert into inscripciones.termino_prohibido (termino_norm, modo) values
  ('palabrota', 'palabra'),
  ('insultoejemplo', 'contiene');

-- Webmaster local para probar el panel. Solo existe en la base local.
-- Correo: webmaster@local.test · contraseña local: webmaster-local-1234
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-00000000aa01',
  'authenticated', 'authenticated', 'webmaster@local.test',
  extensions.crypt('webmaster-local-1234', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(),
  '', '', '', ''
);

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
) values (
  '00000000-0000-0000-0000-00000000aa01',
  '00000000-0000-0000-0000-00000000aa01',
  '00000000-0000-0000-0000-00000000aa01',
  'email',
  '{"sub":"00000000-0000-0000-0000-00000000aa01","email":"webmaster@local.test","email_verified":true}',
  now(), now(), now()
);

insert into inscripciones.webmaster (usuario_id)
values ('00000000-0000-0000-0000-00000000aa01');

-- Dos equipos de ejemplo, uno por categoría, con código y tokens FIJOS para probar el
-- acceso sin pasar por crear equipo (US1). Los tokens son cadenas de 22 caracteres
-- como las reales (base64url) pero fijas: no valen para nada fuera de la base local.
--   Juvenil/sénior: código 100001 · invitación local-invitacion-juvenil · gestión local-gestion-juvenil-0
--   Infantil/cadete: código 100002 · invitación local-invitacion-infantil · gestión local-gestion-infantil-0
insert into inscripciones.equipo
  (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion,
   contacto_correo, contacto_telefono, idioma, clave_envio)
values
  ('torneig-nadal-2026', 'juvenil-senior', 'Els Llops de Prova', 'els llops de prova',
   '100001', 'local-invitacion-juvenil', 'local-gestion-juvenil-0',
   'capitan.juvenil@local.test', '600000001', 'ca',
   '00000000-0000-0000-0000-0000000e0001'),
  ('torneig-nadal-2026', 'infantil-cadet', 'Los Linces de Prueba', 'los linces de prueba',
   '100002', 'local-invitacion-infantil', 'local-gestion-infantil-0',
   'tutor.infantil@local.test', '600000002', 'es',
   '00000000-0000-0000-0000-0000000e0002');
