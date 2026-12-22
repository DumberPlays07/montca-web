# Implementation Plan: Formulario de solicitudes con CRM

**Branch**: `docs/spec-003-solicitudes` (implementación en `feat/c03-solicitudes`) | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md) (8 historias, FR-001 a FR-061, SC-001 a SC-008), [diseno.md](diseno.md) (brief de `/impeccable shape`, aprobado), [constitución 2.1.1](../../.specify/memory/constitution.md), [`docs/legal/tratamientos.md`](../../docs/legal/tratamientos.md) (T1) y [`docs/legal/capas-formularios.md`](../../docs/legal/capas-formularios.md) (apartado 1).

## Summary

Formulario de solicitudes en Contacte → Function de Netlify `/api/solicitud` → aplicación web de Apps Script en la cuenta de Montca → fila en un Sheet que hace de CRM, aviso a Montca y respuesta automática.

**Enfoque** (justificado en [research.md](research.md)):

- La web sigue **estática**. El formulario es HTML normal que envía a `/api/solicitud`; un script pequeño muestra u oculta campos, valida en línea y envía con `fetch`. Con y sin JavaScript se acaba en las mismas páginas de agradecimiento o error (R1).
- **Una Function propia**, `netlify/functions/solicitud.mts`, separada de la de inscripciones (que deja de atender `/api/solicitud`). La lógica vive en `src/lib/solicitudes/`, sin Netlify, con pruebas (R2).
- **La Function valida y filtra; el Apps Script guarda y envía.** La Function calcula el *hash* de la IP con `IP_HASH_PEPPER` y lo manda con el secreto; el script cuenta los intentos en `CacheService`, guarda la fila y envía los correos, en ese orden (R3, R4, R5).
- **El Apps Script se escribe en JavaScript plano, sin módulos**, en tres archivos que se pegan tal cual en el editor (`Logica.js`, `Textos.js` y `Codigo.js`, más `appsscript.json`). `Logica.js` y `Textos.js` no llaman a Google y se prueban con `node --test` cargándolos en un contexto `vm`; `Codigo.js` es la capa fina y se prueba a mano con la guía (R6, D18).
- **Un solo catálogo** de tipos y actividades (`src/lib/solicitudes/catalogo.ts`) para el formulario y la Function. La Function manda al script el tipo como identificador y la actividad ya con su nombre, así que el script no repite el catálogo (R7).
- **El recuadro legal sale del generador de textos legales**, que pasa a leer también el apartado 1 de `capas-formularios.md` (`capa-solicitudes`, con su casilla). Ningún texto legal se escribe en el componente (R8).
- **El Sheet se prepara con código** (`prepararHoja`): cabecera, desplegables, colores, vistas de filtro (servicio avanzado de Sheets, activado por el manifiesto) y la pestaña «Resum» con fórmulas (R9).

## Technical Context

**Language/Version**: TypeScript (tsconfig estricto de Astro) y Node ≥ 22.23 para la web y la Function. JavaScript (V8 de Apps Script, sin módulos) para el script.

**Primary Dependencies**: Astro 7.4.11 (ya instalado). **Ninguna librería nueva.** En Apps Script, solo servicios de Google (`SpreadsheetApp`, `MailApp`, `CacheService`, `LockService`, `PropertiesService`, `ScriptApp`) y el servicio avanzado de Sheets v4 para las vistas de filtro, que viene con la cuenta y se activa en `appsscript.json`.

**Storage**: Google Sheet de la cuenta de Montca (CRM). Nada en Supabase. El contador de intentos, en `CacheService` (se borra solo).

**Testing**: `node --test` para `src/lib/solicitudes/*.test.ts` y `apps-script/solicitudes/*.test.ts` (se añade el patrón a `npm test`). Prueba posterior al build sobre `dist/` para las páginas (`noindex`, el formulario sin JavaScript, los textos de usted). La capa de Google, a mano con la [guía](../../docs/guia-solicitudes-apps-script.md) y el [quickstart](quickstart.md).

**Target Platform**: web estática + Netlify Functions (EE. UU., Ohio) + Apps Script (Google, EE. UU.). Móvil primero, 375 px.

**Project Type**: web (Astro estático + Function + Apps Script).

**Performance Goals**: el envío completo (Function + Apps Script + dos correos) en unos 3–5 s; la Function corta a los 8 s (R5). El JavaScript del formulario, pequeño y sin dependencias.

**Constraints**:
- 0 € (constitución VI): Netlify gratuito, cuenta gratuita de Google. La cuota diaria de correos de Apps Script en una cuenta de consumo es limitada; por eso la fila va primero (D13).
- Repositorio público: la URL del Apps Script y el secreto solo en variables de Netlify (`SOLICITUDES_APPS_SCRIPT_URL`, `SOLICITUDES_SECRETO`) y en las propiedades del script (`SECRETO`, `CORREOS_AVISO`, `RESPONSABLES`).
- El Apps Script no puede leer las cabeceras de la petición: el secreto va en el cuerpo.
- Cuenta de consumo de Google sin contrato de encargo: PR legal #205, no bloquea el código (D16).

**Scale/Scope**: decenas de solicitudes al mes; 8 páginas nuevas o tocadas (Contacte y 4 de agradecimiento/error, × 2 idiomas, con Contacte ya existente).

## Constitution Check

*GATE: antes de la fase 0 y otra vez tras el diseño.*

| Principio | Cómo se cumple | Estado |
|---|---|---|
| I. Móvil primero | Una columna; campos de 48 px; botón a todo el ancho; Contacte → formulario en 1 toque desde la barra (SC-001). Se comprueba a 375 px con `impeccable shot`. | ✅ |
| II. Valenciano y castellano | Todos los textos en `textos-solicitudes.ts` (`{ ca, es }`) y en `Textos.js` del script; ninguno en componentes. Trato de usted en el formulario, sus páginas y el correo (D7). La comprobación de `[PENDIENTE]` se extiende a las carpetas nuevas. | ✅ |
| III. No se inventan datos | Plazo de 24 h de `info-montca.md`; actividades del catálogo de Montca (G2); sin precios. | ✅ |
| IV. Privacidad y menores | Recuadro aprobado (apartado 1) y casilla obligatoria. Datos de T1, con la actividad y el *hash* añadidos en #205. Sin datos de menores ni de salud. Google sin contrato de encargo: riesgo explicado en #205; el formulario no se publica sin que Montca lo vea. | ⚠️ Depende de #205 (no bloquea el código) |
| V. Accesibilidad | Componentes de formulario ya auditados de la spec 002; campo trampa fuera del árbol accesible; foco al resumen de errores; 44 px. | ✅ |
| VI. Sencillez | Ninguna librería. Apps Script + Sheet, como se acordó el 15/11/2026; la Function delante es la decisión D1. | ✅ |
| VII. Flujo | Spec en PR contra `develop` revisado por Pablo; implementación en un PR borrador que depende de él. | ✅ |

**Tras el diseño**: sin cambios. Ninguna excepción que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/003-solicitudes-crm/
├── spec.md
├── diseno.md            # brief de /impeccable shape
├── plan.md              # este archivo
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api-solicitud.md     # navegador → Function
│   ├── apps-script.md       # Function → Apps Script
│   ├── sheet-crm.md         # columnas, formato y prepararHoja
│   └── correos.md           # aviso, respuesta automática y aviso de plazos
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── lib/solicitudes/
│   ├── catalogo.ts              # tipos, actividades, campos por tipo, límites
│   ├── validacion.ts            # reglas de los campos (las mismas en el navegador y en la Function)
│   ├── api-solicitud.ts         # leer la petición, antispam, reenviar, responder
│   └── *.test.ts
├── components/solicitudes/
│   ├── FormularioSolicitud.astro
│   ├── CampoArea.astro          # área de texto con el formato de formulario.css
│   ├── CampoLista.astro         # desplegable nativo con el formato de formulario.css
│   ├── PaginaResultadoSolicitud.astro   # gràcies y error
│   └── textos-solicitudes.ts
├── components/PaginaContacto.astro   # añade la sección #formulari
├── scripts/solicitudes-cliente.ts    # mostrar/ocultar, validar, enviar
└── pages/
    ├── contacte/gracies.astro, contacte/error.astro
    └── es/contacte/gracias.astro, es/contacte/error.astro
netlify/functions/solicitud.mts
netlify/functions/api-publica.mts     # excludedPath añade /api/solicitud
apps-script/solicitudes/
├── appsscript.json
├── Codigo.js        # capa fina: doPost, prepararHoja, alEditar, revisarPlazos, crearActivador
├── Logica.js        # funciones puras
├── Textos.js        # textos de los correos y del Sheet
├── cargar.ts        # carga Logica.js y Textos.js en un vm para las pruebas
└── *.test.ts
scripts/legal/generar-textos.ts       # + apartado 1 (capa-solicitudes)
scripts/solicitudes.dist-test.ts      # comprobaciones sobre dist/
docs/guia-solicitudes-apps-script.md  # guía paso a paso con la cuenta de Montca
```

**Structure Decision**: se sigue la forma de las inscripciones (lógica pura en `src/lib/…` con pruebas, Function fina en `netlify/functions/`, componentes en `src/components/<zona>/`, script de cliente en `src/scripts/`). Los componentes de campo de `src/components/inscripciones/` (`CampoTexto`, `GrupoOpciones`, `CasillaLegal`, `RecuadroInformativo`, `ResumenErrores`, `BotonEnviar`, `TramoFormulario`, `ErrorCampo`) se reutilizan tal cual; solo se añaden el área de texto y el desplegable, que no existían. `textos-solicitudes.ts` vive en `src/components/solicitudes/` (como `textos-inscripciones.ts`).

## Estrategia de pruebas

1. **Catálogo y validación** (`src/lib/solicitudes`): cada campo con vacío, solo espacios, límite y límite + 1, `ñ`/tildes/comillas, tipos y actividades desconocidos, campos que no tocan al tipo descartados.
2. **API** (`api-solicitud.ts`, con `fetch` falso): JSON y formulario normal; campo trampa y tiempo < 3 s → éxito sin reenviar; sin configuración → error; Apps Script caído, lento, con secreto rechazado, con límite superado, con respuesta rara → error; éxito → 303 al agradecimiento en el idioma; errores de campo → 400 con códigos (JSON) o 303 a error (formulario); el cuerpo enviado lleva el *hash*, nunca la IP; los registros no llevan datos.
3. **Function** (`solicitud.mts`): ruta y método declarados; `api-publica` ya no atiende `/api/solicitud`.
4. **Apps Script puro** (`apps-script/solicitudes/*.test.ts`): validación con los **mismos casos** que la Function (tabla compartida `casos-validacion.json`), fila en el orden de las columnas, textos con fórmula escapados, enlace a la fila, textos de los correos en los dos idiomas sin el mensaje del solicitante, contador de intentos (ventana, sexta rechazada, caché caída → pasa), fecha de cierre al cambiar el estado, filas a marcar a los 12 meses (límites 11, 12 y 13 meses).
5. **Generador legal**: `capa-solicitudes` con su casilla, en los dos idiomas.
6. **Después del build** (`scripts/solicitudes.dist-test.ts`): el formulario está en las dos Contacte con `action="/api/solicitud"`, `method="post"` y el ancla; las 4 páginas llevan `noindex`; el campo trampa lleva `tabindex="-1"` y `aria-hidden`; ningún texto de tú en el formulario.
7. **A mano**: la capa de Google, con la guía (paso de prueba completa) y el [quickstart](quickstart.md).

## Complexity Tracking

Sin violaciones de la constitución que justificar.
