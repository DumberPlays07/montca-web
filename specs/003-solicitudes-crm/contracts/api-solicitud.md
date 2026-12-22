# Contrato: `POST /api/solicitud` (navegador → Function)

Function: `netlify/functions/solicitud.mts`. Lógica: `src/lib/solicitudes/api-solicitud.ts`.

## Petición

- Método: solo `POST` (otro → `405`).
- Cuerpo: como máximo 32 KB.
- Dos formatos, según `Content-Type`:
  - `application/x-www-form-urlencoded`: envío normal sin JavaScript. Respuestas con **redirección `303`**.
  - `application/json`: envío con JavaScript. Respuestas en **JSON**.
- Campos: los de [data-model.md §3](../data-model.md#3-solicitud-lo-que-se-envía).

## Orden de lo que hace

1. Lee el cuerpo (si es ilegible o demasiado grande → error).
2. **Antispam**: `sitio_web` relleno, o `ms` presente y menor de 3000 → **éxito** sin reenviar (US6).
3. **Valida** (`validacion.ts`) y descarta los campos que no tocan al tipo. Errores → `datos_no_validos`.
4. **Configuración**: sin `SOLICITUDES_APPS_SCRIPT_URL`, `SOLICITUDES_SECRETO`, `IP_HASH_PEPPER` o sin IP → `no_disponible`.
5. Calcula `ipHash = HMAC-SHA-256(IP, IP_HASH_PEPPER)`.
6. Reenvía al Apps Script ([apps-script.md](apps-script.md)), con 8 s como máximo y sin reintentos.
7. Traduce la respuesta del script.

## Respuestas

| Caso | JSON | Formulario normal |
|---|---|---|
| Éxito (también el antispam) | `200 { ok: true }` | `303` → `/contacte/gracies/` (ca) o `/es/contacte/gracias/` (es) |
| Datos no válidos | `400 { ok: false, error: 'datos_no_validos', campos: { nombre: 'obligatorio', … } }` | `303` → página de error |
| Límite superado | `429 { ok: false, error: 'limite_intentos' }` | `303` → página de error |
| Sin configuración, Apps Script caído, lento, secreto rechazado o respuesta rara | `503 { ok: false, error: 'no_disponible' }` | `303` → página de error |
| Cuerpo ilegible o demasiado grande | `400 { ok: false, error: 'cuerpo_no_valido' }` | `303` → página de error |
| Otro método | `405 { ok: false, error: 'metodo_no_permitido' }` | `405` |

Página de error: `/contacte/error/` (ca) o `/es/contacte/error/` (es). El idioma sale del campo `idioma`; si falta o no es válido, `ca`.

Todas las respuestas llevan `Cache-Control: no-store`.

## Registro

Una línea por petición con el resultado (`ok`, `antispam`, `datos_no_validos`, `limite_intentos`, `no_disponible`…) y la duración. Nunca el cuerpo, la IP, el *hash*, el secreto ni la URL del Apps Script (FR-027).
