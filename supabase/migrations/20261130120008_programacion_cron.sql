-- Migración 8: Programación de pg_cron.
-- Spec 002 (inscripciones del torneo), data-model.md §9.

-- ---------------------------------------------------------------------------
-- purgar_intentos: cada 10 minutos (T037, research R5)
-- ---------------------------------------------------------------------------
-- `cron.schedule` con nombre reemplaza el trabajo si ya existe, así que la migración se puede
-- repetir sobre una base que ya lo tenga.
select cron.schedule('purgar_intentos', '*/10 * * * *', $$select public.purgar_intentos()$$);
