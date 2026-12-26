# Feature Specification: Formulario de solicitudes con CRM

**Feature Branch**: `docs/spec-003-solicitudes`

**Created**: 2026-12-22

**Status**: Draft

**Input**: C-03 de [`docs/tareas.md`](../../docs/tareas.md): formulario de solicitudes con CRM. Fuente de verdad: las 20 decisiones de Saúl del 22/12/2026 (respuestas a grill-me) y las tres que vinieron después (límite por IP en el Apps Script, lista de actividades y `?tipus=`), junto con la constitución 2.1.1, [`docs/legal/tratamientos.md`](../../docs/legal/tratamientos.md) (T1), [`docs/legal/capas-formularios.md`](../../docs/legal/capas-formularios.md) (apartado 1, aprobado) y [`docs/decisiones.md`](../../docs/decisiones.md).

Esta spec **no reabre** ninguna de esas decisiones. Cuando un requisito sale de una, lo dice entre paréntesis (D1 a D20 son las decisiones en el orden de la sección «Decisiones de origen»; G1 a G3, las respuestas de grill-me).

## Alcance y relación con otras specs

**Dentro**: el formulario de solicitudes en la página de Contacte (en valenciano y en castellano), la recepción y validación en el servidor de la web, la fila en el Sheet que hace de CRM, el aviso por correo a Montca, la respuesta automática a quien escribe, las páginas de agradecimiento y de error, el formato del Sheet (estados, colores, filtros, resumen), el aviso mensual de las solicitudes que han cumplido su plazo y la guía para desplegarlo todo con la cuenta de Google de Montca.

**Fuera de alcance**:

- **«Avisa'm»** (Montca Camp y eventos sin fecha): será otra tarea cuando haya fecha (D5).
- Captcha o cualquier servicio de terceros contra el spam (D8).
- Borrar filas de forma automática: el aviso mensual solo marca y avisa (D17).
- Un panel propio para gestionar solicitudes: el CRM es el Sheet (decisión del 15/11/2026).
- Elegir la tecnología: va en `/speckit-plan`, aunque las decisiones de origen ya fijan las piezas (Function de Netlify, Apps Script y Sheet).

**No se incluye en este repositorio**: la URL del Apps Script, el secreto compartido, las direcciones que reciben el aviso ni ningún dato personal (el repositorio es público). Van en las propiedades del Apps Script o en las variables de Netlify (decisión del 18/11/2026).

## Decisiones de origen

| # | Decisión |
|---|---|
| D1 | El formulario envía a un servidor propio de la web (`/api/solicitud`), que valida, limita los intentos por conexión con un *hash* de la IP y reenvía al Apps Script. La dirección del Apps Script nunca llega al navegador. El aviso y la respuesta automática solo salen si el servidor ha aceptado la solicitud. |
| D2 | Cinco tipos de solicitante: particular; grupo de amigos o familia; escuela o AMPA; empresa; ayuntamiento o entidad. |
| D3 | Campos comunes: nombre (obligatorio), correo (obligatorio), teléfono (opcional, para contestar por WhatsApp), actividad que le interesa (lista del catálogo más «No ho sé / altra»), mensaje (obligatorio) y casilla de privacidad. |
| D4 | Escuela/AMPA, empresa y ayuntamiento: nombre del centro o entidad, número de personas, edades y fecha aproximada. Grupo: número de personas, edades y fecha aproximada. Particular: solo los comunes. Número de personas y fecha aproximada son obligatorios cuando aparecen; las edades, texto libre opcional. Sin JavaScript se ven todos y el servidor ignora los que no tocan. |
| D5 | «Avisa'm» queda fuera. |
| D6 | En Contacte, debajo de WhatsApp y correo, con el ancla `#formulari`. Con `?activitat=` la actividad sale elegida. |
| D7 | Trato de usted en todo el formulario, los errores, el agradecimiento y la respuesta automática. El texto legal del apartado 1 de `capas-formularios.md` ya está aprobado. |
| D8 | Antispam: campo trampa oculto, unos 3 s mínimos entre la carga y el envío, y límite por conexión. Sin captcha. |
| D9 | Columnas del Sheet, estado y responsable como desplegables, colores por estado, filtros guardados por tipo y estado, pestaña «Resum» y una función `prepararHoja` que lo crea la primera vez. |
| D10 | Destinatarios del aviso en la propiedad `CORREOS_AVISO`, una o varias direcciones separadas por comas. |
| D11 | Aviso a Montca: todos los datos, enlace directo a la fila y «Responder a» con el correo del solicitante. |
| D12 | Respuesta automática desde el Gmail de Montca, en el idioma del solicitante: ha llegado, contestan en menos de 24 h y, si corre prisa, WhatsApp. No repite el mensaje. |
| D13 | Primero se guarda siempre la fila y después se envían los correos; si fallan, se marca «aviso no enviado». |
| D14 | Páginas de agradecimiento `/contacte/gracies/` y `/es/contacte/gracias/`, con `noindex` y fuera del sitemap; también una de error. |
| D15 | Sin JavaScript funciona con envío normal y redirección a agradecimiento o error. JavaScript solo para mostrar u ocultar campos y para los errores en línea. |
| D16 | Gmail gratuito, no Workspace: PR legal aparte (A-25 lo resolvería). No bloquea el código. |
| D17 | Activador mensual: marca en rojo las solicitudes «tancada» de más de 12 meses y avisa a Montca. No borra. |
| D18 | Lógica del Apps Script en funciones puras con pruebas; una capa fina con las llamadas a Google, probada a mano con la guía. Carpeta `apps-script/solicitudes/`. |
| D19 | Aplicación web «Ejecutar como: yo (Montca)», «Acceso: cualquiera», protegida con un secreto compartido (`SECRETO`). |
| D20 | Spec 003 con el flujo completo. |
| G1 | Límite: 5 solicitudes por conexión cada hora, contadas en el Apps Script (caché que se borra sola) con el *hash* de la IP que calcula el servidor con la misma clave que las inscripciones. |
| G2 | Actividades: Scape Room Castell, Últim Refugi, Dia de Campament, Montca Rutes (una sola opción), Montca Sports, Repte 5 Cims y «No ho sé / altra». No se menciona el pasaporte. Montca Camp e intermediación, fuera (están en «Pròximament»). |
| G3 | El botón «Demana pressupost» de Escoles i AMPA lleva a `/contacte/?tipus=escola#formulari`; el formulario acepta `?tipus=`. |

Suposiciones aceptadas por Saúl (22/12/2026): rutas de error `/contacte/error/` y `/es/contacte/error/`; `/api/solicitud` fuera del servidor de inscripciones; el secreto viaja en el cuerpo de la petición; el tiempo mínimo solo se comprueba con JavaScript; propiedad `RESPONSABLES` opcional para el desplegable; la fecha de cierre se rellena sola al pasar a «tancada» y se borra al reabrir.

## Clarifications

### Session 2026-12-22

Preguntas de grill-me respondidas por Saúl antes de escribir la spec. `/speckit-clarify` no encontró ninguna otra ambigüedad que cambie el diseño o las pruebas.

- Q: ¿Dónde se cuentan los intentos por conexión, en Supabase como las inscripciones o en el Apps Script? → A: En el Apps Script, 5 por hora, con el *hash* de la IP que calcula el servidor con `IP_HASH_PEPPER`.
- Q: ¿Qué actividades salen en la lista? → A: Scape Room Castell, Últim Refugi, Dia de Campament, Montca Rutes, Montca Sports, Repte 5 Cims y «No ho sé / altra»; sin pasaporte.
- Q: ¿El botón de Escoles i AMPA llega con el tipo elegido? → A: Sí, `/contacte/?tipus=escola#formulari`; el formulario acepta `?tipus=`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pedir información o presupuesto (Priority: P1)

Una persona que ha visto a Montca en Instagram, o un profesor que quiere una salida para su clase, entra en Contacte, rellena el formulario y lo envía. Ve una página que le confirma que ha llegado y que le contestarán en menos de 24 horas.

**Why this priority**: es la puerta de entrada de todo lo que no es una inscripción (decisión del 15/11/2026); sin ella no hay nada más.

**Independent Test**: enviar una solicitud válida de cada tipo y comprobar que se llega a la página de agradecimiento en el idioma de la página.

**Acceptance Scenarios**:

1. **Dado** que estoy en Contacte, **cuando** bajo pasada la sección de WhatsApp y correo, **entonces** encuentro el formulario con el título y el ancla `#formulari` (D6).
2. **Dado** que elijo «Particular», **cuando** miro el formulario, **entonces** solo veo nombre, correo, teléfono (opcional), actividad, mensaje y la casilla de privacidad (D3, D4).
3. **Dado** que elijo «Grup d'amics o família», **cuando** miro el formulario, **entonces** veo además número de personas (obligatorio), edades (opcional) y fecha aproximada (obligatoria) (D4).
4. **Dado** que elijo «Escola o AMPA», «Empresa» o «Ajuntament o entitat», **cuando** miro el formulario, **entonces** veo además el nombre del centro o entidad, número de personas, edades y fecha aproximada (D4).
5. **Dado** que relleno bien los campos que tocan y marco la casilla de privacidad, **cuando** envío, **entonces** llego a la página de agradecimiento en mi idioma (D14).
6. **Dado** que todo el formulario y sus mensajes, **cuando** los leo, **entonces** me tratan de usted (D7).
7. **Dado** que junto al botón de enviar, **cuando** lo miro, **entonces** veo el recuadro de información básica sobre protección de datos aprobado (apartado 1 de `capas-formularios.md`) y el plazo de respuesta de menos de 24 horas.

---

### User Story 2 - Montca recibe la solicitud y la gestiona en el Sheet (Priority: P1)

Cada solicitud aceptada aparece como una fila nueva en el Sheet de Montca, con estado «nova», y llega un correo de aviso con todos los datos y un enlace a esa fila. Desde el correo, «Responder» va directo a quien escribió. En el Sheet, Montca cambia el estado, se asigna la solicitud y apunta notas.

**Why this priority**: si la solicitud no llega a Montca, el formulario no sirve.

**Independent Test**: enviar una solicitud y comprobar que la fila existe con todas las columnas, que el aviso llega a las direcciones configuradas con el enlace a la fila y que «Responder» va al correo del solicitante.

**Acceptance Scenarios**:

1. **Dado** que se acepta una solicitud, **cuando** abro el Sheet, **entonces** hay una fila nueva con fecha, tipo, nombre, correo, teléfono, entidad, personas, edades, fecha aproximada, actividad, mensaje, idioma, privacidad aceptada con su versión y estado «nova» (D9).
2. **Dado** que se acepta una solicitud, **cuando** miro el correo de cada dirección de `CORREOS_AVISO`, **entonces** tengo el aviso con todos los datos y el enlace a la fila, y «Responder» va al correo del solicitante (D10, D11).
3. **Dado** que cambio el estado de una fila, **cuando** elijo en el desplegable, **entonces** solo puedo elegir nova, contestada, en curs o tancada, y la fila toma el color de ese estado (D9).
4. **Dado** que paso una fila a «tancada», **cuando** se guarda el cambio, **entonces** su fecha de cierre se rellena sola; si la reabro, la fecha se borra.
5. **Dado** que abro la pestaña «Resum», **cuando** la miro, **entonces** veo cuántas solicitudes hay por estado y por tipo (D9).
6. **Dado** que quiero ver solo un tipo o un estado, **cuando** elijo una de las vistas de filtro guardadas, **entonces** veo solo esas filas (D9).

---

### User Story 3 - El solicitante recibe una respuesta automática (Priority: P2)

Quien envía una solicitud recibe al momento un correo de Montca, en su idioma y de usted, que le confirma que ha llegado, que le contestarán en menos de 24 horas y que, si tiene prisa, puede escribir por WhatsApp.

**Why this priority**: da confianza y reduce mensajes duplicados, pero la solicitud ya está en el Sheet sin él.

**Independent Test**: enviar una solicitud desde la página en valenciano y otra desde la página en castellano y comprobar que cada correo llega en su idioma sin repetir el mensaje escrito.

**Acceptance Scenarios**:

1. **Dado** que envío la solicitud desde la página en valenciano, **cuando** miro mi correo, **entonces** tengo la respuesta en valenciano; desde la página en castellano, en castellano (D12).
2. **Dado** que leo la respuesta, **cuando** la reviso, **entonces** dice que ha llegado, que contestan en menos de 24 horas y da el enlace de WhatsApp, y no copia mi mensaje (D12).
3. **Dado** que respondo a ese correo, **cuando** envío la respuesta, **entonces** llega a Montca.

---

### User Story 4 - Llegar con la actividad o el tipo ya elegidos (Priority: P2)

Desde Escoles i AMPA, el botón «Demana pressupost» lleva al formulario con «Escola o AMPA» elegido. Desde una futura ficha de actividad, el enlace lleva con esa actividad elegida.

**Why this priority**: ahorra toques (constitución I, tres toques), pero el formulario funciona sin ello.

**Independent Test**: abrir `/contacte/?tipus=escola&activitat=dia-de-campament#formulari` y comprobar que el tipo y la actividad salen elegidos y que se ven los campos del tipo.

**Acceptance Scenarios**:

1. **Dado** que llego con `?activitat=` y un identificador del catálogo, **cuando** se carga el formulario, **entonces** esa actividad sale elegida (D6).
2. **Dado** que llego con `?tipus=` y un tipo válido, **cuando** se carga el formulario, **entonces** ese tipo sale elegido y se ven sus campos (G3).
3. **Dado** que el valor de `?activitat=` o `?tipus=` no existe, **cuando** se carga el formulario, **entonces** se ignora y no se elige nada.
4. **Dado** que no tengo JavaScript, **cuando** llego con esos parámetros, **entonces** el formulario se ve entero y sin elegir nada, y sigue funcionando.

---

### User Story 5 - Errores claros sin perder lo escrito (Priority: P2)

Si falta un campo o el correo está mal escrito, el formulario lo dice junto al campo y no se envía. Si el servidor no puede guardar la solicitud, se ve una página de error que ofrece WhatsApp y el correo.

**Why this priority**: evita solicitudes perdidas y frustración, sobre todo en el móvil.

**Independent Test**: enviar con campos vacíos, con un correo sin `@` y con el Apps Script caído, y comprobar los mensajes y la página de error.

**Acceptance Scenarios**:

1. **Dado** que dejo vacío un campo obligatorio, **cuando** intento enviar, **entonces** veo junto al campo qué falta, de usted, y lo escrito se conserva.
2. **Dado** que el correo no tiene un formato válido, **cuando** intento enviar, **entonces** veo que hay que corregirlo.
3. **Dado** que no marco la casilla de privacidad, **cuando** intento enviar, **entonces** veo que es obligatoria.
4. **Dado** que el servidor no puede guardar la solicitud (Apps Script caído, configuración que falta, respuesta inesperada), **cuando** envío, **entonces** veo la página de error con WhatsApp y el correo de Montca, y no sale ningún correo (D1, D14).
5. **Dado** que he enviado más de 5 solicitudes en una hora desde la misma conexión, **cuando** envío otra, **entonces** veo la página de error, que me dice que lo intente más tarde o escriba por WhatsApp (G1).
6. **Dado** que hago doble clic en «Enviar» con JavaScript, **cuando** se envía, **entonces** el botón queda desactivado mientras se envía y solo sale una solicitud.

---

### User Story 6 - Que no entre spam (Priority: P2)

Un robot que rellena todos los campos o envía en menos de 3 segundos no genera ninguna fila ni ningún correo, pero ve la misma página de agradecimiento que una persona, para no darle pistas.

**Why this priority**: el spam llenaría el Sheet y gastaría la cuota de correos de la cuenta de Montca.

**Independent Test**: enviar con el campo trampa relleno y con un tiempo de 1 s; comprobar que se llega al agradecimiento y que no hay fila ni correo.

**Acceptance Scenarios**:

1. **Dado** que el campo trampa llega relleno, **cuando** se envía, **entonces** no se guarda nada, no sale ningún correo y se muestra el agradecimiento (D8).
2. **Dado** que con JavaScript han pasado menos de 3 s entre la carga y el envío, **cuando** se envía, **entonces** se trata igual que el campo trampa (D8).
3. **Dado** que el campo trampa existe, **cuando** una persona usa un lector de pantalla o el teclado, **entonces** no lo encuentra ni lo recorre.

---

### User Story 7 - Las solicitudes cerradas no se quedan para siempre (Priority: P3)

Una vez al mes, las solicitudes «tancada» con más de 12 meses desde su fecha de cierre se marcan en rojo y Montca recibe un correo que dice cuántas hay y que las borre.

**Why this priority**: cumple el plazo de T1 (12 meses desde el cierre), pero no corre prisa hasta dentro de un año.

**Independent Test**: con una fila «tancada» y fecha de cierre de hace 13 meses, lanzar la revisión y comprobar que se marca en rojo y que llega el aviso; una de hace 11 meses no se marca.

**Acceptance Scenarios**:

1. **Dado** que hay filas «tancada» con más de 12 meses desde su cierre, **cuando** se ejecuta la revisión mensual, **entonces** se marcan en rojo y Montca recibe un aviso con cuántas son (D17).
2. **Dado** que no hay ninguna, **cuando** se ejecuta la revisión, **entonces** no se marca nada y no sale ningún correo.
3. **Dado** que se ejecuta la revisión, **cuando** termina, **entonces** no se ha borrado ninguna fila (D17).

---

### User Story 8 - Desplegar con la cuenta de Montca siguiendo una guía (Priority: P1)

Saúl, o Claude in Chrome en su nombre, sigue una guía paso a paso para crear el Sheet, pegar el Apps Script, prepararlo, ponerle las propiedades, crear el activador mensual, publicarlo, conectar su dirección y el secreto en Netlify y hacer una prueba completa.

**Why this priority**: sin desplegar, nada de lo anterior funciona en producción; y nadie del equipo puede hacerlo desde el código (las cuentas son de Montca).

**Independent Test**: seguir la guía en una cuenta de Google de pruebas y llegar a una solicitud real en el Sheet con los dos correos.

**Acceptance Scenarios**:

1. **Dado** que sigo la guía, **cuando** termino cada paso, **entonces** sé qué tengo que ver para saber que ha ido bien.
2. **Dado** que lanzo `prepararHoja` en un Sheet vacío, **cuando** acaba, **entonces** existen las pestañas de solicitudes y «Resum» con el formato de la US2 (D9).
3. **Dado** que lanzo `prepararHoja` otra vez, **cuando** acaba, **entonces** no se pierde ninguna fila ni se duplican pestañas.

### Edge Cases

- **Campos que no tocan al tipo**: sin JavaScript se envían vacíos o con algo escrito; el servidor los ignora y no llegan al Sheet (D4).
- **Tipo que no existe** o actividad que no está en la lista: el servidor lo rechaza como dato no válido.
- **Textos muy largos**: nombre, entidad y edades hasta 200 caracteres; mensaje hasta 3000. Por encima, error en el campo. Los textos se guardan tal cual, con tildes, `ñ`, comillas y saltos de línea en el mensaje.
- **Texto que empieza por `=`, `+`, `-` o `@`**: no se interpreta como fórmula en el Sheet.
- **Solo espacios** en un campo obligatorio: cuenta como vacío.
- **Número de personas**: entero de 1 a 1000; 0, negativos, decimales o letras son error.
- **Fecha aproximada**: texto libre corto («finals de maig», «2n trimestre»), obligatorio cuando aparece, hasta 100 caracteres.
- **Teléfono**: opcional; si se escribe, de 9 a 15 cifras, admitiendo espacios y un `+` delante.
- **Correo con espacios delante o detrás**: se quitan antes de validar.
- **Apps Script lento**: el servidor espera como máximo unos segundos; si no responde a tiempo, se trata como caído (página de error) y no se reintenta, para no duplicar la fila.
- **Apps Script guarda la fila pero falla el correo** (cuota diaria agotada o error): la solicitud se da por aceptada (agradecimiento) y la fila queda marcada «aviso no enviado» (D13).
- **Falla solo la respuesta automática y no el aviso**, o al revés: se marca qué no salió.
- **Secreto que no coincide**: el Apps Script no guarda nada y el servidor lo trata como caído.
- **`CORREOS_AVISO` vacío**: se guarda la fila y se marca «aviso no enviado».
- **El navegador envía dos veces** (doble clic sin JavaScript): se aceptan dos filas; el límite por conexión acota el abuso.
- **El límite por conexión no puede consultarse** (la caché falla): se deja pasar la solicitud.
- **Mensaje con un enlace o en otro idioma**: se acepta; no hay filtro de contenido.

## Requirements *(mandatory)*

### Functional Requirements

**Formulario (página de Contacte)**

- **FR-001**: El formulario MUST estar en la página de Contacte, en valenciano y en castellano, debajo de las secciones de WhatsApp y correo, dentro de una sección con el identificador `formulari` (D6).
- **FR-002**: El formulario MUST pedir el tipo de solicitante entre los cinco de D2.
- **FR-003**: El formulario MUST pedir nombre (obligatorio), correo (obligatorio), teléfono (opcional, con una ayuda que diga que sirve para contestar por WhatsApp), actividad (lista de G2, con «No ho sé / altra»), mensaje (obligatorio) y la casilla de privacidad obligatoria (D3).
- **FR-004**: El formulario MUST pedir, según el tipo, los campos de D4: centro o entidad (obligatorio para escuela/AMPA, empresa y ayuntamiento o entidad), número de personas (obligatorio), edades (opcional) y fecha aproximada (obligatoria).
- **FR-005**: Con JavaScript, el formulario MUST mostrar solo los campos del tipo elegido; sin JavaScript MUST mostrar todos, con una indicación de a qué tipos corresponde cada campo extra (D4, D15).
- **FR-006**: Con JavaScript, el formulario MUST validar en el navegador los mismos campos que el servidor y mostrar el error junto a cada campo, sin borrar lo escrito (D15).
- **FR-007**: Junto al botón de enviar MUST estar el recuadro de información básica del apartado 1 de `capas-formularios.md` en el idioma de la página, con el enlace a la política de privacidad, y el plazo de respuesta de menos de 24 horas.
- **FR-008**: Todos los textos del formulario, sus errores y las páginas de agradecimiento y error MUST tratar de usted (vosté) y salir de los textos por idioma, nunca escritos en el componente (constitución II, D7).
- **FR-009**: El formulario MUST llevar un campo trampa que una persona no ve, que un lector de pantalla no anuncia y que no se recorre con el teclado (D8).
- **FR-010**: Con JavaScript, el formulario MUST enviar el tiempo transcurrido desde la carga; sin JavaScript no se envía y el servidor no lo comprueba (D8).
- **FR-011**: Con JavaScript, el botón de enviar MUST desactivarse mientras se envía y mostrar que se está enviando.
- **FR-012**: El formulario MUST funcionar sin JavaScript con un envío normal que acaba en la página de agradecimiento o en la de error (D15).
- **FR-013**: Si la dirección de la página trae `?activitat=` con un identificador de G2, la actividad MUST salir elegida; si trae `?tipus=` con un tipo de D2, el tipo MUST salir elegido y mostrar sus campos. Los valores desconocidos se ignoran (D6, G3).
- **FR-014**: El formulario MUST enviar el idioma de la página.
- **FR-015**: Los campos y botones MUST medir al menos 44 px de alto y el formulario MUST usarse entero con el teclado (constitución V).
- **FR-016**: El formulario MUST publicarse solo si al construir la web existen `SOLICITUDES_APPS_SCRIPT_URL` y `SOLICITUDES_SECRETO`. Si falta alguna, Contacte MUST quedarse con WhatsApp y el correo, y el botón de presupuesto de Escoles MUST llevar a Contacte sin `#formulari`. Solo se mira si existen: su valor MUST NOT llegar a la web publicada ni a los registros del build (decisión de Pablo, 26/12/2026).

**Servidor de la web (`/api/solicitud`)**

- **FR-020**: El servidor MUST aceptar solo `POST`, tanto en formato de formulario normal (sin JavaScript) como en JSON (con JavaScript), con un tamaño máximo de cuerpo.
- **FR-021**: El servidor MUST validar todos los campos con las reglas de los casos límite y quedarse solo con los que tocan al tipo; los demás se descartan (D4).
- **FR-022**: Si el campo trampa llega relleno o el tiempo enviado es menor de 3 s, el servidor MUST responder como si hubiera ido bien sin reenviar nada (D8, US6).
- **FR-023**: El servidor MUST calcular el *hash* de la IP de la conexión con la misma clave que las inscripciones y enviarlo al Apps Script; la IP en claro MUST NOT salir del servidor (G1).
- **FR-024**: El servidor MUST reenviar la solicitud al Apps Script con el secreto compartido en el cuerpo y la versión de la política de privacidad vigente; la dirección del Apps Script y el secreto MUST leerse de la configuración de Netlify y MUST NOT llegar al navegador (D1, D19).
- **FR-025**: Si falta configuración, el Apps Script no responde a tiempo, responde con un error o rechaza el secreto, el servidor MUST responder con error (página de error sin JavaScript; código de error con JavaScript) (D1).
- **FR-026**: Sin JavaScript, el servidor MUST responder con una redirección a la página de agradecimiento o de error en el idioma de la solicitud; con JavaScript, MUST responder en JSON con el resultado y, si hay errores de validación, el código de cada campo.
- **FR-027**: El servidor MUST NOT escribir datos personales, el secreto ni la dirección del Apps Script en sus registros.
- **FR-028**: El servidor MUST NOT reintentar el envío al Apps Script, para no duplicar filas.

**Apps Script y Sheet**

- **FR-030**: El Apps Script MUST rechazar sin guardar nada cualquier petición cuyo secreto no coincida con su propiedad `SECRETO` (D19).
- **FR-031**: El Apps Script MUST contar las solicitudes por *hash* de IP en una caché que se borra sola a la hora, y rechazar sin guardar a partir de la sexta en la misma hora. Si la caché no responde, MUST dejar pasar (G1).
- **FR-032**: El Apps Script MUST volver a validar la forma de los datos (no confía en el servidor): tipo, obligatorios según el tipo, longitudes, formato del correo y número de personas, con las mismas reglas que el servidor. La pertenencia de la actividad al catálogo la comprueba solo el servidor, que le manda el nombre ya resuelto.
- **FR-033**: El Apps Script MUST guardar primero la fila y, solo después, enviar el aviso y la respuesta automática (D13).
- **FR-034**: La fila MUST tener las columnas de D9 en este orden: fecha, tipo, nombre, correo, teléfono, entidad, personas, edades, fecha aproximada, actividad, mensaje, idioma, privacidad aceptada (con la versión), estado, responsable, notas, fecha de cierre y aviso no enviado. El estado empieza en «nova». El *hash* de la IP MUST NOT guardarse en el Sheet.
- **FR-035**: Un texto que empiece por `=`, `+`, `-` o `@` MUST guardarse como texto, nunca como fórmula.
- **FR-036**: El aviso a Montca MUST ir a todas las direcciones de `CORREOS_AVISO`, con todos los datos de la solicitud, el enlace directo a la fila y «Responder a» el correo del solicitante (D10, D11).
- **FR-037**: La respuesta automática MUST salir desde la cuenta de Montca, en el idioma de la solicitud, de usted; MUST decir que ha llegado, que contestan en menos de 24 horas y dar el enlace de WhatsApp; MUST NOT repetir el mensaje (D12).
- **FR-038**: Si el aviso o la respuesta fallan, el Apps Script MUST marcarlo en la columna «aviso no enviado», diciendo cuál no salió, y aun así responder que la solicitud está guardada (D13).
- **FR-039**: `prepararHoja` MUST crear, si no existen, la pestaña de solicitudes con su cabecera fija, los desplegables de estado (nova, contestada, en curs, tancada) y de responsable (de la propiedad `RESPONSABLES`, si existe), un color por estado, las vistas de filtro por tipo y por estado, y la pestaña «Resum» con los recuentos por estado y por tipo. Lanzarla otra vez MUST NOT borrar filas ni duplicar nada (D9).
- **FR-040**: Al pasar una fila a «tancada», su fecha de cierre MUST rellenarse sola; al cambiarla a otro estado, MUST borrarse.
- **FR-041**: Un activador mensual MUST marcar en rojo las filas «tancada» con más de 12 meses desde su fecha de cierre y, si hay alguna, avisar a `CORREOS_AVISO` de cuántas son. MUST NOT borrar filas (D17).
- **FR-042**: La lógica del Apps Script (validar, montar la fila, textos de los correos, contar intentos, decidir qué filas marcar) MUST estar en funciones sin llamadas a Google, con pruebas automáticas; las llamadas a Google, en una capa aparte que se prueba a mano con la guía (D18).

**Páginas de agradecimiento y error**

- **FR-050**: MUST existir las páginas de agradecimiento `/contacte/gracies/` y `/es/contacte/gracias/`: dicen que la solicitud ha llegado, qué pasa ahora, que contestan en menos de 24 horas y ofrecen WhatsApp (D14).
- **FR-051**: MUST existir las páginas de error `/contacte/error/` y `/es/contacte/error/`: dicen que la solicitud no ha llegado, que lo intente más tarde y ofrecen WhatsApp y el correo de Montca.
- **FR-052**: Las cuatro páginas MUST llevar `noindex` y MUST NOT salir en el sitemap (D14).

**Guía y documentación**

- **FR-060**: MUST existir una guía en `docs/` para hacer con la cuenta de Google de Montca que diga qué pulsar y qué pegar en cada paso: crear el Sheet, pegar el Apps Script, lanzar `prepararHoja`, poner `SECRETO`, `CORREOS_AVISO` y (opcional) `RESPONSABLES`, crear el activador mensual, desplegar como aplicación web y copiar la dirección, ponerla junto con el secreto en Netlify y hacer una prueba completa.
- **FR-061**: El código, los commits y los PR MUST NOT contener la dirección del Apps Script, el secreto, las direcciones del aviso ni datos personales.

### Key Entities

- **Solicitud**: lo que envía una persona. Tipo, nombre, correo, teléfono, entidad, personas, edades, fecha aproximada, actividad, mensaje, idioma, aceptación de la privacidad con la versión, fecha de envío.
- **Fila del CRM**: la solicitud más lo que añade Montca: estado, responsable, notas, fecha de cierre y «aviso no enviado».
- **Tipo de solicitante**: uno de los cinco de D2, con los campos extra que pide.
- **Actividad**: una de las de G2, con su identificador para `?activitat=` y su nombre en los dos idiomas.
- **Contador de intentos**: el *hash* de la IP y cuántas solicitudes lleva en la hora; vive solo en la caché del Apps Script.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Desde la portada en un móvil de 375 px se llega al formulario en tres toques como máximo (constitución I).
- **SC-002**: Una persona rellena y envía una solicitud de particular en menos de 2 minutos en el móvil.
- **SC-003**: El 100 % de las solicitudes aceptadas quedan en el Sheet, aunque fallen los correos.
- **SC-004**: El aviso llega a Montca en menos de 1 minuto desde el envío en el 95 % de los casos.
- **SC-005**: Ningún envío con el campo trampa relleno genera una fila ni un correo.
- **SC-006**: El formulario se rellena y se envía solo con el teclado y sin JavaScript.
- **SC-007**: Saúl, o Claude in Chrome, despliega todo siguiendo solo la guía, sin preguntar nada, en menos de 45 minutos.
- **SC-008**: Ninguna dirección del Apps Script, secreto ni dato personal aparece en el repositorio.

## Assumptions

- El plazo de respuesta es de menos de 24 horas (A-04, `info-montca.md`).
- Quién gestiona las solicitudes en Montca está por decidir (A-04); el desplegable de responsable sale de una propiedad opcional y puede quedar vacío.
- La versión de la política de privacidad que se guarda es la vigente en la web en el momento del envío (`privacidad-v1` hoy; la propuesta `privacidad-v2` del PR legal, si Montca la aprueba).
- La cuota diaria de correos de Apps Script en una cuenta gratuita es limitada; por eso la fila va primero (D13). La cifra exacta no se fija aquí.
- El servidor de la web espera al Apps Script un máximo de unos 8 segundos, dentro del tiempo que Netlify da a una Function.
- La página de Contacte sigue tuteando; solo el formulario, sus páginas y su correo usan el usted (D7).
- El PR legal (punto 16) no bloquea el código, pero el formulario no se publica en producción sin que Montca lo haya visto (constitución IV).
