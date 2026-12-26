# Contrato: páginas y catálogo

## Páginas

| Página | VAL | CAST |
|---|---|---|
| Lista | `/activitats/` | `/es/activitats/` |
| Actividad | `/activitats/<id>/` | `/es/activitats/<id>/` |
| Montca Rutes | `/rutes/` | `/es/rutes/` |

## «Demana pressupost»

| Formulario (spec 003, FR-016) | Destino |
|---|---|
| Encendido | `/contacte/?activitat=<id>#formulari` |
| Apagado | `/contacte/` |

En castellano, con `/es`. El `id` es el de `actividades.generated.json`, así que el formulario siempre lo reconoce.

## «Pregunta per WhatsApp»

`https://wa.me/<número principal>?text=<mensaje>`, con un mensaje en el idioma de la página que nombra la actividad.

## Generador (`npm run generar:actividades`)

- Entrada: `src/content/actividades/*.{yaml,yml}`.
- Salida: `src/lib/solicitudes/actividades.generated.json`.
- Si algo no cumple, no escribe nada, termina con código 1 y dice el archivo y el campo.
