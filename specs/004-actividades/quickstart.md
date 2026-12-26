# Quickstart: comprobar Actividades

## Automático

```bash
npm test
npm run build
```

`npm test` genera el catálogo del formulario y prueba el esquema. `npm run build` termina con las comprobaciones sobre `dist/`.

## A mano (`npm run preview`)

1. A 375 × 667 px, abre `/activitats/dia-de-campament/`: sin bajar se ven el nombre, qué es, para quién y el grupo.
2. Desde la portada, pulsa el Castell en el mapa, «Entra» y «Demana pressupost» de Últim Refugi: tres toques y estás en Contacte. Con el formulario encendido, la actividad está elegida.
3. Repite por «Activitats» en la barra inferior: actividad y «Demana pressupost».
4. En `/activitats/`, Montca Camp pone «Pròximament» y no se puede pulsar.
5. Cambia de idioma en una actividad: llegas a la misma.
6. Recorre la lista con el tabulador y sin JavaScript.
7. Repite a 180, 1024 y 1280 px: nada se corta ni se desplaza hacia los lados.

## Cambiar datos

- **Completar un dato**: añade el campo en `src/content/actividades/<id>.yaml` ([data-model.md](data-model.md)). Sale en todas partes.
- **Comprobar que falla**: borra el `es` de un texto y ejecuta `npm run generar:actividades`. Dice el archivo y el campo.
- **Retirar una actividad**: borra su archivo, quítala de las `relacionadas` y añade una redirección de sus dos direcciones a Activitats.
