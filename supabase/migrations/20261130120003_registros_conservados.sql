-- Migración 3: Grupos C y D y tablas técnicas.
-- Spec 002 (inscripciones del torneo), data-model.md §5, §6, §7 y §9.
--
-- Ninguna de estas tablas tiene clave foránea hacia el grupo A ni el B (salvo
-- verificacion_cerrada → equipo, que es la excepción documentada de FR-104), para que
-- el borrado del 03/04/2027 no se lleve por delante lo que se conserva más tiempo.

-- ---------------------------------------------------------------------------
-- Inmutabilidad (FR-054)
--
-- Los registros de grupo C no admiten UPDATE, DELETE ni TRUNCATE ni con la clave del
-- servidor. Solo los borra su RPC de borrado (migración 5), que activa un interruptor
-- local de la transacción. El interruptor solo vale si quien lo usa es el dueño de la
-- base: service_role puede intentar activarlo y no sirve de nada.
-- La función NO es SECURITY DEFINER a propósito: así current_user es el rol de quien
-- ejecuta la sentencia y no el del dueño de la función.
-- ---------------------------------------------------------------------------
create function inscripciones.registro_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'postgres'
     and coalesce(current_setting('inscripciones.permitir_borrado', true), '') = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return null;
  end if;
  raise exception 'La tabla % es un registro conservado: no admite % (FR-054)',
    tg_table_name, tg_op
    using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- Grupo C · Registros conservados hasta el 03/01/2028
-- ---------------------------------------------------------------------------
create table inscripciones.registro_autorizacion (
  id                       uuid primary key default gen_random_uuid(),
  -- Texto sin FK: el torneo y el equipo pueden dejar de existir.
  torneo                   text not null,
  -- Sin FK: el jugador se borra el 03/04/2027 y el registro sigue. Solo sirve para
  -- que los disparadores de jugador y datos_salud encuentren el registro de su menor
  -- en la misma transacción. No es un dato personal.
  jugador_id               uuid not null,
  tutor_nombre             text not null,
  -- Sin el DNI: solo está en `tutor` y se borra el 03/04/2027.
  tutor_correo_verificado  text not null,
  menor_nombre             text not null,
  menor_fecha_nacimiento   date not null,
  equipo_nombre            text not null,
  categoria                text not null,
  autorizado_en            timestamptz not null,
  version_privacidad       text not null,
  -- Array con las siete casillas A1 a A7, marcadas o no, con su texto exacto.
  casillas                 jsonb not null check (jsonb_typeof(casillas) = 'array'),
  -- Si se dieron datos de salud; nunca su contenido.
  salud_declarada          boolean not null,
  verificacion_enviada_en  timestamptz not null,
  verificada_en            timestamptz not null,
  verificacion_intentos    integer not null check (verificacion_intentos >= 0),
  constraint registro_autorizacion_jugador_unico unique (jugador_id)
);

create trigger registro_autorizacion_inmutable
  before update or delete on inscripciones.registro_autorizacion
  for each row execute function inscripciones.registro_inmutable();
create trigger registro_autorizacion_sin_truncate
  before truncate on inscripciones.registro_autorizacion
  for each statement execute function inscripciones.registro_inmutable();

create table inscripciones.registro_administracion (
  id            uuid primary key default gen_random_uuid(),
  torneo        text not null,
  accion        inscripciones.accion_admin not null,
  webmaster_id  uuid not null,
  en            timestamptz not null default now(),
  -- Solo identificadores: nunca nombres de personas ni datos borrados.
  detalle       jsonb not null default '{}'::jsonb
);

create trigger registro_administracion_inmutable
  before update or delete on inscripciones.registro_administracion
  for each row execute function inscripciones.registro_inmutable();
create trigger registro_administracion_sin_truncate
  before truncate on inscripciones.registro_administracion
  for each statement execute function inscripciones.registro_inmutable();

-- ---------------------------------------------------------------------------
-- Grupo D · Listas con otra vida (sin FK: sobreviven al borrado del 03/04/2027)
-- ---------------------------------------------------------------------------
create table inscripciones.consentimiento_imagen (
  id               uuid primary key default gen_random_uuid(),
  torneo           text not null,
  persona_nombre   text not null,
  contacto_correo  text not null,
  es_menor         boolean not null,
  id_texto         text not null,
  aceptado_en      timestamptz not null default now()
);

create table inscripciones.lista_futuras_actividades (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  correo       text not null,
  idioma       inscripciones.idioma not null,
  id_texto     text not null,
  aceptado_en  timestamptz not null default now(),
  token_baja   text not null unique
);

-- ---------------------------------------------------------------------------
-- Tablas técnicas
-- ---------------------------------------------------------------------------
-- Contador por IP (siempre su HMAC, nunca la IP) y acción. Ventanas de 10 min o 1 h
-- según la acción (data-model §7); `purgar_intentos` borra lo de más de 2 horas.
create table inscripciones.intento_acceso (
  ip_hash   text not null,
  accion    text not null check (accion in (
              'codigo_equipo', 'estado_verificacion', 'recuperar_gestion',
              'crear_equipo', 'formulario_tutor', 'verificar_codigo',
              'reenviar_codigo', 'sesion_admin')),
  ventana   timestamptz not null,
  contador  integer not null default 0 check (contador >= 0),
  primary key (ip_hash, accion, ventana)
);

create index intento_acceso_ventana_idx on inscripciones.intento_acceso (ventana);

-- Marca que el aviso del día de la fecha de borrado ya salió (FR-081).
create table inscripciones.aviso_borrado (
  torneo      text not null,
  tipo        text not null check (tipo in ('inscripciones', 'registros')),
  enviado_en  timestamptz not null default now(),
  primary key (torneo, tipo)
);

-- Rastro mínimo de un enlace de verificación que ya no está vivo (FR-104), para que
-- la pantalla diga qué pasó. NINGUNA columna de personas: ni el menor, ni el tutor, ni
-- su correo, ni jugador_id.
create table inscripciones.verificacion_cerrada (
  token_reanudacion  text primary key,
  equipo_id          uuid not null
                       references inscripciones.equipo (id) on delete cascade,
  motivo             text not null check (motivo in ('caducado', 'sustituido', 'verificado')),
  cerrado_en         timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS activada sin políticas y permisos cerrados
-- ---------------------------------------------------------------------------
alter table inscripciones.registro_autorizacion      enable row level security;
alter table inscripciones.registro_administracion    enable row level security;
alter table inscripciones.consentimiento_imagen      enable row level security;
alter table inscripciones.lista_futuras_actividades  enable row level security;
alter table inscripciones.intento_acceso             enable row level security;
alter table inscripciones.aviso_borrado              enable row level security;
alter table inscripciones.verificacion_cerrada       enable row level security;

revoke all on all tables in schema inscripciones from anon, authenticated;
