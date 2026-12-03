-- Migración 2: Grupo B: datos de inscripción (se borran el 03/04/2027).
-- Spec 002 (inscripciones del torneo), data-model.md §4 y §9.
--
-- Todo cuelga de `equipo` o de `jugador` con ON DELETE CASCADE: borrar un equipo
-- borra todo lo suyo. Los grupos C y D (migración 3) no tienen claves foráneas
-- hacia aquí, para que este borrado no se lleve nada de ellos.

-- ---------------------------------------------------------------------------
-- equipo
-- ---------------------------------------------------------------------------
create table inscripciones.equipo (
  id                uuid primary key default gen_random_uuid(),
  torneo            text not null,
  categoria         text not null,
  nombre            text not null check (btrim(nombre) <> ''),
  nombre_norm       text not null check (btrim(nombre_norm) <> ''),
  codigo            char(6) not null check (codigo ~ '^[0-9]{6}$'),
  token_invitacion  text not null,
  token_gestion     text not null,
  contacto_correo   text not null,
  contacto_telefono text not null,
  idioma            inscripciones.idioma not null,
  clave_envio       uuid not null,
  creado_en         timestamptz not null default now(),
  foreign key (torneo, categoria)
    references inscripciones.categoria_torneo (torneo, categoria),
  constraint equipo_codigo_unico unique (codigo),
  constraint equipo_token_invitacion_unico unique (token_invitacion),
  constraint equipo_token_gestion_unico unique (token_gestion),
  constraint equipo_clave_envio_unica unique (clave_envio),
  constraint equipo_nombre_unico unique (torneo, nombre_norm),
  constraint equipo_tokens_distintos check (token_invitacion <> token_gestion)
);

-- La categoría la fija el capitán y no cambia nunca (data-model §4).
create function inscripciones.equipo_categoria_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.torneo is distinct from old.torneo
     or new.categoria is distinct from old.categoria then
    raise exception 'La categoría de un equipo no se puede cambiar'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger equipo_categoria_inmutable
  before update on inscripciones.equipo
  for each row execute function inscripciones.equipo_categoria_inmutable();

-- ---------------------------------------------------------------------------
-- jugador
-- ---------------------------------------------------------------------------
create table inscripciones.jugador (
  id                           uuid primary key default gen_random_uuid(),
  equipo_id                    uuid not null
                                 references inscripciones.equipo (id) on delete cascade,
  -- Desnormalizado para poder hacer únicos los índices por torneo.
  torneo                       text not null references inscripciones.torneo (id),
  nombre_completo              text not null check (btrim(nombre_completo) <> ''),
  fecha_nacimiento             date not null,
  identidad_norm               text not null check (btrim(identidad_norm) <> ''),
  -- Correo y teléfono: solo juvenil/sénior. Nulos en infantil/cadete.
  correo                       text,
  telefono                     text,
  correo_norm                  text,
  contacto_emergencia_nombre   text,
  contacto_emergencia_telefono text,
  es_capitan                   boolean not null default false,
  estado                       inscripciones.estado_jugador not null,
  -- «Lista de quién no puede salir en fotos» (T5, FR-108): los false inscritos.
  imagen_aceptada              boolean not null default false,
  confirmacion_enviada_en      timestamptz,
  idioma                       inscripciones.idioma not null,
  clave_envio                  uuid not null,
  creado_en                    timestamptz not null default now(),
  pagado_en                    timestamptz,
  -- Sin FK: se puede borrar el usuario de Auth sin tocar el historial.
  pagado_por                   uuid,
  constraint jugador_clave_envio_unica unique (clave_envio),
  check ((correo is null) = (correo_norm is null))
);

-- «Mismo jugador en otro equipo» (FR-004): los menores pendientes no cuentan (FR-103).
create unique index jugador_identidad_inscrito_unica
  on inscripciones.jugador (torneo, identidad_norm)
  where estado <> 'pendiente_verificacion';

-- Como mucho una inscripción pendiente por menor. La sustitución borra la anterior
-- antes de insertar, así que este índice solo salta ante un error de programación.
create unique index jugador_identidad_pendiente_unica
  on inscripciones.jugador (torneo, identidad_norm)
  where estado = 'pendiente_verificacion';

-- Misma persona por correo en juvenil/sénior (research O4).
create unique index jugador_correo_unico
  on inscripciones.jugador (torneo, correo_norm)
  where correo_norm is not null;

create index jugador_equipo_estado_idx
  on inscripciones.jugador (equipo_id, estado);

-- La fecha de nacimiento tiene que caer dentro de los años de la categoría del
-- equipo, y el torneo del jugador tiene que ser el del equipo.
create function inscripciones.jugador_validar_categoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_equipo_torneo text;
  v_desde         integer;
  v_hasta         integer;
  v_anio          integer := extract(year from new.fecha_nacimiento)::integer;
begin
  select e.torneo, c.anio_nacimiento_desde, c.anio_nacimiento_hasta
    into v_equipo_torneo, v_desde, v_hasta
    from inscripciones.equipo e
    join inscripciones.categoria_torneo c
      on c.torneo = e.torneo and c.categoria = e.categoria
   where e.id = new.equipo_id;

  if v_equipo_torneo is distinct from new.torneo then
    raise exception 'El torneo del jugador no es el de su equipo'
      using errcode = '23514';
  end if;
  if (v_desde is not null and v_anio < v_desde)
     or (v_hasta is not null and v_anio > v_hasta) then
    raise exception 'La fecha de nacimiento está fuera de los años de la categoría'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger jugador_validar_categoria
  before insert or update of equipo_id, torneo, fecha_nacimiento on inscripciones.jugador
  for each row execute function inscripciones.jugador_validar_categoria();

-- Un menor no pasa a inscrito ni a pagado sin su registro de autorización
-- (constitución IV, SC-005). Es menor quien tiene una fila en `tutor` (una por menor,
-- data-model §4): está en otra tabla, así que el mismo UPDATE que cambia el estado no
-- puede quitarla, como sí podría poner un correo en la fila nueva. Al insertar aún no
-- hay tutor (va después, por la clave foránea): ahí vale la falta de correo propio.
-- La tabla registro_autorizacion se crea en la migración 3; la función se resuelve al
-- ejecutarse, no al crearse.
create function inscripciones.jugador_menor_exige_autorizacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado <> 'pendiente_verificacion'
     and (new.correo is null
          or exists (select 1 from inscripciones.tutor t where t.jugador_id = new.id)) then
    if not exists (
      select 1 from inscripciones.registro_autorizacion r
       where r.jugador_id = new.id
    ) then
      raise exception 'Un menor no puede quedar inscrito sin su registro de autorización'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger jugador_menor_exige_autorizacion
  before insert or update of estado on inscripciones.jugador
  for each row execute function inscripciones.jugador_menor_exige_autorizacion();

-- ---------------------------------------------------------------------------
-- tutor (una fila por menor)
-- ---------------------------------------------------------------------------
create table inscripciones.tutor (
  jugador_id         uuid primary key
                       references inscripciones.jugador (id) on delete cascade,
  nombre_completo    text not null check (btrim(nombre_completo) <> ''),
  -- Normalizado en mayúsculas y validado por la Function. Solo vive aquí (T3).
  dni                text not null check (btrim(dni) <> ''),
  fecha_nacimiento   date not null
                       check (fecha_nacimiento <= (current_date - interval '18 years')::date),
  correo             text not null,
  telefono           text not null,
  relacion           text not null check (relacion in ('padre', 'madre', 'tutor_legal')),
  contacto2_nombre   text,
  contacto2_telefono text,
  contacto2_relacion text,
  -- Segundo contacto: los tres datos juntos o ninguno.
  check (num_nonnulls(contacto2_nombre, contacto2_telefono, contacto2_relacion) in (0, 3))
);

-- ---------------------------------------------------------------------------
-- datos_salud (solo menores ya verificados)
-- ---------------------------------------------------------------------------
create table inscripciones.datos_salud (
  jugador_id    uuid primary key
                  references inscripciones.jugador (id) on delete cascade,
  alergias      text,
  lesiones      text,
  enfermedad    text,
  medicacion    text,
  observaciones text,
  -- Si no hay nada que guardar, no hay fila (FR-040).
  check (num_nonnulls(alergias, lesiones, enfermedad, medicacion, observaciones) >= 1)
);

-- Solo se inserta si el registro de autorización del jugador tiene A4 marcada.
-- `casillas` es un array JSON con un objeto por casilla (data-model §5).
create function inscripciones.datos_salud_exige_a4()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from inscripciones.registro_autorizacion r
     where r.jugador_id = new.jugador_id
       and jsonb_path_exists(
             r.casillas,
             '$[*] ? (@.codigo == "A4" && @.aceptada == true)')
  ) then
    raise exception 'Los datos de salud exigen el registro de autorización con A4 aceptada'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger datos_salud_exige_a4
  before insert on inscripciones.datos_salud
  for each row execute function inscripciones.datos_salud_exige_a4();

-- ---------------------------------------------------------------------------
-- verificacion (una viva por menor; hash del código, nunca el código)
-- ---------------------------------------------------------------------------
create table inscripciones.verificacion (
  jugador_id              uuid primary key
                            references inscripciones.jugador (id) on delete cascade,
  token_reanudacion       text not null unique,
  codigo_hash             text not null,
  -- Primer envío de código (no cambia al reenviar). Las 24 h y 48 h cuentan desde
  -- jugador.creado_en, no desde aquí (FR-049, FR-050).
  enviado_en              timestamptz not null default now(),
  -- Último envío: límite de 1 por minuto y caducidad de 30 min.
  ultimo_envio_en         timestamptz not null default now(),
  caduca_en               timestamptz not null,
  intentos                integer not null default 0 check (intentos between 0 and 5),
  anulado_en              timestamptz,
  codigos_enviados        integer not null default 1 check (codigos_enviados between 1 and 5),
  intentos_totales        integer not null default 0 check (intentos_totales between 0 and 25),
  bloqueada_en            timestamptz,
  recordatorio_enviado_en timestamptz
);

-- ---------------------------------------------------------------------------
-- autorizacion_pendiente (lo enviado por un tutor que todavía no ha verificado)
-- ---------------------------------------------------------------------------
create table inscripciones.autorizacion_pendiente (
  jugador_id         uuid primary key
                       references inscripciones.jugador (id) on delete cascade,
  -- Las siete casillas A1 a A7, marcadas o no:
  -- {codigo, id_texto, idioma, texto, sha256, obligatoria, aceptada, en}
  casillas           jsonb not null check (jsonb_typeof(casillas) = 'array'),
  version_privacidad text not null check (btrim(version_privacidad) <> ''),
  -- Los cinco campos de salud, o nulo si no se rellenó ninguno.
  salud              jsonb,
  -- La salud solo puede tener valor si A4 está aceptada.
  check (salud is null
         or jsonb_path_exists(casillas, '$[*] ? (@.codigo == "A4" && @.aceptada == true)'))
);

-- ---------------------------------------------------------------------------
-- jugador_consentimiento (prueba de los adultos, FR-056)
-- ---------------------------------------------------------------------------
create table inscripciones.jugador_consentimiento (
  id          uuid primary key default gen_random_uuid(),
  jugador_id  uuid not null
                references inscripciones.jugador (id) on delete cascade,
  codigo      text not null check (codigo in
                ('normas', 'aptitud', 'proteccion_datos', 'imagen', 'info_actividades')),
  id_texto    text not null,
  idioma      inscripciones.idioma not null,
  texto       text not null,
  sha256      text not null,
  obligatoria boolean not null,
  aceptada    boolean not null,
  en          timestamptz not null default now(),
  unique (jugador_id, codigo)
);

-- ---------------------------------------------------------------------------
-- pago_historial (solo se inserta: cada marcar y desmarcar, FR-066)
-- ---------------------------------------------------------------------------
create table inscripciones.pago_historial (
  id            uuid primary key default gen_random_uuid(),
  jugador_id    uuid not null
                  references inscripciones.jugador (id) on delete cascade,
  pagado        boolean not null,
  webmaster_id  uuid not null,
  en            timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- correo_pendiente (cola de correos, sin ningún dato personal: research R7)
-- ---------------------------------------------------------------------------
create table inscripciones.correo_pendiente (
  id                 uuid primary key default gen_random_uuid(),
  tipo               inscripciones.tipo_correo not null,
  equipo_id          uuid references inscripciones.equipo (id) on delete cascade,
  jugador_id         uuid references inscripciones.jugador (id) on delete cascade,
  estado             inscripciones.estado_correo not null default 'pendiente',
  intentos           integer not null default 0 check (intentos >= 0),
  proximo_intento_en timestamptz not null default now(),
  -- La reserva evita que el reintento pise un envío en curso.
  reservado_hasta    timestamptz,
  -- Código del proveedor, sin texto libre.
  error              text,
  creado_en          timestamptz not null default now(),
  enviado_en         timestamptz,
  -- Exactamente una de las dos.
  check (num_nonnulls(equipo_id, jugador_id) = 1)
);

create index correo_pendiente_cola_idx
  on inscripciones.correo_pendiente (proximo_intento_en)
  where estado <> 'enviado';

-- ---------------------------------------------------------------------------
-- RLS activada sin políticas (los permisos ya están cerrados por defecto)
-- ---------------------------------------------------------------------------
alter table inscripciones.equipo                  enable row level security;
alter table inscripciones.jugador                 enable row level security;
alter table inscripciones.tutor                   enable row level security;
alter table inscripciones.datos_salud             enable row level security;
alter table inscripciones.verificacion            enable row level security;
alter table inscripciones.autorizacion_pendiente  enable row level security;
alter table inscripciones.jugador_consentimiento  enable row level security;
alter table inscripciones.pago_historial          enable row level security;
alter table inscripciones.correo_pendiente        enable row level security;

revoke all on all tables in schema inscripciones from anon, authenticated;
