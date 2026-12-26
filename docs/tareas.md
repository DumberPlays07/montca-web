# Tareas · Web Montca Actiu

Actualizado: 2026-12-26 (C-03: el código (#207) ya está en `develop`, con el formulario apagado hasta que tenga sus variables (#222); fusionados también #213, #214, #216, #218, #219 y #220; antes, el mismo día: B-16: página del Repte 5 Cims; antes, 2026-12-25: B-11: página Qui som hecha (#195), falta la foto, las preguntas frecuentes de Escoles i AMPA y revisar el castellano; antes, 2026-12-23: A-25 empezada y textos legales de C-03 aprobados por Montca; antes, 2026-12-22: plazas 6/8 aplicadas en producción y publicadas con el release #210; A-34 hecha: sitemap enviado a Search Console y a Bing; la página del torneo enseña el cierre efectivo, 23/12, tras la reapertura; B-11: Escoles i AMPA publicada, faltan sus preguntas frecuentes y Qui som (#195); A-16: sigue urgente ocultar la dirección de la ficha; antes, el mismo día: C-03: spec 003 (#206) y código (#207) en revisión, falta montar el Apps Script con la cuenta de Montca; nueva C-08, «Avisa'm»; `sameAs` de B-14 pendiente de Saúl; antes, el mismo día: A-16 y A-34 al día con lo hecho con Claude in Chrome el 20/12/2026; antes, 2026-12-20: plazas del torneo 6/8 a petición de Montca; cierre automático el 20/12 y reapertura manual; O1 y O7 decididos; A-13 hecha y C-03 desbloqueada; A-16 y alta en Search Console en curso; pendientes para el 21/12; antes, 2026-12-14: B-11 empezada con la página de Contacte; nueva B-25, pulido de inscripciones tras el cierre; antes, 2026-12-06: C-05, C-06 y C-07 al día tras el release #180; spec 001 cerrada salvo lo indicado; antes, 2026-12-05: estado contrastado con el código y los PR: B-07 y C-04 hechas; B-02, B-14, C-05, C-06 y C-07 empezadas; notas de B-12, B-13 y B-19 al día; nueva B-24, atribución del mapa; antes, el mismo día: A-12, A-14, A-33 y B-17 hechas; antes, 2026-12-04: B-08 hecha: páginas legales publicadas; antes, 2026-11-29: A-33: pasos 1 a 5 hechos, cuenta de Brevo de Montca creada; antes, 2026-11-29: A-32 hecha: web en un sitio nuevo de Netlify en la cuenta de Montca; antes, 2026-11-29: A-17 y A-18 hechas: Montca aprueba los textos legales; antes, 2026-11-28: A-33: crear la cuenta de Brevo de Montca; A-32: transferir el sitio de Netlify a la cuenta de Montca; A-03 y A-26 descartadas y C-04, C-05 y C-06 ajustadas a las historias de inscripción; antes, 2026-11-25: catálogo y Repte de Montca: A-08 y A-09 empezadas; el mapa pasa a ser el menú de la web: nuevas B-21, B-22, B-23 y A-31; B-19 se replantea). Las decisiones que justifican este reparto están en [decisiones.md](decisiones.md).

Cada tarea está clasificada por **cómo se hace**:

- **A · Gestión** — sin código: hablar, comprar, configurar cuentas.
- **B · Claude Code directo** — tarea pequeña: issue → rama → PR, sin spec.
- **C · Spec Kit** — feature con lógica, datos o varios estados: specify → clarify → plan → tasks → implement.
- **D · Fase 2** — aparcado.

Quién: **S** = Saúl, **P** = Pablo, **M** = Montca. Talla: S (<2 h) · M (medio día) · L (un día o más).

Estado: ✅ Acabada (con su PR) · 🟡 Empezada · ⬜ Pendiente · ➖ No aplica. Al acabar una tarea se cambia aquí mismo, en su fila.

> **Fecha crítica: torneo de Navidad** (27/12/2026 y 3/1/2027). Las inscripciones al torneo se abrieron en la web el **05/12/2026**; se cerraron solas el **20/12/2026** y el webmaster las reabrió hasta el **23/12/2026** a las 23:59 (FR-080). El **Google Forms provisional de Montca ya no se usa** (28/11/2026): las inscripciones solo se hacen desde la web (C-05). **Cierre y reapertura (20/12/2026):** las inscripciones se cierran solas el 20/12 a las 23:59 e Iker las reabre a mano desde el panel nada más cerrarse; la reapertura manual ya está probada. **Plazas (20/12/2026, a petición de Iker):** infantil/cadet 6 equipos y juvenil/sènior 8. El camino *legal → eventos → inscripción de equipos* manda sobre la portada bonita. Ver "Orden recomendado" al final.

**Pendientes (26/12/2026)** (cada uno, también en la fila de su tarea):

- [ ] **A-16** (urgente): ocultar la dirección de la ficha de Google Business en cuanto Google apruebe el cambio de categoría.
- [ ] **C-03**: desplegar el Apps Script con la cuenta de Montca siguiendo la guía (`docs/guia-solicitudes-apps-script.md`), poner `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO` en Netlify y **volver a publicar**. Hasta entonces la web sale sin formulario (#222).
- [ ] **Saúl:** revisar los PR que Pablo fusionó el 26/12/2026 sin esperarle (#207, #213, #214, #216, #218, #219 y #220). Lo que vea se arregla en PR nuevos ([decisiones.md](decisiones.md), sección 4).



---

## A · Gestión (sin código)

### A1. Decisiones y contenido que dependen de Montca

| ID   | Tarea                                                                                                                                                           | Quién     | Bloquea a        | Estado |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------- | ------ |
| A-01 | Fecha del torneo de Navidad, fecha de apertura y cierre de inscripciones, deporte, lugar, precio (si lo hay)                                                    | M         | C-04, C-05       | ✅ Acabada (precio final y pago → A-26) |
| A-02 | Confirmar reglas del torneo: categorías (infantil+cadet / sénior), máximos de equipos y jugadores, edades exactas de cada categoría                             | M         | C-05             | ✅ Acabada |
| A-03 | Comprobar si la autorización del tutor **por correo** es válida legalmente (firma digital y papel en Softco ya están aceptadas)                                 | M + S     | C-05             | ➖ Descartada (28/11/2026): la autorización del tutor es solo en la web, con verificación por código de correo (D-6); ya no hay firma digital, papel ni autorización por correo que validar |
| A-04 | Quién de Montca gestiona solicitudes e inscritos (personas y correos), y qué plazo de respuesta se comprometen a cumplir                                        | M         | C-03, C-06       | 🟡 Empezada: plazo < 24 h; falta quién gestiona |
| A-05 | Ilustración a medida del mapa de Mariola (cada botón, un pico): boceto, visto bueno de Montca y versión final                                                   | P + M     | C-02             | ✅ Acabada: PR #12. Imagen en `src/assets/mapa/`, picos en `src/data/picos-mapa.json` (lista provisional hasta A-09); versión en alta resolución hecha en A-29 (PR #72) |
| A-06 | ¿Las actividades normales de la agenda tienen "Apunta't" con plazas, o se piden por formulario/WhatsApp?                                                        | M + S + P | C-02, C-06       | ⬜ Pendiente |
| A-07 | Logo en buena calidad, fotos de cada actividad y de Montca Sports; foto del equipo de monitores (con su permiso)                                                | M         | B-06, C-01, B-11 | ✅ Acabada: fotos, foto del equipo y logo en el Drive de Montca. **No usar la carpeta "Fotos scape room salesianos"** (sin derechos de imagen de los niños) |
| A-08 | Por actividad: dónde, edades, duración, tamaño de grupo, precio orientativo, qué incluye, ubicación en Mariola, punto de encuentro para el enlace "Com arribar" | M         | C-01             | 🟡 Empezada: el catálogo 2026-27 (resumen en [info-montca.md](info-montca.md)) da formatos, actividades, edades y aforos; faltan precios, fechas, duraciones, puntos de encuentro y fotos |
| A-09 | Próximas fechas de actividades, los 5 cimas del Repte                                                                                                           | M         | C-02             | 🟡 Empezada: el documento del Repte está resumido en [info-montca.md](info-montca.md); faltan los nombres de las 5 cimas y todas las fechas. **Preguntas para Montca (26/12/2026):** ¿ha empezado ya el Repte?, ¿están puestos los puntos de sellado en las cimas?, ¿se vende ya el Passaport, dónde y a qué precio? Mientras no conteste, la web dice que no ha empezado |
| A-31 | Que Montca diga qué fotos se pueden publicar (o cree una carpeta "Fotos per a la web" solo con las aprobadas) y pase el logo en vectorial (SVG, AI o PDF) | M | B-23, B-20 | ⬜ Pendiente |
| A-10 | Datos de la asociación para los textos legales: nombre legal, CIF, domicilio, correo de contacto, responsable de datos                                          | M         | B-08             | ✅ Acabada: el teléfono de contacto y el domicilio son los de Iker, según Montca (datos en el Drive) |
| A-23 | Preguntas frecuentes: las dudas que más les llegan sobre el torneo y de escuelas/AMPA, con su respuesta                                                         | M + S     | C-04, B-11       | ✅ Acabada: las del torneo, en [info-montca.md](info-montca.md). Las de escuelas/AMPA se añaden cuando se haga B-11 |
| A-24 | Número de WhatsApp de Montca para los enlaces `wa.me` (404, botón de WhatsApp)                                                                                  | M         | B-01, B-10       | ✅ Acabada: 722 79 60 66 (principal) y 657 39 47 01, en `src/components/contacto.ts` (PR #67) |
| A-26 | Preguntar a Montca lo que falta: precio final y forma de pago, quién revisa y confirma equipos, cómo se apuntan los equipos hasta que esté la web, si la casilla del tutor sustituye a la firma; seguro: qué aseguradora o tipo de seguro, qué datos de los jugadores se le pasan y qué documento acepta para menores de 14 sin DNI | S         | C-05, C-06, B-08 | ➖ Descartada (28/11/2026): las historias de inscripción lo resuelven: precio y pago (10 € por transferencia, RN-17 y HU-11), quién confirma (los webmasters marcan los pagos, HU-12), sin DNI de jugadores y solo datos de inscripción para la aseguradora (D-1), y autorización solo en la web (D-6). |

### A2. Cuentas e infraestructura

| ID   | Tarea                                                                                              | Quién | Notas                          | Estado |
| ---- | -------------------------------------------------------------------------------------------------- | ----- | ------------------------------ | ------ |
| A-11 | Comprar dominio montcactiu.com en OVH a nombre de la asociación                                    | M + S | Comprado en noviembre 2026      | ✅ Hecha (noviembre 2026) |
| A-12 | Apuntar el DNS del dominio a Netlify y comprobar HTTPS, y publicar con el dominio: pasos debajo del bloque de A-33 | S     | Tras A-11 (hecha), B-02 y A-32. Se hace cuando las inscripciones estén listas para publicarse | ✅ Hecha (05/12/2026) |
| A-13 | Cuenta de Google de Montca: confirmar acceso; ahí vivirán el Sheet-CRM y el Apps Script            | M + S | Bloquea C-03                   | ✅ Hecha (20/12/2026): tenemos acceso a la cuenta de Google de Montca. C-03 deja de estar bloqueada |
| A-14 | Proyecto Supabase (región UE) a nombre de Montca, con Saúl y Pablo como miembros                   | S     | Bloquea C-04                   | ✅ Hecha (05/12/2026) |
| A-15 | Servicio de envío de correo para inscripciones y avisos: proveedor decidido, **Brevo** ([decisiones.md](decisiones.md), 28/11/2026). La cuenta, el DPA y la verificación del dominio pasan a A-33 | S     | Resto en A-33                  | ✅ Hecha (28/11/2026) |
| A-16 | Ficha de Google Business                                                                           | M + S | Mejor con el dominio ya activo | 🟡 Empezada (20/12/2026, Saúl con Claude in Chrome): Montca ya tenía una ficha verificada («Montca Adventure») y se ha completado en vez de crear otra. Publicados: descripción, Instagram, TikTok y logo. En revisión de Google (hasta 7 días): el nombre «Montca Actiu», las categorías (Organizador de actividades al aire libre, Organización juvenil y Club deportivo), la web y la zona de servicio (l'Alcoià, el Comtat, Alcoi, Cocentaina, Muro, Banyeres, Bocairent, Agres y Alfafara). **Pendiente:** ⚠️ **urgente**, ocultar la dirección de la ficha en cuanto Google apruebe el cambio de categoría (ahora sale un domicilio particular); Saúl acepta la invitación de propietario; Iker hace la verificación si Google la vuelve a pedir; revisar las fotos antiguas, el cartel de «Campamentos deportivos» y el método de pago «tarjetas» que añadió Google; volver a probar «Se necesita cita»; subir fotos cuando Montca las apruebe (A-31) |
| A-25 | Pedir Google Workspace para entidades sin ánimo de lucro (correo profesional)                      | M + S | Cuando la web esté publicada   | 🟡 Empezada: decidido pedirlo (23/12/2026) |
| A-27 | Documento de Drive compartido (Saúl, Pablo y Montca) con los datos personales que no pueden ir al repo | S     | Ya hay datos que guardar        | ✅ Acabada |
| A-32 | Transferir el sitio de Netlify a la cuenta de Montca (montcaadventure@gmail.com): pasos justo debajo de la tabla | P     | Antes de configurar Supabase, el correo y el dominio en producción (A-12, A-14, A-15) | ✅ Acabada (29/11/2026). No se transfirió: sitio nuevo `montcactiu.netlify.app` en la cuenta de Montca; ver [decisiones.md](decisiones.md). PDF del DPA guardado en el Drive de Montca (05/12/2026) |
| A-33 | Crear la cuenta de Brevo de Montca (montcaadventure@gmail.com): pasos debajo del bloque de A-32 | S     | Pasos 1 a 5 hechos (29/11/2026). Antes de implementar los correos de la spec 002; la verificación del dominio solo necesita A-11 (hecha) y los pasos 1 a 4; hacerlo antes de probar los correos, no al publicar | ✅ Hecha (05/12/2026) |
| A-34 | Alta de montcactiu.com en Google Search Console (cuenta de Google de Montca) y envío del `sitemap.xml` | S | Tras A-13 (hecha). El sitemap sale con B-14 (#199): enviarlo cuando esté en producción | ✅ Hecha (22/12/2026). Alta el 20/12/2026 (Saúl con Claude in Chrome): propiedad de dominio `montcactiu.com` verificada con la cuenta de Montca mediante un registro TXT en el DNS de OVH (⚠️ **ese registro no se borra nunca**); indexación pedida para `/` y `/es/`; Saúl figura como propietario. Bing Webmaster Tools: sitio importado desde Search Console. `https://montcactiu.com/sitemap.xml` enviado en Google y en Bing con B-14 (#199) ya en producción (release #210) |

**A-32 · Transferir Netlify a la cuenta de Montca**

> Plan inicial, no se siguió: el plan gratuito no permite dos miembros y se creó un sitio nuevo en la cuenta de Montca. Ver [decisiones.md](decisiones.md) (29/11/2026).

- **Motivo:** el sitio está ahora en la cuenta personal de Pablo. El registro de tratamientos dice que el contrato de encargado de Netlify se acepta desde la cuenta de Montca, y Montca tiene que poder acceder a su propia web aunque cambie quien la mantiene. Saúl ya ha creado la cuenta de Netlify de Montca, que está vacía.
- **Pasos:**
  1. Desde la cuenta de Montca, invitar a Pablo como miembro del equipo. Para transferir un sitio, hay que ser miembro de los dos equipos.
  2. Pablo transfiere el sitio desde su equipo al de Montca (configuración del sitio → opción de transferir a otro equipo).
  3. Comprobar después de la transferencia:
     - que el sitio sigue enlazado al repositorio de GitHub y que un push a `main` despliega (si no, volver a conectar el repositorio);
     - que las variables de entorno y la configuración de build se han mantenido;
     - que la web publicada sigue funcionando igual.
  4. Borrar la variable `PUBLIC_FUENTE_EQUIPOS` si existe (ya no se usa) y comprobar que `PUBLIC_FUENTE_PLAZAS` no está en `prueba`.
  5. Aceptar el contrato de encargado del tratamiento (DPA) de Netlify desde la cuenta de Montca.
  6. Dar acceso a Saúl. Si el plan gratuito no permite tantos miembros, decidir entre Pablo y Saúl quién se queda con acceso y anotarlo en [decisiones.md](decisiones.md).
  7. Cuando esté hecho, actualizar la fila de Netlify en la tabla de encargados de [legal/tratamientos.md](legal/tratamientos.md) (estado del DPA) y añadir una entrada en [decisiones.md](decisiones.md) con la fecha de la transferencia.

**A-33 · Crear la cuenta de Brevo de Montca**

- **Motivo:** Brevo es el proveedor de correo de las inscripciones ([decisiones.md](decisiones.md), 28/11/2026). La cuenta tiene que ser de la asociación para que el contrato de encargado sea entre Brevo y Montca, y para que el acceso no dependa de una persona.
- **Pasos:**
  1. Crear la cuenta con montcaadventure@gmail.com y los datos de la asociación (nombre, NIF, dirección del aviso legal y dominio de la web). **✅ Hecho (29/11/2026):** cuenta creada con montcaadventure@gmail.com y los datos de la Associació Juvenil i Esportiva Montca Actiu (web montcactiu.com y la dirección del aviso legal). Un solo usuario, el de Montca. El NIF no se pone: el plan gratuito no tiene campo para él (solo se pide en los datos de facturación al pasar a un plan de pago). La cuenta está a nombre de la asociación con su nombre, su dirección y su web.
  2. Plan gratuito por ahora. Antes de abrir inscripciones, comprobar que su límite diario de envíos basta para los días de más inscripciones. **✅ Hecho (29/11/2026):** plan gratuito, 300 correos al día, y basta. Con el torneo lleno (14 equipos, 72 adultos y 80 menores), el peor día son unos 246 correos (C1 + C4 + C2 + C5); C6 y C7 dependen del ritmo con que se marquen los pagos. En todo el torneo salen unos 500-550. Si un día se superase el límite, la cola de reintento (research R7) los envía al día siguiente.
  3. Activar la verificación en dos pasos y guardar la contraseña en un sitio al que Montca también tenga acceso. **✅ Hecho (29/11/2026):** verificación en dos pasos por SMS al teléfono del contacto de Montca. La contraseña y los códigos de recuperación están en el documento privado de Montca, no en el repositorio.
  4. Al aceptar los términos se acepta el DPA (apéndice 3). Repasar la lista de subencargados de Brevo. **✅ Hecho (29/11/2026):** DPA aceptado al crear la cuenta (términos del 01/10/2025) y lista de subencargados revisada; está resumida en [legal/tratamientos.md](legal/tratamientos.md), sección 4. Desactivados: Aura IA (todos los agentes), el acceso del soporte de Brevo a la cuenta y las noticias de marketing de Brevo; no hay nada de SMS activado. Las notificaciones de actividad de Brevo siguen activadas. El seguimiento de aperturas y clics no se puede quitar en el plan gratuito: está en modo anónimo ([decisiones.md](decisiones.md), 29/11/2026).
  5. Actualizar la fila de Brevo en la tabla de encargados de [legal/tratamientos.md](legal/tratamientos.md): DPA aceptado, con fecha. **✅ Hecho (29/11/2026).**
  6. Más adelante (no al crear la cuenta):
     - verificar el dominio de envío (SPF/DKIM) con registros DNS en OVH cuando el dominio esté conectado (solo depende de A-11, hecha, y de los pasos 1 a 4; son registros DNS en OVH que no afectan a la web). Hacerlo antes de probar los correos de la spec 002, no al publicar;
     - generar la clave de API al implementar los correos de la spec 002 y guardarla solo en las variables de entorno de Netlify, nunca en el repositorio.

**A-12 · Conectar montcactiu.com a Netlify y publicar con el dominio**

- **Motivo:** el dominio ya está comprado (A-11) pero la web sigue en la dirección de Netlify con el `noindex` de la demo. Se hace cuando las inscripciones estén listas para publicarse, con el sitio ya en la cuenta de Montca (A-32).
- **Pasos:**
  1. Añadir `montcactiu.com` como dominio del sitio en Netlify y poner en OVH los registros DNS que Netlify indique. **Solo se tocan los registros de la web** (el dominio sin `www` y `www`): no se cambian los servidores de nombres ni se borra ningún otro registro, en especial los de Brevo (SPF, DKIM y DMARC) si ya existen.
  2. Comprobar que el HTTPS funciona y que `www` y el dominio sin `www` llevan al mismo sitio.
  3. Definir `site` con `https://montcactiu.com` en `astro.config.mjs` (línea 13) y quitar el `TODO` de `src/layouts/BaseLayout.astro` (línea 67), que existe para esto.
  4. Quitar el bloque `noindex` global de `netlify.toml` (línea 9, B-17). Las cabeceras `noindex` propias de las páginas de inscripción y de administración se quedan.
  5. Comprobar que `og:image` y los enlaces absolutos usan el dominio nuevo.
  6. Comprobar que la verificación del dominio de Brevo (A-33) sigue activa tras el cambio de DNS.

### A3. Legal

| ID   | Tarea                                                                                                                   | Quién | Notas                                      | Estado |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------ | ------ |
| A-17 | Redactar aviso legal, política de privacidad y política de cookies (plantilla + revisión de alguien con criterio legal) | S + M | **Antes de publicar cualquier formulario** | ✅ Hecha (29/11/2026): Montca aprueba la política de privacidad, las capas de los formularios y la de cookies en [legal/](legal/). El aviso legal se escribe en B-08, con el domicilio del documento de Drive |
| A-18 | Texto de consentimiento de derechos de imagen (adultos) y de autorización parental + imagen (menores)                   | S + M | Bloquea C-05                               | ✅ Hecha (29/11/2026): Montca aprueba los textos de [legal/consentimientos.md](legal/consentimientos.md) |
| A-19 | Definir qué datos se piden, para qué, cuánto tiempo se guardan y quién los ve                                           | S + M | Entra en la privacidad y en las specs      | ✅ Acabada: [legal/tratamientos.md](legal/tratamientos.md), plazos validados por Montca |
| A-30 | Meter el Google Forms de Montca en el registro de tratamientos y en la privacidad (canal, encargado, plazo y borrado de la hoja de respuestas) y confirmar que el Forms informa de la privacidad (issue #70) | S + M | Bloquea publicar el botón al Forms (C-04) | ➖ Descartada (28/11/2026): el Google Forms provisional ya no se usa; las inscripciones solo se hacen desde la web |

### A4. Equipo (Saúl + Pablo)

| ID   | Tarea                                                                                                                                                          | Notas                              | Estado |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------ |
| A-20 | Cerrar lo que sigue "por confirmar" en decisiones.md: content collections (tras ver Astro) y avisos con `wa.me`                                                 | Repaso general hecho el 2026-11-15 | ⬜ Pendiente |
| A-21 | Limpieza del repo por consenso: mover `MD's/Instruccions web i bot` a `docs/fase-2/bot-reels.md` o borrarlo; revisar `docs/ideas/`, `sprint-01.md` y qué sobra | No dejar basura                    | 🟡 Empezada: borrado `Docs`; faltan `MD's/`, `docs/ideas/` y `sprint-01.md` |
| A-22 | Rehacer el backlog del sprint 1 y crear los issues a partir de este archivo                                                                                    |                                    | ✅ Acabada: issues #13–#51 creados con etiquetas de tipo, responsable y "camino del torneo"; qué entra en cada sprint se decide en la planning |
| A-28 | Hacer público el repositorio, tras comprobar que no hay datos personales ni claves en los archivos ni en el historial                                          | Necesario para B-02                | ✅ Acabada: PR #61; auditoría del historial en el issue #32 |
| A-29 | Conseguir `mapa-definitivo` en alta resolución (≥ 2400 px de ancho) con el mismo encuadre y sustituir la de 1024 px | **Antes de publicar.** Si el encuadre cambia, hay que recolocar los picos (ver `scripts/mapa/README.md`) | ✅ Acabada: PR #72. 2560 × 1430 px en WebP (97 KB), ampliada con Real-ESRGAN; mismo encuadre, picos sin cambios |

---

## B · Claude Code directo (issue → rama → PR)

| ID   | Tarea                                                                                                                                                                                                                                                                                                                   | Quién               | Talla | Tecnología         | Depende de             | Estado |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----- | ------------------ | ---------------------- | ------ |
| B-01 | Estructura del proyecto Astro: carpetas, layout base, `lang` correcto, quitar plantilla por defecto; el layout exige `title`, `description` e imagen para compartir en cada página; página 404 bilingüe con enlaces a Agenda, Activitats y WhatsApp                                                                     | P                   | S     | Astro              | —                      | ✅ Acabada (#2, #9) |
| B-02 | Netlify: conectar repo, vistas previas por PR, `netlify.toml`. **Programar también una publicación diaria de la web** (por ejemplo, un build hook de Netlify que llame cada noche una GitHub Action con `cron`): la franja de la portada y el estado de las inscripciones de los eventos (C-04) se calculan al construir, y sin ella la franja no aparece sola cuando abre un evento futuro                                                                                                                                                                                                                                                           | S                   | S     | Netlify            | —                      | 🟡 Empezada: `netlify.toml`, repo conectado y vistas previas (#92); falta la publicación diaria (por replantear: cada despliegue de producción gasta créditos de Netlify) |
| B-03 | Inicializar Spec Kit en rama propia con `--script sh`, sin perder el `CLAUDE.md` actual; comprobar que los scripts corren en el Windows de Saúl (Git Bash)                                                                                                                                                              | S                   | S     | Spec Kit           | —                      | ✅ Acabada (#5, #7) |
| B-04 | Escribir la constitución (`/speckit-constitution`) y actualizar `CLAUDE.md` con el flujo nuevo                                                                                                                                                                                                                          | S + P               | M     | Spec Kit           | B-03                   | ✅ Acabada (#7) |
| B-05 | Mover los hooks de Impeccable de `settings.local.json` a `.claude/settings.json` para que los tengamos los dos                                                                                                                                                                                                          | P                   | S     | Claude Code        | —                      | ✅ Acabada (#4) |
| B-06 | `/impeccable init` → PRODUCT.md y DESIGN.md                                                                                                                                                                                                                                                                             | P                   | M     | Impeccable         | A-07                   | ✅ Acabada (#3) |
| B-07 | i18n VAL/CAST: rutas, diccionarios en `src/i18n`, selector de idioma. El idioma va solo en la ruta; no se guarda en el navegador                                                                                                                                                                                                                                                    | S                   | M     | Astro i18n         | B-01                   | ✅ Acabada (#66, #93, #96): rutas `/es/`, textos en `src/components/textos-*.ts` (no en `src/i18n`) y selector VAL/CAST en la cabecera; nada se guarda en el navegador |
| B-08 | Páginas legales (aviso legal, privacidad, cookies) y enlaces en el pie. **Aviso:** el aviso legal tiene que llevar el domicilio (art. 10 LSSI); está en el documento de Drive y se mete al hacer esta tarea; ajustar los enlaces internos de los textos legales (/privacidad, /aviso-legal) a las rutas por idioma de B-07                                                                                                                                                                                                                                                  | S                   | S     | Astro              | A-17                   | ✅ Acabada (04/12/2026): aviso legal aprobado por Montca el 04/12/2026, sección 4 incluida; AVISO_LEGAL_DOMICILIO creada en Netlify |
| B-09 | Menú fijo, pie y barra inferior en móvil (Agenda · Activitats · WhatsApp); enlace "← tornar" en fichas y eventos (sin migas de pan). Con esta primera pieza visual sale también `DESIGN.md` (no lo crea `/impeccable init`)                                                                                         | P                   | M     | Astro + Impeccable | B-06                   | ✅ Acabada (#66) |
| B-10 | Botón de WhatsApp siempre visible (`wa.me` con mensaje escrito)                                                                                                                                                                                                                                                         | P                   | S     | Astro              | B-09                   | ✅ Acabada (#67). Falta probar en un móvil real que WhatsApp abre el chat con el mensaje |
| B-11 | Páginas informativas: Qui som (con foto de equipo), Contacte, Escoles i AMPA (parte informativa y preguntas frecuentes)                                                                                                                                                                                                 | P (UI) + S (textos) | M     | Astro              | B-07, B-09, A-07, A-23 | 🟡 Empezada: hechas Contacte (#194), Escoles i AMPA (#200, en producción con el release #210, sin fotos) y Qui som (#195). **Pendiente, de Montca:** la foto del equipo para Qui som (sale sola al ponerla en `src/assets/fotos/equip/`), las preguntas frecuentes de Escoles i AMPA (salen solas en `src/data/preguntas-escoles-ampa.json`, hoy vacío) y revisar el castellano de Qui som, que es traducción nuestra |
| B-12 | Imágenes optimizadas con `<Image>` de Astro; nada de fotos incrustadas en el HTML                                                                                                                                                                                                                                       | P                   | S     | Astro              | A-07                   | ✅ Acabada (#71): componente `Foto.astro`; `site` con el dominio en `astro.config.mjs` (#173) |
| B-13 | Cuenta atrás de Montca Sports / próximo evento ("Properament" si no hay fecha)                                                                                                                                                                                                                                          | P                   | S     | Astro              | C-04                   | ✅ Acabada (#100, #104): con días, horas, minutos y segundos |
| B-14 | SEO técnico: sitemap, `hreflang`, robots (`noindex` en la gestión de Montca y en los enlaces de equipo), schema `SportsOrganization` (o `LocalBusiness` si hay local abierto al público) y `Event` para el torneo, imagen para compartir por defecto y la del torneo. Título y descripción por página ya vienen de B-01 | S                   | M     | Astro              | B-07, A-12             | 🟡 Hecha en código (PR de B-14, 20/12/2026): `sitemap.xml`, `robots.txt`, canónica y `hreflang` (`ca`, `es`, `x-default`) en cada página pública, `SportsOrganization` en la portada y prueba sobre `dist/` (`scripts/seo.dist-test.ts`); antes, `Event` del torneo, imagen para compartir y `noindex` en `netlify.toml`. Falta, tras pasar a producción: enviar el sitemap a Google Search Console |
| B-15 | Aviso de cookies (solo si se usa algo que lo exija: analítica, embeds de Instagram)                                                                                                                                                                                                                                     | S                   | S     | Astro              | A-17                   | ➖ No aplica: la web no usa cookies que necesiten consentimiento (decisiones.md, sección 3). Se reabre si se añade algo de terceros |
| B-16 | Página Repte 5 Cims (informativa)                                                                                                                                                                                                                                                                                       | P                   | M     | Astro              | A-09                   | 🟡 Empezada: página hecha en VAL y CAST (#216, en `develop`), con lo que hay en [info-montca.md](info-montca.md) y en futuro: dice que el Repte todavía no ha empezado. **Pendiente, de Montca (A-09):** si ha empezado (y entonces pasar los textos a presente), los nombres de los cinco cims, las fechas de las salidas, el precio del Passaport y revisar el castellano |
| B-17 | Revisión final antes de publicar: `/impeccable audit` + `polish`, enlaces rotos, móvil; comprobar en las herramientas del navegador que las páginas públicas no guardan cookies ni datos                                                                                                                                                                                                                                  | P + S               | M     | Impeccable         | Todo                   | ✅ Hecha (05/12/2026) |
| B-18 | Lenguaje de movimiento: instalar en el proyecto las skills `animate` y `review-animations` de Emil Kowalski (el diseño lo sigue llevando Impeccable); hacer la lista de momentos que se mueven y para qué; escribir la sección "Movimiento" de DESIGN.md (duraciones, curvas, solo `transform` y `opacity`, nada en bucle, alternativa con `prefers-reduced-motion`) y pasarla a variables de CSS en `global.css`. Apuntar la decisión en decisiones.md | P | S | Impeccable + skills de Emil | — | ✅ Acabada: PR #107 |
| B-19 | Animaciones de los botones del mapa según la sección Movimiento de DESIGN.md: aparición escalonada, se levantan al pasar el ratón y "vuelan" al apartado al pulsar (transición entre páginas). Solo transform y opacity, sin librerías; revisión con `review-animations` y `/impeccable audit` | P | M | `animate` + Impeccable | B-21 | ✅ Acabada: PR #114. Después, la flecha de la franja y de la cuenta atrás (#117) y la animación de la viñeta (#122); el borde de la viñeta se revisó y no hacía falta cambiarlo (#84) |
| B-20 | Logo de Montca Actiu en SVG a partir de `scripts/logo/fuentes/` (o del original si Montca lo pasa): símbolo y logo completo con los verdes de DESIGN.md; usarlo en la cabecera, el pie, el favicon y la imagen para compartir | P | S | Impeccable | — | ✅ Acabada: PR #105 |
| B-21 | **Mapa como menú**: botones de Castell y Cocentaina (nuevos) y de Montcabrer, Morro del Porc, Alt de Santa Maria, Alt de la Replana y Alt de la Codolla, cada uno con su apartado (ver decisiones.md, 25/11); etiqueta con el destino siempre visible, que se oculta al abrir la viñeta; viñeta con botón para ir al apartado; botones en amarillo (tono nuevo en DESIGN.md, con contraste comprobado); el resto de picos, sin botón; la lista accesible pasa a ser la de destinos | P | M | Astro + Impeccable | B-20 | ✅ Acabada: PR #112 |
| B-22 | **Escena de entrada del mapa**, una sola vez al cargar: la boira se levanta, ráfagas de brisa, una bandada de pájaros en V y dos o tres excursionistas (torso de colores vivos distintos del amarillo de los botones y del teja; cabeza en tres tonos de piel) que suben un tramo del sendero y se quedan quietos. Sin bucles; con movimiento reducido no hay escena y los excursionistas salen quietos. Apartado propio en la sección Movimiento de DESIGN.md | P | M | `animate` + Impeccable | B-19 | ✅ Acabada: PR #116. Los excursionistas suben en zigzag y los pájaros cruzan despacio: la escena dura hasta 4,9 s (WCAG 2.2.2) |
| B-23 | **Galeria**: página con las fotos que Montca apruebe (permiso de imagen confirmado, sin la carpeta "Fotos scape room salesianos", sin GPS) | P | S | Astro + `Foto` | A-31 | 🟡 Empezada: página Pròximament y botón en el mapa (#112); faltan las fotos (A-31) |
| B-24 | Atribución del mapa (Copernicus DEM y OpenStreetMap) según [decisiones.md](decisiones.md) (20/11) y `scripts/mapa/README.md` | P | S | Astro | — | ✅ Acabada: PR #183 (créditos completos justo debajo del mapa) |
| B-25 | Pulido de inscripciones tras el cierre (después del 20/12/2026): lista debajo de la tabla | P (+ S en lo que toque su zona) | M | Astro + CSS | Cierre de inscripciones (20/12/2026) | 🟡 Empezada: hecho todo lo de la lista y en `develop` desde el 26/12/2026 (#213; el enlace de invitación en el bloque clave de C1, en #214) menos el `validFrom`, que se revisa con el siguiente evento |

**B-25 · Qué entra** (no antes del 20/12/2026):

- **Audit T201:** #7 (hueco del nombre en S4/S5 en escritorio), #8 (flecha y marca de estado en S8) y #12 (`1.75rem` fuera de escala en `PantallaEstado`).
- **Reflujo a 180 px (T196):** tabla de S1, títulos de tramo de S5, portal y código de equipo de S7.
- **Incoherencias del #190:**
  - panel de webmasters: flecha, radios del filtro y «Veure dades»;
  - C1: el enlace de invitación va fuera del bloque clave;
  - correo: peso 700 y botones sin radio;
  - `h1` fuera de escala (es el #12 del audit);
  - comentario desfasado sobre la sombra en `global.css`.
- **JSON-LD:** revisar el `validFrom` al preparar el siguiente evento (sale de la apertura del YAML, 25/11, y la web abrió el 05/12).

---

## C · Spec Kit (una spec por feature)

| ID   | Feature                                                                                                                                         | Quién              | Tecnología                                | Depende de                   | Estado |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------- | ---------------------------- | ------ |
| C-01 | **Actividades**: modelo de datos, ficha y página de cada actividad (sin reels hasta D-01)                                                       | S (datos) + P (UI) | Astro content collections (por confirmar) | B-07, A-08                   | ⬜ Pendiente |
| C-02 | **Portada**: buscador (Qui sou? / Què vos ve de gust?) que filtra mapa y agenda; usa `MapaMariola` de B-19 y añade la transición al filtrar                                                                 | P                  | Astro + JS en cliente                     | C-01, A-05, A-06, B-19       | ⬜ Pendiente |
| C-03 | **Formulario de solicitudes + CRM**                                                                                                             | S                  | Astro + Apps Script + Google Sheets       | A-13, B-08                   | 🟡 Empezada (22/12/2026): spec 003 (#206, en `specs/003-solicitudes-crm/`) y código (#207, en `develop` desde el 26/12/2026): formulario en Contacte (`#formulari`), Function `/api/solicitud` delante del Apps Script, páginas de agradecimiento y error, Apps Script con su guía. Legal en #205 y `privacidad-v2` en #212, aprobada por Montca y con el valenciano revisado por Saúl (23/12/2026). **Sale apagado:** sin las dos variables de Netlify, la web se publica sin formulario (#222). **Falta:** desplegar el Apps Script con la cuenta de Montca siguiendo la guía (`docs/guia-solicitudes-apps-script.md`), poner las dos variables y volver a publicar; que Montca diga quién gestiona las solicitudes (A-04, propiedad `RESPONSABLES`); revisar el valenciano del formulario y de los correos (`textos-solicitudes.ts` y `Textos.js`) |
| C-04 | **Eventos y torneo de Navidad**: sección Eventos, página del torneo, contador de plazas libres por categoría (HU-19, sin lista pública de equipos), botón Inscribir-se               | S (datos) + P (UI) | Astro + Supabase                          | A-14, A-01                   | ✅ Acabada: spec 001 (#69, en `specs/001-eventos-torneo/`) implementada (#75, #78, #86, #88, #90, #126, #130, #169) y plazas desde la base (#167). Al terminar el torneo, la ficha dice «Finalitzat» y sale de la lista sin volver a publicar (#218) |
| C-05 | **Inscripción de equipos**: página de inscripción, capitán, enlace y código para jugadores, límites, menores (con verificación del tutor)                                             | S                  | Supabase + Netlify Functions + correo     | C-04, A-02, A-18, B-08 | 🟡 Empezada: spec 002 implementada (#150–#164, #177, #179, #180) y abierta en producción el 05/12/2026 (#173); comprobaciones finales hechas: T194 y T195 (#181), T196 y T197 (#186), T199 y T200 (#188), T201 (#185), T204 (#190); T205 y T211 cerradas (#201, 20/12/2026). Plazas cambiadas a 6/8 (#198, 20/12/2026), aplicadas en la base de producción y publicadas (release #210, 22/12/2026). Quedan el lector de pantalla (T198), la prueba con personas (T202, propuesta de cierre en #201), ver un C3 real (T215) y el límite diario de Brevo (T219) |
| C-06 | **Gestión para Montca**: ver inscritos, marcar pagos, abrir/cerrar inscripciones, crear eventos; fechas de la agenda si así se decide | S                  | Supabase (login) + Astro                  | C-04, A-04                   | 🟡 Empezada: panel de webmasters con login y doble factor, pagos, estados, lista sin permiso de imagen y abrir/cerrar (#160, #161, #165); borrado por plazos (US19, #179) en producción desde el 06/12/2026 (#180). Reapertura manual desde el panel probada (20/12/2026). Exportar, crear eventos desde el panel y la agenda no están en la spec 002 |
| C-07 | **Avisos por correo**: confirmaciones, "qué llevar", recordatorio el día antes                                                                  | S                  | Netlify Scheduled Functions + correo      | C-05, A-15                   | 🟡 Empezada: correos C1 a C8 de la spec 002 (#152, #158, #159, #161, #177), C8 comprobado en producción el 06/12/2026; el recordatorio del día antes y el aviso al capitán cuando se apunta alguien no están en ninguna spec |
| C-08 | **«Avisa'm»**: apuntarse para que avisen cuando haya fecha de algo que sale en «Pròximament» (Montca Camp, eventos sin fecha) | S | Por decidir en su spec | C-03 | ⬜ Pendiente: sale de C-03, que lo deja fuera (22/12/2026). Decidir en la spec si es un tipo más del formulario de solicitudes o una lista aparte, y qué base legal y plazo tiene |

### Qué tiene que cubrir cada spec (para no olvidarlo al escribirla)

**C-01 · Actividades**

- Toda imagen lleva texto alternativo obligatorio en VAL y CAST: es un campo del modelo y el build falla si falta.
- Cada página de actividad enlaza a actividades relacionadas, a la agenda y al contacto.
- Enlace "Com arribar" al punto de encuentro en Google Maps. Enlace, no mapa incrustado (evita cookies y peso).

**C-02 · Portada**

- El mapa lleva la atribución obligatoria completa de Copernicus DEM y OpenStreetMap (texto en `scripts/mapa/README.md`).
- La imagen del mapa es apaisada (1024 × 572): revisar cómo se ve y si los botones se pueden pulsar en un móvil de 375 px.

**C-03 · Formulario + CRM**
- Un solo formulario para todo tipo de contacto: particular, grupo, escuela/AMPA, empresa. Campos que cambian según el tipo (p. ej. escuela → centro, nº de alumnos, edades, fecha aproximada).
- Destino: Apps Script en la cuenta de Google de Montca → fila nueva en un Sheet.
- El Sheet es el CRM y tiene que ser cómodo: columnas de estado (nova / contestada / en curs / tancada), quién la lleva, notas, fecha; filtros por tipo y estado; colores por estado; vista resumen.
- Aviso al equipo por correo con los datos y enlace directo a la fila.
- Respuesta automática a quien escribe, en su idioma (VAL/CAST).
- Antispam: campo trampa oculto + validación en el script.
- Casilla de privacidad obligatoria con enlace a la política.
- Qué pasa si se supera la cuota diaria de correos de Apps Script (que la fila se guarde siempre aunque el correo falle).
- "Avisa'm" (Montca Camp, eventos sin fecha): fuera de C-03 (decisión de Saúl, 22/12/2026); es la C-08.
- Página de agradecimiento tras enviar: confirma que ha llegado, dice qué pasa ahora y en cuánto tiempo responde Montca, y ofrece WhatsApp si corre prisa.
- El plazo de respuesta (A-04) aparece junto al botón de enviar, en la página de agradecimiento y en la respuesta automática.

**C-04 · Eventos y torneo**
- Sección Eventos independiente del formulario de contacto; el torneo de Navidad es el primer evento.
- Página del torneo: información, fechas (27/12/2026 y 3/1/2027), lugar (Poliesportiu Municipal de Cocentaina), deportes (fútbol sala, básquet y pádel; **cada equipo juega los tres**), precio (máx. 10 € por jugador), categorías, normas. Datos públicos en [info-montca.md](info-montca.md).
- Contador de plazas por categoría: equipos que ocupan plaza sobre el máximo («5 de 8 equipos» o «Completa»), sin ningún dato personal ni lista de equipos o de jugadores (HU-19 y D-4 de las [historias](historias-usuario-inscripciones.md)).
- Debajo, botón **Inscriure's** → lleva a otra página (la de inscripción, C-05).
- Estado de inscripciones (pròximament / obertes / completes / tancades) y fecha de cierre.
- Pensado para reutilizarse con el siguiente evento sin reprogramar.
- Mientras las inscripciones estén abiertas, franja del torneo en lo alto de la portada, visible sin hacer scroll.
- Preguntas frecuentes en la página del torneo: el texto está en [info-montca.md](info-montca.md).
- Enlace "Com arribar" al lugar del torneo y datos `Event` para buscadores.

**C-05 · Inscripción de equipos** (diseño de Saúl del 2026-11-18, actualizado el 2026-11-28 según las [historias de usuario](historias-usuario-inscripciones.md), que mandan; los casos raros se cierran en `clarify`)
- Cualquier jugador puede crear un equipo; quien lo crea queda como **administrador del equipo**.
- Lo primero que se pide es la **fecha de nacimiento del capitán**, que decide la categoría y el formulario: juvenil/sénior (2010 o antes) o infantil/cadete (2011–2014). En infantil/cadete se piden el correo del tutor y un teléfono de contacto, y esa fecha no se guarda (HU-01).
- **Juvenil/sénior** (HU-06): nombre y apellidos, fecha de nacimiento, correo, teléfono de todos los jugadores y contacto de emergencia opcional. Casillas: normas, aptitud y protección de datos (obligatorias), imagen y futuras actividades (opcionales). Sin DNI ni dorsal.
- **Infantil/cadete**, lo rellena el tutor (HU-07, HU-08): del menor, nombre y apellidos y fecha de nacimiento (sin teléfono, correo ni DNI); del tutor, nombre y apellidos, DNI, fecha de nacimiento (para comprobar que es mayor de edad), correo, teléfono y relación con el menor; segundo contacto de emergencia opcional; datos de salud opcionales (casilla A4 solo si se rellenan); casillas A1 a A7 con los textos del Anexo A.
- **Verificación del tutor** (HU-09): el menor solo queda inscrito al verificar el código que llega al correo del tutor. Recordatorio a las 24 h y borrado a las 48 h. La autorización es **solo en la web**: sin firma digital, papel ni Softco.
- La casilla de imagen es una sola en cada formulario. Se guarda si cada persona la ha marcado, para la lista de C-06.
- Al crear el equipo, el capitán (o su tutor, en infantil/cadete) recibe **por correo el enlace de invitación, un código de 6 cifras y un enlace de gestión**. Se entra en un equipo con el enlace o con el código (con límite de intentos) y se llega al formulario de la categoría del equipo.
- Categoría por año de nacimiento: **Infantil/Cadet** 2011–2014 · **Juvenil/Sènior** 2010 o antes. Hay menores en las dos.
- Límites: Infantil/Cadet máx. 6 equipos, 5–10 jugadores · Juvenil/Sènior máx. 8 equipos, 5–12 jugadores (hasta el 20/12/2026 eran 8 y 6; los cambió Montca).
- Estados del equipo, calculados solos (HU-17): **creado** (menos de 5 jugadores) → **inscrito** (5 o más) → **completo** (10 en infantil/cadete, 12 en juvenil/sénior). Un equipo `creado` ya ocupa plaza de su categoría.
- Página de confirmación tras crear el equipo: dice que el enlace llega por correo. Otra más sencilla para cada jugador que se apunta.
- Las páginas con enlace de equipo no se indexan (`noindex`).
- El capitán (o su tutor) ve en su panel (HU-15) solo el nombre y el estado de cada jugador, sin datos de contacto ni de salud.
- Casos a resolver en `clarify`:
  - Equipo que no llega al mínimo antes del cierre.
  - Enlace reenviado a desconocidos.
  - Jugador que se borra.
  - Jugador nacido en un año que no es de la categoría del equipo.
  - Equipos apuntados antes de que esté la web.

**C-06 · Gestión para Montca** (actualizado el 2026-11-28 según las [historias de usuario](historias-usuario-inscripciones.md))
- Acceso con login solo para las personas de A-04.
- Ver equipos y jugadores, el estado de cada inscripción y marcar los pagos (HU-12). La autorización del tutor se verifica sola con el código: no hay nada que validar a mano.
- Jugadores sin permiso de imagen marcados en la vista de equipos, y **lista de quién no puede salir en fotos y vídeos** (nombre y equipo) para pasarla a los encargados de redes sociales.
- Ver el estado de cada equipo (creado, inscrito, completo; se calcula solo) y filtrar por estado (HU-12, HU-17).
- Dar de alta a mano los equipos que se apunten antes de que la inscripción por la web esté lista.
- Exportar inscritos.
- Abrir y cerrar inscripciones, crear el siguiente evento.
- Borrar los datos de cada tipo cuando acaba su plazo de conservación (HU-18).

**C-07 · Avisos por correo**
- Confirmación al inscribirse, aviso al capitán cuando se apunta alguien, recordatorio el día antes con punto de encuentro, hora y qué traer.
- Siempre por correo. Botones `wa.me` con el mensaje escrito: por confirmar.

---

## D · Fase 2 (aparcado)

| ID   | Tarea                                                                             | Notas                                                             | Estado |
| ---- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------ |
| D-01 | Bot de Telegram que publica reels en la web                                       | Guía ya escrita por Pablo. Hasta entonces la web no muestra reels | ⬜ Pendiente |
| D-02 | Lectura automática de Instagram para publicar próximas actividades                | Requiere app de Meta y cuenta Business                            | ⬜ Pendiente |
| D-03 | Recordatorios por WhatsApp Business API                                           | De pago por mensaje                                               | ⬜ Pendiente |
| D-04 | Pago online de inscripciones                                                      | Solo si Montca lo pide                                            | ⬜ Pendiente |
| D-05 | Pasaporte digital con sellos del Repte 5 Cims                                     |                                                                   | ⬜ Pendiente |
| D-06 | SEO de contenidos (artículos, palabras clave)                                     | Tras publicar                                                     | ⬜ Pendiente |
| D-07 | Reseñas reales: enlazar las de Google Business y pedir reseña tras cada actividad | Tras A-16. Mientras tanto, 2 o 3 testimonios con permiso          | ⬜ Pendiente |
| D-08 | Bloque "Ho hem fet amb…" en Escoles i AMPA con ejemplos reales                    | Necesita contenido y permisos de imagen de menores                | ⬜ Pendiente |

---

## Orden recomendado

1. **Base** (en paralelo): A-11 (comprar el dominio ya) · A-27, A-28 → B-02 · B-07 · A-20, A-21, A-22 · A-13, A-14 · pedir a Montca A-07 y A-08.
2. **Spec Kit listo**: B-03, B-04.
3. **Legal**: A-17, A-18, A-19 → B-08.
4. **Camino del torneo** (prioridad por fecha): C-04 → C-05 → C-06 (mínimo) → C-07.
5. **Formulario**: C-03 (puede ir en paralelo con el paso 4; lo lleva Saúl, así que va detrás de C-05 si hay que elegir).
6. **Web pública**: B-09, B-10, C-01, C-02, B-11, B-12, B-13, B-16.
7. **Salida**: A-12, B-14, B-15, A-16, B-17 → A-25 (Google Workspace, con la web ya publicada).
