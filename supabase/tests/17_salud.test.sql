-- pgTAP 17: datos de salud (T117, spec 002 US10, data-model §4, FR-040, FR-089). Tres barreras: la RPC rechaza la
-- salud sin A4, el CHECK de autorizacion_pendiente no la admite, y el disparador de datos_salud exige un registro de
-- autorización con A4. Mientras la inscripción está pendiente, datos_salud no tiene ninguna fila.
-- Los valores de salud son marcadores de prueba, no datos que parezcan reales.
begin;
select plan(14);

delete from inscripciones.equipo;
update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days';

insert into inscripciones.equipo
  (torneo, categoria, nombre, nombre_norm, codigo, token_invitacion, token_gestion, contacto_correo,
   contacto_telefono, idioma, clave_envio)
values ('torneig-nadal-2026', 'infantil-cadet', 'Els Xicotets', 'els xicotets', '300001', 'inv-300001', 'ges-300001',
        '300001@local.test', '600000000', 'es', gen_random_uuid());

create function pg_temp.casillas(p_a4 boolean, p_sin text default null)
returns jsonb
language sql
as $$
  select jsonb_agg(
           jsonb_build_object('codigo', c.codigo, 'id_texto', c.codigo || '-v2', 'idioma', 'es',
             'texto', 'Texto ' || c.codigo, 'sha256', 'hash-' || c.codigo, 'obligatoria', c.obligatoria,
             'aceptada', case when c.codigo = 'A4' then p_a4 else c.obligatoria and c.codigo is distinct from p_sin end)
           order by c.codigo)
    from (values ('A1', true), ('A2', true), ('A3', true), ('A4', false), ('A5', true), ('A6', false), ('A7', false))
         as c (codigo, obligatoria);
$$;

create function pg_temp.inscribir(p_nombre text, p_casillas jsonb, p_salud jsonb)
returns jsonb
language sql
as $$
  select public.inscribir_menor(
    p_idioma => 'es', p_clave_envio => gen_random_uuid(),
    p_menor => jsonb_build_object('nombre', p_nombre, 'fecha_nacimiento', '2012-03-01',
                                  'identidad_norm', lower(p_nombre) || '|2012-03-01'),
    p_tutor => jsonb_build_object('nombre', 'Tutora de Prueba', 'dni', '00000000T', 'fecha_nacimiento', '1985-05-05',
                                  'correo', 'tutora@example.test', 'telefono', '600111222', 'relacion', 'madre'),
    p_casillas => p_casillas, p_version_privacidad => 'privacidad-v1', p_codigo_hash => 'hash-codigo',
    p_token => 'inv-300001', p_salud => p_salud);
$$;

create function pg_temp.salud() returns jsonb language sql as $$
  select jsonb_build_object('alergias', 'dato-de-prueba-1', 'lesiones', null, 'enfermedad', null, 'medicacion', null,
                            'observaciones', null);
$$;

-- La RPC -------------------------------------------------------------------------------------
select is(pg_temp.inscribir('Menor Sin A4', pg_temp.casillas(false), pg_temp.salud()),
  jsonb_build_object('ok', false, 'error', 'salud_sin_consentimiento'), 'salud sin A4: salud_sin_consentimiento');
select is(pg_temp.inscribir('Menor Sin A4', pg_temp.casillas(false, 'A1'), pg_temp.salud()) ->> 'error',
  'salud_sin_consentimiento', 'aunque además falte otra casilla');
select is(
  pg_temp.inscribir('Menor Sin A4', '[]'::jsonb, pg_temp.salud()) ->> 'error',
  'salud_sin_consentimiento', 'y con la lista de casillas vacía');
select is((select count(*)::int from inscripciones.jugador) + (select count(*)::int from inscripciones.tutor)
        + (select count(*)::int from inscripciones.autorizacion_pendiente) + (select count(*)::int from inscripciones.correo_pendiente),
  0, 'no se guarda nada');

select is(pg_temp.inscribir('Menor Con Salud', pg_temp.casillas(true), pg_temp.salud()) ->> 'ok', 'true', 'con A4 se acepta');
select results_eq(
  $$ select a.salud ->> 'alergias', a.salud ->> 'lesiones' from inscripciones.autorizacion_pendiente a $$,
  $$ values ('dato-de-prueba-1', null::text) $$, 'la salud espera en autorizacion_pendiente');
select is((select count(*)::int from inscripciones.datos_salud), 0, 'pendiente: datos_salud sin ninguna fila (FR-089)');

select is(
  pg_temp.inscribir('Menor Sin Salud', pg_temp.casillas(false),
    '{"alergias": "   ", "lesiones": "", "enfermedad": null, "medicacion": null, "observaciones": "\n"}'::jsonb) ->> 'ok',
  'true', 'solo espacios cuenta como vacío: no exige A4');
select is(pg_temp.inscribir('Menor Json Nulo', pg_temp.casillas(false), 'null'::jsonb) ->> 'ok', 'true', 'ni un null de JSON');
select is(
  (select count(*)::int from inscripciones.autorizacion_pendiente a join inscripciones.jugador j on j.id = a.jugador_id
    where j.nombre_completo in ('Menor Sin Salud', 'Menor Json Nulo') and a.salud is null),
  2, 'y no se guarda salud');
select is(pg_temp.inscribir('Menor Con A4 Solo', pg_temp.casillas(true), null) ->> 'ok', 'true', 'A4 marcada sin salud no estorba');

-- El CHECK de autorizacion_pendiente ----------------------------------------------------------
select throws_ok(
  $$ update inscripciones.autorizacion_pendiente a set salud = pg_temp.salud()
       from inscripciones.jugador j where j.id = a.jugador_id and j.nombre_completo = 'Menor Sin Salud' $$,
  '23514', null, 'el CHECK impide salud sin A4 aunque se salte la RPC');

-- El disparador de datos_salud ----------------------------------------------------------------
select throws_ok(
  $$ insert into inscripciones.datos_salud (jugador_id, alergias)
     select id, 'dato-de-prueba-2' from inscripciones.jugador where nombre_completo = 'Menor Con Salud' $$,
  '23514', null, 'sin registro de autorización con A4 no se inserta, aunque se salte la RPC');
select is((select count(*)::int from inscripciones.datos_salud), 0, 'datos_salud sigue vacía');

select * from finish();
rollback;
