# Data model: actividades (spec 004)

## 1. Actividad (`src/content/actividades/<id>.yaml`)

El nombre del archivo es el `id`: minúsculas, cifras y guiones. «Texto» es `{ ca, es }`, los dos obligatorios y no vacíos. Un campo que no esté aquí hace fallar el build.

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `categoria` | `activitats`, `rutes`, `sports`, `repte`, `camp`, `aventura` | Sí | |
| `estado` | `publicada`, `proximament` | Sí | |
| `orden` | entero positivo | Sí | Sin repetir |
| `nombre` | texto | Sí | |
| `frase` | texto | Sí | Para la lista |
| `descripcion` | texto | Sí | Para la página y Escoles |
| `publico` | texto | Sí | Con la edad, si se sabe |
| `grupo` | texto | Salvo en `repte` | |
| `recorrido` | lista de `{ nombre, texto }` | No | Al menos uno si existe |
| `temas` | lista de `{ nombre, frase?, publico? }` | Obligatorio en `rutes` | |
| `duracion` | texto | No | |
| `precio` | `{ importeCentimos, por }` | No | Entero positivo; `por` es `persona` o `grup` |
| `incluye`, `llevar` | lista de textos | No | |
| `lugar` | texto | No | Dónde se hace |
| `puntoEncuentro` | `{ nombre, direccion, localidad }` | No | Los mismos campos que el lugar de un evento |
| `fotos` | lista de `{ archivo, alt }` | No | `alt` es un texto. Solo fotos aprobadas (A-31) y guardadas sin metadatos |
| `relacionadas` | lista de `id` | Al menos una en `activitats` y `rutes` | Existen y no son ella misma |

Estados: `proximament` → `publicada`, cambiando el archivo. Una actividad en `proximament` no tiene página, ni enlaces, ni sale en Escoles ni en el formulario.

## 2. A dónde lleva cada una

| Categoría | Destino |
|---|---|
| `activitats` | `/activitats/<id>/` |
| `rutes` | `/rutes/` |
| `sports` | `/esdeveniments/` |
| `repte` | `/repte-5-cims/` |
| `camp`, `aventura` | Sin página: el build falla si se publica una sin decir a dónde lleva |

En castellano, las mismas con `/es`.

## 3. Catálogo del formulario (`actividades.generated.json`)

`[{ "id": "...", "nombre": { "ca": "...", "es": "..." } }]`, con las publicadas en su orden. `catalogo.ts` añade al final «No ho sé / altra».

## 4. Datos que faltan

Si falta `precio`, `duracion` o `puntoEncuentro`, sale una sola frase que nombra solo lo que falta.
