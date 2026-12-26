# Contrato · Textos legales (una sola fuente)

Resuelve el punto 7 del plan ([research R8](../research.md)). **Fuente única**: los documentos de `docs/legal/` (castellano aprobado por Montca; valenciano revisado y aprobado por Saúl el 28/11/2026, `docs/decisiones.md`). Nadie copia un texto a mano a un componente ni a un YAML.

## Fuentes

| Archivo | Aporta |
|---|---|
| `docs/legal/consentimientos.md` | Las 5 casillas de adultos (apartado 1) y A1 a A7 de menores (apartado 2): identificador de versión, obligatoriedad, texto castellano y texto valenciano (`**Versió en valencià · \`id-ca\`**`) |
| `docs/legal/capas-formularios.md` | El recuadro de información básica de cada formulario (apartados 1 a 5; el 1 es el formulario de solicitudes de la spec 003, `capa-solicitudes`), en los dos idiomas, que se muestra «sin cambiar ni una palabra» (FR-043). Los recuadros no llevan casilla propia, salvo el del apartado 3 (crear equipo infantil/cadete) y el del apartado 1, que conservan «He leído la política de privacidad»: son las únicas que se leen de este archivo |
| `docs/legal/privacidad.md` | La **versión de la política**: el identificador de la línea `Versión: privacidad-v1 · Fecha: 28/11/2026` (research R8) |
| `src/content/eventos/torneig-nadal-2026.yaml` | Los valores de `{evento}`, `{fechas}` y `{lugar}` por idioma |

## Generador: `scripts/legal/generar-textos.ts`

Solo `node:fs`, `node:crypto` y, para leer el YAML del evento, `yaml` como `devDependency` (research R12, aprobada por Pablo el 01/12/2026). Se ejecuta con `npm run generar:legal`, antes del build y antes de `npm test`. **El resultado no se sube al repositorio** (`.gitignore`).

Salida: `src/content/legal/textos-legales.generated.json`

```jsonc
{
  "versionPrivacidad": "privacidad-v1",
  "casillas": {
    "representacion-tutor-v2": {            // identificador de versión (el que se guarda)
      "codigo": "A1",                        // A1..A7, o normas|aptitud|proteccion_datos|imagen|info_actividades
      "formulario": "tutor",                 // "tutor" | "adulto"
      "obligatoria": true,                   // true | false | "si-salud" (A4)
      "ca": { "idTexto": "representacion-tutor-v2-ca", "plantilla": "…", "borrador": false,
              "nota": "Obligatòria. Sense aquesta declaració el menor no queda inscrit." },
      "es": { "idTexto": "representacion-tutor-v2",    "plantilla": "…", "borrador": false,
              "nota": "Obligatoria. Sin esta declaración el menor no queda inscrito." }
    },
    "proteccion-datos-menor-v2": {          // A3 (y su equivalente adulto) llevan además el enlace
      "codigo": "A3", "formulario": "tutor", "obligatoria": true,
      "ca": { "idTexto": "…-ca", "plantilla": "He llegit … la política de privacitat de Montca Actiu.", "borrador": false,
              "nota": "Obligatòria. Sense marcar-la el menor no queda inscrit.", "enlace": { "texto": "política de privacitat", "href": "/privacitat" } },
      "es": { "idTexto": "…",    "plantilla": "He leído … la política de privacidad de Montca Actiu.", "borrador": false,
              "nota": "Obligatoria. Sin marcarla el menor no queda inscrito.", "enlace": { "texto": "política de privacidad", "href": "/es/privacitat" } }
    }
  },
  "capas": {
    "capa-solicitudes": { "ca": { … }, "es": { … }, "casilla": { "ca": "He llegit la [política de privacitat](/privacitat).", "es": "…" } },   // sin notaCasilla (spec 003)
    "capa-crear-equipo-juvenil-senior": { "ca": { "plantilla": "…", "borrador": false }, "es": { … } },
    "capa-crear-equipo-infantil-cadet": {
      "ca": { … }, "es": { … },
      "casilla": { "ca": "He llegit la [política de privacitat](/privacitat).", "es": "He leído la [política de privacidad](/es/privacitat)." },
      "notaCasilla": { "ca": "Obligatòria. Sense marcar-la no es pot crear l'equip.", "es": "Obligatoria. Sin marcarla no se puede crear el equipo." }
    },
    "capa-inscripcion-juvenil-senior": {}, "capa-inscripcion-infantil-cadet": {}   // los identificadores de capas-formularios.md
  },
  "datosEvento": {                           // valores de los huecos, calculados desde el YAML de cada evento
    "torneig-nadal-2026": {
      "ca": { "evento": "Torneig de Nadal de Montca Sports", "fechas": "els dies 27 de desembre de 2026 i 3 de gener de 2027", "lugar": "el Poliesportiu Municipal de Cocentaina" },
      "es": { "evento": "Torneo de Navidad de Montca Sports", "fechas": "los días 27 de diciembre de 2026 y 3 de enero de 2027", "lugar": "el Poliesportiu Municipal de Cocentaina" }
    }
  }
}
```

**Campos que añade el generador respecto a los documentos** (decididos el 01/12/2026):
- **`nota`**: la nota que `consentimientos.md` pone bajo cada casilla («Obligatoria. Sin marcarla no puede inscribirse.»). Todas son notas **para quien se inscribe** y empiezan por «Obligatoria», «Obligatòria» u «Opcional». Si una nota lleva un enlace o una instrucción para quien programa («Debe enlazar…»), no es visible: el generador pone `nota: null` y `CasillaLegal` no pinta nada. Hoy ninguna nota está en ese caso (la de A3 se cambió el 01/12/2026 a «Obligatoria. Sin marcarla el menor no queda inscrito.»).
- **`enlace`** (A3 y `proteccion-datos-adulto-v1`): el texto de la casilla queda **literal**, sin Markdown, y es lo que se guarda y se firma con SHA-256. El enlace va aparte, con **palabras fijas por idioma**, «política de privacidad» (castellano) y «política de privacitat» (valenciano), que tienen que estar en el texto de la casilla: el generador **falla si no las encuentra**. Se guarda como `{ texto, href }` con la **ruta real** de cada idioma (`/es/privacitat`, `/privacitat`). En la casilla adulta, el documento trae el enlace en Markdown dentro del texto (`[política de privacidad](/privacidad)`); el generador lo reduce a su texto. `renderizarCasilla` devuelve `texto` (el literal que se guarda) y `textoMostrado` (el mismo texto con `[texto](href)`, que `CasillaLegal` ya sabe pintar como enlace en pestaña nueva).
- **`casilla`** de «crear equipo infantil/cadete» y del formulario de solicitudes (spec 003): los únicos recuadros con casilla propia («He leído la política de privacidad»). No es un consentimiento y no se guarda en el registro. Con enlace Markdown ya a la ruta real. La de crear equipo lleva su nota (`notaCasilla`), la cita «> Obligatoria. …» que sigue a la casilla en `capas-formularios.md`, y sin ella el generador falla; la de solicitudes no lleva nota.
- **`datosEvento`**: los valores de `{evento}`, `{fechas}` y `{lugar}` por idioma, calculados desde el YAML (`nombre` + «de» + `marca`; las fechas de las jornadas; «el» + `lugar.nombre`). Van en el JSON porque las Functions no tienen `yaml` (es una `devDependency`).

### Reglas del generador (fallan con un mensaje que dice qué arreglar)
1. Cada casilla de la spec existe con **los dos idiomas** y con un identificador de versión. Una casilla sin el bloque valenciano es un error.
2. Los identificadores de versión **no se repiten** y no se cambia el texto de uno ya publicado. Un archivo que sí se sube, `scripts/legal/textos-publicados.json`, guarda el SHA-256 de cada texto **que ya salió a producción** (se añade una entrada en el PR que abre las inscripciones, y en cada PR posterior que publique una versión nueva). Si el texto de un identificador de ese archivo cambia, el generador falla pidiendo un identificador nuevo. Antes de publicar, los textos se pueden seguir editando. Es la forma automática de cumplir la regla de `consentimientos.md`: *«si un texto cambia después de publicarse, se crea una versión nueva»*.
3. Un texto con la marca `BORRADOR` (en `consentimientos.md` y `capas-formularios.md`) se marca `borrador: true`.
4. **Puerta de producción** (FR-098, FR-099): con `CONTEXT=production`, si una casilla o un recuadro que use un formulario activo tiene `borrador: true` en cualquier idioma, el build falla.
5. La versión de la política sale de `privacidad.md`: la línea `Versión: privacidad-v1 · Fecha: …` y la del valenciano (`Versió: privacidad-v1 · Data: …`) tienen que existir y llevar el mismo identificador.

## Función de renderizado (compartida, pura, con tests)

`renderizarTexto(plantilla, datosEvento, idioma)` rellena `{evento}`, `{fechas}` y `{lugar}`. La usan **la página** (al construirse, para mostrar la casilla) y **la Function** (para guardar el texto exacto). El mismo código en los dos sitios garantiza que **lo que ve la persona es lo que se guarda**.

## Cómo se guarda (HU-10, FR-053, FR-054, FR-056)

1. El navegador envía, por casilla, solo si está marcada (nunca el texto): ver [api-publica.md](api-publica.md).
2. La Function busca la casilla por su clave, elige la plantilla del idioma de la petición, la renderiza y calcula su SHA-256.
3. La RPC guarda, **por cada casilla (marcada o no)**: `codigo`, `idTexto`, `idioma`, `texto`, `sha256`, `obligatoria`, `aceptada`, `en`. Los menores, en `autorizacion_pendiente.casillas` mientras la inscripción está pendiente, y al verificar se copian tal cual a `registro_autorizacion.casillas`; los adultos, en `jugador_consentimiento`.
4. Se añaden `version_privacidad` y los datos de la verificación (menores).
5. Un registro antiguo **conserva su copia**: cambiar `docs/legal/` después no lo altera.

## Dónde se pintan
- Los componentes (zona de Pablo) reciben las casillas ya renderizadas desde el JSON, no escriben ningún texto legal.
- **El enlace a la política de A3 y de su equivalente adulto** va en el campo `enlace` de la casilla, no dentro del texto (decidido el 01/12/2026): el texto literal que se guarda no lleva Markdown. La página pinta `textoMostrado` (el mismo texto con el enlace puesto por `conEnlace`) con `CasillaLegal`, que ya abre los enlaces `[texto](/ruta)` en una **pestaña nueva** (FR-042) sin marcar la casilla. La ruta es la real de cada idioma: `/privacitat` (valenciano) y `/es/privacitat` (castellano). En los recuadros informativos y en la casilla del recuadro de crear equipo infantil/cadete, el generador convierte el enlace del documento (`/privacidad`) a esa misma ruta dentro del propio texto.
- **La nota** de cada casilla (`nota`) va en el JSON pero **no se pinta**: las obligatorias llevan un asterisco (diseno.md §2 «Casillas legales»). No forma parte del texto que se guarda ni de su hash. **El título corto** de la casilla (`Normes i condicions`…) no está en los documentos en valenciano, así que no viene en el JSON: lo sigue poniendo el componente, no el generador.
- Mientras haya `borrador: true` en vistas previas y local, el formulario muestra el aviso visible «TEXT PROVISIONAL / TEXTO PROVISIONAL».

## Pruebas
1. Cada casilla de la spec está en el JSON, con los dos idiomas.
2. El texto castellano del JSON es **idéntico** al de `consentimientos.md` **sin el marcado del enlace**: la casilla adulta de protección de datos lleva `[política de privacidad](/privacidad)` en el documento y el JSON guarda «política de privacidad», con el enlace en `enlace`. Se compara con el Anexo A de las historias para A1 a A7 (con el punto final).
3. `renderizarTexto` sustituye todos los huecos y falla si queda alguno sin sustituir.
4. El generador falla con un texto publicado cambiado y con un valenciano ausente.
5. Con `CONTEXT=production` y un `BORRADOR`, el build falla.
