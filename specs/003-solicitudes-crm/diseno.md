# Diseño: formulario de solicitudes (spec 003)

Brief de `/impeccable shape` (22/12/2026). Modo **Operate**: la persona viene a completar una tarea. Mundo visual establecido («Senda senyalitzada», `DESIGN.md`): no se inventa nada nuevo; se reutilizan los componentes de **Formularios de inscripción** y **Buttons**.

## 1. Quién llega y para qué

- Una familia o un joven que ha visto un reel y quiere saber más; un profesor o una AMPA que quiere presupuesto para una salida; una empresa o un ayuntamiento. Casi siempre en el móvil.
- Éxito: envía en menos de 2 minutos, sin dudas sobre qué rellenar, y sabe qué pasa después (respuesta en menos de 24 h; WhatsApp si corre prisa).
- Lo propio de Montca: es una asociación cercana; WhatsApp sigue siendo el canal principal y el formulario es la alternativa ordenada para grupos y presupuestos.

## 2. Dónde va y en qué orden (Contacte)

Contacte se queda igual arriba (WhatsApp, correo). Justo después del correo y antes de «També et pot servir», una sección `#formulari` con su `h2` («Demane informació o pressupost» / «Pida información o presupuesto») y una frase de introducción de usted. En una columna, como el resto de la página (40rem):

1. **Qui sol·licita**: `fieldset` de 5 radios en vertical (radios y no desplegable: 5 opciones se leen de un vistazo y son 44 px pulsables).
2. **Dades de contacte**: nom, correu, telèfon (opcional; ayuda «Per si prefereix que li responguem per WhatsApp»).
3. **Sobre el grup** (tramo con su marca de pintura): centre o entitat, nombre de persones (campo corto numérico, 8rem), edats (opcional, con ejemplo en la ayuda), data aproximada (texto con ejemplo). Con JavaScript se muestra solo para los tipos que lo piden y «centre o entitat» solo para escuela, empresa y ayuntamiento. Sin JavaScript se ve todo y la ayuda del tramo dice «Només si és un grup, una escola o AMPA, una empresa o una entitat».
4. **La seua sol·licitud**: activitat (desplegable nativo de 7 opciones, con «No ho sé / altra» al final y una primera opción vacía «Trie una activitat», que vale como «No ho sé»), missatge (área de texto de 6 líneas).
5. **Recuadro informativo** de protección de datos (apartado 1 de `capas-formularios.md`), entero y abierto.
6. **Casilla legal** «He llegit la política de privacitat», obligatoria, nunca premarcada.
7. Frase del plazo («Li responem en menys de 24 hores») y **botón de enviar teja** «Enviar la sol·licitud» (ocupado: «Enviant…»).

El campo trampa va antes del botón, fuera de la vista y del orden del teclado.

## 3. Estados

- **Error de validación** (con JavaScript): resumen de errores arriba del formulario (único `role="alert"`, recibe el foco), error en cada campo, nada se borra. Sin JavaScript, el navegador valida lo básico (`required`, `type="email"`) y el servidor manda a la página de error si algo no pasa.
- **Enviando**: botón ocupado y desactivado; nada más se mueve.
- **Éxito**: con o sin JavaScript se llega a la misma página de agradecimiento (con JavaScript, el script navega a ella), para que haya un solo sitio que mantener.
- **Error del servidor o límite superado**: página de error. Con JavaScript, si el servidor devuelve errores de campo, se pintan en línea en vez de ir a la página de error.

## 4. Páginas de agradecimiento y error

Misma maqueta que Contacte (una columna, `h1` Display), con `noindex`:

- **Gràcies** (`/contacte/gracies/`, `/es/contacte/gracias/`): `h1` «Hem rebut la seua sol·licitud»; qué pasa ahora como lista numerada corta (la llegim; li responem per correu, o per WhatsApp si ens ha deixat el telèfon, en menys de 24 hores; li hem enviat un correu de confirmació, mire el correu brossa si no el veu); plano Herba clara con «Li corre pressa?» y el botón secundario verde de WhatsApp; enlace de texto a la portada.
- **Error** (`/contacte/error/`, `/es/contacte/error/`): `h1` «No hem pogut enviar la seua sol·licitud»; aviso Pedra con icono de error: no ha arribat, torne-ho a provar d'ací a una estona; botón secundario de WhatsApp y el correo de Montca como enlace; enlace «Tornar al formulari» a `#formulari`.

## 5. Límites

- No se toca nada de Contacte fuera de la sección nueva. Contacte sigue tuteando; el formulario y sus páginas usan el usted.
- Sin colores, radios, sombras ni animaciones nuevos: todo sale de `formulario.css` y de los tokens.
- Sin captcha ni nada de terceros. Sin pasos ni asistentes: una sola pantalla.
- Antiobjetivos: que parezca un formulario de empresa de eventos; asteriscos en los campos obligatorios (lo opcional se dice en la etiqueta); un desplegable para el tipo.
