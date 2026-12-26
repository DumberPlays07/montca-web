# Implementation Plan: Actividades de Montca

**Branch**: `docs/spec-c-01-actividades` (implementación en `feat/c-01-actividades`) | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md) (4 historias, FR-001 a FR-027, SC-001 a SC-007), [constitución 2.1.1](../../.specify/memory/constitution.md), `docs/info-montca.md` y el prototipo que vio Pablo (rama `prototipo/c-01-actividades`).

## Summary

Una lista en `/activitats/`, tres páginas de actividad y la de Montca Rutes, en valenciano y castellano. Todo sale de un archivo YAML por actividad, que también leen Escoles i AMPA y el formulario de solicitudes.

**Enfoque** (justificado en [research.md](research.md)):

- Colección `actividades` de Astro, como `eventos`. El esquema vive en `src/lib/actividades/` para poder probarlo con `node --test` (R1).
- El formulario y su Function no pueden leer colecciones de Astro. Un generador lee los mismos YAML, los valida y escribe un JSON con el identificador y el nombre de las publicadas. Es el mismo sistema que el de los textos legales (R2).
- Las reglas entre actividades (repetidas, relacionadas que no existen) se comprueban en ese generador, que corre antes de las pruebas y del build (R3).
- Cada actividad publicada de la lista lleva dos enlaces separados: su página y «Demana pressupost» (R4).

## Technical Context

**Language/Version**: TypeScript (tsconfig estricto de Astro), Node ≥ 22.23.

**Primary Dependencies**: Astro 7.4.11 y `yaml` (desarrollo), ya instaladas. **Ninguna nueva.**

**Storage**: archivos YAML en `src/content/actividades/`. Ningún dato personal.

**Testing**: `node --test` para el esquema, el catálogo, las rutas y los textos; `scripts/actividades.dist-test.ts` sobre `dist/` después del build; repaso en Chrome a 180, 375, 1024 y 1280 px.

**Target Platform**: web estática en Netlify. Móvil primero, 375 px.

**Project Type**: web (Astro estático).

**Performance Goals**: páginas sin JavaScript propio.

**Constraints**: funcionan sin JavaScript; nada de terceros; solo datos del catálogo; el formulario puede estar apagado (spec 003, FR-016).

**Scale/Scope**: 7 actividades y 10 páginas (lista, tres actividades y rutas, por dos idiomas).

## Constitution Check

*GATE: antes de la fase 0 y otra vez tras el diseño.*

| Principio | Cómo se cumple | Estado |
|---|---|---|
| I. Móvil primero | Tres toques como máximo hasta el formulario, también por el mapa (SC-001). Se comprueba a 375 px. | ✅ |
| II. Valenciano y castellano | El esquema exige los dos idiomas. Los textos de interfaz van en `textos-actividades.ts`. | ✅ |
| III. No se inventan datos | Solo el catálogo de `info-montca.md`. Lo que falta se dice con una frase (FR-009). | ✅ |
| IV. Privacidad y menores | Las páginas no piden datos. | ✅ |
| V. Accesibilidad | Zonas de 44 px, enlaces con nombre propio, `alt` obligatorio en los dos idiomas. | ✅ |
| VI. Sencillez | Mismo sistema que los eventos. Ninguna librería. | ✅ |
| VII. Flujo | PR de la spec y PR de la implementación, contra `develop`. | ✅ |

**Tras el diseño**: sin cambios. Ninguna excepción que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/004-actividades/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/paginas-y-catalogo.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── content/actividades/*.yaml            # una por actividad (7)
├── content.config.ts                     # + colección actividades
├── lib/actividades/
│   ├── esquema.ts                        # reglas de un archivo
│   ├── catalogo.ts                       # reglas entre archivos y lista del formulario
│   ├── rutas.ts                          # a dónde lleva cada actividad
│   ├── precio.ts                         # frase del precio orientativo
│   ├── faltan.ts                         # frase de los datos que faltan
│   ├── metadatos-foto.ts                 # rechaza fotos que puedan llevar la ubicación
│   └── *.test.ts
├── lib/solicitudes/
│   ├── actividades.generated.json        # generado, no se sube
│   └── catalogo.ts                       # lee el JSON
├── components/actividades/
│   ├── PaginaActividades.astro
│   ├── PaginaActividad.astro
│   ├── FilaActividad.astro
│   └── textos-actividades.ts
├── components/PaginaEscoles.astro        # lee la colección
├── components/textos-escoles.ts          # pierde su copia
├── components/textos-proximament.ts      # sin Activitats ni Rutes
└── pages/{,es/}{activitats/index,activitats/[actividad],rutes/index}.astro, sitemap.xml.ts
scripts/actividades/generar-catalogo.ts
scripts/actividades.dist-test.ts
```

**Structure Decision**: la de los eventos y los textos legales: datos en `src/content`, lógica pura con pruebas en `src/lib`, componentes en `src/components/<zona>` y generador en `scripts/<zona>`.

## Estrategia de pruebas

1. **Esquema**: cada campo obligatorio ausente o en un solo idioma, categoría desconocida, precio a cero, foto sin `alt`, campo desconocido.
2. **Catálogo**: identificador repetido, orden repetido, relacionada inexistente, relacionada consigo misma, carpeta vacía. Los archivos reales cumplen.
3. **Rutas y textos**: destino por categoría e idioma; textos no vacíos en los dos.
4. **Formulario**: mismas siete opciones que antes, y ningún «Pròximament».
5. **`dist/`**: las 10 páginas, dos enlaces por actividad publicada, Montca Camp sin enlaces, destino de presupuesto con y sin formulario, sin peticiones a terceros, sin precios.
6. **A mano**: [quickstart.md](quickstart.md).

## Dependencia

El destino de «Demana pressupost» usa `enlaceSolicitud` y `formularioDisponible`, del PR #222. La implementación parte de la rama de esta spec con ese PR unido, así que se fusiona después de #215 y #222.

## Complexity Tracking

Sin violaciones de la constitución que justificar.
