---

description: "Tareas de la spec 004: actividades de Montca"
---

# Tasks: Actividades de Montca

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: sí. El proyecto exige pruebas en verde antes de cada PR. Cada prueba se escribe antes que su código.

**Organización**: por historia. Todo lo hace Pablo con Claude Code. Los textos nuevos en valenciano los revisa Saúl o Montca (S-4). El formulario y su catálogo son zona de Saúl: el PR lo dice.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Crear `feat/c-01-actividades` desde la rama de la spec y unir la del PR #222 (`src/lib/solicitudes/disponible.ts`)
- [ ] T002 Añadir `generar:actividades` a `package.json` y a `prebuild`, `test` y `test:e2e`; `scripts/actividades.dist-test.ts` a `postbuild`; `src/lib/solicitudes/actividades.generated.json` a `.gitignore`
- [ ] T003 [P] Añadir `src/components/actividades` a `ARCHIVOS_DE_TEXTOS` en `scripts/comprobar-textos-pendientes.ts`

---

## Phase 2: Foundational

**⚠️ Bloquea todas las historias.**

- [ ] T004 [P] Prueba `src/lib/actividades/esquema.test.ts`: los campos y reglas de data-model §1, uno a uno; textos en un solo idioma o vacíos; campo desconocido; `grupo` obligatorio salvo en `repte`; `temas` obligatorio en `rutes`; `importeCentimos` entero positivo; foto sin `alt` en un idioma, con un error que dice qué foto
- [ ] T005 Esquema `esquemaActividad(imagen)` en `src/lib/actividades/esquema.ts`, con `astro/zod`
- [ ] T006 [P] Prueba `src/lib/actividades/catalogo.test.ts`: identificador u orden repetido; relacionada que no existe o que es ella misma; `activitats` o `rutes` sin relacionadas; categoría publicada sin destino; carpeta vacía; los archivos reales cumplen y salen en el orden de la spec
- [ ] T007 `comprobarActividades` y `catalogoFormulario` en `src/lib/actividades/catalogo.ts`
- [ ] T008 Los 7 archivos de `src/content/actividades/`, solo con datos de `docs/info-montca.md`: `scape-room-castell`, `ultim-refugi`, `dia-de-campament`, `rutes`, `sports`, `repte-5-cims` y `camp`
- [ ] T009 Generador `scripts/actividades/generar-catalogo.ts`: valida y escribe `actividades.generated.json`; si algo falla, no escribe y dice el archivo y el campo
- [ ] T010 Colección `actividades` en `src/content.config.ts`
- [ ] T011 [P] Prueba y código de `rutaActividad` en `src/lib/actividades/rutas.ts` (data-model §2)
- [ ] T012 [P] Textos de interfaz en `src/components/actividades/textos-actividades.ts`, en los dos idiomas y de tú

**Checkpoint**: datos validados y catálogo generado.

---

## Phase 3: User Story 1 - Saber qué es una actividad y pedirla (Priority: P1) 🎯 MVP

**Goal**: página de las tres actividades y de Montca Rutes, con las dos vías.

**Independent Test**: abrir las cuatro a 375 px en los dos idiomas: están los datos del catálogo y las dos acciones, y ningún dato que Montca no haya dado.

- [ ] T013 [P] [US1] Prueba y código de la frase de lo que falta (`src/lib/actividades/faltan.ts`): nombra solo lo que falta entre precio, duración y punto de encuentro; con todo, no sale (FR-009)
- [ ] T014 [US1] `src/components/actividades/FilaActividad.astro` (solo el enlace a la página) y `src/components/actividades/PaginaActividad.astro`: volver, nombre, descripción, público y grupo, las dos vías del mismo tamaño (FR-013 a FR-016), lo que falta, `recorrido`, `temas` (FR-019), relacionadas, agenda y contacto (FR-017)
- [ ] T015 [US1] Páginas `src/pages/activitats/[actividad].astro`, `src/pages/rutes/index.astro` y sus versiones en `src/pages/es/`; `rutas` sale de `src/components/textos-proximament.ts` y de `src/lib/proximament.test.ts`
- [ ] T016 [US1] Rutas con parámetros en `src/pages/sitemap.xml.ts` (FR-026)
- [ ] T017 [US1] `scripts/actividades.dist-test.ts`: las 8 páginas con su título, descripción y datos; WhatsApp nombra la actividad; presupuesto con y sin formulario; sin precios, títulos ni seguros, sin Google Forms y sin recursos de otros dominios (FR-008, FR-011, FR-015, FR-027)

**Checkpoint**: MVP.

---

## Phase 4: User Story 2 - Ver todo lo que hace Montca y elegir (Priority: P1)

**Goal**: la lista, con dos enlaces por actividad publicada.

**Independent Test**: en `/activitats/` y `/es/activitats/` salen las siete en orden, cada una lleva a su sitio y todas menos Montca Camp llevan «Demana pressupost».

- [ ] T018 [US2] En `src/components/actividades/FilaActividad.astro`, «Demana pressupost» aparte del enlace a la página, con el nombre de la actividad para lector de pantalla; sin enlaces en «Pròximament» (FR-021)
- [ ] T019 [US2] `src/components/actividades/PaginaActividades.astro` por formatos (FR-020) y páginas `src/pages/activitats/index.astro` y `src/pages/es/activitats/index.astro`; `actividades` sale de `src/components/textos-proximament.ts`
- [ ] T020 [US2] Ampliar `scripts/actividades.dist-test.ts`: orden, destinos de FR-022, dos enlaces por actividad publicada, ninguno en Montca Camp, nombres accesibles distintos y los tres toques desde la barra y el mapa (SC-001)

**Checkpoint**: la barra inferior y el mapa llegan al formulario en tres toques.

---

## Phase 5: User Story 3 - Cambiar una actividad sin tocar código (Priority: P2)

**Goal**: Escoles y el formulario leen los mismos datos, y los campos opcionales salen al rellenarlos.

**Independent Test**: con una actividad de prueba, añadir precio, duración y foto y verlos en su página; quitar un `alt` y ver que no se construye.

- [ ] T021 [US3] `src/lib/solicitudes/catalogo.ts` lee `actividades.generated.json` y añade «No ho sé / altra»; actualizar `src/lib/solicitudes/catalogo.test.ts` sin cambiar las siete opciones
- [ ] T022 [US3] `src/components/PaginaEscoles.astro` lee la colección (`activitats`, `rutes` y `sports` publicadas); quitar la copia de `src/components/textos-escoles.ts`
- [ ] T023 [P] [US3] Prueba y código de `src/lib/actividades/precio.ts`: «orientatiu» y por persona o por grupo, en los dos idiomas (FR-010)
- [ ] T024 [US3] En `src/components/actividades/PaginaActividad.astro`: precio, duración, lugar, qué incluye, qué llevar y fotos con `Foto.astro`; la primera foto es la imagen para compartir (FR-026)
- [ ] T025 [US3] En `scripts/actividades.dist-test.ts`: Escoles y el formulario muestran los mismos nombres y grupos que los YAML

---

## Phase 6: User Story 4 - Llegar al punto de encuentro (Priority: P3)

**Goal**: «Com arribar» cuando haya punto de encuentro.

**Independent Test**: con una actividad de prueba que lo tenga, el enlace abre Google Maps en ese punto y la página no carga nada de Google.

- [ ] T026 [US4] En `src/components/actividades/PaginaActividad.astro`: `ComArribar.astro` con `puntoEncuentro`; sin él, nada (FR-018)

---

## Phase 7: Polish

- [ ] T027 Comprobar US3 y US4 con datos de prueba en una copia temporal, que no se sube. Mirar que la foto que sale en `dist/` no lleva datos de ubicación (FR-025)
- [ ] T028 `/impeccable audit` de las 10 páginas y repaso de [quickstart.md](quickstart.md) en Chrome a 180, 375, 1024 y 1280 px, con teclado y sin JavaScript. Cotejar cada dato con `docs/info-montca.md` (SC-003)
- [ ] T029 Poner al día `docs/tareas.md` (C-01) y `docs/decisiones.md` (dónde viven los datos de las actividades)

---

## Dependencies & Execution Order

- Fase 1 → fase 2 → historias.
- US1 y US2 usan la fase 2. US2 añade el segundo enlace a la fila de T014.
- US3 completa la página de US1; T021 y T022 no dependen de ella.
- US4 depende de T014.

## Parallel Example

T004, T006, T011 y T012 van en archivos distintos. También T013 y T023.

## Implementation Strategy

1. MVP: fases 1 a 3. Las páginas existen y se pueden pedir.
2. US2: la lista. Con ella se cumple SC-001.
3. US3 y US4: un solo sitio para los datos y campos opcionales.
4. Repaso y PR.

SC-002 (cinco personas que no conocen Montca) no se puede comprobar con código: queda para Pablo antes de publicar.
