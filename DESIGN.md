---
name: Montca Actiu
description: La web de las actividades de Montca en la Serra de Mariola, señalizada como un sendero.
colors:
  boira: "#f1f6ef"
  herba-clara: "#dff3d7"
  pedra: "#f3e6c8"
  verd-prat: "#99b561"
  verd-fulla: "#527742"
  verd-bosc: "#375639"
  tinta: "#1f3324"
  teula: "#9c5530"
  teula-fosca: "#743d21"
  teula-clara: "#f0b890"
  groc-sender: "#ddb03c"
  blanco: "#ffffff"
  roig-motxilla: "#c42a3c"
  blau-cantimplora: "#2b66b0"
  morat-bruc: "#7b3fa8"
  pell-clara: "#f1c7a1"
  pell-bruna: "#c08457"
  pell-fosca: "#6e432a"
  linea: "rgb(55 86 57 / 0.18)"
  linea-sobre-verde: "rgb(241 246 239 / 0.16)"
  hover-sobre-verde: "rgb(241 246 239 / 0.08)"
typography:
  display:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 1.5rem + 3vw, 3.5rem)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
  numeral:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 2.25rem + 3vw, 4rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 1.25rem + 1vw, 2rem)"
    fontWeight: 800
    lineHeight: 1.15
  marca:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  marca-pie:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
  body:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  nav-escritorio:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
  label:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    letterSpacing: "0.02em"
  label-barra:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    letterSpacing: "0.02em"
rounded:
  senal: "4px"
  boton: "6px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
components:
  button-primary:
    backgroundColor: "{colors.teula}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.boton}"
    padding: "0 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.teula-fosca}"
    textColor: "{colors.blanco}"
  button-secundario:
    backgroundColor: "{colors.verd-bosc}"
    textColor: "{colors.boira}"
    rounded: "{rounded.boton}"
    padding: "0 24px"
    height: "44px"
  button-secundario-hover:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.boira}"
  button-senal:
    backgroundColor: "{colors.boira}"
    textColor: "{colors.verd-bosc}"
    rounded: "{rounded.senal}"
    padding: "0 12px"
    height: "44px"
  button-senal-hover:
    backgroundColor: "{colors.herba-clara}"
  button-inscripcion:
    backgroundColor: "{colors.teula}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.boton}"
    padding: "8px 24px"
    height: "48px"
  button-inscripcion-hover:
    backgroundColor: "{colors.teula-fosca}"
    textColor: "{colors.blanco}"
  tarjeta-evento:
    backgroundColor: "{colors.herba-clara}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "16px"
  tarjeta-evento-abierto:
    backgroundColor: "{colors.pedra}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "16px"
  bloque-categoria:
    backgroundColor: "{colors.herba-clara}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "16px"
  franja-evento:
    backgroundColor: "{colors.verd-bosc}"
    textColor: "{colors.boira}"
    padding: "12px 16px"
  franja-evento-hover:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.boira}"
  nav-cabecera:
    backgroundColor: "{colors.boira}"
    textColor: "{colors.tinta}"
    height: "56px"
  nav-barra-inferior:
    backgroundColor: "{colors.verd-bosc}"
    textColor: "{colors.boira}"
    typography: "{typography.label-barra}"
    height: "64px"
  pie:
    backgroundColor: "{colors.verd-bosc}"
    textColor: "{colors.boira}"
  campo-entrada:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.tinta}"
    typography: "{typography.body}"
    rounded: "{rounded.boton}"
    padding: "8px 12px"
    height: "48px"
  campo-error:
    backgroundColor: "{colors.pedra}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "8px 12px"
  resumen-errores:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "16px"
  aviso-formulario:
    backgroundColor: "{colors.pedra}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "16px"
  button-enviar:
    backgroundColor: "{colors.teula}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.boton}"
    padding: "8px 24px"
    height: "48px"
  button-enviar-ocupado:
    backgroundColor: "{colors.teula-fosca}"
    textColor: "{colors.blanco}"
  button-enviar-desactivado:
    backgroundColor: "transparent"
    textColor: "{colors.tinta}"
  etiqueta-estado:
    backgroundColor: "{colors.boira}"
    textColor: "{colors.tinta}"
    typography: "{typography.label}"
    rounded: "{rounded.senal}"
    padding: "4px 12px"
  etiqueta-estado-confirmado:
    backgroundColor: "{colors.herba-clara}"
    textColor: "{colors.tinta}"
  etiqueta-estado-pendiente-pago:
    backgroundColor: "{colors.pedra}"
    textColor: "{colors.tinta}"
  panel-confirmacion:
    backgroundColor: "{colors.pedra}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.boton}"
    padding: "12px"
---

# Design System: Montca Actiu

> Acordado con Pablo en la B-09 (2026-11-22) y recogido de lo construido con `/impeccable document`. Actualizado el 2026-11-25 con lo construido en C-04 (T047): el tamaño Display y los componentes de eventos; y el mismo día, con el Groc sender de los botones del mapa-menú (B-21). El 2026-11-26, con la escena de entrada del mapa (B-22). El 2026-12-14, con los formularios, las etiquetas de estado, el panel y los correos de las inscripciones (T204). Los colores salen medidos de la ilustración `src/assets/mapa/mapa-mariola.webp`. Los tokens del frontmatter son las variables CSS de `src/styles/global.css` (`--color-*`, `--espacio-*`, `--radio-*`): si cambia uno, se cambian los dos. Los detalles que el formato no admite (foco, movimiento, puntos de corte) están en `.impeccable/design.json`.

## Overview

**Creative North Star: "Senda senyalitzada"**

La web funciona como un sendero bien marcado de la Serra de Mariola. Quien llega desde un reel no tiene que pensar por dónde ir: en cada pantalla hay una señal clara que dice "por aquí", y esa señal lleva a apuntarse o a pedir la actividad para un grupo. El menú, la barra inferior y los botones son la señalética del camino. El color teja hace de **marca de pintura**: aparece donde hay que actuar y en ningún otro sitio.

El territorio pone el resto. El fondo es la neblina verde clara del cielo del mapa y los verdes son los de sus bancales, del prado al bosque. La teja sale de los tejados de Cocentaina y la crema, de la piedra de la torre. La interfaz es plana y tranquila, con poca densidad y mucho aire. La ilustración del mapa y las fotos de las actividades se llevan la atención, y la interfaz se limita a orientar.

El tono visual es igual que el de los textos: **cercano pero serio**. Es lo bastante amable para un chaval de 16 años y lo bastante ordenado para que un padre o una profesora confíen.

**Key Characteristics:**

- Móvil primero (375 px); el escritorio amplía, no reordena.
- Una sola señal de acción por pantalla en color teja.
- Superficies planas por planos de color, como los bancales del mapa; casi sin sombras.
- Tipografía de señalética (Overpass): legible a primera vista y con peso en los titulares.
- Zonas táctiles de al menos 44 px y foco siempre visible.

## Colors

Paleta medida sobre la ilustración del mapa. Verdes de bancal en una base de neblina, con teja como única nota cálida de acción.

### Primary

- **Teula de Cocentaina** (#9c5530): botones de acción (Apunta't, Reserva, Demana pressupost), marca de pintura de la página actual en el menú y anillo de foco sobre fondos claros. Es el tono de los tejados del mapa (#ae7349) oscurecido para que el texto blanco encima llegue a 5.6:1. Sobre la neblina mide 5.1:1, así que también sirve como color de enlace.
- **Teula fosca** (#743d21): estado `hover` y `active` de los botones teja (blanco encima: 8.6:1). Se distingue de la teula 1.54:1, y el `hover` además subraya el texto del botón, así que el cambio no depende solo del color.
- **Teula clara** (#f0b890): la marca de pintura y el anillo de foco **sobre fondos verde bosque**, donde la teja normal no se ve (1.5:1). Sobre verde bosque mide 4.7:1. Es el color de la marca, la flecha y el foco de la franja de evento de la portada.

### Secondary

- **Verd bosc** (#375639): el verde más presente del mapa (las caras de los bancales). Es el fondo de la barra inferior del móvil y del pie, y el color de los titulares. Blanco o neblina encima: 7.5–8.2:1.
- **Verd fulla** (#527742): iconos, bordes activos y texto grande. Mide 4.7:1 sobre la neblina; no se usa para texto pequeño sobre crema (4.2:1) ni sobre Herba clara (4.4:1): ahí el texto pequeño va en Verd bosc (la marca de la tarjeta de evento).

### Tertiary

- **Pedra de la torre** (#f3e6c8): la crema, sacada de la piedra de la torre (#dcc291) y aclarada. Se usa en superficies cálidas puntuales: tarjetas destacadas, avisos de "Properament", franjas de confianza, el plano de deportes y precio del cartel de un evento y la tarjeta de un evento con las inscripciones abiertas. No es el fondo general.

### Mapa-menú

- **Groc sender** (#ddb03c): los botones del mapa-menú (B-21). Es el amarillo de las marcas de los senderos PR, que se pintan en blanco y amarillo; no sale del mapa, pero está medido sobre él. Es el relleno del punto de cada botón, con anillo Verd bosc (4.05:1 junto al amarillo) y un halo Blanco de 2 px por fuera: sobre las zonas del mapa donde caen los botones el amarillo solo mide 1.1–4.6:1, así que el contraste del borde lo dan el anillo o el halo (3.2:1 como mínimo). También es la marca de sendero (un punto de 10 px con anillo Verd bosc de 2 px) delante del destino en las placas del mapa y del lugar en su viñeta; sobre Boira mide 1.8:1, por eso lleva siempre anillo. Se distingue de la Teula (ΔE00 34.1), de la Teula clara (16.7) y de los torsos de los excursionistas del mapa (Roig motxilla, Blau cantimplora y Morat bruc: ΔE00 48.3 o más). Nunca lleva texto.

### Escena del mapa

Los colores de la escena de entrada (B-22, ver Movimiento → Escena de entrada de la portada). Son la excepción a sacar los colores del mapa: los excursionistas tienen que destacar sobre los verdes, así que llevan colores vivos que no se confunden con las señales de la web. Solo van en `EscenaMapa.astro`; nunca en texto, fondos ni controles. Única excepción: el Roig motxilla en el asterisco de las casillas obligatorias de las inscripciones (`CasillaLegal.astro`), y solo ese uso: un carácter decorativo con `aria-hidden`, a 5,1:1 sobre Boira; lo de «obligatòria» lo da el texto para lectores de pantalla.

- **Roig motxilla** (#c42a3c), **Blau cantimplora** (#2b66b0) y **Morat bruc** (#7b3fa8, el morado del bruc de Mariola): los torsos de los tres excursionistas. Distintos del Groc sender (ΔE00 48.3, 59.2 y 68.8) y de la Teula (17.0, 41.4 y 40.2). El morado sustituye al naranja (#e0621c) que se había pensado en B-21, porque era el más parecido a la teja (15.5) y al amarillo (28.4).
- **Pell clara** (#f1c7a1), **Pell bruna** (#c08457) y **Pell fosca** (#6e432a): las cabezas, una de cada tono, para que se vea a todo el mundo. Llevan un contorno Tinta de 0,6 px para recortarse sobre la ladera.
- Las piernas, el bastón y los tirantes de la mochila van en Tinta; los pájaros, en Verd bosc al 75 %; la brisa, en Blanco, y la boira, en Boira semitransparente.

### Neutral

- **Boira de Mariola** (#f1f6ef): el fondo de toda la web, que es el cielo del mapa. Se elige en lugar de un blanco o una crema para que la ilustración se funda con la página.
- **Herba clara** (#dff3d7): superficies teñidas, `hover` de los enlaces del menú, separación de bloques sin usar líneas, los bloques de plazas por categoría y las tarjetas de evento sin inscripción abierta.
- **Tinta de bosc** (#1f3324): el texto de cuerpo. Mide 12.3:1 sobre la neblina y 10.9:1 sobre crema.
- **Verd prat** (#99b561): solo decoración (ilustración, detalles gráficos). **Nunca texto ni borde funcional** (2.1:1). También es el fondo del mapa mientras llega la imagen (lo más cercano a la media de lo que se ve del mapa, #8ba477); lleva la misma máscara de bordes y la imagen lo tapa del todo.

### Named Rules

**The Paint Mark Rule.** La teja es la pintura del sendero: marca la acción y el "estás aquí", nada más. Nunca se usa como fondo de una sección, en titulares ni como decoración. Si en una pantalla hay más de dos elementos en teja, uno sobra. Lo que informa no es acción: la marca de la línea de estado de un evento ("Inscripcions obertes…") va en Verd bosc, así la lista de eventos no multiplica la teja con cada evento abierto. Una misma acción repetida en la página (los dos "Inscriure's") cuenta como una sola señal.

**The Dark Ground Rule.** La teula (#9c5530) nunca va sobre Verd bosc ni sobre otro verde oscuro: el contraste se queda en 1.5:1 y la marca desaparece. Sobre fondos verdes oscuros (barra inferior, pie), la marca de pintura y el anillo de foco son siempre Teula clara (#f0b890, 4.7:1).

**The Mist Ground Rule.** El fondo es siempre Boira de Mariola (#f1f6ef), nunca blanco puro ni crema. La crema se reserva para superficies puntuales.

**The Trail Mark Rule.** El Groc sender (#ddb03c) es la marca de sendero del mapa-menú: solo va en el punto de los botones del mapa y en la marca de sendero de sus placas y de su viñeta. Nunca en texto, fondos, botones fuera del mapa, acciones (eso es la teja) ni avisos, y siempre con su anillo Verd bosc, porque solo no llega al contraste ni sobre Boira ni sobre el mapa.

**The Contrast Floor Rule.** El texto pequeño mide al menos 4.5:1 y los iconos, bordes funcionales y anillos de foco, al menos 3:1. Verd prat y la teja original del mapa (#ae7349) no llevan texto.

## Typography

**Display Font:** Overpass (con system-ui, sans-serif)
**Body Font:** Overpass (con system-ui, sans-serif)

**Character:** Overpass viene de la rotulación de las señales de carretera, así que es la voz natural de una web que se lee como un sendero señalizado. Es clara de lejos y en pantallas pequeñas, seria sin ser fría, y su peso 800 da a los titulares la energía que piden Montca Sports y el público joven.

La fuente se sirve desde la propia web con la API de fuentes de Astro (proveedor Fontsource): sin peticiones a Google Fonts y sin datos del visitante enviados fuera. Pesos: 400, 600 y 800.

### Hierarchy

Tamaños pensados para 375 px, que en escritorio crecen con `clamp()`. Display, Numeral y Headline se fijaron con la página del torneo (C-04).

- **Display** (800, `clamp(2.25rem, 1.5rem + 3vw, 3.5rem)`, interlineado 1.05, espaciado -0.01em): el `h1` de la página de un evento y de la sección Eventos. Reservado para los nombres grandes de sección (Montca Sports, Repte 5 Cims) cuando existan.
- **Numeral** (800, `clamp(2.75rem, 2.25rem + 3vw, 4rem)`, interlineado 1, espaciado -0.02em, cifras tabulares): el día y el mes de cada jornada en el cartel de un evento (27·12).
- **Headline** (800, `clamp(1.5rem, 1.25rem + 1vw, 2rem)`, interlineado 1.15, `text-wrap: balance`): los `h2` de las secciones de un evento (Què cal saber, Preguntes freqüents, Places i equips) y el nombre en la tarjeta de evento. Los `h3` de las categorías van a 1.25rem. Todos en Verd bosc.
- **Marca**: el nombre "Montca Actiu" ya no se escribe con texto; lo pone el logo (ver Cabecera y Pie). Los tokens `marca` y `marca-pie` del principio quedan sin uso hasta que se retiren.
- **Title** (600, 1.125rem): enlaces del menú desplegable del móvil; también nombres de actividad en tarjetas y fichas.
- **Body** (400, 1rem, 1.55): texto corrido, con un máximo de 65–70 caracteres por línea.
- **Label** (600, 0.875rem, espaciado 0.02em): selector VAL / CAST, avisos legales y la marca de un evento ("Montca Sports" sobre el nombre). Los enlaces del menú de escritorio van a 0.9375rem y la barra inferior a 0.8125rem. Sin mayúsculas forzadas: los textos en valenciano se leen mejor en minúscula (VAL / CAST son abreviaturas, no mayúsculas forzadas).

### Named Rules

**The Signpost Rule.** Las etiquetas de navegación y los botones dicen a dónde llevan con una o dos palabras (Agenda, Activitats, Apunta't). Si una etiqueta necesita una frase, la señal está mal puesta.

**The 16px Floor Rule.** Ningún texto de lectura baja de 1rem en el móvil, y ninguna etiqueta baja de 0.8125rem.

**The Floating Dot Rule.** El "·" de Overpass se dibuja con un espaciado raro, así que el punto que separa dos datos (27·12, "Montca Sports · Esdeveniment", "Laia · 7") se dibuja con CSS: un cuadrado de 0.14em en `currentColor`, oculto a los lectores de pantalla, con un texto solo para ellos donde hace falta.

## Layout

Móvil primero. Se diseña para 375 px y se amplía:

- **Móvil (base, desde 320 px):** una columna con un margen lateral de 16 px. Cabecera fija arriba (`position: sticky`, 56 px), con la marca, el selector VAL/CAST y el botón de menú; por debajo de 360 px el botón se queda solo con el icono, y si el texto está muy ampliado las acciones bajan a una segunda línea. **Barra fija abajo** (64 px) con Agenda · Activitats · WhatsApp al alcance del pulgar. El `body` reserva ese alto más `env(safe-area-inset-bottom)` para que la barra no tape nada.
- **Tableta (desde 48rem):** el margen lateral pasa a 32 px y el pie se reparte en tres columnas; la barra inferior se mantiene.
- **Escritorio (desde 64rem):** la barra inferior desaparece y sus destinos pasan al menú horizontal de la cabecera, con el botón Reserva en teja a la derecha (como en el wireframe). El contenido se centra con un ancho máximo de 72rem.
- **Página de un evento:** en 375 px el cartel cabe entero en la primera pantalla (marca, título, jornadas, plano de deportes y precio, lugar, estado y botón). Desde 64rem se reparte en dos columnas, el cartel a la izquierda (1.15fr) y la acción a la derecha (1fr), alineadas arriba. Las categorías de plazas y las tarjetas de la lista de eventos van en rejilla de al menos 20rem por columna.

Ritmo de espaciado sobre una base de 8 px (4 px para ajustes finos), con más aire encima de un título que debajo. La densidad es baja: cada bloque de la portada respira como un bancal del mapa.

## Elevation & Depth

La web es plana. La profundidad sale de **planos de color**, igual que en el mapa los bancales se separan por tono y no por sombra: neblina → herba clara → crema → verde bosque. Las barras fijas se separan del contenido con una línea de 1 px en un verde translúcido, no con una sombra.

El menú desplegable del móvil tampoco lleva sombra: ocupa toda la pantalla entre la cabecera y la barra, con fondo Boira, así que no flota sobre nada. La única excepción prevista es el panel de ficha que sube desde abajo en el móvil (otra tarea), que puede llevar una sombra suave hacia arriba para leerse como una capa encima del mapa. Desde las inscripciones, el detalle de un jugador en el panel de webmasters (un `<dialog>`) usa la misma sombra: es la otra capa que flota.

### Named Rules

**The Terrace Rule.** Lo que está más cerca se distingue por el color de su plano, no por una sombra. Las sombras solo aparecen en capas que flotan de verdad (paneles que suben y menús desplegados).

## Shapes

Formas de señal de sendero: rectángulos con esquinas ligeramente suavizadas (4–6 px), nunca píldoras ni círculos en los controles principales. La **marca de pintura** es la forma propia de la web: una franja rectangular corta y gruesa en teja (o teja clara sobre verde), como las marcas pintadas en las rocas de los senderos. Marca la página actual en el menú y en la barra inferior. Los iconos son de trazo, de 24 px, con los extremos redondeados para que hagan juego con Overpass. En el cartel de un evento, una raya Verd bosc de 5 px sobre cada fecha hace de "bancal" del mapa.

## Movimiento

La web se mueve poco y con motivo: cada animación confirma una acción, explica de dónde viene algo o hace legible un cambio de estado. Lo que no tiene un porqué claro se queda quieto. Esta sección sustituye a la antigua regla de "solo 160 ms de color u opacidad" (B-18, 2026-11-25).

**Duraciones** (tres, con nombre; nada pasa de 240 ms, salvo la escena de entrada (ver su apartado)). Salir siempre es más rápido que entrar.
- `--duracion-rapida` · 100 ms: pulsar.
- `--duracion-base` · 160 ms: hover, color, cerrar y el giro del chevron.
- `--duracion-media` · 240 ms: abrir la ficha y el menú, aparición de los picos.
- `--escalon` · 40 ms entre botones del mapa: el último empieza como mucho a los 400 ms (con 8 botones, a los 280 ms).

**Curvas** (dos, y una tercera solo para la escena):
- `--curva-salida`: `cubic-bezier(0.23, 1, 0.32, 1)`, ease-out fuerte. Vale para todo: entrar, salir, hover y pulsar.
- `--curva-panel`: `cubic-bezier(0.32, 0.72, 0, 1)`. Solo para los paneles que se deslizan: la ficha en el móvil y el menú móvil.
- `--curva-escena`: `cubic-bezier(0.37, 0, 0.63, 1)`, ease-in-out suave (seno). Solo para la escena de entrada: los pájaros, que cruzan el cielo, y los excursionistas, que frenan en cada giro del sendero. Arrancan y frenan sin tirón.
- Nunca `ease-in`, nunca `linear` y nunca los `ease` de CSS por defecto en un movimiento.

**Qué se anima.** Todo lo que se mueve usa solo `transform` y `opacity`. **Excepción explícita:** `color` y `background-color` en hover y pulsado, a `--duracion-base`, porque no mueven nada. Prohibido: `transition: all`, `width`, `height`, `margin`, `top`, `left`, `clip-path`, `filter` y sombras. Nada empieza desde `scale(0)`: las entradas parten de `scale(0.95)` y `opacity: 0`.

**Nada en bucle.** Sin animaciones infinitas, sin pulsos, sin autoplay: una animación ocurre y se acaba.

**Contenido e interrupción.** El contenido se ve por defecto; la animación lo añade, no lo esconde (sin JavaScript todo sigue visible). En lo que se pulsa rápido (menú, ficha) se usan transiciones y no keyframes, para que se puedan interrumpir. Los efectos de hover van solo con `@media (hover: hover) and (pointer: fine)`.

**`prefers-reduced-motion: reduce`.** Menos y más suave, no cero: se quitan los desplazamientos, las escalas y el escalonado, y se mantienen los fundidos de opacidad y el color a `--duracion-base`. Con este fin hay tres variables que en movimiento reducido valen `1` y `0` (`--escala-entrada: 0.95`, `--escala-pulsado: 0.97` y `--desplazamiento-panel: 0.5rem`), `--desplazamiento-flecha` (3 px) y `--elevacion-hover` (−2 px, lo que sube un botón del mapa al pasar el ratón), que pasan a `0`, y `--escala-pico-activo` (1.33), que pasa a `1`. `--escalon` también pasa a `0`. Un componente que las usa se queda en un fundido sin escribir una segunda regla; los que mueven algo más (la ficha que sube desde abajo) ofrecen su alternativa aparte.

**Cómo se aplica a cada momento:**

| Momento | ¿Se anima? | Para qué | Cómo |
| --- | --- | --- | --- |
| Aparición del mapa | Sí, una vez por visita | Enseñar que el mapa es interactivo | Los 8 botones brotan de abajo arriba: `opacity` y `scale` desde `--escala-entrada` en `--duracion-media` con `--curva-salida`, y `--escalon` × su orden de retraso (el último, a los 280 ms). Se anima el punto y la placa, no la zona pulsable. Los 5 picos sin botón solo funden `opacity`, todos a la vez cuando empieza el último botón: no son una acción y a 14 px una escala no se ve |
| Botón de destino: hover | Sí, solo con ratón | Feedback | El punto y la placa suben `--elevacion-hover` (2 px) con `translateY`: entran en `--duracion-base` y salen en `--duracion-rapida`, con `--curva-salida`. La zona pulsable de 44 px no se mueve. **Montcabrer no sube**: su punto toca ya el de la Alt de la Reja y subir lo haría taparla más |
| Botón de destino: foco con teclado | No | Acción de teclado: el anillo aparece al instante | — |
| Pico: hover | Sí, solo con ratón | Feedback | `scale` a `--escala-pico-activo` (1.33), `--duracion-base`, `--curva-salida`; la zona pulsable no cambia (antes crecía con `width` y `height`) |
| Pico: foco con teclado | No | Acción de teclado: el anillo aparece al instante | — |
| Pico: pulsar | Sí | Confirmar que la web te ha oído | `scale` a `--escala-pulsado`, `--duracion-rapida`. Multiplica la escala del estado (hover o seleccionado, 1,33 × 0,97 ≈ 1,29; en reposo, 0,97) en vez de sustituirla. Al soltar vuelve en `--duracion-base`, la del hover y la del seleccionado |
| Pico: seleccionado | Sí | Hacer legible el cambio de estado | `scale` y color del anillo, `--duracion-base` |
| Ficha: abrir y cerrar | Sí | Continuidad espacial | Móvil: `translateY` y `opacity` con `--curva-panel`; escritorio: `opacity` y `scale` desde su pico (`transform-origin` en el pico). Abre en `--duracion-media` y cierra en `--duracion-base` |
| Marco del mapa que se desliza | No | El deslizamiento es el dedo del usuario | Solo el aviso "Llisca…" se desvanece (`opacity`, `--duracion-base`) al primer deslizamiento |
| Menú móvil | Sí | El panel sale de la cabecera | `translateY` de `--desplazamiento-panel` y `opacity` con `--curva-panel`; abre en `--duracion-media`, cierra en `--duracion-base` |
| Preguntas frecuentes | Solo el chevron y un fundido | Marcar el estado abierto | `rotate` de 90° en `--duracion-base`; el contenido entra con `opacity`, sin animar la altura |
| Botones | Color y pulsar | Feedback | Color en `--duracion-base`; los principales, además, `scale` a `--escala-pulsado` en `--duracion-rapida` (entrada y salida). **Principal** = botón con fondo sólido (teja o verde) que lleva a apuntarse, a pedir una actividad o a entrar a un apartado: Inscriure's, Reserva (cabecera y menú móvil), el botón de eventos y el de WhatsApp de la portada, Entra de la viñeta, Contacto y WhatsApp flotante. No lo son los botones de icono (Tanca, Menú), los secundarios con borde y los que ya tienen su propia respuesta (botones de destino, franja, cuenta atrás). Solo con `:active`: el teclado (Intro, espacio) no lo activa en enlaces y no encoge nada |
| Flecha de la franja y de la cuenta atrás | Sí, solo con ratón | Reforzar que la banda lleva a otra página | `translateX` de `--desplazamiento-flecha` (3 px) a la derecha al hover, `--duracion-base`, `--curva-salida`; solo con `@media (hover: hover) and (pointer: fine)`. Sin desplazamiento en movimiento reducido |
| Cuenta atrás | No | Ya cambia cada segundo; animar cada dígito sería movimiento constante | — |
| Selector de idioma, enlaces de menú, estado de la franja | Solo el color actual | — | Color en `--duracion-base` |
| Entradas de sección al hacer scroll | No | No tienen porqué | — |
| Carga de página | No, salvo la escena de entrada de la portada | No tiene porqué; la escena da vida al mapa una vez | Ver "Escena de entrada de la portada" |
| Vuelo del mapa a su apartado | Sí, solo al pulsar «Entra» en la viñeta, **también con teclado, a propósito** | Continuidad espacial: de dónde viene la página. Es una navegación ocasional de 240 ms y da la misma orientación a todo el mundo, así que no se salta con Intro (la regla de «sin animación con teclado» es para acciones que se repiten, como el anillo de foco) | View Transition nativa entre páginas (sin `<ClientRouter />` ni librerías). El punto del botón seleccionado vuela hasta una marca invisible al principio del `<h1>` de la página nueva y se funde encima (`--duracion-media`, `--curva-salida`; se funde en el último tramo) mientras la página nueva aparece con un fundido de `--duracion-base`. Cualquier otra navegación, con el mapa o sin él, no se anima. Con movimiento reducido no hay transición; en navegadores sin soporte, navegación normal. Reglas en `global.css`; la lógica que decide si es un vuelo (con la Navigation API, sin guardar nada en el navegador), en `src/lib/vuelo.ts` |

**Cómo se trabaja el movimiento.** Se instalan dos skills de Emil Kowalski en `.claude/skills/`: `animate` y `review-animations`. `/impeccable animate` sirve para **decidir qué se mueve** y `/animate` (Emil) para **construirlo**; `/review-animations` lo revisa, y solo se lanza escribiéndolo. Las recetas de Emil que usan Motion o Base UI no aplican (la web es Astro sin React y sin librerías): se traducen a CSS, `@starting-style` o la API de animaciones del navegador (WAAPI).

### Escena de entrada de la portada

Acordada por Pablo el 26/11 (B-22, `docs/decisiones.md`). Reglas:

- **Empieza cuando el mapa está pintado; si no llega en 4 s, no hay escena.** Un script pequeño (`src/lib/escena-espera.ts`) pone `data-estado` en la escena: `esperando` (sin animaciones y sin excursionistas), `listo` (un fotograma después de `load` de la imagen, o ya completa si estaba en caché: arranca desde cero) u `omitida` (el mapa no llegó en 4 s desde que empezó la carga de la página, o falló: no se arranca tarde y los excursionistas se quedan quietos en su sitio, como con movimiento reducido). Sin JavaScript no hay estado y la escena corre como siempre; con movimiento reducido nunca hay animación. **Los botones no esperan:** son el menú de la web y salen siempre, sobre el fondo Verd prat del mapa.
- Es la única excepción a "nada pasa de 240 ms" y a "la carga de página no se anima". Duración total máxima: 4,9 s desde que carga el mapa, con la boira y la brisa dentro de los primeros 1,6 s; después, todo quieto. El límite viene de WCAG 2.2.2: más de 5 s de movimiento automático obligaría a poner un botón de pausa.
- Orden: boira de 0 a 900 ms (sube un poco y se funde). Botones de la B-19 sin cambios (0 a 520 ms). Brisa: dos ráfagas que empiezan a los 300 y a los 700 ms y duran 600 ms (líneas finas que pasan y se funden). Pájaros en V de 200 a 4.200 ms como mucho (cruzan el cielo despacio, unos 4 s de vuelo, y salen del encuadre). Tres excursionistas que empiezan a los 400 ms y acaban como mucho a los 4,9 s (hasta 4,5 s andando): suben en zigzag por un sendero, cada uno con su desfase y sin cruzarse entre ellos, y se quedan quietos.
- Recorrido de los excursionistas: por la parte del mapa que se ve sin deslizar a 375 px. Pueden pasar entre los botones, pero nunca por encima de un botón, una placa ni un pico, en ningún momento del recorrido; las pruebas lo comprueban tramo a tramo de 320 a 1920 px de pantalla.
- Solo transform y opacity. Nada de filter ni blur: la niebla son capas semitransparentes que se desplazan y se funden.
- Curvas: --curva-salida para la boira y la brisa; --curva-escena (ease-in-out suave, `cubic-bezier(0.37, 0, 0.63, 1)`) para los pájaros y los excursionistas, solo en la escena.
- Capas: toda la escena va entre la imagen del mapa y los botones, con pointer-events: none. Nunca tapa un botón ni una placa; los botones se pueden pulsar desde el primer momento.
- Solo CSS, sin JavaScript: keyframes de una iteración, salvo los pasos de los excursionistas y el aleteo de los pájaros, que se repiten un número fijo de veces y acaban dentro de la escena. Nada en bucle. Si las animaciones no se ejecutan, no hay niebla y los excursionistas están en su posición final.
- Movimiento reducido: sin niebla, brisa ni pájaros; los excursionistas, quietos en su sitio final.
- Se repite en cada carga nueva de la portada (no se guarda nada en el navegador); con "Atrás" (bfcache) no se repite.
- Móvil a 375 px: todo pasa en la parte del mapa que se ve sin deslizar.
- Excursionistas: torso de colores vivos distintos del amarillo (Groc sender) y del teja (Roig motxilla #c42a3c, Blau cantimplora #2b66b0 y Morat bruc #7b3fa8); cabeza en tres tonos de piel (Pell clara #f1c7a1, Pell bruna #c08457 y Pell fosca #6e432a). Detalle en Colors → Escena del mapa.
- Dibujos en SVG hechos aquí, nada de imágenes de terceros, poco peso y sin afectar al LCP del mapa.

**Cómo está hecha** (`src/components/EscenaMapa.astro`, dentro de la capa `.escena` de `MapaMariola.astro`). Las posiciones van en % del recorte del mapa; a 375 px se ve del 55 % al 97 % del ancho.

| Pieza | Dónde | Cuándo y cómo |
| --- | --- | --- |
| Boira | Dos capas a todo el ancho: del 40 % al 95 % del alto (valles) y del 18 % al 58 % (crestas). Elipses `radial-gradient` en Boira, del 70 al 90 % de opacidad | 0–900 ms la baja y 0–750 ms la alta: suben un 6 % de su alto y se funden, con `--curva-salida` |
| Brisa | Tres líneas Blanco de 1,5 px sobre los bancales oscuros del valle: en el 59 %·65 % y en el 57 %·74,5 % (sobre el cielo y la meseta clara no se ven) | 300 y 700 ms, 600 ms cada una: pasan 56 px de izquierda a derecha y se funden, con `--curva-salida` |
| Pájaros | V de cinco en Verd bosc al 75 %, al 18 % del alto: entre el aviso "Llisca…" del móvil y la cresta | 200–4.200 ms con `--curva-escena`: entran fundiéndose y cruzan hasta salir por la derecha, desde el 52 % del ancho (el 30 % desde 64rem); suben 6 px. Cada pájaro aletea 8 veces (`scaleY`, 450 ms cada aleteo, con un desfase de 0 a 200 ms entre pájaros) y después planea; el último aleteo acaba a los 4.000 ms. La capa `.escena` recorta con `overflow: clip` |
| Excursionistas | Un sendero invisible en zigzag (en la imagen no hay sendero dibujado) que sube del valle a la ladera clara del castillo: (70, 77) → (60, 69) → (77, 65) → (71, 57,5) → (89, 56,5) → (86, 53,5). Cada uno recorre su trozo, unos 285–300 px a 896 px de mapa, y se queda en (86, 53,5), (81,7, 56,9) y (72,9, 59,8). Van vistos de espaldas, así que valen para ir a los dos lados | Salen a 400, 650 y 1.250 ms y acaban a los 4.200, 4.550 y 4.500 ms. `--curva-escena` en cada tramo del sendero: frenan en cada giro y el último los deja parados. Un paso de 1,5 px arriba y abajo, 13, 14 y 11 veces, que acaba al llegar. Sendero y tiempos en `src/data/escena-mapa.json` (en % de la imagen, como los picos); el `@keyframes` de cada uno lo genera `src/lib/escena-mapa.ts` en unidades `cqw` y `cqh` de la escena (contenedor de tamaño, que no cambia ninguna medida del mapa). Las pruebas (`destinos-mapa.test.ts`) simulan el paseo cada 20 ms, con el balanceo, con el mapa de 896 a 1088 px (de 320 a 1920 px de pantalla): no pisan botones, placas ni picos, no se solapan entre ellos (queda 3,5 px de hueco como mínimo), se ven sin deslizar a 375 y 320 px y todo acaba antes de los 4,9 s, con el último paso y el último aleteo |

El estado de reposo es el final (boira, brisa y pájaros con `opacity: 0`; excursionistas en su sitio) y las animaciones solo existen dentro de `prefers-reduced-motion: no-preference`, sin `forwards`. Así, la regla de movimiento reducido y la de "si no se ejecutan" se cumplen sin una segunda regla. Las animaciones CSS empiezan cuando se pinta la página: con una conexión muy lenta la escena puede pasar antes de que llegue la imagen del mapa, igual que los botones de la B-19.

## Components

Señales del camino: pocas, claras y siempre en el mismo sitio. Las de navegación viven en `src/components/` y se montan en `src/layouts/BaseLayout.astro`; las de las inscripciones, en `src/components/inscripciones/`.

### Buttons

- **Shape:** rectángulo con esquinas suaves: 6 px en los botones de acción y 4 px en los controles de señal.
- **Primary (teja):** fondo Teula, texto blanco en peso 600, 44 px de alto y 24 px de relleno lateral. Es el botón Reserva de la cabecera y del menú móvil, y será Apunta't y Demana pressupost.
- **Hover / Active:** fondo Teula fosca (#743d21) **y** texto subrayado de 2 px. Transición de color en `--duracion-base` (ver Movimiento), y los botones principales se encogen un poco al pulsar.
- **Secundario (verde):** fondo Verd bosc, texto Boira en peso 600 (7.5:1), 6 px de radio, 44 px de alto y 24 px de relleno lateral. Para acciones que importan pero no son la principal de la pantalla, así que nunca lleva teja. En `hover` y `active` el fondo pasa a Tinta (12.3:1) y el texto se subraya 2 px. Es el botón de WhatsApp.
- **Señal:** fondo transparente sobre Boira, texto Verd bosc en peso 600, borde de 1 px `linea` y 44 px de alto. Son el selector VAL / CAST y el botón Menú. En `hover` y con el menú abierto el fondo pasa a Herba clara.
- **Focus:** contorno de 3 px a 2 px de distancia, en Teula sobre fondos claros y en Teula clara sobre Verd bosc.

### Botón de WhatsApp (escritorio)

- **Qué es:** el botón secundario (verde) con el icono de WhatsApp y la etiqueta "WhatsApp", abajo a la derecha (`BotonWhatsApp.astro`). Abre `wa.me` con el mensaje ya escrito en otra pestaña, y su `aria-label` avisa de que se abre en una pestaña nueva.
- **Cuándo sale:** solo desde 64rem y solo si hay número de WhatsApp. En móvil y tableta WhatsApp ya está en la barra inferior, así que no se repite.
- **Posición:** `sticky` justo antes del pie, a 24 px del borde inferior. Mientras se baja se queda en la esquina, y al final de la página se para encima del pie en vez de taparlo. No lleva sombra. En la portada, la cuenta atrás se acorta por la derecha para que el botón no la tape.

### Navigation

- **Cabecera:** fija arriba, fondo Boira y línea inferior de 1 px. En escritorio, los enlaces van en horizontal (600, 0.9375rem, Tinta) y la página actual lleva la marca de pintura debajo del texto: una franja Teula de 20 × 5 px.
- **Logo (cabecera):** el logo es la **imagen original de Montca** (PNG con fondo transparente, sin redibujar ni cambiar colores), no un SVG, hasta que Montca pase el vectorial; entonces se sustituye. En el móvil se ve el símbolo (hexágono, 52 px de ancho) y desde 30rem (480 px), la línea de texto "Montca Actiu" (232 px de ancho), porque a menos ancho no cabe junto al selector de idioma y el botón Menú. De 64rem a 72rem vuelve el símbolo, para que el menú horizontal quepa en una sola fila. Es un enlace a la portada con el nombre accesible "Montca Actiu" (el `alt` de la imagen visible; la otra va con `display: none`) y una zona táctil de al menos 44 px. Va con `Foto`, como el resto de imágenes. Las piezas salen de `scripts/logo/generar_piezas.py` y están en `src/assets/logo/`.
- **Menú móvil:** botón Menú con `aria-expanded` y `aria-controls` (patrón disclosure). Al abrirlo, el panel ocupa desde la cabecera hasta la barra inferior, tapa la página y bloquea su desplazamiento. Cada enlace mide 52 px de alto, va separado por líneas de 1 px y la página actual lleva la marca de pintura a la izquierda (14 × 6 px). Al final está el botón Reserva a todo el ancho. Escape lo cierra y devuelve el foco al botón.
- **Foco y barras fijas:** `scroll-padding` reserva el alto de la cabecera y el de la barra inferior, para que ni el foco del teclado ni el destino de un ancla queden tapados (WCAG 2.4.11).
- **Barra inferior (móvil y tableta):** fondo Verd bosc, tres huecos iguales con icono de 24 px y etiqueta (600, 0.8125rem, Boira). La página actual lleva la marca de pintura en Teula clara arriba del hueco (24 × 5 px). Sin número de WhatsApp, el tercer hueco es Contacte.
- **Selector de idioma:** enlace a la misma página en el otro idioma, con `lang`, `hreflang` y `aria-label` con el nombre del idioma (Castellano / Valencià).
- **Saltar al contenido:** primer elemento de la página, visible solo con el foco.
- **Enlace "← Tornar":** Verd bosc en peso 600 con la flecha en SVG (Overpass no tiene "←"). Va en fichas y eventos.

### Logo, favicon e imagen para compartir

- **Mientras no haya vectorial:** el logo es la imagen original de Montca, de 1536 px, con el fondo quitado y recortada (`scripts/logo/`). No se redibuja, no se recolorea y no se hace un SVG que solo envuelva el PNG. Cuando Montca pase el original (SVG, AI o PDF) se sustituyen las piezas y se retira esta nota.
- **Favicon:** el símbolo sobre un cuadrado Boira de esquinas redondeadas (20 %), en PNG (`public/favicon.png`, 192 px) y `public/favicon.ico`, enlazados desde `BaseLayout`. El fondo claro hace que se vea también en las pestañas en modo oscuro.
- **Imagen para compartir por defecto:** el logo completo centrado sobre blanco, de 1200 × 630 (`src/assets/logo/imagen-compartir.png`). Una página con imagen propia, como un evento, la sustituye.

### Pie

- **Fondo:** Verd bosc, con todos los enlaces en Boira y subrayado de 2 px al pasar el ratón.
- **Logo (pie):** la línea de texto en blanco (la de color pasada a blanco, misma forma), de 240 px como máximo y enlazada a la portada con el nombre "Montca Actiu". Es la imagen original de Montca, igual que en la cabecera.
- **Contenido:** logo y lema, correo de contacto (y WhatsApp cuando haya número), todas las secciones en dos columnas y, separados por una línea, los avisos legales y el ©. Lleva todas las secciones para que la web se pueda recorrer sin JavaScript.
- **Densidad:** compacto en el móvil (huecos de 16 px) y con más aire desde 48rem (huecos de 32 px, tres columnas).

### Iconos

Trazo de 2 px, 24 × 24, extremos y uniones redondeados, en `currentColor` y decorativos (`aria-hidden`): siempre van con texto. Están en `Icono.astro`: menú, cerrar, agenda, actividades (dos picos de Mariola), WhatsApp, correo, volver, seguir (la flecha → de la franja), desplegar (la punta de las filas que se abren), lugar (chincheta) y externo (enlace que se abre fuera). Las inscripciones añaden copiar, compartir, información, error, correcto y candado (enlace privado).

### Eventos

Las piezas de la sección Eventos y de la página de cada evento (C-04). Todo texto sale del contenido del evento o del diccionario por idioma, nunca escrito en el componente.

- **Botón de inscripción ("Inscriure's"):** el botón primario (teja) a todo el ancho, de 48 px de alto mínimo y 1.125rem en peso 600; `hover` y `active` en Teula fosca y subrayado, como el resto. Debajo, la nota del canal de Montca. Sin dirección de inscripción, en su lugar sale "Escriu-nos per a apuntar-te" (WhatsApp o, sin número, correo) y nunca un botón roto. No sale con "pròximament" ni "tancades". Sale dos veces en la página (en el cartel y debajo de las plazas) y cuenta como una sola señal de acción.
- **Cartel de evento:** la primera pantalla de la página. Marca en Label, `h1` en Display, cada jornada con su Numeral sobre la raya Verd bosc, el plano Pedra de deportes y precio (con "preu final pendent" mientras no esté confirmado), el lugar con "Com arribar" (enlace externo de 44 px, en Verd bosc y no en teja), la línea de estado y el botón.
- **Línea de estado:** texto en peso 600 con una marca de pintura de 20 × 6 px en **Verd bosc** que solo sale con las inscripciones abiertas. El script cambia el texto y el estado sin recargar. No es teja porque informa y no es una acción (Paint Mark Rule).
- **Plazas por categoría:** un bloque Herba clara por categoría (6 px de radio, 16 px de relleno) con el nombre, los años de nacimiento y los equipos que ocupan plaza sobre el máximo ("N de M equips", en 1.5rem y peso 800) o "Completa". Encima, la línea de estado y la fecha de cierre. No hay lista de equipos ni de jugadores: no se publica ningún dato personal, y el estado se entiende por el texto, no solo por el color. Con error, una línea de aviso en lugar de los números; con la fuente sin datos, no sale.
- **Tarjeta de evento:** Herba clara, o Pedra si el evento tiene las inscripciones abiertas (cambia con el estado). Marca en Verd bosc, nombre en Headline, jornadas, lugar con su icono y la línea de estado. Toda la tarjeta es un enlace: el del nombre se estira por encima (`::after`), así el lector oye solo el nombre y el foco rodea la tarjeta entera. Por eso no lleva otros enlaces dentro.
- **Lista de eventos:** rejilla de tarjetas por orden de la primera jornada, sin los eventos ya pasados. Sin ninguno, un mensaje y el botón secundario (verde) "Escriu-nos" a WhatsApp o al correo.
- **Franja de evento (portada):** banda a todo el ancho en Verd bosc con el nombre (1.125rem, peso 800) y la línea de estado con su marca, todo en Boira; la marca, la flecha y el foco van en Teula clara (Dark Ground). Toda la banda es un enlace de al menos 44 px, no es fija y en `hover` pasa a Tinta con el nombre subrayado. El foco se dibuja por dentro de la banda. Solo sale con las inscripciones abiertas y la oculta el script cuando dejan de estarlo.
- **Lista de actividades (spec 004):** filas por formato, separadas por una raya Verd bosc de 3 px; en escritorio, el formato a la izquierda y sus filas a la derecha. Cada fila es un enlace a la actividad y, aparte, un botón Señal «Demana pressupost» con borde Verd fulla. Lo que está en «Pròximament» no lleva enlaces y lo dice una etiqueta Pedra. En la página de una actividad, las dos vías (WhatsApp y presupuesto) son botones secundarios iguales.
- **Mapa-menú (portada, B-21):** la ilustración con ocho botones de destino, uno por apartado, y los demás picos como puntos con ficha. **Botón:** zona de 44 × 44 px con un punto de 20 px en Groc sender, anillo Verd bosc de 3 px y halo Blanco de 2 px; seleccionado, el anillo pasa a Tinta. **Placa de sendero** siempre visible y pulsable, de **una sola línea con solo el destino** (el nombre del sitio no va en ella): marca de sendero de 10 px delante, texto en Label (0.875rem, 600, Verd bosc), plano Boira con borde de 1 px `linea`, radio de 4 px, unos 24 px de alto y relleno mínimo, sin sombra ni franja lateral. Va pegada al punto por el lado que dice `destinos-mapa.json` (`lado`, y `desplazamiento` si hay que apartarla de la placa vecina); los lados están comprobados a todos los anchos del mapa (896 a 1088 px). **Viñeta:** una sola para todos los destinos; oculta la placa del botón abierto. De arriba abajo: el **nombre del sitio como `h3`** (1.25rem, 800, Verd bosc; con la altura detrás si es un pico, "Montcabrer · 1.390 m", y sin ella en Castell y Cocentaina), el destino con la marca de sendero delante y más pequeño (Label), una frase y el enlace "Entra" (botón secundario verde, nunca teja). En el móvil es un panel fijo sobre la barra inferior con sombra suave hacia arriba (`--sombra-panel`); en escritorio, una tarjeta de 22rem junto al botón con un piquito de 8 px que apunta al punto y sin sombra (en el móvil apaisado, de 20rem y con la frase a 0.875rem, para que quepa entre la cabecera y la barra inferior; hasta 360 px de alto, de 26rem y con menos relleno). La tarjeta no se mete nunca debajo de la cabecera ni de la barra inferior: la X y «Entra» quedan siempre a la vista. Se cierra con Escape, clic fuera o "Tanca". **Los demás picos** (Alt de la Reja, Mola Alta de Serelles, el Portell de Just d'Alfafara, Tossal Redó y Tossal del Mas de Miró): punto de 14 px en Boira con anillo Verd bosc de 2 px, sin placa ni amarillo; al pulsarlos abren una ficha con el mismo título (nombre y altura) y no llevan a ningún apartado. Su zona pulsable es de 44 px, salvo Alt de la Reja, que mide 24 px (excepción del principio V en `docs/decisiones.md`). Orden del tabulador: primero los 8 destinos y luego los picos. Bajo el mapa, un `<nav>` con los mismos ocho enlaces directos. Sin JavaScript, cada botón de destino es un enlace directo a su apartado. El marco del móvil empieza centrado en el 76 % del ancho del mapa. **Fundido de la ilustración:** una máscara (no un degradado de color) funde la imagen con el fondo Boira por arriba (el 12 % del alto), por los lados (el 5 % del ancho) y por abajo, donde disuelve el grosor del frente del bloque del diorama desde el 82 % del alto (justo antes de que empiece, al 83,8 %) hasta el 97 %: llega a transparente antes del canto del bloque (98,7 %) para que no quede una línea. En las esquinas de abajo una segunda máscara en U desvanece los laterales hacia los lados entre el 74 % y el 90 % del alto (franja central opaca del 25 % de ancho en cada lado) para que no queden los bordes verticales del bloque; por encima del 74 % los laterales siguen como estaban. Es la misma excepción a "no separar zonas con degradados" en los tres bordes: no separa nada, une la ilustración con la página. Ningún botón, placa ni pico cae en la franja de abajo (los más bajos llegan al 81,4 %) y la máscara solo afecta a la imagen, no a ellos; lo comprueba `src/lib/destinos-mapa.test.ts` y las constantes están en `src/lib/mapa.ts`.
- **Cuenta atrás (portada):** plano Pedra con radio de 6 px, entre el mapa y los accesos, sin sombra. Lleva "Montca Sports · nombre del evento" en Label (Verd bosc) y **cuatro casillas** de ancho igual (días, horas, minutos y segundos) separadas por una línea de 1 px: cada número en 2–3rem, peso 800 y cifras tabulares con dos cifras mínimas, y debajo la unidad (`d`, `h`, `min`, `s`) en Label. Así nada se mueve al cambiar. Debajo, "Comença el 27/12" (con "a les 10:30" si la jornada trae hora). Cuando no es una cuenta ("Hui", "En marxa", "Properament") la palabra va en Headline y no hay casillas. La franja habla de las inscripciones; esta pieza, de cuándo empieza, así que no lleva botón ni plazo. Toda la pieza es un enlace de al menos 44 px a la página del evento, con flecha y `hover` en Herba clara; sin evento con fecha sale "Properament", sin enlace ni flecha. Cuenta el tiempo real hasta las 00:00 de Madrid de la primera jornada (o su hora) y el script la recalcula cada segundo. Con `prefers-reduced-motion` no hay segundos y se actualiza cada minuto. Las casillas llevan `aria-hidden`; el lector oye una frase fija ("Falten 32 dies") que solo cambia con el día, y no hay `aria-live`.
- **Contenido de un evento:** "Què cal saber" (tabla de categorías que se desplaza dentro de su caja si no cabe), "Preguntes freqüents" (desplegables de 44 px) y "Com arribar".

### Repte 5 Cims

- **Passaport:** plano Verd bosc con cinco sellos por poner (círculos de 2 px a trazos en Boira, con el icono de los dos picos dentro) que suben de izquierda a derecha como un sendero. Es decorativo (`aria-hidden`) y no lleva nombres de cimas. En escritorio va a la derecha del título; en el móvil, debajo del botón de WhatsApp.

### Imágenes y fotos

Toda imagen de contenido (fotos, el mapa, ilustraciones) se pone con **`Foto.astro`**; nunca con `<img>` a mano ni con una foto incrustada en el HTML (B-12).

```astro
import Foto from '../components/Foto.astro';
import foto from '../assets/fotos/actividades/nom-de-la-foto.jpg';

<Foto src={foto} alt={{ ca: '…', es: '…' }} lang={lang} />
```

- **Texto alternativo obligatorio en VAL y CAST** (`alt={{ ca, es }}`). El build falla si falta uno de los dos o está vacío, aunque la página esté en un solo idioma. Describe lo que se ve, no "foto de…". No hay imágenes decorativas sin `alt`: lo decorativo se hace con CSS o con SVG en línea.
- **Formatos**: AVIF y WebP, con el formato original como respaldo (JPG para las fotos).
- **Tamaños**: se generan varios anchos (los puntos de corte de Astro: 640, 750, 828, 1080, 1280… hasta el doble del ancho mostrado, sin pasar del original). La foto ocupa el ancho de su contenedor sin pasar de su ancho propio ni de 72rem. Lleva `width` y `height`, así la página no salta mientras carga.
- **`ancho`**: ancho máximo en pantalla, en px, si debe verse más estrecha que el contenido.
- **`sizes`**: solo si en el móvil la foto ocupa menos que el ancho de la pantalla (una rejilla de tarjetas). Ejemplo: `sizes="(min-width: 48rem) 33vw, 100vw"`.
- **Carga**: todas se cargan al acercarse a la pantalla, salvo la que lleve **`principal`**: la imagen grande de la primera pantalla, una por página como mucho.

**Dónde se guardan**

- En `src/assets/`: el mapa en `src/assets/mapa/`; las fotos irán en una carpeta fotos, con una subcarpeta por sección (actividades, sports, equip…), con nombres en minúsculas, sin espacios ni tildes.
- **Nunca en `public/`**: lo que va ahí se sirve tal cual, sin optimizar. `public/` es solo para el favicon y archivos que tengan que servirse sin cambios.
- **El repositorio es público.** Antes de subir una foto:
  - que tenga permiso de imagen de quien sale en ella; nunca nada de la carpeta "Fotos scape room salesianos" (decisión del 2026-11-18);
  - quitarle los metadatos (EXIF, GPS): las versiones que genera la web salen sin ellos, pero el original que se sube al repo los conserva, y una foto de móvil puede llevar la ubicación;
  - reducir el original a 2560 px de ancho como máximo.

**Imagen para compartir**

- `BaseLayout` exige `image` (importada de `src/assets`) e `imageAlt` (`{ ca, es }`). Genera un JPG con la proporción de las redes (1200 × 630, 1,91:1) **sin ampliar**: con una imagen más estrecha usa su ancho (el mapa actual da 1024 × 538).
- Si la página no tiene una propia, usa `IMAGEN_COMPARTIR_POR_DEFECTO` (`src/components/imagen-compartir.ts`), que de momento es el mapa (hasta A-07 y B-14).

### Formularios de inscripción

Los campos y avisos de las inscripciones (spec 002) viven en `src/components/inscripciones/`; los estilos comunes de campos, casillas y radios, en `src/components/inscripciones/formulario.css`. Sin colores, radios ni sombras propios. El formulario va en una columna.

- **Campo:** de arriba abajo, etiqueta, ayuda, error y control, con 4 px entre ellos. Fondo Blanco, borde de 1 px Verd fulla, radio de 6 px, 48 px de alto, relleno de 8 × 12 px y texto de 1rem (con menos, iOS amplía la página al enfocar). Los cortos (DNI, teléfono) no pasan de 16rem.
- **Fecha de nacimiento:** tres campos numéricos (día y mes de 4.5rem, año de 6rem, cifras centradas y tabulares) en un `fieldset`, con una sola ayuda y un solo error.
- **Código de 6 cifras:** un solo campo de 10rem como máximo, texto de 1.125rem, cifras tabulares y espaciado 0.12em.
- **Etiqueta:** 1rem, peso 600, Tinta, encima del campo (la `legend` en un `fieldset`). Lo opcional se dice en la etiqueta; los campos obligatorios no llevan asterisco.
- **Ayuda:** 1rem, peso 400, máximo 60 caracteres por línea, entre la etiqueta y el error.
- **Error de campo:** icono de aviso de 20 px y mensaje en peso 600 sobre plano Pedra (6 px de radio, 8 × 12 px de relleno), **sin color propio**. El campo pasa a borde Tinta de 2 px (el segundo píxel va por dentro, así nada se mueve); una casilla o un radio, a borde de 3 px.
- **Resumen de errores:** arriba del formulario, fondo Blanco, borde Tinta de 2 px, radio de 6 px y 16 px de relleno. Título con icono (1.125rem, 800) y un enlace por error, en Tinta, peso 600, subrayado y de 44 px de alto. Es el único `role="alert"`, recibe el foco al fallar el envío y los datos escritos no se borran.
- **Casillas y radios:** marca de 24 px (borde Tinta de 2 px; la casilla con radio de 4 px, el radio redondo) dentro de una zona de 44 px. Marcada, relleno Verd bosc y además una marca o un punto Blanco: no depende del color. Con `forced-colors` usan `Highlight`.
- **Casilla legal:** título corto en Label y Verd bosc, error debajo, y la marca junto al texto literal completo (1rem, 1.55), que es su etiqueta. Las obligatorias llevan un asterisco Roig motxilla en el margen de la zona pulsable, con un texto para lectores de pantalla y una línea que lo explica encima de las casillas. Nunca premarcada.
- **Pantalla de estado** (`PantallaEstado.astro`): sustituye al formulario cuando no se puede seguir o ya está hecho: icono en un cuadro Herba clara de 44 px, `h1` en Headline, una frase y una acción en verde.
- **Tramo:** `fieldset` con marca de pintura Verd bosc de 20 × 6 px y título de 1.25rem, 800, Verd bosc; con número y punto CSS cuando el formulario los numera. Los bloques opcionales se abren con un botón señal (`aria-expanded`), sin animación.
- **Aviso:** plano Pedra, radio de 6 px, 16 px de relleno, icono a la izquierda (información, error, correcto o candado) y título en 600. Sin franja lateral.
- **Recuadro informativo** (protección de datos): plano Herba clara, radio de 6 px, 16 px de relleno, título de 1.125rem y 800 en Verd bosc, entero y abierto, con unos 65–70 caracteres por línea.
- **Botón de enviar:** teja, texto blanco de 1.125rem y 600, 48 px de alto, radio de 6 px; a todo el ancho en el móvil y desde 48rem con el ancho de su texto (16rem como mínimo). Variante secundaria (verde) cuando otra acción de la pantalla es la principal.
  - **Normal:** en `hover` y `active`, Teula fosca (o Tinta en el secundario) y texto subrayado de 2 px.
  - **Ocupado** (`aria-busy="true"`): además de desactivado, Teula fosca (Tinta en el secundario), otro texto («Enviant…»), sin subrayado y cursor `progress`. Sin rueda que gire.
  - **Desactivado** (no se puede enviar): fondo transparente, borde de 1 px `linea`, texto Tinta, sin subrayado y cursor `not-allowed`.
- **Foco:** el del sistema (3 px a 2 px de distancia, Teula). Los títulos y bloques que reciben el foco por código (`tabindex="-1"`) no llevan anillo, porque parecerían un campo o una acción.

### Etiquetas de estado

`EtiquetaEstado.astro`. El estado **se dice siempre con su palabra**, en Label (0.875rem, 600, espaciado 0.02em) y Tinta; el plano y la marca solo ayudan. Radio de 4 px y relleno de 4 × 12 px. La marca es un rectángulo de 16 × 6 px con borde Verd bosc de 2 px, decorativo.

| Estado (texto en castellano) | Plano | Marca |
|---|---|---|
| Jugador: «pagado» | Herba clara | Rellena |
| Jugador: «pendiente de pago» | Pedra | Solo borde |
| Jugador: «pendiente de verificación» | Boira con borde `linea` | Sin marca |
| Equipo: «creado» | Boira con borde `linea` | Sin marca |
| Equipo: «inscrito» | Herba clara | Solo borde |
| Equipo: «completo» | Herba clara | Rellena |

En el panel del capitán, el estado del equipo no va en etiqueta: es el título de un plano Herba clara, con una frase y el **marcador de plazas** (una marca por plaza, rellenas en Verd bosc las ocupadas y con borde `linea` las libres, con una separación tras el mínimo; decorativo, porque el texto de debajo dice lo mismo).

### Panel

Dos paneles: el del capitán (solo lectura, dentro de la web) y el de webmasters (`/admin/`, con barra propia y sin la navegación pública). El de webmasters comparte el botón señal en `src/components/inscripciones/panel/panel.css`; desactivado no cambia de plano.

- **Barra (webmasters):** título de 1.25rem y «Eixir» (señal), con línea inferior `linea`.
- **Fila del capitán:** nombre en peso 600 y su etiqueta, repartidos a los lados (la etiqueta baja si no cabe), 44 px de alto como mínimo y línea inferior `linea`. No hay nada que parezca editable.
- **Línea de estado (webmasters):** como la de un evento: peso 600 y marca de pintura Verd bosc de 20 × 6 px solo con las inscripciones abiertas.
- **Fila de equipo:** toda la cabecera es el botón que despliega (`aria-expanded`, `hover` en Herba clara): punta Verd bosc (icono desplegar, nunca la flecha →, que lleva a otra página) que gira 90° al abrir, nombre de 1.125rem y 800, etiqueta y recuento en dos datos separados por punto CSS. Un equipo destacado va en plano Pedra **y lo dice con una frase**.
- **Despliegue:** sin animar la altura. Debajo van las filas de jugador, los botones señal («Canviar el nom», «Esborrar l'equip» con icono) y el hueco de la confirmación. El buscado se resalta con el nombre en 800 y 1.125rem, no solo con color.
- **Fila de jugador:** nombre (600) y «capitán» en Label; debajo, la etiqueta de estado y, a la derecha, la casilla de pago de 44 px con su texto (no sale si está pendiente de verificación, y una frase lo explica); el contacto con enlaces de 44 px cuando se filtra por pago pendiente, y «Veure dades» (señal). Las filas se separan con una línea `linea`.
- **Error de fila:** el mismo error de campo (icono, 600, Pedra), junto a la casilla y alineado a la derecha.
- **Confirmación en línea:** plano Pedra, 6 px de radio y 12 px de relleno: la pregunta, el botón de la acción y «Cancel·lar» (los dos señal) y, si falla, la frase en 600. La de un borrado por plazos añade borde `linea` y un campo donde escribir el nombre del torneo. **No hay color de peligro:** borrar se distingue por la palabra, el icono y la confirmación.
- **Detalle de un jugador:** `<dialog>` a pantalla completa en el móvil y de 32rem desde 40rem, fondo Boira, 6 px de radio en escritorio y `--sombra-panel`. Los datos de salud van aparte, en plano Pedra.
- **Bloques del panel:** correos fallidos en plano Pedra; «Sense permís d'imatge» como recuento y tabla de dos columnas con líneas `linea`; la fila de un borrado que ya se puede hacer sube arriba como plano Pedra. Las columnas de contenido no pasan de 40rem.

### Plantilla de correo

`src/lib/inscripciones/correo/plantillas.ts`, común a C1–C8 y al aviso de borrado. HTML con tablas y estilos en línea, más una versión en texto plano con el mismo orden. **Sin imágenes, sin `<style>` y sin fuente web.** Los colores van escritos como hex en el archivo (un correo no lee las variables CSS): si cambia un token de los que usa, se cambia también ahí.

- **Estructura:** una columna de 600 px como máximo sobre Boira, con 24 px a los lados. De arriba abajo: vista previa oculta, marca en texto, título, introducción, bloque clave, botón principal, enlaces de texto, detalles («**Rótulo:** valor»), autorizaciones, siguientes pasos (lista numerada), aviso y pie tras una línea de 1 px Verd bosc.
- **Tipografía:** `Overpass, Arial, Helvetica, sans-serif` (Overpass solo si el equipo la tiene). Cuerpo de 16 px e interlineado 1.5 en Tinta; título de 24 px, 700, Verd bosc; marca de 14 px, 700, Verd bosc; enlaces completos y pie de 14 px; un dato sin rótulo (el código de C2), 20 px y 700. La negrita es 700, y no 800 o 600 como en la web, porque Arial y Helvetica solo tienen normal y negrita.
- **Colores:** fondo Boira; bloque clave en Herba clara y aviso en Pedra (16 px de relleno, radio de 6 px); títulos, enlaces y línea del pie en Verd bosc; botón principal en Teula con texto Blanco.
- **Botón:** uno como mucho, de 44 px de alto y 24 px de relleno lateral, en peso 700 y con radio de 6 px, con la dirección completa debajo. Los demás enlaces son de texto subrayado, también con su dirección.
- **Reglas:** el código nunca va en el asunto ni en la vista previa; todo texto libre se escapa; `color-scheme: light dark` para los programas que invierten colores.

## Do's and Don'ts

### Do:

- **Do** poner toda imagen con `Foto.astro`, con su texto alternativo en VAL y CAST, y guardarla en `src/assets/`.
- **Do** sacar todo color nuevo del mapa (`src/assets/mapa/mapa-mariola.webp`) y comprobar su contraste antes de usarlo. Las excepciones tienen su motivo escrito en Colors: el Groc sender y los colores de la escena del mapa.
- **Do** reservar la teja (#9c5530) para la acción principal y la marca de "estás aquí"; lo que solo informa (el estado de un evento) va en Verd bosc.
- **Do** poner en Verd bosc el texto pequeño sobre Pedra y Herba clara.
- **Do** mantener cada zona táctil en al menos 44 × 44 px y el foco visible: anillo teja sobre fondos claros y teja clara (#f0b890) sobre verde bosque.
- **Do** diseñar cada pieza primero a 375 px y comprobarla después en escritorio.
- **Do** seguir la sección Movimiento: tres duraciones, dos curvas (más la de la escena), solo `transform` y `opacity` (más el color de hover y pulsado), nada en bucle y una alternativa con `prefers-reduced-motion`.

### Don't:

- **Don't** poner fotos en `public/`, ni con `<img>` a mano, ni subir originales con metadatos de ubicación.
- **Don't** usar el Groc sender (#ddb03c) fuera del mapa-menú ni sin su anillo Verd bosc (Trail Mark Rule).
- **Don't** poner la teula (#9c5530) sobre Verd bosc u otro verde oscuro, ni como marca ni como foco: ahí va Teula clara (#f0b890).
- **Don't** marcar el `hover` de un botón teja solo con el cambio de color: va con subrayado.
- **Don't** poner texto en Verd prat (#99b561) ni en la teja original del mapa (#ae7349); no llegan al contraste mínimo.
- **Don't** poner Verd fulla en texto pequeño sobre Pedra ni sobre Herba clara (4.2:1 y 4.4:1).
- **Don't** escribir el "·" como carácter entre datos: se dibuja con CSS (Floating Dot Rule).
- **Don't** meter enlaces dentro de una tarjeta que ya es un enlace.
- **Don't** usar blanco puro ni crema como fondo general de la página.
- **Don't** añadir sombras, degradados ni efectos de cristal para separar zonas; se separan por planos de color.
- **Don't** cargar fuentes desde servidores externos (Google Fonts u otros).
- **Don't** inventar datos para rellenar la interfaz (precios, plazas, fechas, certificados): los textos de prueba se marcan como tales (ver `PRODUCT.md`).
