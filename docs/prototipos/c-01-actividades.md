# Prototipo de Activitats (C-01)

Rama `prototipo/c-01-actividades`, sin PR. Es para verlo y decidir: **no se fusiona**. La spec 004 (#215) aún no está aprobada.

## Diseño (`/impeccable shape`)

Pablo no estaba, así que las respuestas de la entrevista salen de la spec, `PRODUCT.md` y `DESIGN.md`. El diseño se decidió al construir las páginas y se escribió aquí después.

- **Quién llega:** una familia con el móvil, o alguien de una escuela o AMPA que busca una actividad para su grupo.
- **Qué tiene que conseguir:** saber si encaja (para quién y cuántos) y preguntar o pedir presupuesto.
- **Lista de Activitats:** agrupada por los formatos de Montca. En escritorio, el formato a la izquierda y sus actividades a la derecha; en el móvil, debajo. Filas y no tarjetas con hueco para foto, porque no hay fotos aprobadas puestas.
- **Página de una actividad:** nombre, frase, público, grupo y los dos botones, del mismo tamaño, antes de bajar. Después, una sola frase con lo que falta (precio, duración y punto de encuentro).
- **Lo propio de cada una:** en Scape Room Castell, el recorrido como una senda con tres marcas; en Montca Rutes, los cuatro temas como las tablas de un poste.
- **No lleva:** fotos ni huecos, precios, fechas, duraciones ni nada que no esté en el catálogo de `docs/info-montca.md`.

## Para decidir

1. **Lista:** A) filas por formato, como está; B) tarjetas de color, como Eventos.
2. **Color de los botones:** A) «Demana pressupost» en teja y WhatsApp en verde; B) los dos en verde, para que pesen lo mismo también en color.
3. **Montca Rutes:** A) una página con los cuatro temas (S-1); B) una página por ruta cuando tengan fecha y precio.
4. **Montca Camp:** A) se enseña como «Pròximament»; B) no sale hasta que haya fechas.

## Qué no hace todavía

- «Demana pressupost» lleva a Contacte con la actividad en la dirección, pero el formulario que la lee es el de #207.
- La fila de Repte 5 Cims lleva a la página «Pròximament» hasta que se fusione #216.
- Últim Refugi y Dia de Campament tienen página con la misma plantilla, sin bloque propio.
- Escoles i AMPA y el formulario siguen con su propia copia de los datos (FR-005).
- El esquema de `src/content.config.ts` es el mínimo para verlo y no hay pruebas propias.
