# Contrato: Function → Apps Script (`doPost`)

Aplicación web de Apps Script, «Ejecutar como: yo (Montca)», «Acceso: cualquiera» (D19). La URL `…/exec` solo está en `SOLICITUDES_APPS_SCRIPT_URL`.

## Petición

`POST` con cuerpo JSON (el script lo lee de `e.postData.contents`; no puede leer cabeceras):

```json
{
  "secreto": "<SOLICITUDES_SECRETO>",
  "ipHash": "<hex de 64>",
  "solicitud": {
    "tipo": "escola",
    "tipoNombre": "Escola o AMPA",
    "nombre": "…",
    "correo": "…",
    "telefono": "",
    "entidad": "…",
    "personas": 25,
    "edades": "…",
    "fecha": "…",
    "actividad": "dia-de-campament",
    "actividadNombre": "Dia de Campament",
    "mensaje": "…",
    "idioma": "ca",
    "versionPrivacidad": "privacidad-v1"
  }
}
```

Los campos que no tocan al tipo llegan vacíos (`""`, o `null` en `personas`).

## Lo que hace, en orden

1. `secreto` distinto de la propiedad `SECRETO` (o `SECRETO` vacía) → `{ ok: false, error: 'no_autorizado' }`. No guarda nada.
2. `ipHash` vacío → `{ ok: false, error: 'datos_no_validos' }`.
3. **Límite** ([data-model.md §5](../data-model.md#5-contador-de-intentos-caché-del-apps-script)): sexta en la hora → `{ ok: false, error: 'limite_intentos' }`. Si la caché falla, sigue.
4. **Vuelve a validar** la forma (`Logica.validarSolicitud`). Errores → `{ ok: false, error: 'datos_no_validos', campos }`.
5. **Guarda la fila** (`Logica.filaDeSolicitud`) al final de `Sol·licituds`. Si falla → `{ ok: false, error: 'no_guardada' }`.
6. **Envía** el aviso y después la respuesta automática ([correos.md](correos.md)). Lo que no salga se apunta en la columna R.
7. Responde `{ ok: true, fila: <número>, avisoNoEnviado: '' | 'avís' | 'resposta' | 'avís i resposta' }`.

Cualquier excepción no prevista → `{ ok: false, error: 'error_interno' }` (y se registra en las ejecuciones del script, sin datos personales).

## Respuesta

Siempre `ContentService` con `MimeType.JSON`. Google la sirve tras una redirección 302; la Function la sigue (research R5).

| Respuesta del script | Lo que devuelve la Function |
|---|---|
| `ok: true` | éxito |
| `limite_intentos` | `limite_intentos` |
| `datos_no_validos` | `no_disponible` (la Function ya validó: si el script no está de acuerdo, es un fallo nuestro) |
| `no_autorizado`, `no_guardada`, `error_interno`, otra cosa | `no_disponible` |

## Otras funciones del script (no web)

| Función | Quién la lanza | Qué hace |
|---|---|---|
| `prepararHoja()` | Montca, a mano, una vez (guía) | crea o completa el formato de [sheet-crm.md](sheet-crm.md) |
| `crearActivador()` | Montca, a mano, una vez (guía) | crea el activador mensual de `revisarPlazos` (borra antes los repetidos) |
| `revisarPlazos()` | activador, el día 1 de cada mes a las 9 h | cuenta las filas caducadas y avisa a `CORREOS_AVISO` si hay alguna |
| `onEdit(e)` | Google, al editar la hoja | pone o borra la fecha de cierre al cambiar «Estat» |
| `probarCorreo()` | Montca, a mano (guía) | envía un aviso de prueba a `CORREOS_AVISO` |
