-- Migración 1: Esquema, tipos y grupo A (configuración). Privilegios cerrados.
-- Spec 002 (inscripciones del torneo), data-model.md §2, §3 y §9.

-- pgcrypto va en el esquema `extensions` de Supabase: las funciones se llaman
-- como extensions.gen_random_bytes() porque las RPC usan search_path vacío.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Privilegios por defecto cerrados.
-- Supabase da por defecto a anon y authenticated acceso a lo nuevo de `public`
-- y Postgres da EXECUTE a PUBLIC en toda función nueva. Aquí se quita todo: la
-- única excepción pública es la vista de la migración 7, con su GRANT explícito.
-- ---------------------------------------------------------------------------
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
alter default privileges for role postgres
  revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- Esquema `inscripciones`: PostgREST no lo expone (ver [api] de config.toml).
-- ---------------------------------------------------------------------------
create schema inscripciones;
revoke all on schema inscripciones from public, anon, authenticated;
grant usage on schema inscripciones to service_role;

-- service_role (la clave del servidor) puede tocar las tablas: así la protección
-- de los registros conservados la da el disparador de inmutabilidad y no la falta
-- de permisos (FR-054). anon y authenticated no reciben nada.
alter default privileges for role postgres in schema inscripciones
  grant all on tables to service_role;
alter default privileges for role postgres in schema inscripciones
  grant all on sequences to service_role;

-- ---------------------------------------------------------------------------
-- Tipos (data-model §2). `estado_equipo` no se guarda: lo calcula una función.
-- ---------------------------------------------------------------------------
create type inscripciones.estado_jugador as enum (
  'pendiente_verificacion', 'inscrito_pendiente_pago', 'pagado'
);

-- El aviso de borrado no pasa por la cola de correos (tabla aviso_borrado).
create type inscripciones.tipo_correo as enum (
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'
);

create type inscripciones.estado_correo as enum ('pendiente', 'enviado', 'fallido');

-- Las marcas de pago no van aquí: solo en pago_historial (FR-071).
create type inscripciones.accion_admin as enum (
  'abrir_inscripciones',
  'cerrar_inscripciones',
  'renombrar_equipo',
  'sacar_jugador',
  'borrar_equipo',
  'reenviar_correo',
  'borrar_datos_inscripcion',
  'borrar_registros_autorizacion'
);

create type inscripciones.idioma as enum ('ca', 'es');

-- ---------------------------------------------------------------------------
-- Grupo A · Configuración (no se borra con el torneo)
-- ---------------------------------------------------------------------------
create table inscripciones.torneo (
  id                text primary key,
  nombre            text not null check (btrim(nombre) <> ''),
  ultimo_dia        date not null,
  cierre_automatico timestamptz not null,
  cierre_efectivo   timestamptz not null,
  -- La base nace cerrada: un webmaster abre con el botón de HU-16 (research R3).
  cerrada_a_mano    boolean not null default true,
  importe_centimos  integer not null check (importe_centimos >= 0),
  actualizado_en    timestamptz not null default now()
);

create table inscripciones.categoria_torneo (
  torneo                text not null references inscripciones.torneo (id) on update cascade,
  categoria             text not null check (btrim(categoria) <> ''),
  max_equipos           integer not null check (max_equipos > 0),
  min_jugadores         integer not null check (min_jugadores > 0),
  max_jugadores         integer not null,
  anio_nacimiento_desde integer,
  anio_nacimiento_hasta integer,
  primary key (torneo, categoria),
  check (max_jugadores >= min_jugadores),
  check (anio_nacimiento_desde is null or anio_nacimiento_hasta is null
         or anio_nacimiento_desde <= anio_nacimiento_hasta)
);

-- Lista de permitidos: estar en Supabase Auth no basta para entrar al panel.
create table inscripciones.webmaster (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  alta_en    timestamptz not null default now()
);

-- Vacía hasta que Montca dé la lista (research O1).
create table inscripciones.termino_prohibido (
  termino_norm text primary key check (btrim(termino_norm) <> ''),
  modo         text not null check (modo in ('palabra', 'contiene'))
);

-- RLS activada sin ninguna política: nadie que no sea el dueño o service_role lee.
alter table inscripciones.torneo            enable row level security;
alter table inscripciones.categoria_torneo  enable row level security;
alter table inscripciones.webmaster         enable row level security;
alter table inscripciones.termino_prohibido enable row level security;
