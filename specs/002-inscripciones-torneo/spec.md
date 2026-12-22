# Feature Specification: Inscripciones del Torneo de Navidad

**Feature Branch**: `002-inscripciones-torneo`

**Created**: 2026-11-28

**Status**: Draft

**Input**: Inscripción de equipos y jugadores en el Torneo de Navidad de Montca Actiu. Fuente de verdad: [`docs/historias-usuario-inscripciones.md`](../../docs/historias-usuario-inscripciones.md) v3.1 (HU-01 a HU-19, RN-01 a RN-20, correos C1 a C8, conservación en 8.4 y textos literales del Anexo A), junto con la constitución 2.1.0, `docs/legal/` y la [spec 001](../001-eventos-torneo/spec.md).

Esta spec **no reabre** ninguna decisión de las historias. Cuando un requisito sale de ellas, lo dice entre paréntesis (HU-xx, RN-xx, 8.x). El mensaje literal de un error o de un aviso es el de la historia de la que sale.

## Alcance y relación con otras specs

**Dentro**: crear equipos, acceder a un equipo con enlace o código, inscribir jugadores (juvenil/sénior directamente; infantil/cadete a través de su tutor con verificación por correo), guardar la prueba de la autorización, correos transaccionales C1 a C8, panel de administración (pagos, estados, abrir/cerrar inscripciones, borrado por plazos), panel privado del capitán y consulta pública de plazas por categoría.

**Fuera de alcance**:

- Cobrar en la web: el pago es por transferencia y un webmaster lo marca a mano (RN-10).
- Cuentas de jugadores o de tutores: no hay inicio de sesión salvo el de los webmasters.
- Lista pública de equipos o de jugadores, dorsales, lista de espera y autorización en papel.
- Mostrar una fecha límite de pago en cualquier sitio (HU-11).
- Elegir la tecnología: va en `/speckit-plan`.

**Relación con la spec 001** (página del torneo): la 001 ya pinta el contador público de plazas, el estado de las inscripciones y la fecha de cierre, y espera una consulta pública con los recuentos por categoría ([`fuente-plazas.md`](../001-eventos-torneo/contracts/fuente-plazas.md), [`vista-publica.md`](../001-eventos-torneo/contracts/vista-publica.md)). Esta spec **proporciona esa consulta** y añade lo que falta de HU-19: desactivar la creación de equipos en una categoría completa y llevar el botón de crear equipo por categoría. No se vuelve a especificar el pintado del contador, el estado «Completa» ni el aviso de error de carga: ya los cubren FR-014, FR-026 a FR-028 de la 001.

**No se incluye en este repositorio**: el IBAN ni ningún otro dato privado de Montca (el repositorio es público). El correo de pago incluye el IBAN de la asociación, que se toma de la configuración (FR-060).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Crear un equipo como capitán (Priority: P1) (HU-01)

Un jugador que quiere participar con sus amigos crea un equipo y queda como capitán. Primero indica su fecha de nacimiento; con ella el formulario decide la categoría y muestra los campos que tocan. Si es juvenil/sénior (nacido en 2010 o antes) da sus datos y queda inscrito como primer jugador. Si es infantil/cadete (2011 a 2014) da el correo de su tutor legal y un teléfono de contacto; su fecha de nacimiento solo sirve para comprobar la categoría y no se guarda, y es el tutor quien lo inscribe después.

**Why this priority**: sin equipos no existe ninguna otra inscripción.

**Independent Test**: crear un equipo de cada categoría y comprobar que existe con su categoría, su código y los datos de contacto que corresponden, y que en infantil/cadete no queda guardada la fecha de nacimiento del capitán.

**Acceptance Scenarios**:

1. **Dado** que introduzco una fecha de nacimiento de 2010 o antes, **cuando** continúo, **entonces** veo los campos del capitán juvenil/sénior (nombre y apellidos, correo, teléfono, nombre del equipo, contacto de emergencia opcional y las casillas de la historia 6).
2. **Dado** que introduzco una fecha de 2011 a 2014, **cuando** continúo, **entonces** veo un aviso de que hace falta el correo del tutor legal y un teléfono de contacto, y los campos para darlos.
3. **Dado** que introduzco una fecha de 2015 o posterior, **cuando** continúo, **entonces** veo que no hay categoría para esa edad y no puedo seguir.
4. **Dado** que soy juvenil/sénior y relleno todo bien, **cuando** envío, **entonces** se crea el equipo en juvenil/sénior en estado `creado` y quedo como capitán y primer jugador en `inscrito, pendiente de pago`.
5. **Dado** que soy infantil/cadete y relleno todo bien, **cuando** envío, **entonces** se crea el equipo en infantil/cadete en estado `creado`, con el correo y el teléfono indicados como contacto del equipo, **sin guardar** mi fecha de nacimiento.
6. **Dado** que la categoría ya tiene su máximo de equipos (8 infantil/cadete, 6 juvenil/sénior), **cuando** intento crear un equipo, **entonces** veo que no quedan plazas en esa categoría y no se crea.
7. **Dado** que las inscripciones están cerradas, **cuando** abro el formulario, **entonces** veo que el plazo ha terminado y no puedo crear el equipo.
8. **Dado** que el nombre del equipo ya existe, **cuando** envío, **entonces** se me pide otro nombre con el mensaje «Ya hay un equipo con este nombre».
9. **Dado** que el nombre del equipo es ofensivo, **cuando** envío, **entonces** se me pide otro nombre con el mensaje «Este nombre no está permitido por ser ofensivo».
10. **Dado** que, siendo juvenil/sénior, ya estoy inscrito en otro equipo del torneo, **cuando** envío, **entonces** no se crea el equipo y se me indica que ya estoy en uno (RN-15).
11. **Dado** que falta algún campo o el correo no tiene un formato válido, **cuando** intento enviar, **entonces** el formulario no se envía y marca qué corregir.

---

### User Story 2 - Entender cómo funciona la inscripción antes de crear el equipo (Priority: P1) (HU-02)

Antes de los campos, el formulario de crear equipo explica el proceso para que el capitán sepa qué pasará después.

**Why this priority**: sin la explicación, el capitán infantil/cadete no sabe que necesita el correo de su tutor, y nadie sabe que debe pagar 10 € ni que el plazo cierra el 20/12.

**Independent Test**: abrir el formulario en un móvil y comprobar que la explicación está visible antes de enviar y se lee sin zoom ni desplazamiento horizontal.

**Acceptance Scenarios**:

1. **Dado** que abro el formulario de crear equipo, **cuando** se carga, **entonces** veo, antes de los campos, una explicación breve que cubre: quién es el capitán y que la categoría se decide por su año de nacimiento; las dos categorías, sus años de nacimiento y sus límites (plazas de equipos y de 5 a 10 o de 5 a 12 jugadores); que, si el capitán es infantil/cadete, hay que dar el correo del tutor legal y un teléfono de contacto y que su tutor lo inscribirá después como al resto; que se recibirá por correo un enlace y un código de 6 dígitos para los compañeros; que cada jugador (o su tutor) rellena su propio formulario; que la inscripción cuesta 10 € por jugador y solo es válida cuando Montca confirma el pago; y que las inscripciones cierran el 20/12.
2. **Dado** que estoy en el móvil, **cuando** leo la explicación, **entonces** se lee sin hacer zoom ni desplazarse en horizontal.

---

### User Story 3 - Recibir el enlace y el código del equipo por correo (Priority: P1) (HU-03, C1)

Al crear el equipo, el capitán (o su tutor, en infantil/cadete) recibe un correo con el enlace y el código para pasárselos a los compañeros.

**Why this priority**: es la única forma de que el resto del equipo entre.

**Independent Test**: crear un equipo y comprobar que llega un correo con un enlace y un código de 6 dígitos que llevan al formulario de ese equipo.

**Acceptance Scenarios**:

1. **Dado** que acabo de crear un equipo, **cuando** se guarda, **entonces** se envía un correo (al capitán en juvenil/sénior; al tutor en infantil/cadete) con nombre del equipo, categoría, enlace de invitación, código, enlace de gestión (HU-15) e instrucciones para compartirlos.
2. **Dado** que el equipo es infantil/cadete, **cuando** llega el correo, **entonces** incluye un aviso de que el capitán aún no está inscrito y un enlace directo para que el tutor lo inscriba (HU-07).
3. **Dado** que se genera el código, **cuando** lo veo, **entonces** es un número de exactamente 6 dígitos (puede empezar por 0).
4. **Dado** que se genera el código, **cuando** coincide con el de otro equipo, **entonces** se genera otro: nunca hay dos equipos con el mismo código.
5. **Dado** que se crean varios equipos seguidos, **cuando** comparo sus códigos, **entonces** no son consecutivos ni predecibles.
6. **Dado** que el enlace de invitación es único, **cuando** alguien lo abre, **entonces** no puede deducir de él el enlace de otro equipo.
7. **Dado** que se muestra la confirmación de crear equipo, **cuando** la veo, **entonces** también aparecen el enlace y el código, por si el correo tarda o va a spam.
8. **Dado** que el correo falla al enviarse, **cuando** ocurre, **entonces** el equipo sigue creado y el error queda registrado para que un webmaster pueda reenviarlo.

---

### User Story 4 - Ver el estado del equipo según sus jugadores (Priority: P1) (HU-17, RN-19)

Cada equipo tiene un estado que se actualiza solo: `creado` (menos de 5 jugadores), `inscrito` (5 o más, sin llegar al máximo) y `completo` (10 en infantil/cadete, 12 en juvenil/sénior). Cuentan los jugadores en `inscrito, pendiente de pago` o `pagado`.

**Why this priority**: el estado decide si un equipo admite más jugadores y qué equipos llegan al mínimo.

**Independent Test**: inscribir jugadores en un equipo juvenil/sénior y comprobar que pasa de `creado` a `inscrito` con el 5.º y a `completo` con el 12.º.

**Acceptance Scenarios**:

1. **Dado** un equipo recién creado, **cuando** tiene menos de 5 jugadores contables, **entonces** su estado es `creado`.
2. **Dado** un equipo en `creado`, **cuando** se inscribe su 5.º jugador, **entonces** pasa automáticamente a `inscrito`.
3. **Dado** un equipo en `inscrito`, **cuando** llega a 10 jugadores (infantil/cadete) o 12 (juvenil/sénior), **entonces** pasa a `completo` y deja de admitir jugadores.
4. **Dado** un equipo, **cuando** solo cambia el pago de sus jugadores, **entonces** su estado no cambia.
5. **Dado** que un tutor envía el formulario pero aún no verifica, **cuando** miro el equipo, **entonces** ese menor no cuenta y el estado no cambia.
6. **Dado** que un webmaster saca a un jugador de un equipo `completo` o `inscrito`, **cuando** se guarda, **entonces** el estado baja al que corresponda (de `completo` a `inscrito`, o de `inscrito` a `creado`).
7. **Dado** que se cierran las inscripciones, **cuando** un webmaster revisa los equipos, **entonces** ve destacados los que siguen en `creado`; qué hacer con ellos lo decide Montca a mano (puede borrarlos desde el panel).

---

### User Story 5 - Unirme a un equipo con el enlace (Priority: P1) (HU-04, RN-07)

Un jugador o un tutor abre el enlace que le pasó el capitán y llega directamente al formulario que le toca, con el nombre del equipo visible.

**Why this priority**: es la vía principal de entrada de jugadores.

**Independent Test**: abrir el enlace de un equipo de cada categoría y comprobar que lleva al formulario correcto con el nombre del equipo.

**Acceptance Scenarios**:

1. **Dado** el enlace de un equipo juvenil/sénior, **cuando** lo abro, **entonces** llego al formulario juvenil/sénior (HU-06) y veo el nombre del equipo.
2. **Dado** el enlace de un equipo infantil/cadete, **cuando** lo abro, **entonces** llego al formulario para tutores (HU-07) y veo el nombre del equipo.
3. **Dado** un enlace inválido o de un equipo que no existe, **cuando** lo abro, **entonces** veo un mensaje claro y la opción de introducir un código.
4. **Dado** que las inscripciones están cerradas, **cuando** abro el enlace, **entonces** veo que el plazo ha terminado y no puedo rellenar el formulario.
5. **Dado** que el equipo está `completo`, **cuando** abro el enlace, **entonces** veo que el equipo está completo y no puedo rellenar el formulario.

---

### User Story 6 - Unirme a un equipo con el código (Priority: P1) (HU-05, RN-07)

Quien no tiene el enlace escribe el código de 6 dígitos en la página de inscripción del torneo y llega al mismo formulario que con el enlace.

**Why this priority**: es la segunda forma de acceso exigida por RN-07.

**Independent Test**: introducir el código de un equipo en la página del torneo y llegar al formulario de su categoría; probar un código inexistente y un abuso de intentos.

**Acceptance Scenarios**:

1. **Dado** que estoy en la página de inscripción del torneo, **cuando** busco la opción «Tengo un código de equipo», **entonces** veo un campo que solo acepta números (teclado numérico en el móvil).
2. **Dado** un código válido, **cuando** lo envío, **entonces** llego al formulario de la categoría del equipo con su nombre visible, con el mismo destino y las mismas comprobaciones que con el enlace.
3. **Dado** un código escrito con espacios («123 456»), **cuando** lo envío, **entonces** se aceptan igualmente los 6 dígitos.
4. **Dado** un código que no tiene 6 dígitos, **cuando** intento enviarlo, **entonces** se me indica que el código tiene 6 números.
5. **Dado** un código que no existe, **cuando** lo envío, **entonces** veo «Código no válido».
6. **Dado** que alguien prueba muchos códigos seguidos, **cuando** supera el límite de intentos (por ejemplo, 10 en 10 minutos), **entonces** se le frena temporalmente, para que un código de solo 6 cifras no se pueda adivinar.

---

### User Story 7 - Comprobar la categoría y que el jugador no esté en otro equipo (Priority: P1) (HU-05b, RN-01 a RN-06, RN-15)

La organización necesita que no se mezclen edades ni haya jugadores duplicados. Se comprueba la categoría por año de nacimiento y que cada jugador esté en un solo equipo del torneo.

**Why this priority**: sin estas reglas la inscripción no cumple las normas del torneo.

**Independent Test**: intentar inscribir a un nacido en 2009 en un equipo infantil/cadete y a un jugador ya inscrito en otro equipo, y comprobar que ambos se rechazan, también con una petición manipulada.

**Acceptance Scenarios**:

1. **Dado** un equipo infantil/cadete, **cuando** el tutor introduce un menor nacido fuera de 2011–2014, **entonces** el formulario no se envía y explica qué años admite la categoría.
2. **Dado** un equipo juvenil/sénior, **cuando** un jugador introduce un año 2011 o posterior, **entonces** el formulario no se envía y le indica que su categoría es infantil/cadete (o que no tiene categoría si es de 2015 o posterior).
3. **Dado** que el jugador ya está en otro equipo del torneo (RN-15), **cuando** se envía el formulario, **entonces** se rechaza con el mensaje «Este jugador ya está inscrito en otro equipo del torneo».
4. **Dado** que alguien manipula la petición desde el navegador, **cuando** llega al servidor, **entonces** todas estas comprobaciones se repiten y se rechaza igual.

---

### User Story 8 - Inscribirme en un equipo juvenil/sénior (Priority: P1) (HU-06)

El jugador juvenil/sénior rellena sus datos y acepta las condiciones para quedar inscrito en su equipo. Datos: nombre y apellidos, fecha de nacimiento, correo y teléfono (obligatorios); contacto de emergencia con nombre y teléfono (opcional). Casillas: normas y condiciones, aptitud y protección de datos (obligatorias); derechos de imagen y futuras actividades (opcionales). No se piden datos de salud ni DNI. Los jugadores de 16 y 17 años se inscriben sin tutor (P-14).

**Why this priority**: es la mitad de las inscripciones del torneo.

**Independent Test**: entrar con el enlace de un equipo juvenil/sénior, enviar el formulario y comprobar que el jugador aparece como `inscrito, pendiente de pago` y recibe el correo de pago.

**Acceptance Scenarios**:

1. **Dado** que relleno los campos y marco las casillas obligatorias, **cuando** envío, **entonces** quedo añadido al equipo en `inscrito, pendiente de pago` y veo una confirmación.
2. **Dado** que no marco alguna casilla obligatoria, **cuando** intento enviar, **entonces** el formulario no se envía y señala cuál falta.
3. **Dado** que dejo sin marcar imagen y futuras actividades, **cuando** envío, **entonces** la inscripción se completa y se guarda que no las acepté.
4. **Dado** que me inscribo, **cuando** se guarda, **entonces** recibo el correo con la información del pago (C4).
5. **Dado** que el equipo se llena mientras relleno el formulario, **cuando** envío, **entonces** no se me inscribe y se me explica que el equipo ha alcanzado el máximo de 12 jugadores.

---

### User Story 9 - Inscribir a un menor como tutor legal (Priority: P1) (HU-07)

El padre, la madre o el tutor legal rellena sus datos (nombre y apellidos, DNI/NIE, fecha de nacimiento, correo, teléfono y relación con el menor), los del menor (nombre y apellidos, fecha de nacimiento) y los contactos de emergencia. El teléfono del tutor es el contacto de emergencia por defecto; se puede añadir un segundo contacto opcional (nombre, teléfono y relación).

**Why this priority**: es la parte con más riesgo legal. El tratamiento de datos de menores de 14 años basado en consentimiento solo es lícito si consta el del titular de la patria potestad o tutela (art. 7 LOPDGDD) y hay jugadores de 12 y 13 años.

**Independent Test**: rellenar el formulario como tutor y comprobar que se envía un código al correo del tutor y que el menor todavía no aparece inscrito.

**Acceptance Scenarios**:

1. **Dado** que abro el formulario de un equipo infantil/cadete, **cuando** se carga, **entonces** veo un aviso claro de que debe rellenarlo el padre, la madre o el tutor legal, no el menor.
2. **Dado** que introduzco un DNI/NIE, **cuando** envío, **entonces** se valida su formato y su letra de control antes de aceptarlo.
3. **Dado** que mi fecha de nacimiento indica que soy menor de 18 años, **cuando** envío, **entonces** el formulario no se acepta.
4. **Dado** que no añado un segundo contacto de emergencia, **cuando** envío, **entonces** se acepta y el contacto de emergencia es mi teléfono.
5. **Dado** que relleno todos los datos y marco las casillas obligatorias, **cuando** envío, **entonces** la inscripción queda en `pendiente de verificación` y se me lleva a la pantalla del código.
6. **Dado** que falta algún dato o casilla obligatoria, **cuando** intento enviar, **entonces** no se envía y se indica qué falta.

---

### User Story 10 - Dar las autorizaciones del menor (Priority: P1) (HU-08)

El tutor lee y marca cada autorización por separado: A1 representación legal, A2 participación, A3 protección de datos, A5 emergencias médicas (obligatorias); A4 datos de salud (obligatoria solo si se rellena algún campo de salud); A6 imagen y A7 futuras actividades (opcionales). Los campos de salud (alergias, lesiones actuales, enfermedad o circunstancia relevante, medicación de emergencia y otras observaciones) son todos opcionales. Los textos son los literales del Anexo A de las historias, recogidos en `docs/legal/consentimientos.md`.

**Why this priority**: concentra la lógica legal de la inscripción de menores.

**Independent Test**: comprobar que cada casilla muestra su texto literal, que las obligatorias bloquean el envío y las opcionales no, y que A4 solo se exige con datos de salud.

**Acceptance Scenarios**:

1. **Dado** que veo el formulario, **cuando** reviso las casillas, **entonces** cada una tiene su propio checkbox (sin «acepto todo») y ninguna viene marcada de serie.
2. **Dado** que no relleno ningún campo de salud, **cuando** envío, **entonces** no se me exige A4 y no se guarda ningún dato de salud.
3. **Dado** que relleno al menos un campo de salud, **cuando** intento enviar sin marcar A4, **entonces** el formulario no se envía y explica que hace falta mi consentimiento expreso para tratar esos datos (categoría especial, art. 9 RGPD).
4. **Dado** que no marco A6 ni A7, **cuando** envío, **entonces** la inscripción sigue adelante y se guarda que no las acepté.
5. **Dado** que A3 enlaza a la política de privacidad, **cuando** hago clic, **entonces** se abre en una pestaña nueva sin perder lo que he rellenado.

---

### User Story 11 - Verificar el correo con un código para completar la inscripción del menor (Priority: P1) (HU-09, RN-08, C2, C3)

El tutor introduce el código que le llega al correo para demostrar que es quien autoriza. Sin código correcto no hay inscripción. El código caduca a los 30 minutos y se anula tras 5 fallos. Si no verifica, recibe un recordatorio a las 24 h y la inscripción se borra con todos sus datos a las 48 h.

**Why this priority**: el menor no puede quedar inscrito sin la autorización verificada del tutor (constitución IV).

**Independent Test**: enviar el formulario de tutor, leer el código del correo, introducirlo y comprobar que el menor pasa a `inscrito, pendiente de pago`; repetir con un código erróneo y comprobar que no se inscribe.

**Acceptance Scenarios**:

1. **Dado** que he enviado el formulario, **cuando** se guarda, **entonces** se envía un código de verificación al correo del tutor y veo una pantalla para introducirlo.
2. **Dado** que introduzco el código correcto dentro de su plazo, **cuando** lo envío, **entonces** el menor queda inscrito (`inscrito, pendiente de pago`) y se guarda el registro de evidencias (US12).
3. **Dado** que introduzco un código incorrecto, **cuando** lo envío, **entonces** veo un error, el menor no queda inscrito y puedo volver a intentarlo.
4. **Dado** que fallo el código 5 veces, **cuando** lo intento otra vez, **entonces** ese código queda anulado y debo pedir uno nuevo.
5. **Dado** que el código tiene más de 30 minutos, **cuando** lo introduzco, **entonces** se rechaza por caducado y puedo pedir otro.
6. **Dado** que no me ha llegado el correo, **cuando** pulso «Reenviar código» (como mucho una vez por minuto), **entonces** recibo uno nuevo y el anterior deja de valer.
7. **Dado** que cierro la página sin verificar, **cuando** vuelvo desde el enlace del correo, **entonces** puedo pedir un código nuevo e introducirlo sin rellenar todo otra vez.
8. **Dado** que han pasado 24 horas sin verificar, **cuando** se cumple ese plazo, **entonces** se envía al tutor un recordatorio con un enlace para completar la verificación y el aviso de que la inscripción se borrará a las 48 horas.
9. **Dado** que han pasado 48 horas sin verificar, **cuando** se cumple ese plazo, **entonces** la inscripción se borra junto con todos sus datos.
10. **Dado** que el equipo ha llegado a 10 jugadores mientras la inscripción estaba pendiente, **cuando** introduzco el código correcto, **entonces** el menor no se inscribe, se me explica que el equipo está completo y se borran los datos.
11. **Dado** que las inscripciones han cerrado mientras la inscripción estaba pendiente, **cuando** introduzco el código correcto dentro de las 48 h, **entonces** la inscripción se completa igualmente (P-18).
12. **Dado** que me he equivocado al escribir mi correo y la inscripción sigue pendiente, **cuando** vuelvo a rellenar el formulario del mismo menor con el correo bueno, **entonces** el envío nuevo sustituye al anterior: se borran los datos del pendiente, su código deja de valer y recibo un código nuevo en el correo bueno (FR-103).

---

### User Story 12 - Guardar la prueba de la autorización del tutor (Priority: P1) (HU-10, RN-11, T4)

Montca guarda automáticamente un registro completo de cada autorización para poder demostrar quién autorizó qué y cuándo (art. 5.2 RGPD): nombre del tutor, correo verificado, fecha y hora con zona horaria, datos del menor, texto exacto de cada autorización aceptada, versión de la política de privacidad, casillas marcadas y no marcadas, y registro de la verificación (envío, verificación y número de intentos).

**Why this priority**: es la prueba legal de la autorización; sin ella la inscripción de menores no es defendible.

**Independent Test**: completar una inscripción de menor y comprobar que existe un registro con todos los campos.

**Acceptance Scenarios**:

1. **Dado** que un tutor verifica el código, **cuando** se completa la inscripción, **entonces** se crea un registro con todos los campos de la lista.
2. **Dado** que Montca cambia después el texto de una autorización o la política de privacidad, **cuando** consulto un registro antiguo, **entonces** sigue mostrando el texto y la versión que se aceptaron en su momento.
3. **Dado** que el registro ya existe, **cuando** alguien intenta modificarlo, **entonces** no se puede: solo se añaden registros, no se editan ni se borran desde la web.
4. **Dado** que alguien sin permisos de webmaster pide estos registros con la clave pública, **cuando** consulta, **entonces** no obtiene nada.

---

### User Story 13 - Recibir la información de pago por correo (Priority: P1) (HU-11, RN-17, C4, C5)

El jugador juvenil/sénior (al enviar su formulario, incluido el capitán) o el tutor (al verificar el código, y no antes) recibe un correo con importe de 10 €, método (transferencia bancaria), IBAN de la asociación, concepto exacto «Nombre equipo - Nombre jugador» ya relleno con los datos reales, y el aviso de que la plaza solo es válida cuando Montca confirma el pago y de que se recibirá un correo cuando ocurra. En ningún sitio aparece una fecha límite de pago.

**Why this priority**: sin saber cómo pagar, nadie puede completar la inscripción.

**Independent Test**: completar una inscripción de cada tipo y comprobar que llega el correo con los datos de pago correctos y sin fecha límite.

**Acceptance Scenarios**:

1. **Dado** que un jugador juvenil/sénior envía su formulario (también el capitán de HU-01), **cuando** se guarda, **entonces** recibe el correo de pago.
2. **Dado** que un tutor verifica el código, **cuando** se completa la inscripción del menor, **entonces** recibe el correo de pago, y no antes de verificar.
3. **Dado** el correo de pago, **cuando** lo leo, **entonces** incluye importe, método, IBAN, concepto exacto (por ejemplo, «Los Rayos - Marta García») y el aviso de validez de la plaza.
4. **Dado** el correo de pago o cualquier otra página o correo de la web, **cuando** lo leo, **entonces** no aparece ninguna fecha límite de pago.
5. **Dado** que el IBAN puede cambiar y el repositorio es público, **cuando** se configura la web, **entonces** el IBAN y el importe se leen de la configuración y no están escritos en el repositorio.

---

### User Story 14 - Marcar a un jugador como pagado (Priority: P1) (HU-12, RN-09, RN-10)

El webmaster marca la casilla de pagado de cada jugador cuando recibe su transferencia. Solo puede jugar quien está en `pagado`. El panel muestra los equipos por categoría con sus plazas usadas, el estado de cada equipo, sus jugadores y el número de jugadores frente al mínimo y el máximo, con filtros y búsqueda.

**Why this priority**: el pago manual es el único control de quién puede jugar.

**Independent Test**: iniciar sesión como webmaster, marcar un jugador como pagado y comprobar que cambia su estado y queda registrado quién y cuándo.

**Acceptance Scenarios**:

1. **Dado** que no he iniciado sesión como webmaster, o no he hecho el segundo paso de la verificación, **cuando** intento entrar al panel, **entonces** no puedo ver ni modificar inscripciones (FR-109).
2. **Dado** que soy webmaster, **cuando** entro al panel, **entonces** veo los equipos de cada categoría con las plazas usadas (por ejemplo «5/8 equipos»), el estado de cada equipo y, en cada uno, sus jugadores con su estado y el número de jugadores frente al mínimo y el máximo, y puedo filtrar los equipos por estado.
3. **Dado** un jugador `inscrito, pendiente de pago`, **cuando** marco la casilla de pagado, **entonces** pasa a `pagado` y se guarda qué webmaster lo marcó y cuándo.
4. **Dado** que me he equivocado de jugador, **cuando** desmarco la casilla, **entonces** vuelve a `inscrito, pendiente de pago` y queda registrado el cambio.
5. **Dado** un jugador en `pendiente de verificación`, **cuando** lo veo en el panel, **entonces** no puedo marcarlo como pagado.
6. **Dado** que busco una transferencia por su concepto, **cuando** escribo el nombre del jugador o del equipo, **entonces** el panel lo filtra.
7. **Dado** que quiero avisar a quien no ha pagado, **cuando** filtro por `inscrito, pendiente de pago`, **entonces** veo el teléfono y el correo de contacto de cada uno (del jugador en juvenil/sénior; del tutor en infantil/cadete).
8. **Dado** que un nombre de equipo resulta ofensivo, **cuando** lo edito desde el panel, **entonces** se cambia y se guarda quién lo cambió.
9. **Dado** que hay que pasar a redes sociales quién no puede salir en fotos, **cuando** abro la lista «Sin permiso de imagen», **entonces** veo solo el nombre y el equipo de cada jugador inscrito sin ese permiso (FR-108).

---

### User Story 15 - Confirmar la inscripción al tutor con justificante (Priority: P2) (HU-13, C6)

Cuando un webmaster marca el pago de un menor, el tutor recibe un correo de confirmación con un justificante de lo que autorizó.

**Why this priority**: da constancia al tutor, pero la inscripción funciona sin él.

**Independent Test**: marcar como pagado a un menor y comprobar que el tutor recibe el correo con el justificante.

**Acceptance Scenarios**:

1. **Dado** que un webmaster marca como pagado a un jugador infantil/cadete, **cuando** se guarda, **entonces** se envía al tutor un correo de confirmación.
2. **Dado** ese correo, **cuando** lo abro, **entonces** contiene datos del menor, equipo, fecha y hora de la autorización, correo verificado, autorizaciones aceptadas y rechazadas con su texto, y versión de la política de privacidad.
3. **Dado** que el webmaster desmarca y vuelve a marcar el pago, **cuando** ocurre, **entonces** no se envía un segundo correo de confirmación.

---

### User Story 16 - Confirmar la inscripción al jugador juvenil/sénior (Priority: P2) (HU-14, C7)

Cuando un webmaster marca el pago, el jugador juvenil/sénior recibe un correo que le confirma que ya puede jugar.

**Why this priority**: informa al jugador, pero no es necesario para inscribir.

**Independent Test**: marcar como pagado a un jugador juvenil/sénior y comprobar que recibe el correo.

**Acceptance Scenarios**:

1. **Dado** que un webmaster me marca como pagado, **cuando** se guarda, **entonces** recibo un correo de confirmación con mi equipo, mi categoría y los datos del torneo.
2. **Dado** el correo, **cuando** lo leo, **entonces** incluye un resumen de lo que acepté (normas, aptitud, protección de datos y las opcionales que marqué).
3. **Dado** que el webmaster desmarca y vuelve a marcar el pago, **cuando** ocurre, **entonces** no se envía un segundo correo.

---

### User Story 17 - Abrir y cerrar las inscripciones (Priority: P2) (HU-16, RN-16)

Las inscripciones se cierran solas el 20/12/2026 a las 23:59 (hora de Madrid) y un webmaster puede abrirlas o cerrarlas a mano en cualquier momento.

**Why this priority**: controla el plazo ante imprevistos, pero antes de abrir basta con el cierre por fecha.

**Independent Test**: cerrar las inscripciones desde el panel y comprobar que no se pueden crear equipos ni inscribir jugadores; volver a abrirlas y comprobar que sí.

**Acceptance Scenarios**:

1. **Dado** que son más de las 23:59 del 20/12/2026 (hora de Madrid), **cuando** alguien intenta crear un equipo o inscribirse, **entonces** ve que el plazo ha terminado.
2. **Dado** que soy webmaster, **cuando** pulso «Cerrar inscripciones», **entonces** se cierran inmediatamente aunque no haya llegado la fecha.
3. **Dado** que están cerradas (por fecha o a mano), **cuando** pulso «Abrir inscripciones», **entonces** vuelven a estar abiertas hasta que las cierre de nuevo o hasta la fecha de cierre que indique.4. **Dado** que se cambia el estado, **cuando** se guarda, **entonces** queda registrado qué webmaster lo hizo y cuándo.
5. **Dado** que están cerradas, **cuando** un webmaster entra al panel, **entonces** puede seguir marcando pagos con normalidad.
6. **Dado** que la página del torneo se muestra, **cuando** la visito, **entonces** veo si las inscripciones están abiertas o cerradas y la fecha de cierre.
7. **Dado** que el IBAN de la asociación no está configurado, **cuando** intento abrir las inscripciones, **entonces** no se abren y el panel explica que falta el IBAN para los correos de pago (FR-060).

---

### User Story 18 - Ver las plazas libres por categoría (Priority: P2) (HU-19)

Cualquier visitante ve en la página del torneo cuántos equipos hay en cada categoría sobre el máximo, sin ningún dato personal. La spec 001 ya pinta el contador; esta historia aporta la consulta pública que lo alimenta y la desactivación de la creación de equipos en una categoría completa.

**Why this priority**: sustituye a la lista pública de equipos (suprimida, D-4) y anima a inscribirse.

**Independent Test**: crear equipos en una categoría y comprobar que el contador de la página del torneo cambia al recargar, sin volver a desplegar la web; llenar una categoría y comprobar que ya no admite crear equipos.

**Acceptance Scenarios**:

1. **Dado** que visito la página del torneo, **cuando** se carga, **entonces** veo, para cada categoría, cuántos equipos hay sobre el máximo («5 de 8 equipos»).
2. **Dado** que una categoría ha llegado a su máximo, **cuando** veo su contador, **entonces** aparece como «Completa» (el texto de la 001) y el botón de crear equipo de esa categoría no está disponible (y el servidor rechaza la creación aunque se fuerce).
3. **Dado** que cuentan todos los equipos que ocupan plaza (RN-19), **cuando** se crea un equipo en estado `creado`, **entonces** el contador ya lo incluye.
4. **Dado** que las inscripciones están abiertas o cerradas (HU-16), **cuando** veo la sección, **entonces** también veo ese estado y la fecha de cierre.
5. **Dado** que la sección es pública, **cuando** la veo, **entonces** no aparece ningún nombre de equipo ni de jugador ni ningún otro dato de la inscripción: solo los números por categoría.
6. **Dado** que se crea o se borra un equipo, **cuando** recargo la página, **entonces** el contador está actualizado sin volver a desplegar la web.
7. **Dado** que no se pueden cargar los datos, **cuando** abro la página, **entonces** veo un mensaje neutro («No se han podido cargar las plazas») en vez de un número incorrecto.
8. **Dado** que uso un lector de pantalla o no distingo colores, **cuando** leo los contadores, **entonces** el estado se entiende por el texto, no solo por el color.

---

### User Story 19 - Borrar los datos del torneo cuando termina su plazo (Priority: P2) (HU-18, RN-20, 8.4)

El webmaster recibe un aviso cuando acaba el plazo de conservación de cada tipo de datos y los borra desde el panel con un botón, para cumplir la política de privacidad sin hacerlo a mano.

**Why this priority**: cumplimiento legal obligatorio, pero no antes de abril de 2027.

**Independent Test**: simular que ha pasado la fecha de borrado de las inscripciones y comprobar que el panel avisa, que el botón borra jugadores, tutores, datos de salud y pagos del torneo, y que los registros de autorización siguen ahí.

**Acceptance Scenarios**:

1. **Dado** que llega una fecha de borrado de la sección 8.4, **cuando** ocurre, **entonces** los webmasters reciben un correo recordándolo y el panel muestra un aviso con un botón «Borrar» para ese tipo de datos.
2. **Dado** que estamos a partir del 03/04/2027, **cuando** un webmaster pulsa «Borrar datos de inscripción», **entonces** se borran equipos, jugadores, tutores, contactos de emergencia, datos de salud, pagos y la lista de quién no puede salir en fotos del torneo, pero no los registros de autorización del tutor (US12), ni los consentimientos de imagen vigentes (T5), ni la lista de futuras actividades.
3. **Dado** que estamos a partir del 03/01/2028, **cuando** un webmaster pulsa «Borrar registros de autorización», **entonces** se borran los registros de HU-10 del torneo, incluidos los de verificación del código, y el registro de administración del torneo (abrir/cerrar, renombrar y borrados anteriores), menos la propia anotación de este borrado.
4. **Dado** que todavía no ha llegado la fecha, **cuando** un webmaster mira el panel, **entonces** el botón no está disponible.
5. **Dado** que se pulsa un botón de borrado, **cuando** se va a ejecutar, **entonces** se pide confirmar escribiendo el nombre del torneo y queda registrado qué webmaster lo hizo y cuándo, sin guardar los datos borrados.
6. **Dado** el correo recordatorio, **cuando** lo leo, **entonces** recuerda también borrar cualquier exportación hecha fuera de la web (hojas de cálculo, listas para la aseguradora…).

---

### User Story 20 - Ver el estado de mi equipo como capitán (Priority: P3) (HU-15, C8)

El capitán (o su tutor) abre un enlace de gestión privado, distinto del de invitación y sin crear cuenta, y ve quién se ha apuntado y quién ha pagado, para saber si llegan al mínimo.

**Why this priority**: el equipo puede inscribirse sin ella, pero ahorra a Montca muchas preguntas y ayuda a que los equipos lleguen al mínimo de 5 antes del cierre.

**Independent Test**: abrir el enlace de gestión de un equipo con jugadores en distintos estados y comprobar que se ven correctamente, sin datos de contacto ni de salud.

**Acceptance Scenarios**:

1. **Dado** que abro el enlace de gestión, **cuando** se carga, **entonces** veo el nombre del equipo, la categoría, el código y el enlace de invitación (con un botón para copiarlos) y la fecha de cierre de inscripciones.
2. **Dado** el panel, **cuando** lo miro, **entonces** veo la lista de jugadores con su nombre y su estado: `pendiente de verificación`, `inscrito, pendiente de pago` o `pagado`.
3. **Dado** que el equipo está en `creado`, **cuando** abro el panel, **entonces** veo el estado y un aviso de cuántos jugadores faltan para llegar al mínimo de 5.
4. **Dado** que el equipo está en `inscrito` o `completo`, **cuando** abro el panel, **entonces** veo el estado y cuántas plazas de jugador quedan (o que está completo).
5. **Dado** el panel, **cuando** lo miro, **entonces** no veo correos, teléfonos, fechas de nacimiento, DNI ni datos de salud de nadie.
6. **Dado** el panel, **cuando** lo uso, **entonces** no puedo marcar pagos, borrar jugadores ni cambiar el nombre del equipo.
7. **Dado** que alguien abre el enlace de invitación, **cuando** se carga, **entonces** no puede llegar desde él al panel de gestión.
8. **Dado** que he perdido el correo, **cuando** introduzco el código del equipo y el correo con el que se creó, **entonces** se reenvía el enlace de gestión a ese correo, y solo a ese.

---

### Edge Cases

**Concurrencia y duplicados**

- **Última plaza de equipo**: dos capitanes envían a la vez el formulario cuando solo queda una plaza en la categoría. Solo se crea un equipo; el otro recibe «no quedan plazas». La comprobación es del servidor, no del formulario (HU-01, 8.3).
- **Último jugador del equipo**: dos jugadores (o dos tutores que verifican a la vez) intentan ocupar la última plaza del equipo. Solo entra uno; el otro recibe el aviso de equipo completo y, si es un menor, se borran sus datos (HU-06 crit. 5, HU-09 crit. 10).
- **Doble envío**: doble clic en «enviar» o en «Reenviar código», o reenvío del formulario tras recargar, no crea dos equipos ni dos jugadores ni dos correos de pago.
- **Mismo jugador, otro equipo**: coinciden nombre y apellidos (sin distinguir mayúsculas, tildes ni espacios) y fecha de nacimiento; en juvenil/sénior, también si coincide el correo (RN-15). Solo cuentan los jugadores en `inscrito, pendiente de pago` o `pagado`: un menor en `pendiente de verificación` no bloquea un envío nuevo (FR-103).
- **Envío nuevo de un menor que ya tiene otra inscripción pendiente**: si llega un formulario de tutor con el mismo nombre normalizado y la misma fecha de nacimiento que una inscripción `pendiente de verificación` del torneo, sea del mismo equipo o de otro, el nuevo envío sustituye al anterior: se borran los datos del pendiente (tutor, salud, verificación y correos sin enviar) y su código y su enlace dejan de valer. Es la salida cuando el tutor se equivoca de correo o de equipo (FR-103). Si el menor ya está `inscrito, pendiente de pago` o `pagado`, el envío se rechaza (FR-004).
- **Dos envíos del mismo menor a la vez**: solo queda una inscripción pendiente, la del último envío que se guarda; el otro tutor no recibe un código válido.
- **Abuso de la sustitución**: quien conozca el nombre, los apellidos y la fecha de nacimiento de un menor con una inscripción pendiente puede enviar un formulario nuevo y borrar la del tutor de verdad. Se acepta el riesgo **sin avisar al primer tutor**: lo normal es que su correo sea precisamente la errata, y el aviso enviaría el nombre del menor a un desconocido. El daño queda en tener que rellenar el formulario otra vez, porque una inscripción pendiente no ocupa plaza (FR-006) y quien sustituye tiene que verificar con su propio correo (FR-103).
- **Nombre de equipo casi igual**: «Los Rayos», «los rayos» y «Los  Ráyos» se consideran el mismo nombre (RN-18).

**Códigos de verificación y de equipo**

- **Código caducado, fallado 5 veces o sustituido por «Reenviar»**: se rechaza con un mensaje que dice qué hacer (pedir uno nuevo). El código anterior deja de valer en cuanto se genera el nuevo.
- **Volver desde el enlace del correo con la inscripción ya borrada (más de 48 h)**: se explica al abrir la página, antes de escribir el código, que la inscripción caducó y que hay que empezar de nuevo; no se conserva nada del menor ni del tutor (FR-104).
- **Volver desde el enlace de un correo antiguo**: si la inscripción fue sustituida por un envío nuevo o ya se verificó, la página lo dice al abrirse (FR-104). Pasados 7 días, o si se borró porque el equipo se completó, el enlace se trata como no válido.
- **Verificación justo en el límite de las 48 h**: gana el instante en que se ejecuta el borrado; después, el código ya no vale aunque fuera correcto.
- **Código de equipo con ceros iniciales** («004217»): se acepta y se compara como texto.
- **Fuerza bruta sobre el código de equipo**: tras el límite de intentos se frena al origen sin revelar si algún código existe. Los formularios de unirse no aceptan el código, así que no sirven para saltarse el límite (FR-028).
- **Fuerza bruta sobre el código del tutor**: con el enlace de verificación pero sin el correo del tutor, nadie puede probar más de 25 códigos por inscripción ni más de 20 cada 10 minutos desde una conexión; después la inscripción queda bloqueada hasta que caduca o se sustituye (FR-107).
- **Relleno de plazas o envío de correos a terceros**: una misma conexión no puede crear más de 3 equipos por hora ni enviar más de 10 formularios de tutor por hora (FR-106).

**Estados del equipo y de las plazas**

- **Equipo que baja de estado**: un webmaster saca a un jugador de un equipo `completo` y vuelve a admitir jugadores; si un menor ya esperaba verificación, ahora sí puede entrar.
- **Equipo en `creado` al cerrar**: sigue ocupando plaza; se destaca para el webmaster (HU-17 crit. 7).
- **Equipo borrado**: libera su plaza en el contador y su código y su enlace dejan de funcionar.
- **Categoría completa con la otra abierta**: la creación de equipos se desactiva solo en la completa.
- **Pago desmarcado**: el jugador vuelve a `inscrito, pendiente de pago`; sigue contando para el equipo y no se reenvía el correo de confirmación.

**Plazos y cierre**

- **Verificación después del cierre**: si el menor ya había enviado el formulario antes del cierre, se acepta dentro de las 48 h siempre que el equipo no esté completo (HU-09 crit. 11, P-18).
- **Cierre manual y reapertura**: mientras estén cerradas no se crea ningún equipo ni se inscribe nadie, pero los webmasters siguen marcando pagos y los menores pendientes pueden verificar dentro de las 48 h.
- **Inscripciones sin verificar a las 24 h y a las 48 h**: a las 24 h sale un solo recordatorio (no se repite si se reenvía el código); a las 48 h se borra todo, incluido el código y el correo del tutor, y el menor deja de contar para el equipo.
- **Cambio de la fecha del torneo**: todos los plazos de conservación se recalculan (8.4).

**Datos y formularios**

- **Menor de 14 años y datos de salud**: el formulario nunca guarda datos de salud sin A4 marcada, ni aunque se manipule la petición. Mientras el tutor no verifica, los datos de salud y las casillas esperan con la inscripción pendiente y desaparecen con ella si caduca o se sustituye; no hay datos de salud de ningún menor sin autorización verificada (FR-089, FR-105).
- **DNI/NIE con letra incorrecta o formato dudoso**: se rechaza con un mensaje que explica qué corregir.
- **Tutor menor de 18 años**: se rechaza.
- **Capitán infantil/cadete**: nunca se guarda su fecha de nacimiento, ni siquiera si el envío falla.
- **Textos largos, tildes, ñ y comillas** en nombres de equipo y de personas: se aceptan y se guardan sin alterarse; los nombres con caracteres de control o solo espacios se rechazan.
- **Correo con errata**: el correo del tutor es la única vía para verificar. Si el correo está mal escrito, el tutor vuelve a rellenar el formulario con el correo bueno y el nuevo envío sustituye al pendiente (FR-103); la pantalla del código lo explica. Si el correo es correcto pero no llega, «Reenviar código» es la salida. Un webmaster puede reenviar los correos fallidos (HU-03 crit. 8).
- **Fallo del servicio de correo**: el equipo o la inscripción se guardan igualmente y el fallo queda registrado para reenviar; no se pierde ningún dato por un correo fallido.
- **Dos pestañas con el mismo formulario**: la segunda envía detecta el duplicado y no crea nada.

**Administración y borrado**

- **Webmaster desmarca y marca el pago varias veces**: cada cambio queda en el historial; los correos C6 y C7 se envían solo la primera vez.
- **Borrado fuera de plazo**: los botones no están disponibles antes de su fecha; el servidor lo comprueba también.
- **Borrado de datos con registros de autorización vivos**: borrar los datos de inscripción (03/04/2027) no borra los registros de autorización (03/01/2028), imagen vigente ni futuras actividades.

## Requirements *(mandatory)*

### Functional Requirements

**Reglas de categoría, equipo y jugador**

- **FR-001**: La categoría de un equipo o de un jugador MUST determinarse por el año de nacimiento: infantil/cadete 2011 a 2014, juvenil/sénior 2010 o antes; los nacidos en 2015 o después no pueden inscribirse (RN-01 a RN-04).
- **FR-002**: La categoría de un equipo MUST fijarla la fecha de nacimiento de su capitán al crearlo y no cambiar después (RN-05).
- **FR-003**: Todo jugador que entre a un equipo MUST pertenecer a la categoría de ese equipo (RN-06, HU-05b).
- **FR-004**: Un jugador MUST estar como máximo en un equipo por torneo. Se considera el mismo jugador si coinciden nombre y apellidos (sin distinguir mayúsculas, tildes ni espacios) y fecha de nacimiento; en juvenil/sénior, también si coincide el correo. Para esta regla solo cuentan los jugadores en `inscrito, pendiente de pago` o `pagado`; un menor en `pendiente de verificación` no cuenta (FR-103). El rechazo MUST usar el mensaje «Este jugador ya está inscrito en otro equipo del torneo» (RN-15, HU-05b).
- **FR-005**: El torneo MUST admitir como máximo 6 equipos en infantil/cadete y 8 en juvenil/sénior (hasta el 20/12/2026 eran 8 y 6; los cambió Montca), y todo equipo, también en estado `creado`, MUST ocupar una de esas plazas (RN-13, RN-19).
- **FR-006**: Cada equipo MUST admitir, contando jugadores en `inscrito, pendiente de pago` o `pagado`, de 5 a 10 jugadores en infantil/cadete y de 5 a 12 en juvenil/sénior; los jugadores en `pendiente de verificación` MUST NOT contar (RN-14).
- **FR-007**: El estado del equipo MUST calcularse solo, según los jugadores contables: `creado` (menos de 5), `inscrito` (5 o más sin llegar al máximo) y `completo` (10 o 12). MUST bajar al estado que corresponda si un jugador sale, y MUST NOT cambiar por cambios de pago (RN-19, HU-17).
- **FR-008**: Un equipo `completo` MUST dejar de admitir jugadores por enlace y por código (HU-17 crit. 3, HU-04 crit. 5).
- **FR-009**: Los estados de un jugador MUST ser `pendiente de verificación` (solo menores), `inscrito, pendiente de pago` y `pagado`, y solo puede jugar quien está en `pagado` (RN-09).
- **FR-010**: No se aceptan nombres de equipo repetidos (sin distinguir mayúsculas, tildes ni espacios) ni ofensivos. El rechazo MUST explicar el motivo con los mensajes «Ya hay un equipo con este nombre» y «Este nombre no está permitido por ser ofensivo». La lista de palabras prohibidas MUST filtrar automáticamente y un webmaster MUST poder renombrar un equipo (RN-18, HU-01, HU-12).
- **FR-011**: Los jugadores de 16 y 17 años MUST poder inscribirse en juvenil/sénior sin tutor (P-14).

**Crear equipo (HU-01, HU-02)**

- **FR-012**: El formulario de crear equipo MUST pedir primero la fecha de nacimiento del capitán y, con ella, mostrar los campos de su categoría o el aviso de que no hay categoría (HU-01 flujo y crit. 1 a 3).
- **FR-013**: Para un capitán juvenil/sénior, el formulario MUST pedir nombre y apellidos, correo, teléfono, nombre del equipo, contacto de emergencia opcional (nombre y teléfono) y las casillas de FR-041, y MUST dejarlo inscrito como primer jugador en `inscrito, pendiente de pago` en el mismo paso (HU-01 crit. 4, HU-11 crit. 1).
- **FR-014**: Para un capitán infantil/cadete, el formulario MUST pedir el correo del tutor legal, un teléfono de contacto preferido y el nombre del equipo, MUST NOT inscribirlo como jugador y MUST NOT guardar su fecha de nacimiento: solo sirve para comprobar la categoría (HU-01 crit. 5, 8.3 minimización, P-02).
- **FR-015**: El formulario de crear equipo MUST mostrar, antes de los campos, la explicación de HU-02 con todos sus puntos (funcionamiento, categorías y años, límites, correo del tutor, enlace y código, formulario individual, 10 € y validez tras el pago, cierre el 20/12) y legible a 360 px sin zoom ni desplazamiento horizontal (HU-02).
- **FR-016**: Crear un equipo MUST rechazarse con un mensaje claro si la categoría ya tiene su máximo de equipos, si las inscripciones están cerradas, o si el capitán juvenil/sénior ya está inscrito en otro equipo (HU-01 crit. 6, 7 y 10).
- **FR-017**: Un envío con campos vacíos o con un correo de formato no válido MUST NOT enviarse y MUST señalar qué corregir (HU-01 crit. 11).
- **FR-018**: Un doble clic en «enviar» MUST NOT crear dos equipos iguales (HU-01 casos límite).
- **FR-019**: La última plaza de equipo de una categoría MUST poder ocuparla una sola persona aunque dos envíen a la vez; la otra recibe el aviso de que no quedan plazas. La comprobación MUST hacerse en el servidor de forma atómica, no solo en el formulario (HU-01, 8.3).

**Código, enlace y correo del equipo (HU-03, C1)**

- **FR-020**: Cada equipo MUST tener un código numérico de exactamente 6 dígitos (puede empezar por 0), único entre todos los equipos, generado al azar de forma no predecible; si coincide con otro se genera uno nuevo (RN-07, HU-03 crit. 3 a 5).
- **FR-021**: Cada equipo MUST tener un enlace de invitación único del que no se pueda deducir el de otro equipo, y un enlace de gestión privado y distinto; las páginas de ambos MUST NOT indexarse (HU-03 crit. 6, HU-15, `docs/legal/tratamientos.md` §5).
- **FR-022**: Al crear un equipo, la web MUST enviar el correo C1 (al capitán juvenil/sénior; al tutor en infantil/cadete) con nombre del equipo, categoría, enlace de invitación, código, enlace de gestión e instrucciones; en infantil/cadete MUST añadir el aviso de que el capitán aún no está inscrito y un enlace directo para inscribirlo (HU-03 crit. 1 y 2).
- **FR-023**: La confirmación en pantalla de crear equipo MUST mostrar también el enlace y el código (HU-03 crit. 7).
- **FR-024**: Si un correo falla al enviarse, el equipo o la inscripción MUST quedar guardados, el fallo MUST registrarse y un webmaster MUST poder reenviarlo (HU-03 crit. 8).

**Acceso a un equipo (HU-04, HU-05)**

- **FR-025**: Abrir el enlace de invitación MUST llevar al formulario de la categoría del equipo, con el nombre del equipo visible; con un enlace inválido o de un equipo que no existe MUST mostrar un mensaje claro y la opción de introducir un código (HU-04).
- **FR-026**: Con las inscripciones cerradas o el equipo `completo`, el enlace y el código MUST mostrar el motivo y MUST NOT dar acceso al formulario (HU-04 crit. 4 y 5).
- **FR-027**: La página de inscripción del torneo MUST ofrecer «Tengo un código de equipo» con un campo que solo acepta números (teclado numérico en móvil), que acepta espacios intermedios («123 456»), indica que el código tiene 6 números si no los tiene, y muestra «Código no válido» si no existe. Con un código válido MUST llegar al mismo destino y con las mismas comprobaciones que el enlace (HU-05 crit. 1 a 5).
- **FR-028**: La entrada por código MUST tener un límite de intentos (por ejemplo, 10 en 10 minutos) que frene temporalmente a quien lo supere. Para aplicarlo MUST guardarse la dirección de conexión solo cifrada con *hash*, nunca en claro, y como máximo 24 horas (HU-05 crit. 6, 8.4). Los formularios de unirse (FR-032, FR-035) MUST aceptar solo el enlace del equipo: el código se canjea por el enlace en la entrada por código, que es la única que lo admite y la que lleva el límite.
- **FR-106**: Crear equipos y enviar el formulario de tutor MUST tener un límite por dirección de conexión (3 equipos nuevos por hora y 10 formularios de tutor por hora), con el mismo tratamiento de la dirección que FR-028, para que nadie ocupe las plazas con equipos falsos ni use la web para enviar correos a terceros. Un envío repetido con la misma clave de envío (FR-018) no cuenta. Los equipos falsos que se cuelen los borra un webmaster desde el panel (FR-069).

**Comprobaciones en el servidor (HU-05b)**

- **FR-029**: Un menor MUST rechazarse con explicación de los años admitidos si no nació entre 2011 y 2014 en un equipo infantil/cadete; un jugador de 2011 o posterior en un equipo juvenil/sénior MUST rechazarse indicando su categoría (o que no tiene categoría si es de 2015 o posterior) (HU-05b crit. 1 y 2).
- **FR-030**: Todas las comprobaciones de categoría, límites y jugador único MUST repetirse en el servidor para toda petición, aunque el formulario ya las haya hecho; una petición manipulada MUST rechazarse igual (HU-05b crit. 4, constitución IV).
- **FR-031**: Los límites de equipos por categoría, jugadores por equipo y jugador único MUST comprobarse de forma atómica, de modo que dos personas a la vez no puedan superarlos (8.3). Generaliza FR-019 a todos los límites.

**Inscripción juvenil/sénior (HU-06)**

- **FR-032**: El formulario juvenil/sénior MUST pedir nombre y apellidos, fecha de nacimiento, correo y teléfono (obligatorios) y contacto de emergencia con nombre y teléfono (opcional), y MUST NOT pedir DNI ni datos de salud (HU-06, D-1, 8.3).
- **FR-033**: Con los campos y las casillas obligatorias completos, el envío MUST dejar al jugador en `inscrito, pendiente de pago` con una confirmación; sin una casilla obligatoria MUST bloquearse señalando cuál falta. Las casillas opcionales sin marcar MUST guardarse como no aceptadas sin bloquear (HU-06 crit. 1 a 3, RN-12).
- **FR-034**: Si el equipo se llena mientras el jugador rellena el formulario, el envío MUST rechazarse con la explicación de que el equipo alcanzó el máximo de 12 jugadores (HU-06 crit. 5).

**Inscripción infantil/cadete (HU-07, HU-08)**

- **FR-035**: El formulario de tutor MUST mostrar el aviso de que lo debe rellenar el padre, la madre o el tutor legal y no el menor, y MUST pedir del tutor nombre y apellidos, DNI/NIE, fecha de nacimiento, correo, teléfono y relación con el menor (padre, madre o tutor legal), y del menor nombre y apellidos y fecha de nacimiento (HU-07).
- **FR-036**: El DNI/NIE MUST validarse en formato y letra de control; un tutor menor de 18 años MUST rechazarse (HU-07 crit. 2 y 3).
- **FR-037**: El teléfono del tutor MUST ser el contacto de emergencia por defecto y MUST poder añadirse un segundo contacto opcional (nombre, teléfono y relación con el menor) (HU-07 crit. 4, P-07).
- **FR-038**: Con todo correcto, el envío del formulario de tutor MUST dejar al menor en `pendiente de verificación` y llevar al tutor a la pantalla del código; en ese estado el menor MUST NOT contar para el equipo ni poder marcarse como pagado (HU-07 crit. 5, RN-08, HU-12 crit. 5).
- **FR-039**: El formulario de tutor MUST ofrecer las casillas A1 a A7 con sus textos literales de `docs/legal/consentimientos.md` §2, cada una con su propio checkbox, sin «aceptar todo» y desmarcadas de serie. A1, A2, A3 y A5 MUST ser obligatorias; A4, solo si se rellena algún campo de salud; A6 y A7, opcionales (HU-08, RN-12).
- **FR-040**: Los campos de salud (alergias, lesiones actuales, enfermedad o circunstancia relevante para la práctica deportiva, medicación de emergencia y otras observaciones) MUST ser todos opcionales; si no se rellena ninguno, MUST NOT guardarse ningún dato de salud y MUST NOT exigirse A4; si se rellena alguno sin A4, el envío MUST bloquearse con la explicación del consentimiento expreso. Esto MUST cumplirse también en el servidor (HU-08 crit. 2 y 3, T9).
- **FR-041**: El formulario juvenil/sénior MUST ofrecer las casillas de normas y condiciones, aptitud, protección de datos (obligatorias) e imagen y futuras actividades (opcionales), con los textos de `docs/legal/consentimientos.md` §1, desmarcadas de serie y sin «aceptar todo» (HU-06, RN-12).
- **FR-042**: La casilla de protección de datos (A3 y su equivalente adulto) MUST enlazar a la política de privacidad en una pestaña nueva sin perder lo rellenado (HU-08 crit. 5).
- **FR-043**: Cada formulario de inscripción (crear equipo y unirse, en las dos categorías) MUST mostrar junto al botón de enviar el recuadro de información básica de `docs/legal/capas-formularios.md` que le corresponde, sin cambiar ni una palabra. El recuadro es solo informativo y no lleva casilla propia: en los formularios con casillas de consentimiento (crear equipo juvenil/sénior y unirse, en las dos categorías) la constancia de que se ha informado la da la casilla de protección de datos de `docs/legal/consentimientos.md` (A3 en menores, `proteccion-datos-adulto-v1` en adultos). Crear equipo infantil/cadete, que no lleva casillas de consentimiento, mantiene la casilla «He leído la política de privacidad» de `capas-formularios.md` §3. Ninguna de las dos es un consentimiento (constitución IV).

**Verificación del tutor (HU-09, C2, C3)**

- **FR-044**: Un menor MUST quedar inscrito (`inscrito, pendiente de pago`) solo cuando su tutor verifica su correo con el código enviado; sin código correcto no hay inscripción (RN-08).
- **FR-045**: Al enviar el formulario de tutor MUST enviarse el código C2 al correo del tutor y mostrarse la pantalla para introducirlo; el código MUST guardarse solo cifrado con *hash*, nunca en texto plano (HU-09 crit. 1, nota).
- **FR-046**: Un código incorrecto MUST mostrar un error sin inscribir al menor y permitir reintentar; a los 5 fallos MUST anularse el código y exigir uno nuevo; pasados 30 minutos MUST rechazarse por caducado y permitir pedir otro (HU-09 crit. 3 a 5).
- **FR-107**: Cada inscripción pendiente MUST admitir como máximo 5 envíos de código (el primero y 4 reenvíos) y 25 intentos de código en total. Al superar cualquiera de los dos, la inscripción MUST quedar bloqueada: no admite más códigos ni intentos hasta que caduca (48 h) o se sustituye con un envío nuevo (FR-103), y la pantalla del código lo explica. Introducir el código y pedir uno nuevo MUST tener además un límite por dirección de conexión (20 intentos de código cada 10 minutos y 10 reenvíos por hora), con el tratamiento de la dirección de FR-028. Así quien tiene el enlace pero no el correo del tutor no puede adivinar el código (RN-08, constitución IV).
- **FR-047**: «Reenviar código» MUST poder usarse como mucho una vez por minuto y MUST invalidar el código anterior (HU-09 crit. 6).
- **FR-048**: El tutor que cierra la página sin verificar MUST poder volver desde el enlace del correo, pedir un código nuevo e introducirlo sin rellenar de nuevo el formulario (HU-09 crit. 7).
- **FR-049**: A las 24 horas sin verificar, contadas desde el envío del formulario (no desde el último código), MUST enviarse al tutor un único correo recordatorio (C3) con un enlace para completar la verificación y la fecha y hora en que se borrará (48 horas después del envío del formulario) (HU-09 crit. 8, P-09).
- **FR-050**: A las 48 horas sin verificar, contadas también desde el envío del formulario, la inscripción MUST borrarse junto con todos sus datos; no se conservan datos de menores sin autorización. Este borrado MUST ejecutarse sin intervención de nadie (HU-09 crit. 9, 8.4).
- **FR-051**: Si el equipo ha llegado a 10 jugadores antes de verificar, la verificación correcta MUST NOT inscribir al menor, MUST explicar que el equipo está completo y MUST borrar sus datos (HU-09 crit. 10).
- **FR-052**: Una verificación correcta dentro de las 48 horas MUST completar la inscripción aunque las inscripciones hayan cerrado entretanto, si el equipo no está completo (HU-09 crit. 11, P-18).
- **FR-103**: Una inscripción en `pendiente de verificación` MUST NOT contar para la regla de jugador único (FR-004) ni para los límites (FR-006). Si llega un envío nuevo del formulario de tutor con el mismo nombre y apellidos normalizados y la misma fecha de nacimiento que una inscripción pendiente del mismo torneo, en el mismo equipo o en otro, el envío nuevo MUST sustituir al anterior: MUST borrarse en la misma operación todo lo del pendiente (tutor, datos de salud, verificación y correos sin enviar) y su código y su enlace MUST dejar de valer. En ningún momento MUST haber más de una inscripción pendiente del mismo menor en el torneo. La pantalla del código MUST explicar esta salida para quien se ha equivocado de correo (HU-09 crit. 12).
- **FR-104**: La pantalla del código MUST saber al abrirse si la inscripción de su enlace está pendiente, bloqueada (FR-107), caducada, sustituida (FR-103) o verificada, y mostrar lo que corresponde sin que haga falta escribir el código. Esa consulta MUST devolver solo el estado y el nombre y la categoría del equipo, nunca datos del menor ni del tutor, y MUST tener el mismo límite de intentos por dirección de conexión que la entrada por código (FR-028). El rastro que lo permite cuando la inscripción ya no existe MUST NOT contener datos de personas y MUST borrarse a los 7 días. Mientras la inscripción está pendiente, la salida de FR-103 MUST llevar directamente al formulario de tutor del mismo equipo, también desde el enlace del correo.

**Prueba de la autorización (HU-10, RN-11, T4)**

- **FR-053**: Al completar la verificación MUST crearse un registro con: nombre del tutor, correo verificado, fecha y hora de la autorización con zona horaria, datos del menor, texto exacto de cada autorización aceptada, versión de la política de privacidad, casillas obligatorias y opcionales marcadas y no marcadas, y registro de la verificación (cuándo se envió, cuándo se verificó y número de intentos) (HU-10, RN-11).
- **FR-105**: Las casillas A1 a A7 del menor, marcadas o no, con su texto exacto tal como lo vio el tutor y la versión de la política de privacidad, MUST guardarse con la inscripción pendiente al enviar el formulario y MUST pasar al registro de autorización cuando el tutor verifica. Si la inscripción caduca o se sustituye (FR-103), MUST borrarse con ella (HU-10, RN-11).
- **FR-054**: El registro MUST conservar el texto y la versión aceptados en su momento aunque Montca los cambie después, y MUST NOT poder modificarse ni borrarse desde la web; solo se añaden registros (HU-10 crit. 2 y 3).
- **FR-055**: Alguien sin permisos de webmaster MUST NOT obtener ningún registro de autorización, aunque use la clave pública (HU-10 crit. 4, 8.3).
- **FR-056**: Cada casilla de cada formulario, de menores y adultos, MUST guardarse con su identificador de versión de texto, si fue aceptada o no y cuándo, para que un cambio de texto cree una versión nueva sin alterar las anteriores (`docs/legal/consentimientos.md`, RN-11).

**Correos de pago y de confirmación (HU-11, HU-13, HU-14, C4 a C7)**

- **FR-057**: El jugador juvenil/sénior MUST recibir el correo de pago C4 al enviar su formulario (incluido el capitán de HU-01) y el tutor, el C5 al verificar el código y nunca antes (HU-11 crit. 1 y 2).
- **FR-058**: El correo de pago MUST incluir importe de 10 €, método de transferencia bancaria, el IBAN de la asociación, el concepto exacto «Nombre equipo - Nombre jugador» ya relleno con los datos reales, y el aviso de que la plaza solo es válida cuando Montca confirma el pago y de que se recibirá un correo cuando ocurra (HU-11 crit. 3, RN-17).
- **FR-059**: Ninguna página ni correo de la web MUST mostrar una fecha límite de pago (HU-11 crit. 4, P-17).
- **FR-060**: El IBAN y el importe MUST leerse de la configuración y MUST NOT figurar en el repositorio (HU-11 crit. 5, 8.3). Sin IBAN configurado MUST NOT poder abrirse las inscripciones: el botón de abrirlas (FR-070) lo comprueba y explica por qué. Si aun así falta el IBAN con las inscripciones abiertas, toda petición que cree o complete una inscripción MUST rechazarse sin guardar nada, con un mensaje de servicio no disponible, para que nadie quede inscrito sin poder recibir el correo de pago.
- **FR-061**: Cuando un webmaster marca como pagado a un menor, el tutor MUST recibir el correo C6 de confirmación con un justificante que contenga los datos del menor, el equipo, la fecha y hora de la autorización, el correo verificado, las autorizaciones aceptadas y rechazadas con su texto y la versión de la política de privacidad (HU-13 crit. 1 y 2).
- **FR-062**: Cuando un webmaster marca como pagado a un jugador juvenil/sénior, MUST recibir el correo C7 con su equipo, su categoría, los datos del torneo y un resumen de lo que aceptó (HU-14 crit. 1 y 2).
- **FR-063**: Desmarcar y volver a marcar un pago MUST NOT reenviar los correos C6 ni C7 (HU-13 crit. 3, HU-14 crit. 3).
**Administración (HU-12, HU-16, HU-17)**

- **FR-064**: Solo los webmasters con sesión iniciada MUST poder ver o modificar inscripciones; las cuentas de webmaster MUST crearlas a mano el equipo, sin registro público (HU-12 crit. 1, P-15, 8.3).
- **FR-109**: El acceso al panel MUST exigir verificación en dos pasos (un código TOTP de una aplicación de autenticación) a todos los webmasters, como promete la política de privacidad: sin el segundo paso no se ve ni se cambia nada. La primera vez, el panel MUST guiar el alta del segundo factor. El inicio de sesión y el segundo paso MUST tener un límite de 5 intentos cada 10 minutos por dirección de conexión real del cliente, con el tratamiento de la dirección de FR-028 (decisión del 29/11/2026).
- **FR-065**: El panel de webmaster MUST mostrar los equipos por categoría con las plazas usadas, el estado de cada equipo, sus jugadores con su estado y el recuento frente al mínimo y el máximo, con un solo filtro (todos, `creado`, `inscrito`, `completo` o pendientes de pago) y búsqueda por nombre de jugador o de equipo; con el filtro de pendientes de pago MUST mostrar teléfono y correo de contacto (del jugador, o del tutor en infantil/cadete) (HU-12 crit. 2, 6 y 7).
- **FR-108**: El panel MUST ofrecer la lista «Sin permiso de imagen» con el nombre y el equipo de cada jugador inscrito o pagado que no dio el permiso de imagen, y nada más, para pasarla a quienes llevan las redes sociales (constitución IV, `docs/legal/tratamientos.md` T5, política de privacidad 2.6). Los menores pendientes de verificación no aparecen.
- **FR-066**: Marcar o desmarcar el pago MUST cambiar el estado del jugador entre `inscrito, pendiente de pago` y `pagado`, guardar qué webmaster lo hizo y cuándo, y conservar el historial de cambios; MUST NOT permitirse sobre un jugador `pendiente de verificación` (HU-12 crit. 3 a 5, RN-10).
- **FR-067**: Un webmaster MUST poder renombrar un equipo, y se MUST guardar quién lo cambió (HU-12 crit. 8). Las reglas del nombre son las de FR-010.
- **FR-068**: Un webmaster MUST poder sacar a un jugador de un equipo, con la consecuente bajada de estado del equipo (HU-17 crit. 6).
- **FR-069**: Con las inscripciones cerradas, el panel MUST destacar los equipos que siguen en `creado` y MUST permitir borrarlos; qué hacer con ellos lo decide Montca a mano (HU-17 crit. 7).
- **FR-070**: Las inscripciones MUST cerrarse solas a las 23:59 del 20/12/2026 (hora de Madrid) y un webmaster MUST poder cerrarlas y abrirlas a mano en cualquier momento, con la reapertura vigente hasta que se cierren de nuevo o hasta la fecha de cierre que se indique (RN-16, HU-16 crit. 1 a 3).
- **FR-071**: Cada apertura, cierre, renombrado, salida de un jugador, borrado de equipo, reenvío de correo y borrado por plazos MUST quedar en el registro de administración con el webmaster y la hora, solo con identificadores y sin nombres de personas. Las marcas de pago quedan solo en el historial de pagos (FR-066), que se borra con los datos de inscripción. Con las inscripciones cerradas los webmasters MUST poder seguir marcando pagos (HU-16 crit. 4 y 5, 8.1, `docs/legal/tratamientos.md` T8).
- **FR-072**: Un webmaster MUST poder reenviar los correos que fallaron al enviarse (HU-03 crit. 8). Es la parte de administración de FR-024.

**Panel del capitán (HU-15, C8)**

- **FR-073**: El enlace de gestión MUST mostrar el nombre del equipo, la categoría, el código, el enlace de invitación con un botón para copiarlos, la fecha de cierre, el estado del equipo y la lista de jugadores con su nombre y su estado; con el equipo en `creado`, cuántos jugadores faltan para el mínimo de 5, y con `inscrito` o `completo`, cuántas plazas quedan (HU-15 crit. 1 a 4).
- **FR-074**: El panel del capitán MUST NOT mostrar correos, teléfonos, fechas de nacimiento, DNI ni datos de salud, MUST NOT permitir marcar pagos, borrar jugadores ni renombrar, y el enlace de invitación MUST NOT dar acceso a él (HU-15 crit. 5 a 7).
- **FR-075**: Quien ha perdido el correo MUST poder recuperar el enlace de gestión introduciendo el código del equipo y el correo con el que se creó, y la web MUST reenviarlo solo a ese correo (C8), sin revelar si el código o el correo existían cuando no coinciden (HU-15 crit. 8).

**Consulta pública y plazas (HU-19; contratos de la spec 001)**

- **FR-076**: MUST existir una consulta pública que devuelva, para el torneo, una fila por categoría con la categoría, el número de equipos que ocupan plaza (en estado `creado`, `inscrito` o `completo`) y, repetidos en cada fila, el estado global de las inscripciones y la fecha de cierre efectiva (FR-080), con cero cuando no haya equipos y sin contar equipos de otros eventos ni equipos borrados, y que cumpla los casos del contrato [`vista-publica.md`](../001-eventos-torneo/contracts/vista-publica.md), ampliado el 28/11/2026 (HU-19 crit. 3 y 6).
- **FR-077**: La consulta pública MUST NOT devolver, aparte de lo que dicen FR-076 y FR-080, ningún nombre de equipo ni de jugador, ni fechas de nacimiento, ni contacto, ni estado de ningún equipo o jugador, y el recuento MUST hacerse en el servidor sin enviar filas de equipos a la web. El acceso público MUST limitarse a esta consulta: las tablas de inscripciones no tienen lectura pública (HU-19 crit. 5, 8.3).
- **FR-078**: Una categoría que haya llegado a su máximo MUST rechazar la creación de nuevos equipos en el servidor y su botón de crear equipo MUST NO estar disponible en la página del torneo; la otra categoría sigue abierta (HU-19 crit. 2).
- **FR-079**: Un equipo creado o borrado MUST reflejarse en el contador al recargar la página del torneo, sin cambiar código ni volver a publicar la web (HU-19 crit. 6).
- **FR-080**: La consulta pública MUST devolver, además del recuento por categoría, dos datos globales del torneo que no son personales: el **estado de las inscripciones** (abiertas o cerradas, incluido el cierre manual de un webmaster, HU-16) y la **fecha de cierre efectiva**: el 20/12/2026 a las 23:59 (hora de Madrid) o, si un webmaster las ha reabierto con otra fecha, esa. La página del torneo MUST usarlos para mostrar el estado y la fecha de cierre sin volver a publicar la web (HU-16 crit. 6, HU-19 crit. 4). El contrato de la spec 001 se amplía con estos dos campos (nota de cambio del 28/11/2026 en `vista-publica.md` y `fuente-plazas.md`).

**Conservación y borrado (HU-18, RN-20, 8.4)**

- **FR-081**: La web MUST avisar a los webmasters por correo cuando llegue cada fecha de borrado de 8.4 y MUST mostrar en el panel un aviso con el botón «Borrar» de ese tipo de datos; el botón MUST NO estar disponible antes de su fecha, y el servidor MUST comprobarlo también (HU-18 crit. 1 y 4).
- **FR-082**: A partir del 03/04/2027, «Borrar datos de inscripción» MUST borrar equipos (también los sin jugadores), jugadores, tutores, contactos de emergencia, datos de salud, pagos y su historial, y la lista de quién no puede salir en fotos; MUST NOT borrar los registros de autorización, los consentimientos de imagen vigentes ni la lista de futuras actividades (HU-18 crit. 2, T2, T3, T5, T9).
- **FR-083**: A partir del 03/01/2028, «Borrar registros de autorización» MUST borrar los registros de autorización del torneo, incluidos los de verificación del código, y el registro de administración del torneo, menos la propia anotación de este borrado (HU-18 crit. 3, T4, T8).
- **FR-084**: Todo borrado manual MUST pedir confirmar escribiendo el nombre del torneo y MUST guardar qué webmaster lo hizo y cuándo, sin guardar los datos borrados (HU-18 crit. 5).
- **FR-085**: El correo recordatorio de borrado MUST recordar también borrar cualquier exportación hecha fuera de la web (hojas de cálculo, listas para la aseguradora…) (HU-18 crit. 6).
- **FR-086**: Los datos MUST conservarse y borrarse solo según los plazos de la tabla 8.4, calculados desde el último día del torneo (03/01/2027) y recalculables si cambia la fecha; ningún dato de inscripción MUST sobrevivir a su plazo (RN-20, 8.4).

**Privacidad y minimización (8.3, 8.4, `docs/legal/`)**

- **FR-087**: Los datos que se piden MUST limitarse a los listados en las historias y en `docs/legal/tratamientos.md`; no se piden DNI de jugadores, dorsales ni más datos de contacto de los previstos (8.3 minimización, D-1, D-3).
- **FR-088**: Ninguna página pública, enlace de invitación, respuesta del navegador ni código fuente de las páginas públicas MUST contener datos personales ni nombres de equipo; lo único que sale hacia fuera de Montca son los recuentos por categoría y el contenido que ya ve el propio interesado (HU-19 crit. 5, T7 suprimido, D-4).
- **FR-089**: Los datos de salud MUST guardarse separados del resto, solo existir si se rellenaron y con el consentimiento A4, MUST ser visibles solo para los webmasters y MUST NOT llegar a la aseguradora ni al panel del capitán (T9, 8.3). Mientras la inscripción del menor está `pendiente de verificación`, MUST guardarse solo con lo pendiente y MUST NOT pasar a los datos de salud del jugador hasta que el tutor verifica, en la misma operación que crea el registro de autorización; si la inscripción caduca o se sustituye, MUST borrarse con ella.
- **FR-090**: El DNI del tutor y los datos de salud (FR-089) MUST ser visibles solo para webmasters; el público MUST poder únicamente enviar inscripciones a través de operaciones controladas, nunca leerlas (8.3).
- **FR-091**: La web MUST NOT escribir datos personales en sus registros técnicos (`docs/legal/tratamientos.md` §5).
- **FR-092**: Las casillas de imagen y de futuras actividades MUST ser siempre opcionales, MUST aparecer desmarcadas y MUST NOT condicionar la inscripción; quien no da su imagen no sale en fotos ni vídeos (RN-12, constitución IV).

**Idioma, tono, accesibilidad y móvil primero (constitución I, II, V)**

- **FR-093**: Todo texto visible nuevo (formularios, mensajes de error, confirmaciones, avisos, correos, textos de casillas y recuadros informativos) MUST existir en valenciano y en castellano, MUST salir de los diccionarios o del contenido por idioma, y MUST NOT escribirse en componentes (constitución II).
- **FR-094**: Los formularios (incluidos sus errores y avisos), los textos legales y los correos MUST usar el trato de usted (vosté en valenciano). Las demás pantallas, entre ellas el panel del capitán y el panel de webmaster, MUST usar frases neutras que no tuteen ni traten de usted, como «Faltan 2 jugadores para llegar al mínimo de 5» (constitución II, 2.1.0).
- **FR-095**: Todo formulario y pantalla de esta feature MUST ser usable a 360 px sin desplazamiento horizontal, MUST poder completarse solo con teclado y MUST llevar etiquetas y errores asociados a su campo (constitución I y V, 8.3).
- **FR-096**: Los estados de jugador, de equipo y de inscripciones, y los errores, MUST entenderse por el texto y no solo por el color (HU-19 crit. 8, constitución V).
- **FR-097**: Las zonas pulsables MUST medir al menos 44 px de alto y el recorrido típico hasta llegar al formulario de crear equipo MUST completarse en tres toques como máximo (constitución I y V).
- **FR-098**: Los textos legales de las casillas MUST mostrarse tal como están en `docs/legal/consentimientos.md`, en castellano y en valenciano. La traducción al valenciano vigente la revisó y aprobó Saúl el 28/11/2026 (`docs/decisiones.md`). Todo texto legal nuevo o cambiado MUST llevar la marca `BORRADOR` hasta que se revise, y con ella no se publica (FR-099, constitución IV).
- **FR-099**: Un formulario MUST NOT publicarse sin sus textos legales (constitución IV). Eso incluye la política de privacidad a la que enlazan: si el build de producción incluye las páginas de inscripción y `/privacitat` o `/es/privacitat` no contienen la política publicada (se comprueba el contenido, no el título), el build MUST fallar.

**Errores, concurrencia y correo (8.3)**

- **FR-100**: Todo error de validación o de servidor MUST mostrar un mensaje que diga qué ha pasado y qué hacer, sin trazas ni códigos internos, y sin perder lo ya rellenado (CLAUDE.md §4, 8.3).
- **FR-101**: Los correos transaccionales MUST enviarse desde un dominio propio verificado para que los códigos no acaben en spam, y MUST usar el trato de usted (8.3).
- **FR-102**: El cierre automático del 20/12, el recordatorio a las 24 h y el borrado a las 48 h MUST ejecutarse solos, sin intervención de nadie (8.3).

### Key Entities *(include if feature involves data)*

- **Torneo**: la edición del Torneo de Navidad. Nombre, fechas, fecha y hora de cierre (20/12/2026 23:59), si las inscripciones están abiertas o cerradas a mano, importe (10 €), IBAN de la asociación (de la configuración, no del repositorio), máximo de equipos por categoría (8 / 6) y mínimo y máximo de jugadores por categoría (5–10 / 5–12). Todos los plazos de conservación parten de su último día.
- **Equipo**: nombre, nombre normalizado para detectar repetidos, categoría (la del capitán, inmutable), estado (`creado`, `inscrito`, `completo`), código de 6 dígitos único, enlace de invitación, enlace de gestión, correo y teléfono de contacto (el del capitán juvenil/sénior o el del tutor del capitán infantil/cadete) y fecha de creación. Ocupa plaza de su categoría desde que se crea.
- **Jugador**: pertenece a un equipo. Nombre y apellidos, fecha de nacimiento, correo y teléfono (solo juvenil/sénior), contacto de emergencia, si es capitán y estado (`pendiente de verificación`, `inscrito, pendiente de pago`, `pagado`). El capitán infantil/cadete es un jugador más que se inscribe por la vía del tutor, no con la creación del equipo.
- **Tutor**: padre, madre o tutor legal de un menor. Nombre y apellidos, DNI/NIE, fecha de nacimiento, correo, teléfono, relación con el menor y segundo contacto de emergencia opcional. Un mismo tutor puede inscribir a más de un menor, cada uno con su propia verificación.
- **Datos de salud**: datos opcionales del menor (alergias, lesiones, enfermedad o circunstancia relevante, medicación de emergencia, observaciones), guardados aparte, con acceso muy restringido y solo si se dio la casilla A4. Mientras la inscripción está pendiente, esperan con ella y solo pasan a su sitio al verificar.
- **Autorización pendiente**: lo que el tutor ha enviado y todavía no vale: las casillas A1 a A7 con su texto exacto, la versión de la política y, si los hay, los datos de salud. Se convierte en registro de autorización (y en datos de salud) al verificar, y se borra con la inscripción si caduca o se sustituye.
- **Consentimiento**: una casilla de un formulario. Persona o menor al que se refiere, tipo, si fue aceptada o no, texto exacto, identificador de versión del texto, versión de la política de privacidad y fecha y hora.
- **Verificación**: la comprobación del correo del tutor. Huella del código (no el código), cuándo se envió, cuándo caduca, número de intentos, cuántos códigos se han enviado e intentos en total (FR-107), cuándo se envió el recordatorio y cuándo se verificó. Forma parte de la prueba de la autorización.
- **Pago**: si un jugador ha pagado, qué webmaster lo marcó y cuándo, y el historial de cambios. La web no cobra: refleja lo que el webmaster comprueba en la transferencia.
- **Registro de administración**: acciones de webmasters (abrir y cerrar inscripciones, renombrar equipo, marcar pago y borrados) con quién y cuándo, sin guardar los datos borrados.
- **Registro de autorización**: la prueba inmutable de lo que autorizó el tutor (HU-10). Se conserva aparte de los datos de inscripción para no borrarse con ellos.
- **Recuento de plazas** (público): categoría y número de equipos que ocupan plaza. Lo único que sale hacia fuera de Montca.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un tutor completa la inscripción de un menor (formulario, autorizaciones y verificación del código) desde un móvil en menos de 5 minutos, sin ayuda, en al menos 9 de cada 10 intentos de prueba.
- **SC-002**: Un jugador juvenil/sénior completa su inscripción desde el móvil en menos de 3 minutos, y un capitán crea su equipo y recibe el enlace y el código en menos de 3 minutos.
- **SC-003**: Ningún equipo supera su máximo de jugadores, ninguna categoría supera su máximo de equipos y ningún jugador está en dos equipos aunque dos personas envíen a la vez la última plaza: en una prueba de al menos 20 envíos simultáneos sobre la última plaza solo se ocupa una.
- **SC-004**: Ningún dato personal ni nombre de equipo aparece en las páginas públicas, en las respuestas que recibe el navegador sin sesión de webmaster ni en el código fuente publicado: solo los recuentos por categoría.
- **SC-005**: Ningún menor figura como inscrito sin una verificación correcta registrada: el 100 % de los menores inscritos tienen un registro de autorización completo con los 8 elementos de HU-10.
- **SC-006**: El 100 % de las inscripciones de menores sin verificar se borran a las 48 horas y el 100 % de los tutores que no verifican reciben el recordatorio a las 24 horas, sin intervención manual.
- **SC-007**: Con las casillas opcionales sin marcar, el 100 % de las inscripciones se completan; con una obligatoria sin marcar, el 100 % se bloquean y señalan cuál falta.
- **SC-008**: Ningún dato de salud se guarda sin la casilla A4 marcada, ni con peticiones manipuladas (comprobado con envíos de prueba que omiten A4).
- **SC-009**: El contador público de plazas refleja un equipo creado o borrado en menos de 1 minuto tras recargar la página, sin volver a publicar la web.
- **SC-010**: Todas las pantallas y formularios de la feature se completan a 360 px sin desplazamiento horizontal, con solo el teclado, y su estado se entiende por el texto en un recorrido con lector de pantalla y sin color.
- **SC-011**: El 100 % de los textos visibles de la feature existen en valenciano y en castellano, y los formularios, los textos legales y los correos usan el trato de usted en las dos lenguas y el resto de pantallas usan frases neutras.
- **SC-012**: El 100 % de los correos C1 a C8 llegan con los datos correctos (enlace, código, concepto de pago ya relleno, resumen de lo aceptado) y ninguno muestra una fecha límite de pago ni el IBAN en el repositorio.
- **SC-013**: Con las fechas del 03/04/2027 y del 03/01/2028, el panel avisa a los webmasters el mismo día, el botón no está disponible antes y, tras pulsarlo, el 100 % de los datos de ese tipo desaparecen y los que deben conservarse siguen.
- **SC-014**: Un webmaster localiza a un jugador por el concepto de la transferencia y marca su pago en menos de 30 segundos.
- **SC-015**: Un capitán ve quién se ha apuntado y quién ha pagado desde su enlace de gestión en menos de 1 minuto, sin ningún dato de contacto ni de salud.

## Assumptions

- **Fuente de verdad**: las historias v3.1 mandan sobre `docs/legal/` donde difieran (P-20, sección 11); `docs/legal/` ya se adaptó a ellas. No se han encontrado contradicciones reales entre ambos. La única, entre las historias y el contrato público de la spec 001 (cierre manual), se resolvió ampliando el contrato (FR-080).
- **Trato**: según la constitución 2.1.0, los formularios, los textos legales y los correos van de usted (vosté); el resto de páginas (página del torneo, panel del capitán, avisos de la web) no van de usted y usan frases neutras que valen igual en los dos casos, por ejemplo «Faltan 2 jugadores para llegar al mínimo de 5» (HU-15). Los mensajes entre comillas de las historias dirigidos a un formulario («Ya hay un equipo con este nombre», etc.) ya son neutros y se mantienen literales.
- **Textos de las casillas**: los de menores (A1 a A7) son los literales del Anexo A; los de adultos son los de `docs/legal/consentimientos.md` §1, aprobados por Montca el 28/11/2026 (PR #128). La traducción al valenciano de todos ellos la revisó y aprobó Saúl el 28/11/2026 (PR #132, `docs/decisiones.md`) (FR-098).
- **Idioma de los textos guardados**: el registro de autorización guarda el texto en el idioma en que lo vio el tutor, con su identificador de versión. Los textos legales están redactados en castellano y traducidos al valenciano en `consentimientos.md`; la traducción la revisó y aprobó Saúl el 28/11/2026.
- **Zona horaria**: todas las fechas y plazos usan la hora de Madrid; el torneo se celebra los días 27/12/2026 y 03/01/2027, y los plazos de conservación parten del 03/01/2027.
- **Conteo de plazas**: un equipo `creado` ocupa plaza desde que se crea (RN-19); no hay lista de espera.
- **Tutor con varios menores**: un tutor puede inscribir a varios menores del mismo o de distintos equipos con el mismo correo; cada inscripción lleva su propia verificación y su propio registro de autorización.
- **Correo del capitán infantil/cadete**: el correo y el teléfono del tutor del capitán solo son el contacto del equipo; el tutor completa la inscripción del menor con HU-07 como cualquier otro tutor, con sus propios datos.
- **Nombre del torneo para confirmar borrados**: el nombre que debe escribir el webmaster es el del torneo en los datos del evento.
- **Nada de pagos en la web**: el webmaster comprueba la transferencia fuera de la web y solo marca la casilla.
- **Dependencias**: base de datos de inscripciones en la UE y cuentas a nombre de Montca (A-14, A-25, A-32 y A-33 de `docs/tareas.md`), proveedor de correo (Brevo, A-33) con dominio verificado. Los textos legales ya están aprobados y traducidos (28/11/2026). Hasta que existan, la spec 001 sigue publicándose con `PUBLIC_FUENTE_PLAZAS=ninguna`.
- **Tarea para `/speckit-plan`**: el código de la spec 001 (`src/lib/eventos/fuente-plazas.ts`, `fuente-supabase.ts` y `eventos-cliente.ts`) solo lee `equiposActuales`; hay que ampliarlo para leer `inscripciones_abiertas` y `cierre_efectivo` (FR-080). No se ha cambiado en esta spec.
- **Fuera de esta spec**: el diseño visual de los formularios y los paneles (`/impeccable shape`), la tecnología y la estructura de datos (`/speckit-plan`), y el aviso legal de la política de privacidad (ya en `docs/legal/privacidad.md`).
