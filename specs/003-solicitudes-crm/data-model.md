# Data model: formulario de solicitudes (spec 003)

No hay base de datos: la solicitud viaja del formulario a la Function y de ahí al Apps Script, que la guarda como fila del Sheet. El contador de intentos vive solo en la caché del Apps Script.

## 1. Tipo de solicitante

| Identificador | Valenciano | Castellano | Campos extra |
|---|---|---|---|
| `particular` | Particular | Particular | — |
| `grup` | Grup d'amics o família | Grupo de amigos o familia | personas, edades, fecha aproximada |
| `escola` | Escola o AMPA | Escuela o AMPA | entidad, personas, edades, fecha aproximada |
| `empresa` | Empresa | Empresa | entidad, personas, edades, fecha aproximada |
| `entitat` | Ajuntament o entitat | Ayuntamiento o entidad | entidad, personas, edades, fecha aproximada |

`?tipus=` acepta estos identificadores.

## 2. Actividad

| Identificador (`?activitat=`) | Nombre (igual en los dos idiomas salvo la última) |
|---|---|
| `scape-room-castell` | Scape Room Castell |
| `ultim-refugi` | Últim Refugi |
| `dia-de-campament` | Dia de Campament |
| `rutes` | Montca Rutes |
| `sports` | Montca Sports |
| `repte-5-cims` | Repte 5 Cims |
| `no-ho-se` | No ho sé / altra · No lo sé / otra |

La opción vacía del desplegable («Trie una activitat»), si se envía, se guarda como `no-ho-se`. Montca Camp e intermediación no están (G2).

## 3. Solicitud (lo que se envía)

| Campo | Nombre en el formulario | Obligatorio | Regla |
|---|---|---|---|
| Tipo | `tipo` | Sí | uno de §1 |
| Nombre | `nombre` | Sí | 1–200 caracteres tras recortar |
| Correo | `correo` | Sí | formato `algo@dominio.tld`, sin espacios, hasta 254 |
| Teléfono | `telefono` | No | vacío, o 9–15 cifras con espacios y un `+` delante opcional |
| Entidad | `entidad` | Sí en `escola`, `empresa`, `entitat` | 1–200; se descarta en los demás tipos |
| Personas | `personas` | Sí en los tipos con campos extra | entero 1–1000; se descarta en `particular` |
| Edades | `edades` | No | hasta 200; se descarta en `particular` |
| Fecha aproximada | `fecha` | Sí en los tipos con campos extra | 1–100; se descarta en `particular` |
| Actividad | `actividad` | No (vacío = `no-ho-se`) | uno de §2 |
| Mensaje | `mensaje` | Sí | 1–3000; conserva los saltos de línea |
| Privacidad | `privacidad` | Sí | `si` (casilla marcada) |
| Idioma | `idioma` | Sí | `ca` o `es` (campo oculto) |
| Campo trampa | `sitio_web` | — | tiene que llegar vacío |
| Tiempo | `ms` | — | solo con JavaScript; si llega, entero ≥ 3000 |

«Solo espacios» cuenta como vacío. Los textos se guardan tal cual (tildes, `ñ`, comillas).

Códigos de error por campo: `obligatorio`, `formato`, `demasiado_largo`, `fuera_de_rango`, `no_valido`.

## 4. Fila del CRM (pestaña `Sol·licituds`)

Orden de columnas (FR-034); la cabecera va en valenciano:

| # | Cabecera | Quién la rellena | Valor |
|---|---|---|---|
| A | Data | Script | fecha y hora de Madrid |
| B | Tipus | Script | nombre en valenciano del tipo |
| C | Nom | Script | |
| D | Correu | Script | |
| E | Telèfon | Script | vacío si no lo dio |
| F | Entitat | Script | vacío si no toca |
| G | Persones | Script | número o vacío |
| H | Edats | Script | |
| I | Data aproximada | Script | |
| J | Activitat | Script | nombre en valenciano |
| K | Missatge | Script | |
| L | Idioma | Script | `ca` / `es` |
| M | Privacitat | Script | `Sí (privacidad-v1)` |
| N | Estat | Script → Montca | empieza en `nova`; lista nova, contestada, en curs, tancada |
| O | Responsable | Montca | lista de `RESPONSABLES` (opcional) |
| P | Notes | Montca | |
| Q | Data de tancament | `onEdit` | se pone al pasar a `tancada`, se borra al salir |
| R | Avís no enviat | Script | vacío, `avís`, `resposta` o `avís i resposta` |

Los textos que empiezan por `=`, `+`, `-` o `@` se guardan con un apóstrofo delante (se ven tal cual, no se calculan). El *hash* de la IP **no** va en el Sheet.

### Estados

```text
nova ──► contestada ──► en curs ──► tancada
  ▲          │              │          │
  └──────────┴──────────────┴──────────┘  (cualquier cambio es libre; Montca decide)
```

- Al entrar en `tancada`: Q = ahora. Al salir de `tancada`: Q vacía.
- Caducada (rojo): `tancada` y Q más antigua que hoy menos 12 meses (formato condicional). El activador mensual cuenta estas filas y avisa; nunca borra.

## 5. Contador de intentos (caché del Apps Script)

| Clave | Valor | Caducidad |
|---|---|---|
| `sol:<ipHash>:<hora>` | número de solicitudes en esa hora | los segundos que faltan para acabar la hora |

Límite: 5. La sexta en la misma hora se rechaza (`limite_intentos`).

## 6. Configuración

| Dónde | Nombre | Qué |
|---|---|---|
| Netlify | `SOLICITUDES_APPS_SCRIPT_URL` | URL `/exec` de la aplicación web |
| Netlify | `SOLICITUDES_SECRETO` | el secreto compartido |
| Netlify | `IP_HASH_PEPPER` | ya existe (inscripciones) |
| Apps Script | `SECRETO` | el mismo valor que `SOLICITUDES_SECRETO` |
| Apps Script | `CORREOS_AVISO` | una o varias direcciones separadas por comas |
| Apps Script | `RESPONSABLES` | opcional: nombres separados por comas para el desplegable |
