# Contrato · Textos legales (una sola fuente)

Resuelve el punto 7 del plan ([research R8](../research.md)). **Fuente única**: los documentos de `docs/legal/` (castellano aprobado por Montca; valenciano revisado y aprobado por Saúl el 28/11/2026, `docs/decisiones.md`). Nadie copia un texto a mano a un componente ni a un YAML.

## Fuentes

| Archivo | Aporta |
|---|---|
| `docs/legal/consentimientos.md` | Las 5 casillas de adultos (apartado 1) y A1 a A7 de menores (apartado 2): identificador de versión, obligatoriedad, texto castellano y texto valenciano (`**Versió en valencià · \`id-ca\`**`) |
| `docs/legal/capas-formularios.md` | El recuadro de información básica de cada formulario (apartados 2 a 5), en los dos idiomas, que se muestra «sin cambiar ni una palabra» (FR-043). Los recuadros no llevan casilla propia, salvo el del apartado 3 (crear equipo infantil/cadete), que conserva «He leído la política de privacidad»: es la única que se lee de este archivo |
| `docs/legal/privacidad.md` | La **versión de la política**: el identificador de la línea `Versión: privacidad-v1 · Fecha: 28/11/2026` (research R8) |
| `src/content/eventos/torneig-nadal-2026.yaml` | Los valores de `{evento}`, `{fechas}` y `{lugar}` por idioma |

## Generador: `scripts/legal/generar-textos.ts`

Solo `node:fs` y, para leer el YAML del evento, `yaml` como `devDependency` (research R12, pendiente de la aprobación de Pablo). Se ejecuta con `npm run generar:legal`, antes del build y antes de `npm test`. **El resultado no se sube al repositorio** (`.gitignore`).

Salida: `src/content/legal/textos-legales.generated.json`

```jsonc
{
  "versionPrivacidad": "privacidad-v1",
  "casillas": {
    "representacion-tutor-v2": {            // identificador de versión (el que se guarda)
      "codigo": "A1",                        // A1..A7, o normas|aptitud|proteccion_datos|imagen|info_actividades
      "formulario": "tutor",                 // "tutor" | "adulto"
      "obligatoria": true,                   // true | false | "si-salud" (A4)
      "ca": { "idTexto": "representacion-tutor-v2-ca", "plantilla": "…", "borrador": true },
      "es": { "idTexto": "representacion-tutor-v2",    "plantilla": "…", "borrador": false }
    }
  },
  "capas": {
    "capa-crear-equipo-juvenil-senior": { "ca": { "plantilla": "…", "borrador": false }, "es": { … } },
    "capa-crear-equipo-infantil-cadet": {}, "capa-inscripcion-juvenil-senior": {}, "capa-inscripcion-infantil-cadet": {}   // los identificadores de capas-formularios.md
  }
}
```

### Reglas del generador (fallan con un mensaje que dice qué arreglar)
1. Cada casilla de la spec existe con **los dos idiomas** y con un identificador de versión. Una casilla sin el bloque valenciano es un error.
2. Los identificadores de versión **no se repiten** y no se cambia el texto de uno ya publicado. Un archivo que sí se sube, `scripts/legal/textos-publicados.json`, guarda el SHA-256 de cada texto **que ya salió a producción** (se añade una entrada en el PR que abre las inscripciones, y en cada PR posterior que publique una versión nueva). Si el texto de un identificador de ese archivo cambia, el generador falla pidiendo un identificador nuevo. Antes de publicar, los textos se pueden seguir editando. Es la forma automática de cumplir la regla de `consentimientos.md`: *«si un texto cambia después de publicarse, se crea una versión nueva»*.
3. Un texto con la marca `BORRADOR` (en `consentimientos.md` y `capas-formularios.md`) se marca `borrador: true`.
4. **Puerta de producción** (FR-098, FR-099): con `CONTEXT=production`, si una casilla o un recuadro que use un formulario activo tiene `borrador: true` en cualquier idioma, el build falla.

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
- El enlace de A3 y de su equivalente adulto (`[política de privacidad](/privacidad)`) se abre en una **pestaña nueva** (FR-042); el generador convierte esos enlaces para el idioma (`/privacitat` o `/es/privacitat`, según la ruta real de la web).
- Mientras haya `borrador: true` en vistas previas y local, el formulario muestra el aviso visible «TEXT PROVISIONAL / TEXTO PROVISIONAL».

## Pruebas
1. Cada casilla de la spec está en el JSON, con los dos idiomas.
2. El texto castellano del JSON es **idéntico** al de `consentimientos.md` (compara con el Anexo A de las historias para A1 a A7).
3. `renderizarTexto` sustituye todos los huecos y falla si queda alguno sin sustituir.
4. El generador falla con un texto publicado cambiado y con un valenciano ausente.
5. Con `CONTEXT=production` y un `BORRADOR`, el build falla.
