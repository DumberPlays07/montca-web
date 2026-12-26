# Guía: poner en marcha el CRM de solicitudes (C-03)

Pasos para dejar funcionando el formulario de solicitudes de Contacte con la **cuenta de Google de Montca**. Se hacen una vez. Tiempo: unos 30 minutos.

Lo que se monta: un Google Sheet que hace de CRM, un Apps Script pegado a ese Sheet que guarda cada solicitud y envía los correos, y dos variables en Netlify para que la web sepa adónde mandar las solicitudes.

> **Nada de lo que sale en estos pasos va al repositorio**: ni la URL del script, ni el secreto, ni los correos de aviso. Viven en las propiedades del script y en las variables de Netlify. El repositorio es público.

Antes de empezar:

- Entra en Google con la cuenta de Montca (la que tiene el Gmail de contacto). Todo se hace con ella: el script envía los correos desde esa cuenta.
- Ten a mano la carpeta `apps-script/solicitudes/` del repositorio (en GitHub o en tu copia): vas a copiar cuatro archivos.

---

## 1. Crear el Sheet

1. Abre [sheets.new](https://sheets.new) con la cuenta de Montca.
2. Arriba a la izquierda, cambia «Hoja de cálculo sin título» por **`Montca · Sol·licituds`**.
3. **Archivo → Configuración**: zona horaria **(GMT+01:00) Madrid** e idioma **España**. Guardar. (Las fórmulas del script funcionan con cualquier configuración regional; esta es para que las fechas y los números salgan como aquí.)

**Qué ves:** un Sheet vacío con ese nombre.

## 2. Pegar el script

1. En el Sheet: **Extensiones → Apps Script**. Se abre el editor en otra pestaña con un archivo `Código.gs`.
2. Arriba a la izquierda, cambia «Proyecto sin título» por **`Sol·licituds Montca`**.
3. Crea los tres archivos del script:
   - En `Código.gs`, borra lo que haya y pega **todo** el contenido de `apps-script/solicitudes/Codigo.js`. Renómbralo a `Codigo` (tres puntos junto al nombre → Cambiar nombre).
   - Pulsa **+** (junto a «Archivos») → **Secuencia de comandos**, llámalo `Logica` y pega todo `apps-script/solicitudes/Logica.js`.
   - Otra vez **+** → **Secuencia de comandos**, llámalo `Textos` y pega todo `apps-script/solicitudes/Textos.js`.
4. El manifiesto: **Configuración del proyecto** (rueda dentada, a la izquierda) → marca **Mostrar el archivo de manifiesto «appsscript.json» en el editor**. Vuelve al **Editor** (`< >`), abre `appsscript.json`, borra lo que haya y pega todo `apps-script/solicitudes/appsscript.json`.
5. Pulsa **Guardar proyecto** (icono del disquete) o `Ctrl + S`.

**Qué ves:** cuatro archivos (`appsscript.json`, `Codigo.gs`, `Logica.gs`, `Textos.gs`) y, a la izquierda, en **Servicios**, «Sheets». Si sale un error de sintaxis al guardar, casi siempre es que falta un trozo al pegar: vuelve a copiar el archivo entero.

## 3. Preparar la hoja y dar permisos

1. En la barra de arriba, en el desplegable de funciones, elige **`prepararHoja`** y pulsa **Ejecutar**.
2. Sale «Se necesita autorización» → **Revisar permisos** → elige la cuenta de Montca.
3. Sale «Google no ha verificado esta aplicación». Es normal: el script es vuestro y no está publicado. Pulsa **Configuración avanzada** → **Ir a Sol·licituds Montca (no seguro)**.
4. Revisa la lista (ver y editar hojas de cálculo, enviar correo en tu nombre, ejecutar cuando no estás presente) y pulsa **Permitir**.

**Qué ves:** en el registro de ejecución, «Ejecución completada». En el Sheet hay dos pestañas:

- **Sol·licituds**, con la cabecera de 18 columnas en negrita (de «Data» a «Avís no enviat») y la primera fila fija.
- **Resum**, con los recuentos a cero.

En **Datos → Vistas de filtro** salen cinco vistas («Per estat: nova», «Per tipus: escoles»…). Si no salen, el servicio Sheets no está activo: revisa el paso 2.4.

**Si se para con un error de fórmula** (en los colores o en las vistas) o en «Resum» sale `#ERROR!`, el `Codigo` pegado es anterior al 26/12/2026: separaba los argumentos con comas, y en una hoja en España van con `;`. Pega la versión actual de `Codigo.js` y vuelve a lanzar `prepararHoja`.

`prepararHoja` se puede volver a lanzar cuando quieras (por ejemplo, después de poner `RESPONSABLES`): no borra filas ni duplica nada.

## 4. Poner las propiedades del script

**Configuración del proyecto** (rueda dentada) → abajo, **Propiedades del script** → **Añadir propiedad del script**. Crea:

| Propiedad | Valor |
|---|---|
| `SECRETO` | una contraseña larga y aleatoria (ver abajo) |
| `CORREOS_AVISO` | el correo o correos que reciben cada solicitud, separados por comas: `uno@ejemplo.com, otro@ejemplo.com` |
| `RESPONSABLES` | opcional: los nombres para el desplegable «Responsable», separados por comas: `Nom1, Nom2` |

Pulsa **Guardar propiedades del script**.

**El secreto:** al menos 32 letras y números al azar, sin espacios. Por ejemplo, con el generador de contraseñas de tu gestor (solo letras y números, 40 caracteres), o en PowerShell:

```powershell
[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
```

Guárdalo en el gestor de contraseñas de Montca: lo vas a pegar también en Netlify (paso 8). No lo mandes por WhatsApp ni por correo.

Si pusiste `RESPONSABLES`, vuelve a lanzar `prepararHoja` para que salga el desplegable.

## 5. Probar el correo

En el desplegable de funciones elige **`probarCorreo`** → **Ejecutar**.

**Qué ves:** en las direcciones de `CORREOS_AVISO` llega «[PROVA] Nova sol·licitud: Escola o AMPA · Prova del formulari», desde la cuenta de Montca. Si no llega en un par de minutos, mira la carpeta de spam y revisa que `CORREOS_AVISO` esté bien escrito.

## 6. Crear el aviso mensual de plazos

En el desplegable elige **`crearActivador`** → **Ejecutar**.

**Qué ves:** en **Activadores** (el reloj, a la izquierda) hay uno: `revisarPlazos`, «Basado en tiempo», día 1 de cada mes de 9 a 10. El día 1 de cada mes cuenta las solicitudes «tancada» de hace más de 12 meses (salen en rojo en la hoja) y, si hay alguna, envía un aviso a `CORREOS_AVISO`. **Nunca borra nada**: borrarlas lo hace una persona, junto con los correos de aviso de esas solicitudes (registro de tratamientos, T1).

Lanzarlo otra vez no crea un segundo activador: borra el que hubiera y crea uno nuevo.

## 7. Publicar el script como aplicación web

1. Arriba a la derecha: **Implementar → Nueva implementación**.
2. Rueda dentada junto a «Seleccionar tipo» → **Aplicación web**.
3. Rellena:
   - Descripción: `v1`.
   - Ejecutar como: **Yo** (la cuenta de Montca).
   - Quién tiene acceso: **Cualquier usuario**.
4. **Implementar**. Si vuelve a pedir permisos, acéptalos como en el paso 3.
5. Copia la **URL de la aplicación web** (acaba en `/exec`).

**Qué ves:** la URL. Guárdala junto al secreto. «Cualquier usuario» es necesario porque quien llama es la web, no una persona con cuenta de Google; lo que impide que otro la use es el secreto.

## 8. Poner las variables en Netlify

En Netlify: el sitio → **Site configuration → Environment variables → Add a variable → Add a single variable**. Crea dos:

| Key | Value |
|---|---|
| `SOLICITUDES_APPS_SCRIPT_URL` | la URL del paso 7 |
| `SOLICITUDES_SECRETO` | el mismo secreto que `SECRETO` del paso 4 |

En cada una:

- Marca **Contains secret values**.
- Scopes: **Builds** y **Functions**, si Netlify deja elegirlos. *Builds* es lo que hace que el formulario salga en la web; *Functions*, lo que permite enviarlo.
- Deploy contexts: **Production**. Si queréis probarlo antes en la vista previa de un PR, también **Deploy Previews**.

`IP_HASH_PEPPER` ya existe (la usan las inscripciones). El formulario la reutiliza: no hay que tocarla.

**El formulario no sale hasta que se vuelve a publicar la web.** La web mira al construirse si las dos variables existen (solo si existen, nunca su valor):

- **Si falta alguna o está vacía**, Contacte se queda con WhatsApp y el correo, sin formulario, y el botón de presupuesto de Escoles lleva a Contacte sin más.
- **Con las dos puestas**, el siguiente despliegue publica el formulario, y Escoles lleva a él.

Lo mismo al revés: para retirar el formulario, borrad una de las dos y volved a publicar. Hasta entonces seguiría a la vista y enviarlo daría error.

Cada despliegue de producción gasta créditos (`docs/decisiones.md`), así que lo normal es no lanzar uno a propósito: el formulario sale solo en el próximo release de `develop` a `main`. Para probar antes, usad la vista previa de un PR (con «Deploy Previews» marcado).

## 9. Prueba completa

Con la web ya desplegada (o en la vista previa), en `/contacte/#formulari`:

| Prueba | Qué tiene que pasar |
|---|---|
| Solicitud de particular en valenciano | página «Hem rebut la seua sol·licitud»; fila nueva en estado «nova»; aviso en `CORREOS_AVISO` con el botón a la fila y que, al responder, va al solicitante; respuesta automática en valenciano, de vosté, sin repetir el mensaje |
| Escuela en castellano desde el botón de la página de Escuelas | el tipo «Escuela o AMPA» ya marcado; fila con entidad, personas y fecha; respuesta en castellano |
| Con JavaScript desactivado | todos los campos a la vista; mismo resultado tras enviar |
| Seis envíos seguidos desde la misma conexión | el sexto lleva a la página de error y en la hoja hay cinco filas (el límite se reinicia cada hora) |
| Estado de una fila a «tancada» | se rellena «Data de tancament»; al pasarla a «en curs» se borra |
| «Data de tancament» de una fila tancada cambiada a mano a hace 13 meses | la fila sale en rojo; lanzar `revisarPlazos` a mano envía el aviso «Sol·licituds per esborrar: 1» |
| Pestaña «Resum» | los recuentos cuadran con las filas |

Borra después las filas de prueba.

Si algo falla, mira:

- Si en Contacte no sale el formulario: falta una de las dos variables en ese contexto (Production o Deploy Previews), no tiene el alcance *Builds* o no se ha vuelto a publicar después de ponerlas.
- Netlify → **Logs → Functions → solicitud**: una línea por envío con el resultado (`ok`, `no_disponible`, `limite_intentos`…). Sin datos personales.
- Apps Script → **Ejecuciones** (a la izquierda): cada `doPost` con su resultado. Sin datos personales.
- Si todo da `no_disponible`: casi siempre el secreto no coincide entre Netlify y el script, o la URL no es la `/exec` de la implementación.

## Uso diario

- Cada solicitud entra como fila nueva en «nova» (ámbar). Responde desde el correo de aviso (el «Responder» va al solicitante) o por WhatsApp si dejó el teléfono.
- Cambia «Estat» a medida que avanza: contestada (verde), en curs (azul), tancada (gris). Al cerrarla se pone la fecha sola.
- Si la columna «Avís no enviat» tiene algo (en rojo), ese correo no salió: el aviso, la respuesta o los dos. La solicitud está guardada igualmente; contesta a mano.
- Las filas en rojo llevan cerradas más de 12 meses: hay que borrarlas, y también sus correos de aviso.

## Cambiar el script más adelante

1. Pega la versión nueva del archivo que cambie, en el editor, y guarda. Si cambia `prepararHoja`, lánzala otra vez.
2. **Implementar → Gestionar implementaciones** → lápiz de la implementación activa → Versión: **Nueva versión** → **Implementar**.

La URL no cambia, así que no hay que tocar Netlify. (Si haces «Nueva implementación» en vez de editar la existente, sale otra URL y habría que cambiarla en Netlify.)

## Si Montca pasa a Google Workspace

Ver A-25 en `docs/tareas.md` y el apartado de Google en `docs/legal/tratamientos.md`. Hay que repetir esta guía con la cuenta nueva (Sheet, script, propiedades, implementación, las dos variables de Netlify y volver a publicar) y pasar las filas abiertas del Sheet viejo al nuevo.
