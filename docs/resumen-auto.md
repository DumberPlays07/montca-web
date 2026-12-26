# Resumen de la sesión automática · 26/12/2026 (tarde)

**En una frase:** las seis tareas y los dos arreglos de después están hechos. Hay seis PR esperando a Saúl, que unidos funcionan sin conflictos. No se ha fusionado nada ni ha ido nada a producción.

## La cola

| Tarea | Resultado |
| --- | --- |
| 1. Repte 5 Cims en futuro (#216) | **Hecha** en VAL y CAST, con el aviso de que todavía no ha empezado. También la frase del mapa. Las preguntas para Montca están en A-09 |
| 2. Torneo terminado | **Hecha**: issue #217 y PR #218 |
| 3. Cabecera a 1024 px | **Hecha**: PR #219. De 1024 a 1151 px sale el símbolo del logo en vez del logo largo |
| 4. Prototipo de Actividades | **Hecho** en su rama, sin PR |
| 5. Unir los cinco PR en local | **Hecha**: sin conflictos y nada que arreglar |
| 6. Documento del lote | **Hecho**: [lote-2027-01-04.md](informes/lote-2027-01-04.md) |

**Arreglos posteriores, el mismo día:**

| Arreglo | Resultado |
| --- | --- |
| Aviso del Repte 5 Cims (#216) | **Hecho**: habla en primera persona, con los textos que diste en VAL y CAST |
| Botón de WhatsApp sobre la cuenta atrás | **Hecho**: PR #220. La cuenta atrás acaba antes de donde flota el botón, que no cambia de sitio |

## Estado de los PR

| PR | Qué falta |
| --- | --- |
| **#213** · inscripciones, accesibilidad y móvil (esta rama) | Revisión de Saúl |
| **#214** · flecos y tarjeta del mapa | Revisión de Saúl |
| **#216** · Repte 5 Cims | Revisión de Saúl, sobre todo los textos. El issue #43 sigue abierto |
| **#218** · torneo terminado | Revisión de Saúl |
| **#219** · cabecera en una fila | Revisión de Saúl |
| **#220** · WhatsApp y cuenta atrás | Revisión de Saúl |
| **#215** · spec de Actividades, en borrador | Que Saúl conteste S-1 a S-4 y la excepción de los cuatro toques |
| **#207** · formulario de solicitudes, de Saúl | El Apps Script y sus variables en Netlify |

## Decisiones de Pablo (26/12/2026)

1. **Publicar tras el torneo (1A):** un lote de `develop` a `main` hacia el 4/1.
2. **Torneo terminado (2A):** la ficha dice «Finalitzat» y esconde los menús. Hecho en #218.
3. **Hora de inicio (3B):** no se pide; la cuenta atrás acaba a las 00:00 del 27/12.
4. **Segunda jornada (4A):** el 3/1 sigue diciendo «En marxa».
5. **Cabecera a 1024 px (5A):** se arregla en su propio PR. Hecho en #219.
6. **Repte 5 Cims (6A):** se queda el dibujo del Passaport con cinco sellos vacíos.
7. **Lista de Activitats (7A):** filas por formato.
8. **Botones de cada actividad (8B):** los dos en verde.
9. **Montca Rutes (9A):** una página con los cuatro temas.
10. **Montca Camp (10A):** sale como «Pròximament».

## Lo que he decidido yo, por si lo quieres cambiar

- **Cabecera:** he cambiado el logo largo por el símbolo en ese tramo, en vez de esconder el menú. Así se siguen viendo las seis secciones.
- **Repte 5 Cims en el prototipo:** su frase también dice que todavía no ha empezado, para que coincida con #216.
- **Cuenta atrás de la portada:** la he acortado en vez de mover el botón de WhatsApp, que así sigue en el mismo sitio en toda la web. De 1024 a unos 1.400 px, el nombre del torneo pasa a dos líneas.
- **Ficha terminada:** sigue enseñando las plazas, el plazo y las preguntas frecuentes, como «Els premis s'anunciaran pròximament». Son datos de Montca y no invitan a apuntarse.

## Pendiente

- **Escoles i AMPA** sigue diciendo «Rutes temàtiques». Pediste el cambio en la lista, en «També et pot agradar» y en su página, y esta tiene su propia copia de los datos; se arregla con C-01.
- **Fecha de la política de privacidad:** hay que poner la del día de publicación. Los pasos están en el documento del lote.

## Qué le toca a Saúl

1. **Revisar #213, #214, #216, #218, #219 y #220**, en ese orden. Qué mirar en cada uno, en el documento del lote.
2. **Confirmar la fecha de la política de privacidad** antes del lote.
3. **#215:** contestar S-1 a S-4 y aprobar o rechazar la excepción de los cuatro toques.
4. **#207:** desplegar el Apps Script con la cuenta de Montca, poner las variables y unir `develop`.
5. **Textos que ya estaban:** en castellano se mezclan «Poliesportiu» y «Polideportivo», y «Ja forma part de Equip B» suena mal; propongo «de l'equip Equip B».

## Qué le toca a Montca

- **Repte 5 Cims:** ¿ha empezado?, ¿están puestos los puntos de sellado?, ¿se vende ya el Passaport, dónde y a qué precio? También los nombres de las cimas, las fechas de las salidas y si hay premio.
- **Textos:** el castellano de Repte 5 Cims y de Qui som, y las preguntas frecuentes de Escoles i AMPA.
- **La foto del equipo.**
- **Actividades:** cómo se apunta la gente (P-2, con Saúl) y las preguntas M-1 a M-9 de la spec: precios, duraciones, fechas, puntos de encuentro, edades y fotos.
- **Instagram y TikTok:** faltan las direcciones. La política de cookies dice que la web los enlaza y todavía no es así.

## Qué se ha comprobado

| Rama | `npm test` | Sobre `dist` | En Chrome, VAL y CAST |
| --- | --- | --- | --- |
| #216 | 2014 | 20 | La página a 180, 375 y 1280 px |
| #218 | 2017 | 20 | Ficha, lista y portal con la hora simulada: 26/12, 27/12, 30/12, 3/1 a las 23:59 y 4/1 a las 00:01. VAL a 375 px y CAST a 1280 px |
| #219 | 2007 | 20 | A 768, 1023, 1024, 1100, 1151, 1152, 1280 y 1440 px, y lo mismo con la letra al 200 % |
| #220 | 2007 | 20 | La portada a 1024 × 768, 1280 × 800, 1366 × 768, 1440 × 900 y 1920 × 1080, al cargar y bajando, en tres estados de la cuenta atrás. De 320 a 1023 px, idéntica píxel a píxel a la de antes |
| Prototipo | 2007 | 20 | Lista, Scape Room Castell y Rutes a 180, 375 y 1280 px |
| Los seis PR unidos | 2110 | 23 | La portada en los mismos cinco tamaños de #220, y Repte 5 Cims a 180, 375 y 1280 px. Con los cinco primeros (2109 pruebas): portada, eventos, torneo, Repte y Contacte a 375 y 1280 px, con fecha del 26/12 y del 4/1. La tarjeta del mapa en tres móviles en horizontal (CAST solo a 568 × 320) |

**Sin comprobar:** Safari, un móvil real, un lector de pantalla, los correos en Outlook o Gmail, las pruebas de base de datos y e2e (aquí no hay Docker ni CLI de Supabase) y las cabeceras de `/admin/` en una respuesta real.

## Incidencias

- Los avisos al móvil no salen: el sistema los descarta mientras el terminal consta como activo.
- El `stash@{0}` es anterior a estas sesiones y sigue intacto.
