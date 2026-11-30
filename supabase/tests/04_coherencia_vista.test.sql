-- pgTAP 04: la vista pública y la función interna aplican la misma regla de «abiertas».
-- public.plazas_por_categoria repite a mano la condición de
-- inscripciones.inscripciones_abiertas() (migración 7, comentario). Si alguien cambia
-- una y no la otra, este test falla.
begin;
select plan(6);

insert into inscripciones.torneo (id, nombre, ultimo_dia, cierre_automatico, cierre_efectivo, importe_centimos)
values ('torneo-coherencia', 'Prueba', date '2027-01-03', now() + interval '1 day', now() + interval '1 day', 1000);
insert into inscripciones.categoria_torneo (torneo, categoria, max_equipos, min_jugadores, max_jugadores)
values ('torneo-coherencia', 'cat-a', 4, 5, 10);

-- 1 a 2 · Abierta: no cerrada a mano y antes del cierre
update inscripciones.torneo
   set cerrada_a_mano = false, cierre_efectivo = now() + interval '1 day'
 where id = 'torneo-coherencia';
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  true, 'abierta: la vista dice true');
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  inscripciones.inscripciones_abiertas('torneo-coherencia'),
  'abierta: la vista y la función coinciden');

-- 3 a 4 · Cerrada a mano, con el cierre todavía en el futuro
update inscripciones.torneo set cerrada_a_mano = true where id = 'torneo-coherencia';
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  false, 'cerrada a mano: la vista dice false');
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  inscripciones.inscripciones_abiertas('torneo-coherencia'),
  'cerrada a mano: la vista y la función coinciden');

-- 5 a 6 · Cerrada por fecha: no cerrada a mano pero el cierre ya pasó
update inscripciones.torneo
   set cerrada_a_mano = false, cierre_efectivo = now() - interval '1 second'
 where id = 'torneo-coherencia';
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  false, 'cerrada por fecha: la vista dice false');
select is(
  (select inscripciones_abiertas from public.plazas_por_categoria where evento = 'torneo-coherencia'),
  inscripciones.inscripciones_abiertas('torneo-coherencia'),
  'cerrada por fecha: la vista y la función coinciden');

select * from finish();
rollback;
