# Contrato · Consulta pública de plazas y cambios en el código de la 001

Implementa el contrato [`vista-publica.md`](../../001-eventos-torneo/contracts/vista-publica.md) y [`fuente-plazas.md`](../../001-eventos-torneo/contracts/fuente-plazas.md) de la spec 001 con la ampliación del 28/11/2026 (FR-076 a FR-080). **No cambia ese contrato**: lo cumple y fija cómo se construye y qué cambia en el código de la 001.

## 1. La vista `public.plazas_por_categoria`

Columnas, exactamente estas y en este orden (casos 1 a 10 del contrato de la 001):

| Columna | Origen |
|---|---|
| `evento` | `categoria_torneo.torneo` |
| `categoria` | `categoria_torneo.categoria` |
| `equipos_actuales` | Número de filas de `equipo` de esa categoría, **contadas en la vista**. Un equipo sin jugadores cuenta (RN-19). Cero si no hay |
| `inscripciones_abiertas` | `NOT torneo.cerrada_a_mano AND ahora < torneo.cierre_efectivo` |
| `cierre_efectivo` | `torneo.cierre_efectivo` (con zona horaria) |

Reglas de construcción:
1. Parte de `categoria_torneo` con un `LEFT JOIN` agregado a `equipo`, para que **una categoría sin equipos devuelva 0** y no falte (caso 1).
2. **Es la única relación con `GRANT SELECT` a `anon`.** Ninguna otra relación ni función es ejecutable por `anon` ni `authenticated` (la migración 7 lo comprueba y el test pgTAP recorre todo el catálogo).
3. Se ejecuta con los permisos de su dueño. Es **intencionado** (si no, `anon` necesitaría acceso a `equipo`). El aviso del asesor de Supabase sobre vistas con permisos del dueño queda **aceptado y documentado** en el PR de la migración.
4. No devuelve ninguna otra columna ni nombre, ni siquiera `id` de equipo.

## 2. Casos que debe pasar (los de la 001 más los de seguridad)

| # | Datos | Resultado |
|---|---|---|
| 1 a 10 | Los 10 casos de `vista-publica.md` | Se prueban tal cual con pgTAP |
| 11 | La base nace | `inscripciones_abiertas = false` (cerrada a mano) hasta que un webmaster abre |
| 12 | Se crean dos equipos simultáneos con una sola plaza | El recuento nunca supera el máximo (prueba de concurrencia, SC-003) |
| 13 | Petición con `anon` a `equipo`, `jugador`, `tutor`, `datos_salud`, `registro_autorizacion` o a cualquier RPC | Error de permisos o 0 filas |
| 14 | `SELECT * FROM plazas_por_categoria` con `anon` | Exactamente las 5 columnas |

## 3. Cambios en el código de la 001

Se hacen **sin cambiar el comportamiento con `PUBLIC_FUENTE_PLAZAS=ninguna` ni `prueba`**, y los tests existentes siguen pasando (se amplían, no se reescriben).

### `fuente-plazas.ts` (contrato de la interfaz)

```ts
// Antes:  { tipo: 'ok'; plazas: PlazasCategoria[] }
// Después:
interface EstadoRemoto {
  /** Estado global de las inscripciones, incluido el cierre manual (HU-16). */
  inscripcionesAbiertas: boolean;
  /** Instante ISO con diferencia horaria: el cierre efectivo (HU-16 crit. 3). */
  cierreEfectivo: string;
}
type ResultadoPlazas =
  | { tipo: 'sin-fuente' }
  | { tipo: 'ok'; plazas: PlazasCategoria[]; estado: EstadoRemoto }
  | { tipo: 'error' };
```

`PlazasCategoria` **no cambia**. Garantías nuevas de toda implementación: `estado` está siempre presente en `ok` y `cierreEfectivo` es un instante válido; si no lo es, la fuente devuelve `{ tipo: 'error' }` y la página muestra el aviso en vez de inventar un estado.

### `fuente-supabase.ts`
- Petición: el mismo `GET`, con `select=categoria,equipos_actuales,inscripciones_abiertas,cierre_efectivo`.
- Validación: `inscripciones_abiertas` booleano, `cierre_efectivo` una fecha ISO que se pueda interpretar, y los dos **iguales en todas las filas** (el contrato dice que se repiten). Si alguna fila no cumple, `{ tipo: 'error' }`.
- Sigue sin lanzar nunca y con el mismo tiempo máximo de 8 s.

### `fuente-plazas.ts` — fuente `prueba` y `datos-prueba.ts`
`fuenteIncrustada` lee un JSON con la forma `{ plazas: [...], estado: {...} }` (antes, un array). `datos-prueba.ts` exporta también `estadoPrueba` (abierta, con el cierre del YAML). Es una fuente solo de local y vistas previas.

### `estado.ts`
`calcularEstado(evento, ahora, equiposPorCategoria?, estadoRemoto?)`. Con `estadoRemoto`:

1. `ahora < apertura (YAML)` → `proximament`.
2. `!inscripcionesAbiertas` **o** `ahora > cierreEfectivo` → `tancades`.
3. Todas las categorías completas → `completes`.
4. Si no, `obertes`.

Sin `estadoRemoto`, el comportamiento actual (con `cerradaAMano` y `cierre` del YAML) no cambia. **`inscripcion.cerradaAMano` del YAML deja de usarse para cerrar a mano** (29/11/2026): el cierre manual se hace solo desde el panel (HU-16) y llega por `estadoRemoto`. Se queda en `false`; solo cuenta cuando no hay fuente remota (`ninguna` o `error`), y entonces la página sigue las fechas del YAML.

### `eventos-cliente.ts`
Al llegar el resultado `ok`, guarda `estado` junto al recuento y lo pasa a `calcularEstado` en cada repintado (cada minuto). La fecha de cierre que se muestra («Inscripcions obertes fins al {fecha}») sale de `cierreEfectivo` formateada con `diaMes` de `fechas.ts`. Con `sin-fuente` o `error`, el estado sigue calculándose con el YAML, como hoy.

### `EstatInscripcio.astro`
Deja en el HTML, además de los `data-texto-*` ya rellenados, la **plantilla con `{fecha}`** de «obertes» (`data-plantilla-obertes`), para que el script ponga la fecha remota **sin escribir textos en el script** (constitución II).

### Qué NO cambia
Los máximos de equipos (siguen en el YAML), la UI de los contadores, el texto «Completa» y el aviso de error (FR-014, FR-026 a FR-028 de la 001). La única novedad visible es que el botón de **crear equipo de una categoría completa** deja de estar disponible (FR-078), y eso va en el portal de inscripción, no en la página del torneo.

## 4. Variables de entorno

Sin cambios respecto a la 001 (`PUBLIC_FUENTE_PLAZAS`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`). Al activarse la fuente `supabase` en producción, el build ya exige las dos últimas.
