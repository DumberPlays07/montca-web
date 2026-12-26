# Diseño · Inscripciones del Torneo de Navidad (spec 002)

Resumen del `/impeccable shape` del 2026-11-28. Sistema visual: `DESIGN.md` ("Senda senyalitzada") y `.impeccable/design.json`. **No hay colores, tipos, radios ni sombras nuevos**: todo sale del sistema que ya existe. Referencia de cómo se documentó la 001: [diseno.md de la 001](../001-eventos-torneo/diseno.md).

Fuentes: [spec.md](spec.md), [plan.md](plan.md), [api-publica.md](contracts/api-publica.md), [api-admin.md](contracts/api-admin.md), [correos.md](contracts/correos.md), [historias v3.1](../../docs/historias-usuario-inscripciones.md), `docs/legal/capas-formularios.md` y `docs/legal/consentimientos.md`.

Los textos de interfaz de este documento son **propuestas** para entender la pantalla. Los definitivos van a los diccionarios `{ ca, es }` (zona de Saúl). Los textos legales **no** son propuestas: salen literalmente de `docs/legal/`. Los bocetos son de 360–375 px y solo indican composición.

## 0. Decisiones de la entrevista (Saúl, 28/11)

| # | Tema | Decisión |
|---|---|---|
| D1 | Formulario del tutor | **Una sola página por tramos** numerados, con un índice corto arriba. Resumen de errores arriba con enlaces a cada campo. **Nada se borra si falla el envío.** El tramo de salud va plegado («Afegir informació de salut (opcional)») y la casilla A4 aparece solo cuando hay algún dato de salud. |
| D2 | Botón de crear equipo por categoría | **Botón secundario (verde)** dentro de cada bloque de categoría de la 001. «Inscriure's» sigue siendo la única teja de la página y lleva al portal con las dos vías («Crear un equip» y «Tinc un codi d'equip»). El botón de categoría lleva directo a crear equipo con esa categoría como pista; manda la fecha de nacimiento del capitán y, si no cuadra, se le dice qué categoría le toca. Categoría completa: sin botón. |
| D3 | Compartir | **Copiar + Compartir.** «Compartir» abre la hoja nativa del móvil (Web Share); sin ella, solo «Copiar». Solo se comparte el **enlace de invitación y el código**. El **enlace de gestión no se comparte nunca**: sin botón de compartir y con el aviso claro de que es privado. Mensaje ya escrito en el idioma de la página, por ejemplo: «Apunta't al nostre equip Los Rayos al Torneig de Nadal: [enllaç] · Codi: 123456». |

Sobre D3: el mensaje lo envía el capitán a sus amigos; no es un formulario, un texto legal ni un correo de la web, así que el tuteo está permitido (constitución II: «el trato es de tú en general»).

## 1. Para quién y para qué

| Superficie | Modo | Quién llega | Éxito |
|---|---|---|---|
| Portal, crear equipo, unirse, tutor, verificación | *Operate* | Jugadores desde los 12 años, que llegan desde un reel o un grupo de WhatsApp, y padres y madres desde el enlace que les pasa su hijo o hija. Móvil, con prisa, a menudo con una mano | Terminar sin ayuda: capitán y adulto en menos de 3 min, tutor en menos de 5 (SC-001, SC-002) |
| Confirmación y panel del capitán | *Operate* | El capitán (o su tutor), que vuelve varias veces a ver si el equipo llega al mínimo | Saber en un vistazo cuántos faltan y pasar el enlace al grupo |
| Panel de webmaster | *Operate* | Gente de Montca con el móvil, a menudo con la app del banco abierta al lado | Encontrar a un jugador por el concepto de la transferencia y marcarlo en menos de 30 s (SC-014) |
| Correos C1 a C8 | *Read* | Las mismas personas, en su bandeja | Encontrar el código, el enlace o los datos de pago sin leer todo el correo |

**Lo que hace única esta pieza:** la inscripción de un menor es la parte con más riesgo legal de la web. La interfaz tiene que transmitir que Montca se lo toma en serio (textos completos, nada premarcado, cada paso explicado) sin que parezca un trámite de la administración. Es el "cercano pero serio" de `PRODUCT.md` llevado a un formulario.

## 2. Reglas que valen para todas las pantallas

### Señales y color

- **Una teja por pantalla** (Paint Mark Rule): el botón que envía el formulario o la acción principal de la pantalla. Todo lo demás es secundario (verde) o señal.
- **Sin color nuevo para los errores.** El sistema no tiene rojo de interfaz (el Roig motxilla es solo de la escena del mapa). Un error se reconoce por **icono + texto + borde**, nunca solo por el color: borde de 2 px en Tinta en el campo, y mensaje con icono de aviso y peso 600 sobre plano Pedra. Punto O4, resuelto ([decisión del 14/12/2026](../../docs/decisiones.md#4-forma-de-trabajar)).
- **Avisos** (información que hay que leer antes de seguir): plano Pedra, 6 px de radio, 16 px de relleno, icono a la izquierda y título en peso 600. Sin franja lateral de color.
- **Estado de jugador y de equipo:** siempre con su palabra (`pagat`, `pendent de pagament`…). El plano y la marca ayudan, pero el texto basta (FR-096).
- **Foco:** el del sistema (3 px a 2 px de distancia, Teula sobre fondos claros, Teula clara sobre Verd bosc). Se ve también sobre Pedra y Herba clara.

### Formularios

- **Etiqueta encima del campo**, ayuda debajo de la etiqueta y error entre la ayuda y el campo. Todo asociado con `aria-describedby`; el campo con error lleva `aria-invalid="true"`.
- **Campos de 48 px de alto** y texto de 1rem (si baja de 16 px, iOS amplía la página al enfocar). Ancho completo en el móvil; los cortos (DNI, fecha, teléfono) no pasan de su ancho útil en escritorio.
- **Opcional se dice en la etiqueta** («Telèfon (opcional)»). Los **campos** obligatorios no llevan asterisco: son la mayoría (las casillas sí, ver «Casillas legales»).
- **`autocomplete`, `inputmode` y `type` correctos** en cada campo: `name`, `email`, `tel`, `bday-day`/`bday-month`/`bday-year` (solo para la fecha de quien rellena), `one-time-code` en el código de verificación, `inputmode="numeric"` en códigos y fechas.
- **Fecha de nacimiento en tres campos** (dia, mes, any) con teclado numérico, no el selector de fecha del navegador: para llegar a 2012 o a 1980 el selector obliga a pasar años uno a uno, y la categoría se decide por el año (RN-01). Se valida al salir del campo del año.
- **Validación:** al salir de cada campo solo el formato (correo, DNI, año); al enviar, todo. No se marca un error mientras la persona aún escribe.
- **Al enviar con errores:** **resumen de errores** arriba del formulario (`role="alert"`, recibe el foco) con el número de cosas que corregir y un enlace a cada campo. Cada campo repite su error. **Los datos rellenados no se borran nunca** (FR-100, D1).
- **Errores del servidor:** los de un campo (`nombre_repetido`, `nombre_ofensivo`, `fuera_de_categoria`, `dni_no_valido`, `tutor_menor_de_edad`, `casilla_obligatoria`) se pintan en ese campo y en el resumen. Los que impiden seguir (`inscripciones_cerradas`, `categoria_completa`, `equipo_completo`) sustituyen el formulario por una **pantalla de estado** (§2, Estados). `no_disponible` y los fallos de red muestran un aviso encima del botón y dejan todo como estaba.
- **Botón de enviar ocupado:** al pulsarlo se desactiva, cambia el texto («Enviant…») y lleva `aria-busy`. Sin ruedas que giran (DESIGN.md: nada en bucle). Con `claveEnvio`, un doble clic o un segundo envío no crean nada (FR-018).
- **Botón de enviar desactivado** (no se puede enviar, sin estar ocupado; #185): fondo transparente, borde de 1 px `linea`, texto Tinta, sin subrayado y cursor `not-allowed`, para que no parezca que se puede pulsar.
- **Nada se guarda en el navegador** (ni `localStorage` ni `sessionStorage`): hay DNI y datos de salud de menores. Lo rellenado vive mientras la página está abierta. Se recomienda avisar al salir de la página con datos sin enviar (`beforeunload`).
- **Sin JavaScript** el formulario no puede enviarse (las Functions se llaman con `fetch`). En su lugar sale un aviso con el contacto de Montca por WhatsApp o correo, nunca un formulario roto.

### Casillas legales

- **Cada casilla en su fila:** cuadro de 24 px con zona pulsable de 44 px como mínimo; **todo el texto literal es la etiqueta** y se lee completo, en Body (1rem, 1.55), sin truncar, sin "Leer más" y sin letra pequeña (FR-098).
- Encima del texto, un **título corto** en Label y Verd bosc (el nombre de la casilla en la tabla de `consentimientos.md`: «Declaració de representació legal»).
- **Obligatorias con asterisco:** un `*` en Roig motxilla (#c42a3c, 5.1:1 sobre Boira) a la **izquierda** del cuadro, dentro del margen de su zona pulsable, así que no desplaza la casilla ni el texto y no quita nada de los 44 px. Va con `aria-hidden="true"` y, al lado, un texto solo para lectores de pantalla: «(obligatòria)» / «(obligatoria)». La casilla lleva `aria-required="true"`. Las opcionales no llevan nada. En S5, A4 lleva asterisco porque solo se ve cuando es obligatoria.
- **Leyenda**, encima de las casillas de cada formulario: «Les caselles amb * són obligatòries.» / «Las casillas con * son obligatorias.»
- **Ninguna premarcada, sin «aceptar todo»** (FR-039, FR-041).
- **Enlaces dentro del texto** (normas, política de privacidad): se abren en pestaña nueva con el icono «externo» y un texto oculto «(s'obri en una pestanya nova)». Pulsar el enlace no marca la casilla.
- **Error de una casilla:** encima del texto, dentro de su fila: «Ha de marcar aquesta casella per a continuar».

### Recuadro informativo (capa de `capas-formularios.md`)

- Va **justo encima del botón de enviar**, después de las casillas (FR-043). Es solo informativo: **no lleva casilla propia**. En los formularios con casillas, la constancia la da la casilla de protección de datos (A3 en menores). Solo S1 infantil/cadet, que no tiene casillas de consentimiento, lleva debajo del recuadro «He llegit la política de privacitat» (`capas-formularios.md` §3).
- Plano Herba clara, 6 px de radio, 16 px de relleno. Título «Informació bàsica sobre protecció de dades» en peso 800 a 1.125rem. Cada apartado en su párrafo, con la palabra clave en negrita («**Finalitat:** …»), tal como está en el documento.
- **Texto en Body (1rem)**, no en Label: aunque sea "letra legal", es para leerla (16px Floor Rule). **Se muestra entero y abierto**, sin desplegable: el del tutor es largo y así debe verse.
- El texto se pinta **sin cambiar ni una palabra**, incluido el enlace a la política.

### Estados de pantalla (carga, vacío, error, éxito)

- **Carga:** el espacio de lo que llega se reserva y un texto dice qué se carga («Carregant l'equip…», `role="status"`). Sin animación.
- **Pantalla de estado:** cuando no se puede seguir (plazo cerrado, equipo completo, enlace roto, inscripción caducada) el formulario se sustituye por un bloque con icono, `h1` que dice qué pasa, una frase que dice qué hacer y una acción (normalmente secundaria: «Tinc un codi d'equip», «Tornar a la inscripció»). El foco va al `h1`.
- **Éxito:** también es una pantalla de estado, con el icono «correcte» y lo que pasa después.
- **Idioma y trato:** formularios, sus errores, sus avisos y sus pantallas de estado, de **vosté/usted**. Portal, panel del capitán y panel de webmaster, con **frases neutras** («Falten 2 jugadors per a arribar al mínim de 5», «Cal tornar a entrar») (FR-094).

## 3. Flujo entre pantallas

Rutas de research R10 (valenciano; el castellano repite con `/es/`). Los tokens van en el fragmento (`#`).

```
Página del torneo (001)
 ├─ «Inscriure's» (teja) ─────────────────────────────┐
 └─ bloque de categoría → «Crear un equip» (verde) ─┐ │
                                                    │ ▼
                                    ┌──── P · Portal  /inscripcio/
                                    │      ├─ «Crear un equip» por categoría ─┐
                                    │      ├─ «Tinc un codi d'equip» (S3) ─┐  │
                                    │      └─ «He perdut l'enllaç del      │  │
                                    │          panell» (recuperar, C8)     │  │
                                    ▼                                      │  │
S1 · Crear equipo  /crear-equip/?categoria=  ◀────────────────────────────┼──┘
   fecha del capitán → variante juvenil/sénior o infantil/cadete           │
   └─ éxito → S2 · Confirmación (enlace, código, Compartir)                │
              correos C1 (+ C4 si es juvenil/sénior)                       │
                                                                           │
Enlace de invitación  /inscripcio/equip/#t=…  ◀── compartido por el capitán│
   o código válido    /inscripcio/equip/#t=…  ◀────────────────────────────┘
   ├─ equipo juvenil/sénior → S4 · Formulario adulto → éxito (C4)
   ├─ equipo infantil/cadete → S5 · Formulario del tutor
   │                             └─ envío → S6 · Verificación (C2)
   │                                          ├─ código correcto → éxito (C5)
   │                                          ├─ 24 h → C3 con enlace a S6
   │                                          └─ 48 h → borrado
   ├─ enlace roto → pantalla de estado + S3
   └─ cerradas / equipo completo → pantalla de estado

Enlace de gestión (C1, C8)  /inscripcio/gestio/#g=…  → S7 · Panel del capitán

/admin/ (sin enlaces desde la web) → S8 · Entrar → Panel de webmaster
   marcar pago → C6 (menor) o C7 (adulto), solo la primera vez
```

**Toques** (constitución I): página del torneo → «Crear un equip» de una categoría (1) → formulario. Por el portal: «Inscriure's» (1) → «Crear un equip» (2) → formulario. Con código: «Inscriure's» (1) → código y «Entrar» (2) → formulario.

---

## 4. Pantallas

### P · Portal de inscripción (`/esdeveniments/torneig-nadal-2026/inscripcio/`)

Frases neutras. La página que abre «Inscriure's»: las dos vías y la recuperación del panel.

```
┌─────────────────────────────────────┐
│ Montca Actiu          [CAST] [Menú] │
├─────────────────────────────────────┤
│ ← Torneig de Nadal                  │  EnlaceVolver
│ Inscripció                          │  h1 Display
│ ▰ Inscripcions obertes fins al 20/12│  EstatInscripcio (marca Verd bosc)
│                                     │
│ Crear un equip                      │  h2 Headline
│ Qui crea l'equip és el capità.      │
│ ┌ Infantil/cadet ─────────────────┐ │  bloque Herba clara (001)
│ │ Nascuts del 2011 al 2014        │ │
│ │ 5 de 8 equips                   │ │
│ │ [ Crear un equip           ]    │ │  secundario verde
│ └─────────────────────────────────┘ │
│ ┌ Juvenil/sènior ─────────────────┐ │
│ │ Nascuts el 2010 o abans         │ │
│ │ Completa                        │ │  sin botón
│ └─────────────────────────────────┘ │
│                                     │
│ Tinc un codi d'equip                │  h2
│ Codi de l'equip (6 xifres)          │
│ [ 123 456          ]  [ Entrar ]    │  S3 · Entrar en teja
│                                     │
│ ▸ He perdut l'enllaç del panell     │  desplegable (recuperar)
├─────────────────────────────────────┤
│  Agenda   Activitats   WhatsApp     │
└─────────────────────────────────────┘
```

- «He perdut l'enllaç del panell»: código, correo y «Enviar l'enllaç». Ayuda del correo: «El correu amb què es va crear l'equip» (ES «El correo con el que se creó el equipo»).
- La teja es «Entrar» del código: es el único botón que envía algo. Crear equipo usa los botones verdes de categoría, iguales que en la página del torneo (D2).
- **Recuperar el enlace del panel** (HU-15 crit. 8): desplegable con código de equipo, correo con el que se creó y «Enviar l'enllaç» (secundario verde). Respuesta siempre igual: «Si el codi i el correu coincideixen, rebrà l'enllaç en uns minuts.» Es un formulario: va de vosté.

| Estado | Qué se ve |
|---|---|
| Carga de plazas | Bloques con el número reservado (como en la 001); el código y la recuperación ya funcionan |
| Abiertas | Lo del boceto |
| Una categoría completa | «Completa» y sin botón en ella; la otra sigue |
| Las dos completas | «Places completes» en la línea de estado, sin botones; el código sigue disponible (quien tiene equipo aún puede unirse) |
| Cerradas | «Inscripcions tancades». Sin botones de crear ni campo de código; queda la recuperación del panel |
| Error de plazas | «No s'han pogut carregar les places» en lugar de los números; los botones siguen (el servidor lo comprueba) |
| Fuente `ninguna` | Sin bloques de plazas; los botones de crear salen sin contador |

### S1 · Crear equipo (HU-01, HU-02) · `/inscripcio/crear-equip/?categoria=`

Formulario: vosté. Tres partes en una página: explicación, fecha del capitán y la variante de campos.

```
┌─────────────────────────────────────┐
│ ← Inscripció                        │
│ Crear un equip                      │  h1
│ ┌ Com funciona ───────────────────┐ │  plano Herba clara, abierto
│ │ 1 Qui crea l'equip és el capità.│ │
│ │   La categoria la decideix el   │ │
│ │   seu any de naixement.         │ │
│ │ ┌────────────┬────────────────┐ │ │  tabla de 2 filas
│ │ │Infantil/cad│2011–2014 ·8 eq.│ │ │
│ │ │            │5 a 10 jugadors │ │ │
│ │ │Juvenil/sèn.│2010 o abans·6  │ │ │
│ │ │            │5 a 12 jugadors │ │ │
│ │ └────────────┴────────────────┘ │ │
│ │ 2 Si el capità és infantil/     │ │
│ │   cadet, cal el correu del seu  │ │
│ │   tutor legal i un telèfon. El  │ │
│ │   tutor l'inscriurà després.    │ │
│ │ 3 Rebrà un enllaç i un codi de  │ │
│ │   6 xifres per als companys.    │ │
│ │ 4 Cada jugador (o el seu tutor) │ │
│ │   emplena el seu formulari.     │ │
│ │ 5 10 € per jugador. La plaça és │ │
│ │   vàlida quan Montca confirma   │ │
│ │   el pagament.                  │ │
│ │ 6 Inscripcions fins al 20/12.   │ │
│ └─────────────────────────────────┘ │
│ ▬ Data de naixement del capità      │  tramo con marca Verd bosc
│ Dia    Mes    Any                   │
│ [12 ]  [03 ]  [2012  ]              │
│ [        Continuar          ]       │  teja (solo en este paso)
└─────────────────────────────────────┘
```

**Explicación (HU-02, FR-015):** siempre antes de los campos y abierta, una lista numerada de seis puntos cortos que cubre todo lo de HU-02 (la tabla de categorías dentro del punto 1). Las cifras (8/6 equipos, 5–10/5–12, 10 €, 20/12) salen de los datos del evento, no del diccionario. Se lee a 360 px sin desplazamiento horizontal: la tabla es de dos columnas y parte el texto.

**Paso de la fecha:**

- Al pulsar «Continuar» con una fecha válida, la fecha queda como resumen («Data de naixement: 12/03/2012 · Categoria infantil/cadet · [Canviar]»), desaparece «Continuar», aparece la variante de campos y **el foco va a su primer título**. Un `role="status"` anuncia la categoría.
- «Canviar» vuelve a abrir la fecha. Si cambia de categoría, **se conservan los campos comunes** (nombre del equipo) y se cambian los demás.
- **2015 o después:** aviso en el mismo paso, sin continuar: «Per a aquesta edat no hi ha categoria en el torneig. Hi poden participar els nascuts el 2014 o abans.»
- **Pista `?categoria=` que no cuadra** (D2): aviso informativo encima de la variante: «Per l'any de naixement, l'equip serà juvenil/sènior, no infantil/cadet.» y se sigue con la categoría correcta. Si esa categoría está completa, pantalla de estado.
- **La fecha del capitán infantil/cadete no se guarda** (FR-014): lo dice la capa informativa; la interfaz no añade nada.

**Variante juvenil/sénior** (FR-013):

```
│ ▬ Les seues dades                   │
│ Nom i cognoms   [              ]    │
│ Correu electrònic [            ]    │
│ Telèfon          [             ]    │
│ ▬ L'equip                           │
│ Nom de l'equip  [              ]    │
│ ▬ Contacte d'emergència (opcional)  │
│ Nom (opcional)     [           ]    │
│ Telèfon (opcional) [           ]    │
│ ▬ Condicions                        │
│ Les caselles amb * són obligatòries.│  leyenda
│*[ ] Normes i condicions … (literal) │  5 casillas, §2
│*[ ] Aptitud … ·*[ ] Protecció …     │
│ [ ] Imatge … (Opcional)             │
│ [ ] Futures activitats (Opcional)   │
│ ┌ Informació bàsica sobre … ──────┐ │  capa-crear-equipo-juvenil-senior
│ └─────────────────────────────────┘ │  (sin casilla propia)
│ [       Crear l'equip       ]       │  teja
```

**Contacto de emergencia** (opcional): si se escribe algo, van el nombre y el teléfono. El error sale en la parte que falta, y en el resumen de errores la etiqueta va sin «(opcional)»:

- Falta el teléfono: «Escriga també el telèfon del contacte d'emergència, o esborre'n el nom.» / «Escriba también el teléfono del contacto de emergencia, o borre su nombre.»
- Falta el nombre: «Escriga també el nom del contacte d'emergència, o esborre'n el telèfon.» / «Escriba también el nombre del contacto de emergencia, o borre su teléfono.»

**Variante infantil/cadete** (FR-014):

```
│ ┌ ⓘ El capità és menor d'edat ────┐ │  aviso Pedra
│ │ Cal el correu del seu tutor     │ │
│ │ legal i un telèfon de contacte. │ │
│ │ El tutor rebrà l'enllaç i el    │ │
│ │ codi, i haurà d'inscriure el    │ │
│ │ capità com la resta de l'equip. │ │
│ └─────────────────────────────────┘ │
│ ▬ Contacte del tutor legal          │
│ Correu del tutor legal [        ]   │  ayuda: «Ací rebrà l'enllaç i el codi»
│ Telèfon de contacte    [        ]   │
│ ▬ L'equip                           │
│ Nom de l'equip  [              ]    │
│ ┌ Informació bàsica sobre … ──────┐ │  capa-crear-equipo-infantil-cadet
│ └─────────────────────────────────┘ │
│ Les caselles amb * són obligatòries.│  leyenda
│*[ ] He llegit la política de        │
│     privacitat.                     │
│ [       Crear l'equip       ]       │
```

Sin casillas de consentimiento: el capitán menor no da ninguno; las da su tutor en S5. Por eso es el único formulario que conserva la casilla «He llegit la política de privacitat» debajo del recuadro (FR-043).

| Estado | Qué se ve |
|---|---|
| Carga | Explicación y fecha a la vista; mientras llega el estado de plazas, un texto «Comprovant les places…» en el hueco del formulario. Si la consulta falla, el formulario sale igual (lo comprueba el servidor) |
| Cerradas (al cargar o al enviar) | Pantalla de estado: «Les inscripcions estan tancades» y la fecha en que cerraron. Acción: «Tornar al torneig» |
| Categoría completa (al cargar, con la pista, o al enviar) | Pantalla de estado: «Ja no queden places d'equip en infantil/cadet». Si la otra tiene plazas no se ofrece (la fecha decide); acción: «Tinc un codi d'equip» (portal) |
| Nombre repetido | En el campo: «Ja hi ha un equip amb aquest nom» / «Ya hay un equipo con este nombre». Foco en el campo; lo demás intacto |
| Nombre ofensivo | En el campo: «Aquest nom no està permès per ser ofensiu» / «Este nombre no está permitido por ser ofensivo» |
| Capitán ya inscrito (juvenil/sénior) | En el resumen de errores: «Aquest jugador ja està inscrit en un altre equip del torneig» / «Este jugador ya está inscrito en otro equipo del torneo» |
| Campos vacíos o correo mal escrito | Resumen arriba y error en cada campo |
| Servicio caído | Aviso encima del botón: «No s'ha pogut crear l'equip. Les seues dades continuen ací. Torne-ho a provar d'ací a uns minuts.» |
| Límite de equipos por conexión (FR-106) | Aviso encima del botón: «Des d'aquesta connexió ja s'han creat diversos equips en poc de temps. Torne-ho a provar d'ací a 40 minuts.» Los datos se quedan |
| Éxito | S2 |

Las frases literales de las historias se mantienen en castellano tal cual; las valencianas de esta tabla son propuesta y pasan la revisión de los diccionarios.

### S2 · Confirmación de equipo creado (HU-03, FR-023)

Estado de éxito de S1, en la misma página (los datos vienen en la respuesta). Vosté.

```
┌─────────────────────────────────────┐
│ ✓ Equip creat                       │  icono correcte + h1
│ Los Rayos · Juvenil/sènior          │  title + punto CSS
│ Passe l'enllaç o el codi als        │
│ companys perquè s'hi apunten.       │
│ ┌ Enllaç d'invitació ─────────────┐ │  plano Herba clara
│ │ https://montcactiu.com/inscripc │ │  se parte, no se corta
│ │ io/equip/#t=Hk3…                │ │
│ │ [ Copiar l'enllaç ]             │ │  señal
│ ├ Codi de l'equip ────────────────┤ │
│ │ 048 213                         │ │  Numeral, cifras tabulares
│ │ [ Copiar el codi ]              │ │  señal
│ └─────────────────────────────────┘ │
│ [   Compartir amb l'equip    ]      │  teja (Web Share)
│                                     │
│ Què passa ara                       │  h2
│ · Vosté ja està inscrit com a       │
│   primer jugador.                   │
│ · Li hem enviat un correu amb       │
│   l'enllaç i el codi. En un altre   │
│   correu rebrà les dades per a      │
│   pagar la seua inscripció.         │
│ ┌ 🔒 Panell de l'equip (privat) ──┐ │  aviso Pedra
│ │ Per a veure qui s'ha apuntat.   │ │
│ │ No el passe al grup.            │ │
│ │ Obrir el panell →               │ │  enlace, sin compartir
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

- **Código:** se muestra en dos grupos de tres («048 213») para leerlo y dictarlo; se copia y se comparte sin espacio («048213»). El lector de pantalla lo oye cifra a cifra.
- **Compartir** es la teja: es lo que tiene que hacer ahora. Sin Web Share, el botón no sale y **«Copiar l'enllaç» pasa a ser la teja**.
- **Copiar:** el botón cambia a «Copiat» durante unos segundos y un `role="status"` lo anuncia. Si el navegador no deja copiar, se selecciona el texto y se dice «Seleccione el text i copie'l».
- **Variante infantil/cadete:** en «Què passa ara»: «El capità encara no està inscrit. Hem enviat al correu del tutor l'enllaç, el codi i un enllaç perquè l'inscriga.» No hay botón para ir al formulario del tutor: quien está en la pantalla es el menor.
- **`avisoCorreo: true`:** aviso Pedra arriba: «Ara mateix no hem pogut enviar el correu; ho tornarem a intentar. Guarde l'enllaç i el codi d'aquesta pantalla.»
- **Recargar la página** pierde esta pantalla: por eso los datos van también por correo y el panel se puede recuperar desde el portal. Se avisa en una línea: «Aquesta informació també li arriba per correu.»

### S3 · Entrar con código (HU-05) · en el portal y en el enlace roto

Una pieza que se usa en dos sitios: el portal y la pantalla de «enlace no válido».

- **Un solo campo** («Codi de l'equip (6 xifres)»), no seis casillas: así se puede pegar, lo lee bien el lector de pantalla y acepta espacios («123 456»). `inputmode="numeric"`, `autocomplete="off"`, ancho para unos 8 caracteres y cifras tabulares.
- Botón «Entrar» al lado en escritorio y debajo a 360 px (no caben los dos con 44 px de alto y texto legible).

| Estado | Qué se ve |
|---|---|
| Menos o más de 6 cifras, o letras | En el campo: «El codi té 6 xifres» |
| No existe | En el campo: «Codi no vàlid» / «Código no válido» |
| Límite de intentos | Aviso: «Massa intents seguits. Torne-ho a provar d'ací a 8 minuts.» El botón queda desactivado hasta entonces. No dice si algún código existe |
| Enviando | «Entrant…» en el botón |
| Éxito | `/api/acceso` canjea el código por el enlace del equipo y la página va a `/inscripcio/equip/#t=…` (S4 o S5 según el equipo). El código no viaja en la dirección y los formularios no lo aceptan (FR-028) |

**Página de unirse** (`/inscripcio/equip/`), antes del formulario:

| Estado | Qué se ve |
|---|---|
| Carga | «Carregant l'equip…» en el hueco del formulario |
| Enlace no válido | Pantalla de estado: «Aquest enllaç no funciona» · «Pot ser que estiga incomplet o que l'equip ja no existisca. Si té el codi de l'equip, escriga'l ací.» y la pieza S3 debajo |
| Cerradas | Pantalla de estado: «Les inscripcions estan tancades» |
| Equipo completo | Pantalla de estado: «Los Rayos ja està complet» · «Té el màxim de 12 jugadors.» Acción: «Tornar a la inscripció» |
| Servicio caído | Pantalla de estado con «Tornar a provar» |

### S4 · Inscripción juvenil/sénior (HU-06) · `/inscripcio/equip/`

Vosté. Misma estructura que la variante juvenil/sénior de S1, sin el nombre del equipo.

```
│ Inscripció a l'equip                │  label Verd bosc
│ Los Rayos                           │  h1 Display (nombre del equipo)
│ Juvenil/sènior · nascuts el 2010    │
│ o abans                             │
│ ▬ Les seues dades                   │  nom, data (3 camps), correu, telèfon
│ ▬ Contacte d'emergència (opcional)  │
│ ▬ Condicions                        │  5 casillas
│ ┌ Informació bàsica … ────────────┐ │  capa-inscripcion-juvenil-senior
│ [     Enviar la inscripció    ]     │  teja
```

- El nombre del equipo es lo primero que se ve: confirma que el enlace es el bueno (HU-04).
- **Contacto de emergencia a medias** (como en S1): falta el teléfono, «Escriga també el telèfon del contacte d'emergència, o esborre'n el nom.» / «Escriba también el teléfono del contacto de emergencia, o borre su nombre.»; falta el nombre, «Escriga també el nom del contacte d'emergència, o esborre'n el telèfon.» / «Escriba también el nombre del contacto de emergencia, o borre su teléfono.» En el resumen, la etiqueta sin «(opcional)».
- **Año fuera de categoría** (al salir del campo y al enviar): «Pel seu any de naixement, la seua categoria és infantil/cadet: l'ha d'inscriure el seu tutor legal en un equip infantil/cadet.» Con 2015 o después: «Per a aquesta edat no hi ha categoria en el torneig.»

| Estado | Qué se ve |
|---|---|
| Carga, enlace roto, cerradas, completo | Los de la página de unirse (S3) |
| Ya inscrito en otro equipo | Resumen: «Aquest jugador ja està inscrit en un altre equip del torneig» |
| Se llena mientras rellena | Pantalla de estado: «L'equip s'ha completat mentre emplenava el formulari» · «Los Rayos ha arribat al màxim de 12 jugadors.» |
| Casilla obligatoria sin marcar | Resumen y error en la fila de la casilla |
| Servicio caído | Aviso encima del botón; los datos se quedan |
| Éxito | Pantalla de estado con el icono «correcte»: «Inscripció feta» · «Ja forma part de Los Rayos.» Etiqueta «inscrit, pendent de pagament» · «Li hem enviat un correu amb les instruccions per a pagar els 10 €. La plaça és vàlida quan Montca confirma el pagament.» **Sin fecha límite de pago** (FR-059). Si el correo no ha salido (`avisoCorreo`), en lugar de la frase del correo: «Ara mateix no hem pogut enviar el correu amb les instruccions de pagament; ho tornarem a intentar. La plaça és vàlida quan Montca confirma el pagament.» (FR-024) |

### S5 · Inscripción infantil/cadete para el tutor (HU-07, HU-08)

Se entra con `#t=` (invitación), con el código de equipo o, desde «S'ha equivocat de correu?» de S6, con `#r=` (el token de la inscripción pendiente, FR-104); la pantalla es la misma en los tres casos.

Vosté. Una página, cinco tramos (D1). Es la pantalla más larga y la más delicada: el diseño se apoya en tres cosas, **saber dónde se está** (tramos numerados), **saber qué se acepta** (casillas completas, una a una) y **no perder nada** (errores que llevan al campo, datos que no se borran).

```
┌─────────────────────────────────────┐
│ Inscripció a l'equip                │
│ Los Rayos                           │  h1
│ Infantil/cadet · nascuts del 2011   │
│ al 2014                             │
│ ┌ ⓘ Per al pare, la mare o el ────┐ │  aviso Pedra
│ │   tutor legal                   │ │
│ │ L'ha d'emplenar el pare, la mare│ │
│ │ o el tutor legal del menor, no  │ │
│ │ el menor. Quan l'envie, rebrà un│ │
│ │ codi al correu: el menor no     │ │
│ │ queda inscrit fins que el       │ │
│ │ verifique.                      │ │
│ └─────────────────────────────────┘ │
│ En aquest formulari                 │  índice: enlaces a cada tramo
│ 1 Dades del tutor                   │
│ 2 Dades del menor                   │
│ 3 Contactes d'emergència            │
│ 4 Salut (opcional)                  │
│ 5 Autoritzacions                    │
├─────────────────────────────────────┤
│ ▬1 Dades del tutor                  │  marca Verd bosc + número
│ Nom i cognoms      [            ]   │
│ DNI o NIE          [         ]      │  ayuda: «8 números i una lletra,
│                                     │   o el NIE (X, Y o Z)»
│ Data de naixement  [dd][mm][aaaa]   │
│ Correu electrònic  [            ]   │  ayuda: «Ací rebrà el codi de
│                                     │   verificació»
│ Telèfon            [         ]      │  ayuda: «També és el contacte
│                                     │   d'emergència principal»
│ Relació amb el menor                │  radios de 44 px
│ ( ) Pare  ( ) Mare  ( ) Tutor legal │
├─────────────────────────────────────┤
│ ▬2 Dades del menor                  │
│ Nom i cognoms      [            ]   │
│ Data de naixement  [dd][mm][aaaa]   │  ayuda: «Nascuts del 2011 al 2014»
├─────────────────────────────────────┤
│ ▬3 Contactes d'emergència           │
│ El telèfon del tutor és el contacte │
│ principal.                          │
│ [ + Afegir un segon contacte ]      │  señal, aria-expanded
│   (nom, telèfon, relació)           │
├─────────────────────────────────────┤
│ ▬4 Salut (opcional)                 │
│ Només si cal per a la seguretat del │
│ menor. Si no n'emplena cap, no      │
│ guardem cap dada de salut.          │
│ [ + Afegir informació de salut ]    │  señal, plegado (D1)
├─────────────────────────────────────┤
│ ▬5 Autoritzacions                   │
│ Llija-les i marque cada una per     │
│ separat.                            │
│ Les caselles amb * són obligatòries.│  leyenda
│ Declaració de representació legal   │  título Label
│*[ ] Declare que sóc el pare, la     │  texto literal A1
│     mare o el tutor legal …         │
│ … A2, A3, (A4), A5, A6, A7          │
│ ┌ Informació bàsica … ────────────┐ │  capa-inscripcion-infantil-cadet,
│ │ (completa, abierta)             │ │  entera
│ └─────────────────────────────────┘ │  (sin casilla propia)
│ [   Enviar i rebre el codi    ]     │  teja
└─────────────────────────────────────┘
```

**Tramos.** Cada tramo es un `fieldset` con su `legend` («1 · Dades del tutor») y la marca de tramo: un rectángulo Verd bosc de 20 × 6 px con el número al lado, la misma forma que la marca de pintura (en verde porque informa, no es una acción). El índice de arriba son enlaces normales a cada tramo; no es fijo ni cuenta progreso (no hay pasos).

**DNI/NIE.** Mayúsculas automáticas (`autocapitalize="characters"`), se aceptan espacios y guiones y se valida formato y letra al salir del campo: «La lletra del DNI no és correcta. Revise el número i la lletra.» Tutor menor de 18: en la fecha, «Qui autoritza ha de ser major d'edat».

**Segundo contacto (tramo 3).** «Afegir un segon contacte» despliega nombre, teléfono y relación con el menor (texto libre) y se convierte en «Llevar el segon contacte», que **vacía y pliega** los tres campos. Sin él, se acepta (FR-037).

Los tres datos van juntos. Si se rellena alguno, cada uno que falte lleva su frase, en el campo y en el resumen (aprobadas el 03/12/2026):

| Falta | Valenciano | Castellano |
|---|---|---|
| Nombre | «Escriga també el nom del segon contacte, o lleve'l.» | «Escriba también el nombre del segundo contacto, o quítelo.» |
| Teléfono | «Escriga també el telèfon del segon contacte, o lleve'l.» | «Escriba también el teléfono del segundo contacto, o quítelo.» |
| Relación | «Escriga també la relació del segon contacte amb el menor, o lleve'l.» | «Escriba también la relación del segundo contacto con el menor, o quítelo.» |

**Etiquetas del resumen de errores.** Los datos que se repiten dicen de quién son **solo en el resumen**; al lado del campo sigue la etiqueta de siempre. Los demás campos usan en el resumen su propia etiqueta (aprobadas el 03/12/2026).

| Campo | Valenciano | Castellano |
|---|---|---|
| Nombre del tutor, del menor y del segundo contacto | «Nom i cognoms del tutor / del menor / del segon contacte» | «Nombre y apellidos del tutor / del menor / del segundo contacto» |
| Fecha del tutor y del menor | «Data de naixement del tutor / del menor» | «Fecha de nacimiento del tutor / del menor» |
| Teléfono del tutor y del segundo contacto | «Telèfon del tutor / del segon contacte» | «Teléfono del tutor / del segundo contacto» |
| Relación del tutor | «Relació del tutor amb el menor» | «Relación del tutor con el menor» |
| Relación del segundo contacto | «Relació del segon contacte amb el menor» | «Relación del segundo contacto con el menor» |

**Salud (tramo 4).** «Afegir informació de salut» despliega cinco áreas de texto opcionales, en este orden: al·lèrgies; lesions actuals; malaltia o circumstància rellevant per a la pràctica esportiva; medicació d'emergència; altres observacions. Reglas:

- **A4 aparece en el tramo 5, en su sitio (entre A3 y A5), en cuanto algún campo de salud tiene texto** (sin contar espacios), y se anuncia con un `role="status"` en el tramo 4: «Com ha emplenat dades de salut, en les autoritzacions apareix la casella A4, que és obligatòria.» Se quita cuando se vacían todos, y **se desmarca** al quitarse: no queda un consentimiento sin datos.
- Plegar el tramo **no borra** lo escrito: el botón dice «Informació de salut (2 camps emplenats)» y A4 sigue en su sitio. Para no dar datos de salud hay que vaciar los campos; un botón «Esborrar la informació de salut» lo hace de una vez.
- **Error de A4** (FR-040): en la fila de A4 y en el resumen: «Ha emplenat dades de salut. Per a tractar-les necessitem el seu consentiment exprés: marque la casella A4 o esborre les dades de salut.» Así se explican las dos salidas.

**Autorizaciones (tramo 5).** Las siete casillas en el orden del Anexo A, cada una con su título y su texto literal; las obligatorias, con asterisco y la leyenda encima (§2, Casillas legales). A3 enlaza a la política de privacidad dentro de su texto, en pestaña nueva (FR-042). Sin «aceptar todo», nada premarcado.

| Estado | Qué se ve |
|---|---|
| Carga, enlace roto, cerradas, completo | Los de la página de unirse (S3) |
| Errores de campo o casillas | Resumen arriba («Hi ha 3 coses per corregir» y un enlace a cada una), error en cada campo; nada se borra |
| Menor fuera de 2011–2014 | En la fecha del menor: «En aquest equip només es poden inscriure nascuts del 2011 al 2014.» |
| Menor ya inscrito en otro equipo | Resumen: «Aquest jugador ja està inscrit en un altre equip del torneig». Si solo estaba **pendiente** (en este equipo o en otro), no hay error: el envío lo sustituye y se va a S6 como siempre (FR-103) |
| Servicio caído o sin red | Aviso encima del botón: «No s'ha pogut enviar. Les seues dades continuen ací.» y el botón vuelve a estar activo |
| Límite de formularios por conexión (FR-106) | Aviso encima del botón: «Des d'aquesta connexió s'han enviat molts formularis en poc de temps. Torne-ho a provar d'ací a 40 minuts.» Los datos se quedan |
| Éxito | Va a S6 con el correo que ha escrito |

### S6 · Verificación del código del tutor (HU-09) · `/inscripcio/verificar/#v=…`

Vosté. Se llega justo después de enviar S5 o desde el enlace de C2 y C3.

```
┌─────────────────────────────────────┐
│ Verifique el seu correu             │  h1
│ Hem enviat un codi de 6 xifres a    │
│ maria.garcia@gmail.com.             │  solo si viene de S5
│ Codi de verificació                 │
│ [ ______ ]                          │  one-time-code
│ [         Verificar          ]      │  teja
│ El codi és vàlid fins a les 18:42.  │
│                                     │
│ No li ha arribat?                   │  h2 pequeño
│ Revise la carpeta de correu brossa. │
│ [ Enviar un codi nou ]              │  señal
│                                     │
│ S'ha equivocat de correu?           │  h2 pequeño
│ Torne a emplenar el formulari amb   │
│ el correu correcte. La nova         │
│ inscripció substituirà aquesta i    │
│ aquest codi deixarà de valer.       │
│ Torne a emplenar el formulari       │  enlace a S5 del mismo equipo
│                                     │
│ ┌ ⓘ Pot tornar més tard ──────────┐ │  aviso Pedra
│ │ Pot tancar aquesta pàgina i     │ │
│ │ tornar amb l'enllaç del correu. │ │
│ │ Si no verifica abans del        │ │
│ │ dimarts 01/12 a les 18:12,      │ │
│ │ esborrarem la inscripció i les  │ │
│ │ dades.                          │ │
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

- **Al cargar** (FR-104), S6 pide `POST /api/inscripciones/menor/estado` con el token del enlace y, mientras tanto, muestra «Carregant l'equip…» con el espacio reservado (sin el campo del código). Con `pendiente`, la pantalla de arriba; con `caducado`, `sustituido` o `verificado`, directamente su pantalla de estado (tabla de abajo), sin pasar por el campo del código. Si se viene de S5, la consulta también se hace (es la misma página), aunque el resultado esperado sea `pendiente`.
- **Las horas** salen de `caduca` de la respuesta de S5 (hora de Madrid), no de una cuenta atrás: un número que cambia cada segundo no ayuda aquí. **Desde el enlace del correo no hay horas**: la consulta de estado no las da (solo estado y equipo), así que la línea «El codi és vàlid fins a les…» y la frase con la fecha del aviso Pedra no se muestran; las horas ya están en el correo. Tras «Enviar un codi nou», la hora del código vuelve a salir (la da `reenviar`).
- **El correo escrito** solo se muestra si se viene de S5 (está en la página); desde el enlace del correo no hace falta. Sirve para descubrir una errata a tiempo.
- **«S'ha equivocat de correu?»** (FR-103, HU-09 crit. 12): bloque fijo debajo de «No li ha arribat?», con su `h2` pequeño, una frase y el enlace «Torne a emplenar el formulari» (castellano: «¿Se ha equivocado de correo? Vuelva a rellenar el formulario con el correo correcto. La nueva inscripción sustituirá a esta y este código dejará de valer.»). Es un enlace normal, no un botón: lleva **directamente** al formulario S5 **del mismo equipo**, también desde el enlace del correo (FR-104). El destino es `/inscripcio/equip/#r=<tokenReanudacion>`: S5 entra con `POST /api/acceso { tokenReanudacion }`, que solo vale mientras la inscripción está pendiente, y envía con ese mismo token. Así S6 no necesita el token ni el código del equipo, que la consulta de estado no da. **Va vacío**: como nada se guarda en el navegador, hay que rellenarlo otra vez, y la frase no promete lo contrario. No pide confirmación: lo pendiente solo se sustituye cuando se envía el formulario nuevo.
- Sale **solo mientras la inscripción está pendiente**; en las pantallas de estado (caducada, equipo completo, éxito) no se muestra.
- **«Enviar un codi nou»:** tras pulsarlo queda desactivado y dice «Podrà demanar-ne un altre d'ací a 1 minut»; se anuncia una vez, no cada segundo. Tras el envío: «Li hem enviat un codi nou. L'anterior ja no val.»
- **El correo con el código no sale** (`avisoCorreo`, aprobada el 03/12/2026): valenciano «No hem pogut enviar el correu amb el codi. Espere un minut i polse "Enviar un codi nou".»; castellano «No hemos podido enviar el correo con el código. Espere un minuto y pulse "Enviar un código nuevo".» (`verif_correo_no_enviado`). Viniendo de S5 sale en lugar de «Hem enviat un codi…», y tampoco salen la hora del código ni «tornar amb l'enllaç del correu»; tras «Enviar un codi nou» sale debajo del botón y sigue ahí cuando este se reactiva. No se dice en ningún caso que el correo se ha enviado.
- **Fecha del borrado** (`verif_fecha_plazo`): el `{fecha}` de «Si no verifica abans del {fecha}…» se escribe como en el dibujo de arriba, en hora de Madrid: valenciano «{dia} {fecha} a les {hora}», castellano «{dia} {fecha} a las {hora}» («dimarts 01/12 a les 18:12»).

| Estado | Qué se ve |
|---|---|
| Carga del estado | «Carregant l'equip…» con el espacio reservado |
| Límite de intentos al cargar | El aviso de S3: «Massa intents seguits. Torne-ho a provar d'ací a 8 minuts.» |
| Servicio caído al cargar | La pantalla de siempre con el campo del código: si el enlace ya no vale, se sabrá al verificar, como antes de FR-104 |
| Código incorrecto | En el campo: «El codi no és correcte. Li queden 3 intents.» |
| Anulado (5 fallos) | En el campo: «Ha fallat 5 vegades i aquest codi s'ha anul·lat. Demane'n un de nou.» «Verificar» se desactiva y **«Enviar un codi nou» pasa a ser la teja** |
| Caducado (30 min) | «El codi ha caducat: dura 30 minuts. Demane'n un de nou.» Mismo cambio de botones |
| Reenvío demasiado pronto | «Espere un moment: podrà demanar un codi nou d'ací a 40 segons.» |
| Inscripción caducada (48 h), al cargar (`caducado`) o al verificar | Pantalla de estado: «La inscripció ha caducat» · «Han passat més de 48 hores sense verificar i hem esborrat les dades. Per a inscriure el menor, cal emplenar el formulari de nou amb l'enllaç o el codi de l'equip.» Acción: «Tinc un codi d'equip» |
| Equipo completo al verificar | Pantalla de estado: «L'equip s'ha completat» · «Los Rayos ha arribat al màxim de 10 jugadors abans de la verificació. Hem esborrat les dades del menor.» |
| Bloqueada (`bloqueado` al cargar, o `inscripcion_bloqueada` al verificar o reenviar, FR-107) | Pantalla de estado: «S'han fet massa intents» · «Per seguretat, aquesta inscripció ja no admet més codis. Si vosté és el tutor, torne a emplenar el formulari amb el seu correu: la inscripció nova substituirà aquesta.» Acción: «Torne a emplenar el formulari» (a S5 con `#r=`, como «S'ha equivocat de correu?»). Sin campo de código ni «Enviar un codi nou» |
| Límite por conexión al verificar o reenviar (FR-107) | El aviso de S3: «Massa intents seguits. Torne-ho a provar d'ací a 8 minuts.» |
| Enlace no válido, o sustituida por un envío nuevo (`sustituido` al cargar) | Pantalla de estado: «Aquest enllaç ja no funciona» · «Pot ser que la inscripció haja caducat o que s'haja tornat a emplenar el formulari del menor. Si ha rebut un codi més nou, use l'enllaç d'aquell correu.» y la pieza S3 debajo |
| Verificando | «Verificant…» en el botón |
| Éxito | Pantalla de estado con el icono «correcte»: «Inscripció completada» · «El menor ja està inscrit a Los Rayos.» Etiqueta «inscrit, pendent de pagament» · «Li hem enviat un correu amb les instruccions per a pagar els 10 €. La plaça és vàlida quan Montca confirma el pagament.» Con las inscripciones ya cerradas se completa igual y no se dice nada distinto (FR-052) |
| Ya verificada (`verificado` al cargar) | La pantalla de éxito, con el equipo de la consulta, **sin la etiqueta de estado**: el pago puede haber cambiado desde entonces y la consulta no lo da |

### S7 · Panel del capitán (HU-15) · `/inscripcio/gestio/#g=…`

Frases neutras. Solo lectura.

```
┌─────────────────────────────────────┐
│ Panell de l'equip                   │  label Verd bosc
│ Los Rayos                           │  h1 Display
│ Juvenil/sènior                      │
│ ▰ Inscripcions obertes fins al 20/12│  EstatInscripcio
│ ┌─────────────────────────────────┐ │  plano Herba clara
│ │ Equip creat                     │ │  title 800
│ │ Falten 2 jugadors per a arribar │ │
│ │ al mínim de 5.                  │ │
│ │ ▰▰▰▱▱|▱▱▱▱▱▱▱                   │ │  marcador de plazas (aria-hidden)
│ │ 3 de 12 · mínim 5               │ │
│ └─────────────────────────────────┘ │
│ Jugadors                            │  h2
│ 1 pagat · 2 pendents de pagament ·  │
│ 1 pendent de verificació            │
│ ┌─────────────────────────────────┐ │
│ │ Marta García      [pagat]       │ │  fila + etiqueta de estado
│ │ Pau Llinares      [pendent de   │ │
│ │                    pagament]    │ │
│ │ Joan Ferrer       [pendent de   │ │
│ │                    pagament]    │ │
│ │ Laia Soler        [pendent de   │ │
│ │                    verificació] │ │
│ └─────────────────────────────────┘ │
│ «Pendent de verificació» no compta  │
│ fins que el tutor verifica el       │
│ correu.                             │
│                                     │
│ Per a apuntar-se                    │  h2
│ (enlace de invitación y código,     │  misma pieza que S2
│  Copiar y Compartir)                │
│                                     │
│ ┌ 🔒 Enllaç privat ───────────────┐ │  aviso Pedra
│ │ Aquest panell és només per a    │ │
│ │ qui ha creat l'equip. Al grup,  │ │
│ │ cal passar l'enllaç d'invitació │ │
│ │ o el codi.                      │ │
│ └─────────────────────────────────┘ │
│ Per a canviar el nom o donar de     │
│ baixa un jugador, cal escriure a    │
│ Montca. [ WhatsApp ]                │  secundario verde
└─────────────────────────────────────┘
```

- **Estado del equipo primero:** es lo que viene a mirar. Frases según el estado: `creat` → «Falten N jugadors per a arribar al mínim de 5»; `inscrit` → título «Equip inscrit» (ES «Equipo inscrito») y «Queden N places de 12»; `complet` → «Equip complet».
- **Marcador de plazas:** una fila de rectángulos, uno por plaza del máximo (10 o 12), rellenos en Verd bosc los jugadores que cuentan y con borde `linea` los libres, con una separación después del 5.º que marca el mínimo. Son marcas de pintura en fila, de la misma forma que el resto de la web. Es decorativo (`aria-hidden`): el texto de debajo dice lo mismo. A 360 px caben 12 de 18 px con 4 px de separación.
- **Lista:** solo nombre y estado (FR-074). Las etiquetas de estado de §6. Orden: el que devuelve la API.
- **Sin acciones** salvo copiar, compartir y el contacto. No hay casillas ni botones que parezcan editables.
- El panel **no se puede compartir** (D3): no lleva botón de compartir de sí mismo.

| Estado | Qué se ve |
|---|---|
| Carga | «Carregant l'equip…» con el espacio reservado |
| Sin jugadores (juvenil/sénior no pasa: el capitán ya cuenta) | Infantil/cadete recién creado: «Encara no s'hi ha apuntat ningú. El capità també s'ha d'inscriure: ho fa el seu tutor amb l'enllaç d'invitació.» |
| Cerradas | La línea de estado dice «Inscripcions tancades»; el bloque de compartir se sustituye por «Ja no s'hi pot apuntar ningú». La lista sigue |
| Completo | «Equip complet», marcador lleno; el bloque de compartir se quita |
| Enlace no válido | Pantalla de estado: «Aquest enllaç no funciona» y el formulario de recuperar el enlace (del portal; bajo el campo del correo, «El correu amb què es va crear l'equip», ES «El correo con el que se creó el equipo») |
| Servicio caído | Pantalla de estado con «Tornar a provar» |

### S8 · Panel de webmaster (HU-12, HU-16, HU-17, HU-18) · `/admin/`

Frases neutras. Móvil primero también: se usa con la app del banco al lado. Sin cabecera ni barra inferior de la web pública (no es una página del público); con su propia barra superior y `noindex`.

**Entrar** (verificación en dos pasos obligatoria, FR-109): primero correo, contraseña y «Entrar» (teja); después, en la misma pantalla, el código de 6 cifras de la aplicación de autenticación (`CampoCodigo` con `one-time-code`) y «Verificar». **La primera vez** sale antes el alta: «Cal activar la verificació en dos passos», el código QR, la clave para escribirla a mano y el campo del primer código. Código malo: «El codi no és correcte». Límite (5 en 10 min): «Massa intents seguits. Cal esperar 8 minuts.» Sin el segundo paso no se ve nada del panel. Error único: «El correu o la contrasenya no són correctes». Sesión caducada (401): vuelve a esta pantalla con «La sessió ha caducat. Cal tornar a entrar.» Usuario sin permiso (403): «Aquest usuari no té accés al panell.»

```
┌─────────────────────────────────────┐
│ Inscripcions · Torneig de Nadal     │  barra propia + [Eixir] señal
├─────────────────────────────────────┤
│ ┌ ⓘ 3 correus no s'han pogut ─────┐ │  aviso Pedra (solo si hay)
│ │   enviar  [Revisar]             │ │
│ └─────────────────────────────────┘ │
│ ▰ Inscripcions obertes fins al 20/12│
│   a les 23:59                       │
│ [ Tancar les inscripcions ]         │  señal
│                                     │
│ [ Cerca jugador o equip       ]     │  type=search
│ Mostrar:                            │  radios de formulario, se parten
│ (•)Tots ( )Creats ( )Inscrits       │
│ ( )Complets ( )Pendents de pagament │
│                                     │
│ Infantil/cadet · 5 de 8 equips      │  h2
│ ┌─────────────────────────────────┐ │
│ │ ▸ Los Rayos        [inscrit]    │ │  fila de equipo (disclosure)
│ │   7 jugadors (5–10) · 4 pagats  │ │
│ ├─────────────────────────────────┤ │
│ │ ▸ Les Cabres       [creat]      │ │  destacado si están cerradas:
│ │   3 jugadors (5–10) · 1 pagat   │ │  plano Pedra + «No arriba al
│ │                                 │ │  mínim i les inscripcions estan
│ │                                 │ │  tancades»
│ └─────────────────────────────────┘ │
│ Juvenil/sènior · 6 de 6 equips      │
│ …                                   │
│ Esborrat de dades                   │  h2, al final
│ (avisos de borrado)                 │
└─────────────────────────────────────┘
```

**Equipo desplegado:**

```
│ ▾ Los Rayos        [inscrit]        │
│   7 jugadors (5–10) · 4 pagats      │
│   ┌───────────────────────────────┐ │
│   │ Marta García  capitana        │ │
│   │ [pagat]          [✓] Pagat    │ │  casilla de 44 px
│   │ [ Veure dades ]               │ │  señal, 44 px
│   ├───────────────────────────────┤ │
│   │ Pau Llinares                  │ │
│   │ [pendent de pagament] [ ]Pagat│ │
│   ├───────────────────────────────┤ │
│   │ Laia Soler                    │ │
│   │ [pendent de verificació]      │ │
│   │ No es pot marcar fins que el  │ │  sin casilla
│   │ tutor verifique.              │ │
│   └───────────────────────────────┘ │
│   [ Canviar el nom ] [ Esborrar l'equip ] │  señal, se parten a 360
```

**Marcar el pago (FR-066, SC-014):**

- Buscar por el concepto («Los Rayos - Marta García»): la búsqueda acepta el concepto entero o una parte y **despliega solo los equipos con coincidencias**, con el jugador resaltado (texto en peso 800, no solo color).
- **Primera vez que se marca un jugador** (sale C6 o C7): la fila pide confirmar en línea: «Marcar Marta García com a pagada? S'enviarà la confirmació per correu. [Confirmar] [Cancel·lar]». Así una casilla tocada por error no manda un correo a quien no ha pagado. Después de la primera vez, marcar y desmarcar es directo (ya no sale correo). Ver O5.
- Mientras se guarda: «Desant…» en la fila; después, «Pagat» y la etiqueta cambia. Si falla, la casilla vuelve a como estaba y la fila dice «No s'ha pogut desar. Cal tornar-ho a provar.»
- Con las inscripciones cerradas se marca igual (FR-071).

**Contactar con quien no ha pagado** (filtro «Pendents de pagament», FR-065): cada jugador lleva debajo el contacto, con su origen: «Tutor: 600 000 000 · maria@…» o «600 000 000 · pau@…». El teléfono es un enlace `tel:` y el correo `mailto:`, de 44 px de alto. El contacto **solo** sale con este filtro.

**Detalle de un jugador** (`/api/admin/jugador`, FR-089, FR-090): «Veure dades» abre un panel (en el móvil, a pantalla completa; en escritorio, un diálogo de 32rem) con `<dialog>`: foco dentro, Escape y «Tancar» lo cierran y devuelven el foco. Es la única capa flotante del panel, así que lleva la sombra de panel del sistema. Orden: datos del jugador, del tutor (con DNI), contactos de emergencia y, si existen, **«Dades de salut · confidencials»** en un bloque aparte. Al final, «Treure de l'equip» (señal) con confirmación.

**Acciones que borran** (sacar jugador, borrar equipo): sin color de peligro (no existe). Se distinguen por la palabra («Esborrar», «Treure»), por el icono y por la **confirmación en línea** que dice qué se pierde: «Treure Pau Llinares de Los Rayos? S'esborraran les seues dades i no es pot desfer. [Treure] [Cancel·lar]».

**Canviar el nom:** el nombre se convierte en campo con «Desar» y «Cancel·lar»; errores `nombre_repetido` y `nombre_ofensivo` en el campo, con las frases de S1.

**Abrir y cerrar (HU-16):**

- «Tancar les inscripcions» pide confirmar: «Ningú no podrà crear equips ni inscriure's. Els pagaments es poden continuar marcant. [Tancar] [Cancel·lar]».
- «Obrir les inscripcions», si el cierre aún no ha pasado, también pide confirmar (aprobado el 05/12/2026): «Es podran crear equips i inscriure's fins al {fecha}. [Obrir] [Cancel·lar]» / «Se podrán crear equipos e inscribirse hasta el {fecha}. [Abrir] [Cancelar]», con `{fecha}` como en la línea de estado («20 de desembre»). Si el cierre ya ha pasado, el formulario de la fecha nueva hace de confirmación.
- **Sin IBAN configurado** (`ibanConfigurado: false`, FR-060): «Obrir les inscripcions» sale desactivado y, debajo, en un aviso Pedra: «No es poden obrir les inscripcions: falta el compte bancari (IBAN) per als correus de pagament. Cal configurar-lo a Netlify.» Si se llega a pulsar igual (`iban_no_configurado`), la misma frase en la fila. Cerrar sigue disponible.
- Con las inscripciones cerradas, la línea dice «Inscripcions tancades» (y «a mà» si `cerradaAMano`) y el botón es «Obrir les inscripcions». Si ya pasó el cierre, abrir pide fecha y hora nuevas (tres campos de fecha y uno de hora, hora de Madrid), encabezados por «Nova data de tancament», con la hora rotulada «Hora (de Madrid, per exemple 23:59)»; al abrir, el aviso «Inscripcions obertes»; con una fecha pasada: «La data de tancament ha de ser posterior a ara».

**Sin permiso de imagen (FR-108):** al final del panel, antes del borrado, un bloque «Sense permís d'imatge» con un recuento («4 jugadors») y «Veure la llista», que despliega una lista de dos columnas, **nombre y equipo**, ordenada por equipo, y nada más (ni categoría, ni contacto, ni estado). Una línea explica para qué es: «Per a passar-la a qui porta les xarxes socials.» Sin jugadores: «Tots els jugadors inscrits han donat permís d'imatge.»

**Correos fallidos (FR-072):** «Revisar» despliega la lista (tipo de correo y cuándo falló) con «Reenviar» en cada uno. Los C2 no tienen botón: «El tutor ha de demanar un codi nou des de la pàgina de verificació.»

**Frases de espera y de fallo** (aprobadas al construir el panel):

| Caso | Valencià | Castellano |
|---|---|---|
| «Entrar» mientras envía | «Entrant…» | «Entrando…» |
| Fallo del servidor al entrar | «No s'ha pogut entrar. Cal tornar-ho a provar.» | «No se ha podido entrar. Hay que volver a intentarlo.» |
| Fallo al salir | «No s'ha pogut eixir. Cal tornar-ho a provar.» | «No se ha podido salir. Hay que volver a intentarlo.» |
| Fallo al cargar la lista sin permiso de imagen, los correos fallidos o un detalle | «No s'han pogut carregar les dades. Cal tornar-ho a provar.» | «No se han podido cargar los datos. Hay que volver a intentarlo.» |
| Panel sin JavaScript | «Cal activar JavaScript per a usar el panell.» | «Hay que activar JavaScript para usar el panel.» |

**Borrado por plazos (HU-18):** una fila por tipo al final del panel.

```
│ Esborrar les dades d'inscripció     │
│ Disponible a partir del 03/04/2027. │  antes: botón desactivado + motivo
│ [ Esborrar … ] (desactivat)         │
```

Cuando llega la fecha, la fila pasa arriba del todo como aviso Pedra. Al pulsar «Esborrar»:

```
│ ┌ Esborrar les dades d'inscripció ┐ │
│ │ S'esborraran: equips, jugadors, │ │
│ │ tutors, contactes d'emergència, │ │
│ │ dades de salut, pagaments, les  │ │
│ │ caselles acceptades pels adults │ │
│ │ i la llista de qui no pot eixir │ │
│ │ en fotos.                       │ │
│ │ Es conserven: els registres     │ │
│ │ d'autorització, els permisos    │ │
│ │ d'imatge vigents, la llista de  │ │
│ │ persones que volen rebre        │ │
│ │ informació de futures           │ │
│ │ activitats i el registre        │ │
│ │ d'administració del torneig.    │ │
│ │ No es pot desfer. Cal esborrar  │ │
│ │ també les exportacions fetes    │ │
│ │ fora de la web.                 │ │
│ │ Per a confirmar, cal escriure:  │ │
│ │ Torneig de Nadal                │ │
│ │ [                         ]     │ │
│ │ [ Esborrar definitivament ]     │ │  activo solo si coincide exacto
│ └─────────────────────────────────┘ │
```

Mismo patrón para «Esborrar els registres d'autorització» (03/01/2028) con su lista.

**Frases del borrado** (aprobadas el 05/12/2026):

| Caso | Valencià | Castellano |
|---|---|---|
| Botón de la fila | Esborrar… | Borrar… |
| Fila hecha | Fet el {fecha}. | Hecho el {fecha}. |
| Fila hecha, sin fecha (inscripciones, ya borrados los registros) | Ja està fet. | Ya está hecho. |
| Inscripciones: se borra | S'esborraran: equips, jugadors, tutors, contactes d'emergència, dades de salut, pagaments, les caselles acceptades pels adults i la llista de qui no pot eixir en fotos. | Se borrarán: equipos, jugadores, tutores, contactos de emergencia, datos de salud, pagos, las casillas aceptadas por los adultos y la lista de quién no puede salir en fotos. |
| Inscripciones: se conserva | Es conserven: els registres d'autorització, els permisos d'imatge vigents, la llista de persones que volen rebre informació de futures activitats i el registre d'administració del torneig. | Se conservan: los registros de autorización, los permisos de imagen vigentes, la lista de personas que quieren recibir información de futuras actividades y el registro de administración del torneo. |
| Antes de confirmar | No es pot desfer. Cal esborrar també les exportacions fetes fora de la web. | No se puede deshacer. Hay que borrar también las exportaciones hechas fuera de la web. |
| Nombre del torneo | Per a confirmar, cal escriure: {nombre} | Para confirmar, hay que escribir: {nombre} |
| Botón de confirmar | Esborrar definitivament | Borrar definitivamente |
| Registros: se borra | S'esborraran: els registres d'autorització (amb les dades de la verificació del correu) i el registre d'administració del torneig. | Se borrarán: los registros de autorización (con los datos de la verificación del correo) y el registro de administración del torneo. |
| Registros: se conserva | Es conserven: els permisos d'imatge vigents, la llista de persones que volen rebre informació de futures activitats i l'anotació d'aquest esborrat. | Se conservan: los permisos de imagen vigentes, la lista de personas que quieren recibir información de futuras actividades y la anotación de este borrado. |
| Anuncio, inscripciones | S'han esborrat les dades d'inscripció. | Se han borrado los datos de inscripción. |
| Anuncio, registros | S'han esborrat els registres d'autorització. | Se han borrado los registros de autorización. |
| `inscripciones_sin_borrar` | Primer cal esborrar les dades d'inscripció. | Primero hay que borrar los datos de inscripción. |
| `plazo_no_cumplido` | Encara no es pot esborrar. Disponible a partir del {fecha}. | Todavía no se puede borrar. Disponible a partir del {fecha}. |
| `confirmacion_incorrecta` | El nom no coincideix. Cal escriure'l tal com apareix. | El nombre no coincide. Hay que escribirlo tal como aparece. |

Una fila hecha enseña la fecha del borrado, queda abajo con el botón desactivado y no vuelve a salir como aviso. El correo de aviso va solo en valenciano: «Des del {fecha} es pot usar el botó «{boton}» del panell.» y «Cal esborrar també les exportacions fetes fora de la web (fulls de càlcul, llistes per a l'asseguradora…).», donde `{boton}` es el título de la fila.

| Estado | Qué se ve |
|---|---|
| Carga | «Carregant les inscripcions…» con la estructura reservada |
| Sin equipos en una categoría | «Encara no hi ha cap equip en aquesta categoria.» |
| Búsqueda sin resultados | «Cap equip ni jugador coincideix amb «Rayo».» y «Esborrar la cerca» |
| Filtro sin resultados | «Cap equip en aquest estat.» |
| Error al cargar | Pantalla de estado con «Tornar a provar» |
| Error en una acción | En la fila o el panel de la acción; lo demás no cambia |
| Éxito de una acción | La fila se actualiza con lo que devuelve la API y un `role="status"` lo anuncia («Pagament desat», «Nom canviat») |

### Pieza 9 · Botón de crear equipo por categoría en la página del torneo (HU-19 crit. 2)

Cambia `PlazasPorCategoria.astro` de la 001 (zona de Pablo) y es la misma pieza del portal.

- Dentro de cada bloque de categoría, debajo de «N de M equips»: **botón secundario (verde)** a todo el ancho del bloque, con texto visible «Crear un equip» y nombre accesible con la categoría («Crear un equip infantil/cadet»), porque hay dos iguales en la página.
- Lleva a `crear-equip/?categoria=<id>`. Es un enlace normal: funciona sin JavaScript.
- **No sale** con la categoría «Completa», con las inscripciones en «pròximament» o «tancades», ni sin dirección de inscripción. Con la fuente `ninguna` no sale el bloque entero (como ya hace la 001).
- Con error al cargar las plazas, el botón **sí sale** según el estado de la página: el servidor rechaza si la categoría está llena.
- El segundo «Inscriure's» (teja) se queda debajo de los bloques, como en la 001. La regla Paint Mark se cumple: una sola acción en teja, repetida.

### Pieza 10 · Plantilla común de los correos C1 a C8

Read. Estructura y jerarquía; el texto va en `textos-correos.ts`. Vosté.

**Reglas de la plantilla:**

- Una columna de 600 px como máximo, que se estrecha en el móvil. HTML con tablas y estilos en línea, y **versión en texto plano** con el mismo orden.
- **Sin imágenes** (correos.md): la marca es texto («Montca Actiu · Torneig de Nadal»). Tipografía Overpass con alternativa Arial/Helvetica, porque los programas de correo no cargan la web font.
- Colores del sistema: fondo Boira, bloques Herba clara o Pedra, texto Tinta, títulos Verd bosc, el botón en Teula con texto blanco. Se comprueba que en modo oscuro (programas que invierten colores) el texto sigue legible.
- **Una acción principal por correo** como botón (enlace con forma de botón, de 44 px de alto), y las demás como enlaces de texto con la dirección completa debajo, por si el botón no se pinta.
- **El código nunca en el asunto ni en el texto de vista previa**: sale en la pantalla bloqueada del móvil.
- Nunca una fecha límite de pago. El seguimiento de aperturas y clics de Brevo está en modo anónimo, sin asociarse a cada destinatario: en el plan gratuito no se puede quitar y se acepta (research R6).

**Rótulo y valor** (bloque clave y detalles de todos los correos, 04/12/2026):

- Cada dato en **una línea**: el rótulo en negrita seguido de «:» y, a continuación, el valor **sin negrita**. Ejemplo: «**Mètode:** Transferència bancària».
- Rótulo y valor con el **mismo tamaño**, el del texto normal (16 px). Sin colores ni tamaños nuevos.
- Si el valor es una dirección (el enlace de invitación de C1), se puede pulsar y va en Verd bosc subrayado.
- El valor se puede seleccionar entero sin arrastrar el rótulo (`user-select: all`, donde el programa de correo lo respete). Los valores largos se parten en el móvil.
- En texto plano, «Rótulo: valor», una línea por dato.
- Solo va en grande (20 px, negrita) un dato **sin rótulo**: el código de C2.
- La lista de casillas de C6 y C7 no cambia.

**Orden de bloques (de arriba abajo):**

```
┌───────────────────────────────┐
│ (vista previa oculta: frase   │  1 · texto de vista previa
│  que resume, sin códigos)     │
│ Montca Actiu · Torneig de     │  2 · marca en texto, Label
│ Nadal                         │
│ Equip creat: Los Rayos        │  3 · título: qué ha pasado
│ Una frase de contexto.        │
│ ┌───────────────────────────┐ │  4 · bloque clave (Herba clara):
│ │ Codi de l’equip: 048 213  │ │      lo único que hay que buscar
│ │ Enllaç d’invitació: https…│ │      (en C1, código y enlace)
│ └───────────────────────────┘ │
│ [   Acció principal   ]       │  5 · botón teja (uno)
│ Equip: Los Rayos              │  6 · detalles («Rótulo: valor»)
│ Categoria: Juvenil/sènior     │
│ Què passa ara                 │  7 · siguientes pasos (lista corta)
│ 1 … 2 …                       │
│ ┌ Avís ─────────────────────┐ │  8 · aviso (Pedra), si lo hay
│ └───────────────────────────┘ │
│ ───────────────────────────── │
│ Rep aquest correu perquè …    │  9 · pie: por qué lo recibe,
│ Contacte · Política de        │      contacto (responder),
│ privacitat                    │      política
└───────────────────────────────┘
```

| Correo | Título | Bloque clave | Acción principal | Aviso |
|---|---|---|---|---|
| C1 juvenil/sénior | Equip creat: [nom] | Código y enlace de invitación | — (enlace de texto al panel; el de invitación va en el bloque clave) | Panel privado: no pasarlo al grupo. Recordatorio de que el pago llega en otro correo (C4) |
| C1 infantil/cadete | Equip creat: [nom] | Código y enlace de invitación | **Inscriure el capità** (formulario del tutor) | El capitán aún no está inscrito. Panel privado |
| C2 | Codi de verificació | Código en grande | — (enlace «Tornar a la verificació») | Caduca en 30 min; si no lo ha pedido, ignorar |
| C3 | Falta verificar la inscripció | «Esborrat previst» / «Borrado previsto»: fecha y hora del borrado | **Verificar ara** | Se borra a las 48 h |
| C4 / C5 | Com pagar la inscripció | «Mètode», «Import», «IBAN» y «Concepte» exacto, cada dato en una línea («Rótulo: valor») y fácil de seleccionar | — | La plaza es válida cuando Montca confirma el pago; llegará un correo. **Sin fecha límite** |
| C6 | Inscripció confirmada | Justificante: equipo, categoría, menor, «Naixement», «Data i hora de l'autorització» (con zona), «Correu verificat», «Versió de la política de privacitat» | — | — (tras el bloque, cada autorización con «Acceptada» o «No acceptada» y su **texto completo**, del registro) |
| C7 | Inscripció confirmada | Equipo, categoría, «Dates» y «Lloc» del torneo | — | «Acceptada» y el **título corto** de cada casilla aceptada (normas, aptitud, protección de datos y las opcionales marcadas) |
| C8 | Enllaç del panell de l'equip | — | **Obrir el panell** | Privado: no pasarlo al grupo |
| Aviso de borrado (webmasters) | Ja es poden esborrar [tipus de dades] | Qué botón del panel toca y desde cuándo | **Obrir el panell** | Borrar también las exportaciones fuera de la web |

En C3 el nombre del menor va solo en los detalles, nunca en el asunto: como en C2, el correo del tutor puede estar mal escrito.

En C6 tampoco hay ningún dato del menor en el asunto ni en la vista previa, aunque el correo ya esté verificado: se ven en la pantalla bloqueada. La vista previa es el motivo del pie.

En C6 el estado de cada autorización va con su palabra («Acceptada», «No acceptada») y no con una marca de color ni un ✓ solo.

---

## 5. Accesibilidad y móvil (comprobación al construir)

- 360 px sin desplazamiento horizontal en todas las pantallas: los enlaces largos se parten (`overflow-wrap: anywhere`), los grupos de botones se apilan y las tablas (explicación de S1) son de dos columnas.
- Recorrido completo solo con teclado, en el orden visual. Al cambiar de estado (variante de S1, pantallas de estado, resumen de errores) el foco va al título o al resumen.
- Anuncios con `role="status"` (copiado, A4, reenvío, acciones del panel) y `role="alert"` solo para el resumen de errores.
- Zonas pulsables de 44 px (casillas, radios, copiar, filas del panel). Botones de envío de 48 px, como «Inscriure's».
- Sin animaciones nuevas. Lo único que cambia es el color de `hover` y pulsado (`--duracion-base`) del sistema. El despliegue de los tramos opcionales y de las filas del panel no anima la altura.
- Con zoom del 200 % el formulario sigue en una columna y nada se tapa con la cabecera fija ni con la barra inferior.

## 6. Componentes

**Se reutilizan:** `BaseLayout`, `Cabecera`, `Pie`, `BarraInferior`, `EnlaceVolver`, `Icono`, los botones del sistema (primario, inscripción, secundario y señal), `EstatInscripcio`, `PlazasPorCategoria` (con el botón nuevo), la marca de pintura, el plano Pedra de los avisos y el punto CSS de la Floating Dot Rule.

**Iconos nuevos** (trazo de 2 px, 24 px, como los demás): copiar, compartir, aviso (información), error, correcto y candado (enlace privado).

**Nuevos** (zona de Pablo; los textos salen de los diccionarios de Saúl):

| Componente | Para qué | Dónde |
|---|---|---|
| `CampoTexto` | Etiqueta, ayuda, error y campo, con los atributos de §2 | Todos los formularios |
| `CampoFecha` | Día, mes y año en tres campos numéricos y un solo error | S1, S4, S5, panel (reabrir) |
| `CampoCodigo` | 6 cifras con espacios, teclado numérico; variante `one-time-code` | S3, S6, portal (recuperar) |
| `GrupoOpciones` | Radios de 44 px en `fieldset` | S5 (relación), panel (filtro) |
| `TramoFormulario` | `fieldset` con marca de tramo numerada | S1, S4, S5 |
| `DesplegableOpcional` | «Afegir…» con `aria-expanded`, contador de campos y «Llevar/Esborrar» | S5 (segundo contacto, salud) |
| `CasillaLegal` | Título, texto literal, asterisco si es obligatoria, error y enlace en pestaña nueva | S1, S4, S5 |
| `RecuadroInformativo` | La capa de `capas-formularios.md` entera | S1, S4, S5 |
| `ResumenErrores` | Lista de errores con enlaces, recibe el foco | Todos los formularios |
| `AvisoFormulario` | Aviso Pedra con icono: información, error de envío o correo no enviado | Todas |
| `BotonEnviar` | Teja con estado ocupado, sin rueda | Todos los formularios |
| `PantallaEstado` | Icono, `h1`, frase y acción para bloqueo, error, caducado y éxito | Todas |
| `BloqueCompartir` | Enlace de invitación y código con Copiar y Compartir (Web Share) | S2, S7 |
| `EtiquetaEstado` | Estado de jugador o de equipo en texto, con plano y marca | S4, S6, S7, panel |
| `MarcadorPlazasEquipo` | Fila de marcas con el mínimo señalado (decorativo) | S7 |
| Panel: `BarraPanel`, `FiltroEquipos`, `FilaEquipo`, `FilaJugador`, `ConfirmacionEnLinea`, `DialogoJugador`, `FilaBorrado`, `ConfirmacionPorNombre` | Piezas del panel de webmaster | S8 |
| Plantilla de correo | Estructura de §4, pieza 10 (zona de Saúl: `correo/plantillas.ts`) | C1 a C8 |

**Etiqueta de estado** (texto siempre; plano y marca como ayuda):

| Estado | Plano | Marca |
|---|---|---|
| `pagat` | Herba clara | Rectángulo relleno Verd bosc |
| `pendent de pagament` | Pedra | Rectángulo con borde Verd bosc |
| `pendent de verificació` | Boira con borde `linea` | Sin marca |
| Equipo `creat` / `inscrit` / `complet` | Boira con borde `linea` / Herba clara / Herba clara | Sin marca / borde / relleno |

Texto en Label (0.875rem, 600) y Tinta: así el contraste es de más de 10:1 en los tres planos.

`DESIGN.md` se actualiza con `/impeccable document` **al terminar la implementación** (componentes de formulario, etiquetas de estado, panel y correo), no antes, como en la 001.

## 7. Restricciones que no se pueden inventar al construir

- Ningún texto escrito en los componentes: diccionarios `{ ca, es }` o textos generados de `docs/legal/` (constitución II, FR-093).
- Los textos de las casillas y de los recuadros, **literales**; sin ellos el formulario no se publica (FR-098, FR-099).
- Importe, límites, fechas y años de las categorías: de los datos del evento. El IBAN solo en los correos y desde la configuración. **Ninguna fecha límite de pago** en ninguna pantalla ni correo.
- Ningún nombre de equipo ni dato personal en el HTML publicado: el nombre del equipo llega con la respuesta de la API, en la página de quien tiene el enlace (FR-088).
- Nada guardado en el navegador con datos de las inscripciones.
- Zonas de 44 px, foco visible, 360 px y escritorio, solo teclado y estado por el texto.

## 8. Puntos abiertos (para `/speckit-tasks` o para Montca)

| # | Punto | Por qué importa | Propuesta |
|---|---|---|---|
| O1 | ~~Dos casillas casi iguales de privacidad~~ | — | **Decidido (28/11/2026):** una sola casilla, la de `consentimientos.md` (A3 / `proteccion-datos-adulto-v1`). El recuadro de `capas-formularios.md` queda solo informativo. Crear equipo infantil/cadete conserva «He llegit la política de privacitat» porque no tiene otra. Cambiados FR-043, la API (`privacidadLeida` solo en ese formulario) y `capas-formularios.md` |
| O2 | ~~Errata en el correo del tutor~~ | — | **Decidido (28/11/2026):** un pendiente no cuenta para el jugador único ni para los límites, y un envío nuevo del mismo menor (nombre normalizado y fecha de nacimiento) lo sustituye. S6 lleva el bloque «S'ha equivocat de correu?». Ver FR-103, HU-09 crit. 12, `inscribir_menor` y `data-model.md` |
| O3 | ~~S6 no sabe al cargar si el enlace sigue vivo~~ | — | **Decidido (29/11/2026):** `POST /api/inscripciones/menor/estado` devuelve solo el estado (`pendiente`, `caducado`, `sustituido`, `verificado`) y el nombre y la categoría del equipo, con el límite de 10 por 10 min por IP. S6 lo consulta al cargar y «S'ha equivocat de correu?» lleva a S5 del mismo equipo con `#r=`. Ver FR-104, `api-publica.md` y `verificacion_cerrada` en `data-model.md` |
| O4 | ~~Sin color de error en el sistema~~ | — | **Decidido (14/12/2026):** icono, peso 600 y plano Pedra, sin color propio (opción A del audit T201, #185). El rojo (opción B) se puede replantear después del cierre de inscripciones. Ver la [decisión](../../docs/decisiones.md#4-forma-de-trabajar) |
| O5 | **Confirmar el primer pago** antes de enviar C6/C7 | Evita mandar una confirmación a quien no ha pagado, a cambio de un toque más | Comprobar en el quickstart que se sigue cumpliendo SC-014 (menos de 30 s) |
| O6 | **Panel de webmaster sin la cabecera pública** | No es una página del público y gana espacio en el móvil | Una variante de `BaseLayout` sin navegación pública; Pablo decide si es variante o *layout* aparte |
| O7 | **Enlace a las normas** (`/ruta-de-las-normas`) en la casilla de normas | La casilla no puede publicarse con un enlace roto | Ya está como pendiente en `consentimientos.md`: la ruta real de la página del torneo |
