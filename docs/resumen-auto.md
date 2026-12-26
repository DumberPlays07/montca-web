# Resumen de la sesión automática · 26/12/2026 (tarde)

**En una frase:** las cinco tareas están hechas. Actividades ya tiene sus páginas y el formulario de solicitudes no sale hasta que se pueda usar. Hay cuatro PR abiertos, que unidos funcionan sin conflictos. No se ha fusionado nada ni ha ido nada a producción.

## La cola

| Tarea | Resultado |
| --- | --- |
| 1. Formulario de solicitudes | **Hecha**: issue #221 y PR #222. Solo sale si al construir están sus dos variables |
| 2. Documentos | **Hecha**: PR #223 (esta rama) |
| 3. Spec de Actividades | **Hecha**: #215, con plan y tareas. Ya no hay excepción: por el mapa son tres toques |
| 4. Actividades | **Hecha**: PR #224, en borrador. Lista, tres actividades y Montca Rutes, en VAL y CAST |
| 5. Auditoría y unión en local | **Hecha**: un fallo arreglado (abajo) y los cuatro PR unidos, en verde |

## Los PR, en el orden en que se fusionan

| PR | Qué es | Qué falta |
| --- | --- | --- |
| **#222** | El formulario solo sale con sus variables | Revisión de Saúl. **Tiene que entrar antes de publicar** |
| **#223** | Decisiones, tareas, lote y este resumen | Revisión de Saúl |
| **#215** | Spec de Actividades | Revisión de Saúl |
| **#224** | Páginas de Actividades | Que entren #215 y #222, quitarle el borrador y la revisión de Saúl |

## Decisiones que te tocan, Pablo

1. **¿Actividades va en el lote del 4/1?** Hoy el documento del lote dice que no. Propongo que entre solo si antes de ese día Saúl revisa el PR, y él o Montca, el valenciano. Si no llega, «Activitats» sigue diciendo «Pròximament».
2. **«Demana pressupost» en Repte 5 Cims y Montca Sports.** Lo he puesto porque las dos están en la lista del formulario. El texto del Repte avisa de que todavía no ha empezado. Si no te convence, se quita.
3. **SC-002 de la spec:** enseñar una actividad a cinco personas que no conozcan Montca y ver si entienden qué es, para quién y cómo pedirla. No lo puedo comprobar yo.

## Lo que he decidido yo, por si lo quieres cambiar

- **Nombres:** en Escoles i AMPA, «Rutes temàtiques» y «Torneigs i jornades esportives» pasan a ser «Montca Rutes» y «Montca Sports», como en el formulario. Así cada actividad se llama igual en toda la web.
- **«Demana pressupost» va debajo de cada actividad**, también en escritorio. A la derecha lo tapaba el botón flotante de WhatsApp; es el fallo que sacó la auditoría.
- **Lo que falta** se dice en una frase: «Pregunta'ns i et confirmem el preu, la duració i el punt de trobada».
- **Fotos:** una foto de actividad con metadatos detiene el build. Al probar con una falsa, vi que la original se publicaba con su ubicación dentro.
- **#215 ya no es borrador**, porque no le queda ninguna pregunta que lo bloquee.

## Qué le toca a Saúl

1. **Dar el visto bueno** a los siete PR que fusionaste sin esperarle (#207, #213, #214, #216, #218, #219 y #220). Está «Por confirmar» en decisiones.
2. **Revisar #222, #223, #215 y #224.** En #224, su zona es `src/lib/solicitudes/catalogo.ts`: ahora lee las actividades de sus archivos. Las siete opciones no cambian.
3. **Revisar el valenciano nuevo** de Actividades, él o Montca, antes de publicar.
4. **Encender el formulario:** montar el Apps Script con la cuenta de Montca, poner las dos variables en Netlify y **volver a publicar**. Es el paso 8 de la [guía](guia-solicitudes-apps-script.md).
5. **Confirmar la fecha de la política de privacidad** antes del lote ([pasos](informes/lote-2027-01-04.md)).
6. **Textos que ya estaban:** en castellano se mezclan «Poliesportiu» y «Polideportivo», y «Ja forma part de Equip B» suena mal; propongo «de l'equip Equip B».

## Qué le toca a Montca

- **Actividades** (M-1 a M-9 de la [spec](https://github.com/DumberPlays07/montca-web/pull/215)): precio, duración, fechas, punto de encuentro, edades, qué incluye, fotos, qué pasa si llueve y si se anuncia ya Montca Camp.
- **Cómo se apunta la gente** a una actividad abierta (P-2, con Saúl). De forma provisional, por WhatsApp.
- **Repte 5 Cims:** ¿ha empezado?, ¿están puestos los puntos de sellado?, ¿se vende ya el Passaport y a qué precio? También las cimas, las fechas de las salidas y si hay premio.
- **Solicitudes:** quién las lleva (A-04).
- **Textos:** el castellano de Repte 5 Cims y de Qui som, y las preguntas frecuentes de Escoles i AMPA.
- **La foto del equipo**, y las direcciones de **Instagram y TikTok**: la política de cookies dice que la web los enlaza y todavía no es así.

## Qué se ha comprobado

| Rama | `npm test` | Sobre `dist` |
| --- | --- | --- |
| #222 | 2309 | 44, sin variables, con las dos y con una sola (valores falsos) |
| #223 | 2305 | 33 |
| #215 | 2305 | 33 |
| #224 | 2352 | 75, con el formulario apagado y encendido |
| **Los cuatro unidos a `develop`** | **2352** | **75** |

- **Formulario:** los valores falsos no aparecen en `dist` ni en los registros del build.
- **Actividades en Chrome**, a 180, 375, 1024 y 1280 px y en los dos idiomas: sin desplazamiento horizontal ni errores en la consola, zonas de 44 px, foco visible y nada de terceros. Se usa con el teclado y sin JavaScript.
- **Los tres toques**, pulsando de verdad, por el mapa y por el menú. Con el formulario encendido, la actividad llega ya elegida.
- **Datos que faltan:** precio, duración, foto y «Com arribar» salen con solo rellenar el archivo. Probado con datos falsos en una copia que ya no existe.

**Sin comprobar:** que Netlify lee las variables y la función nueva desplegada; Safari, un móvil de verdad y un lector de pantalla; las pruebas de base de datos y las de extremo a extremo. No se ha enviado ningún formulario ni correo. A 180 px con la letra al 200 % hay desplazamiento horizontal en toda la web; a 375 px, no.
