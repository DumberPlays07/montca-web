# Feature Specification: Actividades (C-01)

**Feature Branch**: `docs/spec-c-01-actividades`

**Created**: 2026-12-25

**Status**: Borrador, pendiente de la revisión de Saúl. Pablo contestó sus preguntas el 25/12/2026 y decidió las que eran para Saúl el 26/12/2026 (ver «Clarifications»). P-2 sigue provisional y las de Montca, abiertas. Ya no hace falta ninguna excepción a la constitución.

**Input**: Tarea C-01 de [`docs/tareas.md`](../../docs/tareas.md) (issue #45): modelo de datos, ficha y página de cada actividad, sin reels hasta D-01.

**Fuentes de verdad**: [`docs/info-montca.md`](../../docs/info-montca.md) (catálogo del curso 2026-27), [`docs/decisiones.md`](../../docs/decisiones.md), la constitución 2.1.1, `PRODUCT.md`, `DESIGN.md` y la [spec 003](../003-solicitudes-crm/spec.md) (formulario de solicitudes).

## Contexto

Hoy `/activitats/` y `/rutes/` son páginas «Pròximament». Las cinco propuestas para grupos ya salen, resumidas, en Escoles i AMPA. Quien llega desde un reel y quiere saber qué es la Scape Room Castell no tiene dónde leerlo.

Montca ha dado de cada actividad qué es, a quién va y el tamaño del grupo. **No ha dado** precios, fechas, duraciones, puntos de encuentro ni fotos aprobadas (A-08, A-09 y A-31). Esta spec permite publicar con lo que hay y añadir el resto sin tocar código.

### Qué actividades entran

| Actividad | Identificador | Categoría | Dónde vive en la web |
| --- | --- | --- | --- |
| Scape Room Castell | `scape-room-castell` | `activitats` | Página propia |
| Últim Refugi | `ultim-refugi` | `activitats` | Página propia |
| Dia de Campament | `dia-de-campament` | `activitats` | Página propia |
| Montca Rutes | `rutes` | `rutes` | Página propia en `/rutes/`, con sus cuatro temas |
| Montca Sports | `sports` | `sports` | Fila que lleva a Eventos (P-3) |
| Repte 5 Cims | `repte-5-cims` | `repte` | Fila que lleva a su página, que es la tarea B-16 |
| Montca Camp | `camp` | `camp` | Fila «Pròximament», sin enlace y sin «Demana pressupost» |
| Intermediació (barranquismo, vías ferratas, escalada…) | — | `aventura` | No sale: Montca no la ha confirmado (pregunta M-9) |

Los identificadores son los de la spec 003 (G2), para que la ficha pueda abrir el formulario con la actividad ya elegida. `camp` es nuevo y no sale en el formulario mientras esté en «Pròximament».

## Clarifications

### Session 2026-12-25

- **P-1** (¿publicar ya o esperar a precios, duraciones y fotos?): se publica con los datos que hay.
- **P-2** (¿cómo se apunta la gente a una actividad abierta?): **de forma provisional**, WhatsApp. No se usa ni se enlaza ningún Google Forms. Sigue abierta hasta que contesten Montca y Saúl (A-06).
- **P-3** (¿página propia para Montca Sports?): no; su fila lleva a Eventos.
- **P-4** (¿ficha encima del mapa?): se descarta. Del mapa se va a Activitats y de ahí a cada página.

### Session 2026-12-26

Las responde Pablo. S-1 a S-4 eran para Saúl, que ahora no puede: las puede cambiar cuando revise esta spec.

- Q: ¿Montca Rutes es una página con cuatro temas o cuatro páginas? (S-1) → A: Una. Si cada ruta acaba teniendo fechas y precio propios, se separan.
- Q: ¿En qué formato se guardan los datos? (S-2) → A: En el mismo sistema que los eventos: un archivo por actividad en el repositorio.
- Q: ¿El formulario pasa a leer estos datos? (S-3) → A: Sí, lo hace esta feature. #207 ya está en `develop`.
- Q: ¿Quién revisa el valenciano nuevo? (S-4) → A: Saúl o Montca, antes de publicar en producción.
- Q: ¿Se acepta que por el mapa sean cuatro toques? → A: No. En la lista de Activitats, cada actividad publicada lleva «Demana pressupost» además del enlace a su página. Por el mapa son tres: el punto del mapa, «Entra» y «Demana pressupost».

P-2 sigue provisional, con WhatsApp.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Entender una actividad y saber cómo seguir (Priority: P1)

Una madre ve un reel de la Scape Room Castell y abre su página en el móvil. En la primera pantalla lee qué es, para quién es y cuántas personas caben. Después decide: pregunta por WhatsApp o pide la actividad para su grupo.

**Why this priority**: es el motivo de la tarea. Sin esta página, el reel no lleva a ningún sitio.

**Independent Test**: abrir la página de cada actividad a 375 px en los dos idiomas y comprobar que se ven los datos del catálogo y las dos acciones, y que no aparece ningún dato que Montca no haya dado.

**Acceptance Scenarios**:

1. **Given** abro la página del Dia de Campament, **When** miro la primera pantalla a 375 × 667 px, **Then** veo su nombre, qué es, «de 8 a 16 anys» y «de 10 a 40 persones».
2. **Given** Montca no ha dado el precio, **When** leo la página, **Then** no hay ninguna cifra ni una fila vacía: una frase dice que Montca confirma los datos que faltan al preguntar.
3. **Given** quiero preguntar, **When** pulso WhatsApp, **Then** se abre con un mensaje en mi idioma que nombra la actividad.
4. **Given** quiero la actividad para mi grupo, **When** pulso «Demana pressupost», **Then** llego a Contacte con la actividad elegida en el formulario; si el formulario aún no está publicado, llego a Contacte.
5. **Given** estoy en la página en valenciano, **When** cambio a castellano, **Then** llego a la misma actividad en castellano.

---

### User Story 2 - Ver todo lo que hace Montca y elegir (Priority: P1)

Una persona que no conoce Montca pulsa «Activitats» en la barra inferior. Ve las actividades agrupadas por formato, cada una con su público, y entra en la que le interesa.

**Why this priority**: «Activitats» está en la barra inferior de todas las páginas y hoy lleva a «Pròximament».

**Independent Test**: abrir `/activitats/` y `/es/activitats/` y comprobar que salen las actividades de la tabla de arriba, en el orden de los datos, que cada una lleva a su sitio (la de Montca Sports, a Eventos) y que cada actividad publicada lleva «Demana pressupost».

**Acceptance Scenarios**:

1. **Given** abro Activitats, **When** la recorro, **Then** veo cada actividad una sola vez, con su nombre, una frase y a quién va.
2. **Given** pulso la fila de Montca Rutes, **When** se abre, **Then** llego a `/rutes/`.
3. **Given** miro Montca Camp, **When** leo su fila, **Then** pone «Pròximament» y no se puede pulsar.
4. **Given** estoy en la portada, **When** entro por «Activitats» en la barra inferior, abro una actividad y pido presupuesto, **Then** he hecho tres toques hasta el formulario.
5. **Given** estoy en la portada, **When** pulso el Castell en el mapa, «Entra» y «Demana pressupost» en la actividad que me interesa, **Then** he hecho tres toques y llego a Contacte con esa actividad elegida, si el formulario está publicado.
6. **Given** uso un lector de pantalla, **When** recorro los enlaces de la lista, **Then** cada «Demana pressupost» dice de qué actividad es.

---

### User Story 3 - Publicar o cambiar una actividad sin tocar código (Priority: P2)

Montca cierra el precio de Últim Refugi y pasa tres fotos. Quien mantiene la web añade esos datos en un solo sitio y salen en la página, en la lista y en Escoles i AMPA.

**Why this priority**: faltan muchos datos y llegarán poco a poco. Si cada uno obliga a cambiar código en varios sitios, se quedarán sin publicar o se contradirán.

**Independent Test**: con una actividad de prueba, añadir un precio, una duración y una foto y comprobar que salen en todas partes sin cambiar nada más. Después, quitar el texto alternativo de la foto en un idioma y comprobar que la web no se publica.

**Acceptance Scenarios**:

1. **Given** añado la duración de una actividad, **When** se publica, **Then** aparece su fila en la página.
2. **Given** una foto no tiene texto alternativo en castellano, **When** se intenta publicar, **Then** la publicación falla y el mensaje dice qué actividad y qué foto.
3. **Given** cambio el tamaño del grupo de una actividad, **When** se publica, **Then** el dato nuevo sale también en Escoles i AMPA.

---

### User Story 4 - Llegar al punto de encuentro (Priority: P3)

Una familia que va a hacer una actividad abre su página y pulsa «Com arribar» para ver el punto de encuentro en Google Maps.

**Why this priority**: es útil el día de la actividad, pero depende de datos que Montca todavía no ha dado (M-4).

**Independent Test**: con una actividad de prueba con punto de encuentro, comprobar que el enlace abre ese punto y que la web no carga nada de Google.

**Acceptance Scenarios**:

1. **Given** la actividad tiene punto de encuentro, **When** pulso «Com arribar», **Then** se abre Google Maps en ese punto, en una pestaña nueva.
2. **Given** no lo tiene, **When** miro la página, **Then** no hay enlace ni hueco.

### Edge Cases

- **Actividad sin fotos**: la página se ve terminada, sin hueco ni imagen de relleno.
- **Actividad con versiones por edad** (rutas, Montca Sports): el público se dice con palabras; no se inventa un intervalo de edades.
- **Actividad con un solo límite** (por ejemplo, un mínimo sin máximo): se dice solo el que hay.
- **Actividad que deja de ofrecerse**: se quita de la lista y su dirección antigua lleva a Activitats, no a un error.
- **Identificador repetido**: la web no se publica. El formulario lee los mismos identificadores, así que no pueden dejar de coincidir.
- **Actividad relacionada que no existe**: la web no se publica.
- **Textos largos en valenciano o castellano**: ninguna fila se corta a 180 px ni con la letra al 200 %.

## Requirements *(mandatory)*

### Functional Requirements

**Datos de cada actividad**

- **FR-001**: Cada actividad MUST tener identificador, categoría, estado (publicada o «Pròximament»), orden, nombre, frase corta (para la lista), descripción (para su página y Escoles) y público, con la edad si Montca la ha dado. MUST tener también tamaño de grupo, salvo que el catálogo no lo dé (Repte 5 Cims). Los textos MUST existir en valenciano y en castellano.
- **FR-002**: La categoría MUST ser una de las seis de la constitución: `activitats`, `rutes`, `sports`, `repte`, `camp` o `aventura`.
- **FR-003**: Cada actividad MAY tener duración, precio orientativo, qué incluye, qué hay que llevar, lugar, punto de encuentro, fotos y actividades relacionadas. Que falte uno MUST NOT impedir publicarla.
- **FR-004**: Toda foto MUST llevar texto alternativo en los dos idiomas. Si falta alguno, la publicación MUST fallar.
- **FR-005**: Los datos de una actividad MUST estar en un solo sitio. La lista, la página, Escoles i AMPA y la lista de actividades del formulario MUST usar esos mismos datos, así que cada actividad se llama igual en todas partes. En el formulario salen las publicadas, en el mismo orden, y al final «No ho sé / altra».
- **FR-006**: Añadir una actividad o completar un dato MUST NOT requerir cambiar código.
- **FR-007**: La publicación MUST fallar, con un mensaje que diga el archivo y el campo, si falta un dato obligatorio, si hay un identificador repetido o si una actividad relacionada no existe.

**Datos que faltan**

- **FR-008**: La web MUST NOT mostrar precios, fechas, plazas, duraciones ni puntos de encuentro que Montca no haya dado (constitución III).
- **FR-009**: Un dato opcional que falta MUST NOT dejar una fila vacía. Si faltan el precio, la duración o el punto de encuentro, una sola frase MUST decir que Montca los confirma al preguntar. La página se publica con los datos que haya: no espera a precios, duraciones ni fotos (P-1).
- **FR-010**: Un precio orientativo MUST decir que lo es y a qué se refiere (por persona o por grupo).
- **FR-011**: La página MUST NOT afirmar títulos, seguros ni certificados de los monitores mientras Montca no los confirme.

**Página de la actividad**

- **FR-012**: Cada actividad con página propia MUST tener una dirección en cada idioma. Las de la categoría `activitats` cuelgan de `/activitats/` y `/es/activitats/`; Montca Rutes usa `/rutes/` y `/es/rutes/`, que ya existen.
- **FR-013**: A 375 × 667 px, la primera pantalla MUST enseñar el nombre, la descripción, el público y el tamaño del grupo.
- **FR-014**: La página MUST ofrecer las dos vías de `PRODUCT.md` con el mismo peso: apuntarse a una fecha y pedir la actividad para un grupo.
- **FR-015**: De forma provisional (P-2), y mientras no se decida cómo se apunta la gente (A-06) o no haya fechas, la vía de apuntarse MUST ser «Pregunta per WhatsApp», con un mensaje que nombre la actividad. La web MUST NOT usar ni enlazar Google Forms. El botón «Apunta't» MUST NOT salir sin una fecha a la que apuntarse.
- **FR-016**: «Demana pressupost» MUST llevar al formulario de Contacte con la actividad elegida (spec 003, D6). Mientras el formulario no esté publicado (spec 003, FR-016), MUST llevar a Contacte sin `#formulari`.
- **FR-017**: La página MUST enlazar a una o más actividades relacionadas, a la agenda y al contacto, y MUST llevar arriba el enlace «← Tornar» a Activitats.
- **FR-018**: «Com arribar» MUST ser un enlace a Google Maps, nunca un mapa incrustado, y solo sale si hay punto de encuentro.
- **FR-019**: La página de Montca Rutes MUST nombrar los cuatro temas del catálogo (nocturna con estrellas, geocaching, histórica y de plantas para licores caseros) y decir que cada ruta es para una franja de edad.

**Lista de actividades**

- **FR-020**: Activitats MUST mostrar las actividades agrupadas por formato, con los nombres de Montca (Activitats Montca, Montca Rutes, Montca Sports, Montca Repte y Montca Camp).
- **FR-021**: Cada actividad de la lista MUST llevar nombre, frase corta y público. Las publicadas MUST tener dos enlaces separados: uno a su página y otro, «Demana pressupost», con el destino de FR-016. Las que están en «Pròximament» lo dicen con esa palabra y no llevan ninguno.
- **FR-022**: La fila de Montca Sports MUST llevar a Eventos (no tiene página propia) y la de Repte 5 Cims a su página. Esta feature no crea el contenido de esas páginas. Las dos llevan también «Demana pressupost».

**Comunes**

- **FR-023**: Los textos MUST tutear y existir en valenciano y en castellano. Saúl o Montca MUST revisar los nuevos en valenciano antes de publicarlos en producción. Los nombres propios (Scape Room Castell, Últim Refugi, Dia de Campament, Montca Rutes, Montca Sports, Repte 5 Cims) no se traducen.
- **FR-024**: Las páginas MUST funcionar sin JavaScript y MUST cumplir WCAG 2.2 AA, con zonas pulsables de 44 px.
- **FR-025**: Las fotos MUST salir solo de las aprobadas por Montca (A-31), sin datos de ubicación dentro del archivo, y MUST NOT salir de la carpeta «Fotos scape room salesianos».
- **FR-026**: Cada página MUST tener título y descripción propios, imagen para compartir (su primera foto o, sin fotos, la general de la web), estar en el mapa del sitio y señalar su versión en el otro idioma.
- **FR-027**: Las páginas MUST NOT recoger datos personales ni cargar nada de terceros.

### Fuera de alcance

- La **agenda**, sus fechas y sus plazas (C-02 y A-06).
- El **buscador** de la portada y los cambios del mapa, incluida la ubicación de cada actividad en él (C-02).
- **Inscribirse** en una actividad desde la web.
- La **ficha encima del mapa** con «Veure-ho tot» (P-4, descartada).
- El **contenido de Repte 5 Cims** (B-16) y de los torneos (specs 001 y 002).
- Los **reels** (D-01), las reseñas y el aviso «Avisa'm» (C-08).

### Key Entities

- **Actividad**: algo que Montca ofrece. Tiene los datos de FR-001 y FR-003, pertenece a una categoría y puede tener varias actividades relacionadas.
- **Categoría**: el formato del catálogo al que pertenece. Agrupa la lista y decide de qué sección cuelga la página.
- **Tema de ruta**: cada una de las cuatro rutas de Montca Rutes, con su nombre y, cuando Montca los dé, su frase y su franja de edad.
- **Foto**: imagen aprobada por Montca, con texto alternativo en los dos idiomas.
- **Punto de encuentro**: nombre del lugar y su posición, para «Com arribar».

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Desde la portada se llega al formulario, con la actividad elegida, en tres toques como máximo: por la barra inferior, por el menú de escritorio y por el mapa (constitución I).
- **SC-002**: De cinco personas que no conocen Montca, al menos cuatro dicen qué es la actividad, para quién es y cómo pedirla después de 30 segundos en su página.
- **SC-003**: El 100 % de los datos publicados aparece en `docs/info-montca.md` o en otro documento entregado por Montca.
- **SC-004**: El 100 % de las páginas y las fotos tiene sus textos en valenciano y en castellano.
- **SC-005**: Completar un dato de una actividad lleva un solo cambio en un solo sitio, y se ve en todas las páginas donde sale.
- **SC-006**: Ninguna página tiene desplazamiento horizontal entre 180 y 1280 px ni errores en la consola, y todas se recorren enteras con el teclado.
- **SC-007**: Ninguna página de esta feature hace peticiones a otros dominios.

## Preguntas abiertas

Cada pregunta lleva lo que se hará si no hay respuesta. Solo P-2 puede cambiar la estructura de la feature.

### Para Montca

| ID | Pregunta | Mientras no conteste |
| --- | --- | --- |
| M-1 | ¿Qué **precio** orientativo tiene cada actividad, y es por persona o por grupo? ¿Cambia si la pide un colegio? | No sale ningún precio |
| M-2 | ¿Cuánto **dura** cada actividad? En las rutas, también distancia y dificultad | No sale la duración |
| M-3 | ¿Hay **fechas** abiertas al público en 2027, y de qué actividades? | La página no enseña fechas |
| M-4 | ¿Dónde se hace cada una y cuál es el **punto de encuentro**? ¿Cuáles se pueden llevar a otro pueblo o a un colegio? | No sale «Com arribar» |
| M-5 | ¿Qué **edades** exactas tienen Scape Room Castell y Últim Refugi (el catálogo dice «familias y niños») y cada una de las cuatro rutas? ¿Los menores van acompañados? | Se usa el texto del catálogo |
| M-6 | ¿Qué **incluye** cada actividad (material, comida, seguro) y qué hay que llevar? | Solo lo que dice el catálogo: en las rutas, comida o bebida |
| M-7 | ¿Qué **fotos** de cada actividad se pueden publicar? (A-31) | Páginas sin fotos |
| M-8 | ¿Qué pasa si llueve o si no se llega al mínimo de personas? | No se dice nada |
| M-9 | ¿Se anuncian ya **Montca Camp** y las actividades de aventura con otras empresas? ¿Con qué empresas? | Montca Camp, «Pròximament»; las de aventura no salen |

### Para Saúl

Pablo adoptó las propuestas por defecto el 26/12/2026. Saúl puede cambiarlas en la revisión.

| ID | Pregunta | Decidido |
| --- | --- | --- |
| S-1 | ¿Montca Rutes es **una página con cuatro temas** o cuatro páginas? | Una, como en tu formulario (G2). Si cada ruta acaba teniendo fechas y precio propios, se separan |
| S-2 | ¿En qué **formato** se guardan los datos? `docs/decisiones.md` propone archivos en el repositorio, «por confirmar» | El mismo sistema que los eventos |
| S-3 | ¿El catálogo del formulario (#207) pasa a leer estos datos, o lo hace una tarea aparte? | Lo hace esta feature |
| S-4 | ¿Revisas tú los textos nuevos en valenciano, como con los legales? | Saúl o Montca, antes de publicar en producción |

### Para Pablo

Contestadas el 25/12/2026 (ver «Clarifications»).

| ID | Pregunta | Respuesta |
| --- | --- | --- |
| P-1 | ¿Publicamos con los datos que hay, o esperamos a precios, duraciones y fotos? | Se publica con los datos que hay |
| P-2 | **A-06, con Montca y Saúl:** ¿cómo se apunta la gente a una actividad abierta? El catálogo dice que con un **Google Forms por actividad**, pero para el torneo se descartó el 28/11/2026, y la constitución (IV) no permite un formulario sin textos legales ni inscribir a un menor sin su tutor | **Abierta.** Provisional: WhatsApp, sin Google Forms. Faltan Montca y Saúl |
| P-3 | ¿Montca Sports tiene página propia en `/montca-sports/` o la fila lleva a Eventos, como ya hace el mapa? | La fila lleva a Eventos |
| P-4 | El concepto de noviembre pide que la ficha se abra encima del mapa, con «Veure-ho tot». Hoy el mapa es un menú de apartados. ¿Se descarta esa ficha? | Se descarta. Los tres toques por el mapa se consiguen con «Demana pressupost» en la lista (26/12/2026) |

## Assumptions

- El catálogo del 25/11/2026 sigue vigente para el curso 2026-27.
- Todas las actividades publicadas se pueden pedir para un grupo, como dice el catálogo («propia» o «contratada»).
- Quien lee la página puede ser menor: por eso la página no pide datos y los textos valen para él y para su familia.
- El menú, la barra inferior, el mapa y las direcciones de Activitats y Rutes ya existen y no cambian.
- El aspecto parte del prototipo que Pablo vio el 26/12/2026: filas por formato, los dos botones de la página en verde y una sola página de rutas.
- El formulario de solicitudes está en `develop`, apagado hasta que tenga sus variables: la feature funciona con él y sin él.
- «Cada actividad publicada» incluye Repte 5 Cims y Montca Sports, que ya están en la lista del formulario (G2). Pedir presupuesto del Repte no dice que haya empezado: su frase avisa de que todavía no.
