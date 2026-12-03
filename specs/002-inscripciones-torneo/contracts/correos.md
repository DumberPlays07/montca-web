# Contrato · Correos transaccionales (C1 a C8) y proveedor

Fuente: [historias de usuario, 8.2](../../../docs/historias-usuario-inscripciones.md). Proveedor propuesto: Brevo ([research R6](../research.md)). Los correos **se construyen al enviar** a partir de las tablas (la cola no guarda datos personales, research R7).

## Reglas de todos los correos

- **Trato de usted** en castellano y **de vosté** en valenciano (constitución II, FR-094, FR-101). Los textos salen de un diccionario `{ ca, es }` con `rellenar()`; nada escrito en la plantilla.
- Idioma: el guardado en el equipo, el jugador o el tutor al enviar el formulario.
- **Texto plano y HTML** siempre. Sin imágenes. Brevo cuenta las aperturas y los clics en modo anónimo, sin asociarlos a cada destinatario: en el plan gratuito no se puede quitar y se acepta, porque Brevo ya ve los tokens al enviar el correo (research R6, `docs/decisiones.md` 29/11/2026).
- Remitente `inscripciones@<dominio verificado>` con SPF, DKIM y DMARC; `Reply-To` el correo público de contacto de Montca.
- **Nunca** una fecha límite de pago (FR-059). Un test comprueba todas las plantillas.
- **Nunca** el IBAN en el repositorio: se lee de `IBAN_ASOCIACION` al enviar. Sin esa variable no se pueden abrir las inscripciones y la API no acepta ninguna (`503 no_disponible`, sin guardar nada); si llegara a faltar con correos de pago en la cola, el reintento los deja pendientes y no envía ninguno con el IBAN vacío (FR-060, research R11).
- Los enlaces son absolutos con la URL de producción de Netlify (`URL`) y con el token en el fragmento (`#`).
- Si el envío falla, el cambio de estado **no se deshace** (research R7).

## Contenido por correo

| # | Cuándo y a quién | Contenido obligatorio | Reintento |
|---|---|---|---|
| **C1** | Al crear el equipo. Capitán (juvenil/sénior) o tutor (infantil/cadete) | Nombre del equipo, categoría, **enlace de invitación**, **código de 6 cifras**, **enlace de gestión**, cómo compartirlos. En infantil/cadete: aviso de que **el capitán aún no está inscrito** y un enlace directo para que el tutor lo inscriba (FR-022) | Sí |
| **C2** | Al enviar el formulario del tutor y al pedir un código nuevo. Tutor | **El código** (6 cifras), que caduca en **30 minutos**, y el enlace de reanudación | **No** (el código no se guarda: ver «Reenviar código») |
| **C3** | A las 24 h sin verificar. Tutor | Enlace de reanudación y **la fecha y hora en que se borrará** (48 horas después del envío del formulario) (FR-049). **Un solo recordatorio** aunque se reenvíe el código | Sí |
| **C4** | Al enviar su formulario (también el capitán). Jugador juvenil/sénior | **Importe 10 €**, método (transferencia bancaria), **IBAN** de la asociación, **concepto exacto «Nombre equipo - Nombre jugador»** con datos reales, y el aviso de que **la plaza solo es válida cuando Montca confirma el pago** y de que se recibirá un correo cuando ocurra. Sin fecha límite | Sí |
| **C5** | Al verificar el código. Tutor, **nunca antes** | Lo mismo que C4, con el nombre del menor en el concepto | Sí |
| **C6** | La primera vez que un webmaster marca el pago de un menor. Tutor | **Justificante**: datos del menor, equipo, fecha y hora de la autorización, correo verificado, autorizaciones aceptadas y rechazadas **con su texto** y versión de la política (se leen del `registro_autorizacion`) (FR-061) | Sí |
| **C7** | La primera vez que un webmaster marca el pago de un adulto. Jugador | Equipo, categoría, datos del torneo y resumen de lo aceptado (normas, aptitud, protección de datos y las opcionales marcadas), con el **título corto** de cada casilla y «Acceptada» (FR-062) | Sí |
| **C8** | Al pedirlo con código y correo. Capitán o tutor | Enlace de gestión | Sí |
| *Aviso de borrado* | El día de cada fecha de borrado. **Los webmasters** | Qué botón del panel toca pulsar y que **hay que borrar también las exportaciones fuera de la web** (hojas de cálculo, listas para la aseguradora…) (FR-085) | Sí, sin cola: la función programada lo envía directamente y lo marca en `aviso_borrado` solo cuando sale, así que lo vuelve a intentar en cada pasada |

### Cuándo salen C6 y C7

Salen **al marcar el pago**: `POST /api/admin/pago` los envía en la misma petición, solo la primera vez que se marca (`admin_marcar_pago` devuelve entonces el correo en `correos`; FR-063). Si el envío falla, el pago queda marcado, la fila sigue en la cola y **la función programada lo reintenta** (`reclamar_correos`, que devuelve los mismos datos, así que es el mismo correo). Un fallo no reintentable la deja `fallido`, visible en el panel.

## Interfaz del proveedor

```ts
// src/lib/inscripciones/correo/proveedor.ts
interface CorreoSaliente {
  para: string;
  asunto: string;
  texto: string;     // alternativa en texto plano
  html: string;
  responderA: string;
}
type ResultadoEnvio = { ok: true } | { ok: false; codigo: string; reintentable: boolean };
interface ProveedorCorreo {
  /** Nunca lanza: un fallo vuelve como `{ ok: false }`. No escribe el destinatario ni el cuerpo en los logs. */
  enviar(correo: CorreoSaliente): Promise<ResultadoEnvio>;
}
```

Implementaciones, elegidas por `CORREO_PROVEEDOR`: `brevo` (producción), `memoria` (tests: guarda los correos en una lista que la prueba lee) y `consola` (desarrollo local, que **no** imprime el cuerpo). Con `CONTEXT=production` el build falla si vale `memoria` o `consola`.

Un fallo `reintentable` (red, 5xx, límite diario) deja el correo `pendiente`; uno que no lo es (dirección rechazada) lo deja `fallido` y visible en el panel. El detalle de la API de Brevo (punto de acceso, cabecera de clave y formato) **se confirma con su documentación al implementar**; no está fijado aquí.

## Textos de correo
Un diccionario por idioma en `src/lib/inscripciones/correo/textos-correos.ts` (provisional hasta B-07, como los demás `textos-*.ts`). Los textos de las autorizaciones que lleva C6 **no son del diccionario**: son los guardados en el registro (los de [textos-legales.md](textos-legales.md)), porque es el justificante. C7 resume con los títulos cortos de las casillas de `textos-inscripciones.ts`.
