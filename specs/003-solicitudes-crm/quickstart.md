# Quickstart: comprobar el formulario de solicitudes

## 1. En local, sin Google

```powershell
npm test          # catálogo, validación, API con fetch falso, lógica del Apps Script, generador legal
npm run build     # además, la prueba sobre dist/, con el formulario y sin él
npm run preview
```

El formulario solo se construye si existen `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO` (FR-016). Para verlo en local basta con valores falsos, nunca los reales:

```powershell
$env:SOLICITUDES_APPS_SCRIPT_URL = 'https://ejemplo.invalid/exec'; $env:SOLICITUDES_SECRETO = 'falso'
npm run build; npm run preview
```

- Abrir `http://localhost:4321/contacte/#formulari` a 375 px: el formulario está debajo del correo, en una columna.
- Elegir cada tipo y comprobar los campos de [data-model.md §1](data-model.md#1-tipo-de-solicitante).
- `http://localhost:4321/contacte/?tipus=escola&activitat=dia-de-campament#formulari`: tipo y actividad elegidos.
- Con JavaScript desactivado: se ven todos los campos.
- Enviar en local da la página de error: `astro preview` no ejecuta la Function y no hay Apps Script. Es lo esperado.
- `http://localhost:4321/contacte/gracies/`, `/contacte/error/`, `/es/contacte/gracias/` y `/es/contacte/error/` se abren y llevan `<meta name="robots" content="noindex">`.

## 2. Con Netlify y el Apps Script (vista previa del PR)

Requisitos: la [guía](../../docs/guia-solicitudes-apps-script.md) hecha (Sheet, script, propiedades, despliegue) y las variables `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO` en Netlify **para Deploy Previews** (o solo producción, y probar tras el release).

| Prueba | Resultado esperado |
|---|---|
| Solicitud de particular en valenciano | agradecimiento en valenciano; fila «nova» con tipo «Particular»; aviso en `CORREOS_AVISO` con enlace a la fila y «Responder a» el solicitante; respuesta automática en valenciano, de usted, sin el mensaje |
| Escuela en castellano, con `?activitat=` | agradecimiento en castellano; fila con entidad, personas, edades, fecha y la actividad; respuesta en castellano |
| Sin JavaScript (desactivado en el navegador) | mismo resultado tras la redirección |
| Campo trampa relleno (desde las herramientas del navegador) | agradecimiento, sin fila ni correo |
| 6 envíos en menos de una hora desde la misma conexión | el sexto va a la página de error; 5 filas |
| `SOLICITUDES_SECRETO` mal escrito en Netlify | página de error, sin fila |
| Estado a «tancada» | la fecha de cierre se rellena; al volver a «en curs» se borra |
| Fecha de cierre cambiada a mano a hace 13 meses | la fila sale en rojo; `revisarPlazos` lanzado a mano envía S3 |
| Pestaña «Resum» | recuentos que cuadran con las filas |

## 3. Qué mirar en los registros

- Netlify → Functions → `solicitud`: una línea por envío con el resultado; ningún dato personal.
- Apps Script → Ejecuciones: `doPost` sin errores; ningún dato personal en los registros.
