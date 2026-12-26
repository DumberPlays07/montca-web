# Contrato: el Sheet que hace de CRM

Lo crea `prepararHoja()` (FR-039). Lanzarla otra vez no borra filas ni duplica nada.

**Fórmulas**: los argumentos se separan siempre con `;`. Google lee según la configuración regional de la hoja las tres vías que usa el script (`setValues` en las celdas, `whenFormulaSatisfied` en los colores y `CUSTOM_FORMULA` del servicio Sheets en las vistas): con España, la coma falla. El `;` vale en todas. Sin decimales ni matrices `{…}`, que sí cambian de una a otra.

## Pestaña `Sol·licituds`

- Columnas A–R de [data-model.md §4](../data-model.md#4-fila-del-crm-pestaña-sollicituds), cabecera en negrita y primera fila fija.
- Columnas de texto (C–F, H–M, O, P, R) con formato de texto plano; A y Q con fecha y hora `dd/mm/yyyy hh:mm`.
- **Estat (N)**: validación con lista `nova, contestada, en curs, tancada` y rechazo de otros valores.
- **Responsable (O)**: validación con la lista de la propiedad `RESPONSABLES` si existe (avisando, sin rechazar); si no existe, sin validación.
- **Colores** (formato condicional sobre A2:R, por este orden de prioridad):
  1. Caducada: `=AND($N2="tancada";$Q2<>"";$Q2<=EDATE(TODAY();-12))` → fondo `#f4c7c3` (rojo claro), texto `#7a1d12`.
  2. `nova` → `#fde9c9` (ámbar claro).
  3. `contestada` → `#d9ead3` (verde claro).
  4. `en curs` → `#cfe2f3` (azul claro).
  5. `tancada` → `#eeeeee` (gris).
  6. R no vacía → fondo de la celda R `#f4c7c3`.
  (Son colores del Sheet, para Montca; no son tokens de la web.)
- **Vistas de filtro** (servicio avanzado Sheets): «Per estat: nova», «Per estat: en curs», «Per tipus: escoles», «Per tipus: empreses i entitats», «Per tipus: particulars i grups». Si ya existe una con el mismo título, no se crea otra.

## Pestaña `Resum`

- Tabla «Per estat»: cada estado con `=COUNTIF('Sol·licituds'!N:N; "<estat>")`, y el total.
- Tabla «Per tipus»: cada tipo con `=COUNTIF('Sol·licituds'!B:B; "<nom del tipus>")`, y el total.
- Una línea «Caducades (tancades fa més de 12 mesos)» con `COUNTIFS`.

## Enlace a una fila

`<url del Sheet>#gid=<id de la pestaña>&range=A<fila>`; lo monta `Logica.enlaceFila(url, gid, fila)`.
