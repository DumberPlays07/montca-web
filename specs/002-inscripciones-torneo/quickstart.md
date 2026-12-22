# Quickstart · Validar las inscripciones de principio a fin

Guía para comprobar que la feature funciona. **No contiene código ni migraciones**: el detalle está en [data-model.md](data-model.md) y en los [contratos](contracts/). Los comandos de `supabase`, `netlify` y los scripts nuevos **se concretan al implementar**; aquí se fija qué se ejecuta y qué debe verse.

Mientras no existan A-14 (Supabase de Montca), A-33 (Brevo de Montca, con el dominio `montcactiu.com` verificado) y A-32 (Netlify de Montca), la spec 001 sigue publicándose con `PUBLIC_FUENTE_PLAZAS=ninguna` y **nada de esto se activa en producción**.

## 0. Requisitos

| Qué | Para qué | Aprobación |
|---|---|---|
| Node ≥ 22.23 | Todo (ya es el del proyecto) | — |
| **CLI de Supabase y Docker** | Base local, migraciones y pgTAP | **Debe aceptarlos Pablo** (constitución VI): son herramientas de desarrollo, no dependencias de la web |
| CLI de Netlify (opcional) | `netlify dev`: probar las páginas y las Functions juntas en el navegador | Igual |
| Una cuenta de prueba de correo | Comprobar la entrega real y SPF/DKIM en el paso 7 | — |

Variables de entorno **solo locales** (archivo `.env`, que ya está en `.gitignore`; nunca se sube). Los nombres y para qué sirven están en [research R11](research.md#r11--configuración-y-secretos): `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (de la pila local), `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `IP_HASH_PEPPER`, `CODIGO_HASH_PEPPER`, `IBAN_ASOCIACION` (con un IBAN **de prueba claramente falso**), `CORREO_PROVEEDOR=memoria` o `consola`, `PUBLIC_FUENTE_PLAZAS=supabase`.

## 1. Base de datos desde cero

1. Arrancar la pila local de Supabase.
2. Reiniciar la base (`supabase db reset`): aplica las 8 migraciones **sobre una base vacía** y la semilla de desarrollo. Debe terminar sin errores.
3. Ejecutar los tests de base de datos (`supabase test db`).

**Debe verse**: migraciones aplicadas sin avisos; todos los tests pgTAP en verde, en particular permisos (`anon` no lee tablas ni ejecuta RPC), inmutabilidad de los registros y los 14 casos de la vista pública.
Comprobar a mano: `SELECT * FROM plazas_por_categoria` con la clave `anon` devuelve **las 5 columnas** y `inscripciones_abiertas = false` (la base nace cerrada).

## 2. Pruebas automáticas

1. `npm test`: genera los textos legales y ejecuta los tests unitarios (incluidos los de la 001 ampliados).
2. Ejecutar las pruebas de extremo a extremo y de concurrencia contra la base local (el script se llamará `test:e2e`).

**Debe verse**: todo en verde; las ocho pruebas E1 a E8 de [plan.md](plan.md#4-extremo-a-extremo-mínimas-de-los-flujos-p1-us1-a-us14) y la tabla de concurrencia con **exactamente 1** éxito en cada escenario de «última plaza». Si cualquiera de ellas da 2, **es un fallo de bloqueo**, no un test que ajustar.

## 3. Textos legales

1. `npm run generar:legal`.
2. Con `CONTEXT=production` en el entorno, repetirlo.

**Debe verse**: los dos generan el JSON. Hoy `docs/legal/` no tiene ninguna marca `BORRADOR` (el valenciano lo aprobó Saúl el 28/11/2026), así que el segundo **pasa**. Para comprobar la puerta de FR-098 y FR-099, añadir a mano `BORRADOR` a un texto en una copia local: el segundo debe **fallar** y decir qué texto la tiene.

## 4. Recorrido manual en el navegador

Con `netlify dev` (o `astro dev` apuntando a las Functions locales), correo `memoria` o `consola`, y las inscripciones **abiertas** desde el panel (paso 5). **Con la consola del navegador abierta: cero errores.** Probar a **375 px** y en escritorio, y recorrer cada formulario **solo con el teclado**.

| # | Recorrido | Qué debe verse |
|---|---|---|
| M1 | Página del torneo → «Inscriure's» → portal → «Crear equip» (juvenil/sénior) | Tres toques como máximo. La explicación de HU-02 antes de los campos, sin zoom ni desplazamiento horizontal. Al enviar: confirmación con **enlace y código**; el contador de la página del torneo sube **al recargar** |
| M2 | Lo mismo con fecha de 2012 | Aviso de que hace falta el correo del tutor y un teléfono; **no** se pide el nombre del capitán |
| M3 | Fecha de 2015, y fecha de 2010 con la pista `?categoria=infantil-cadet` | «No hay categoría» y propuesta de la categoría correcta |
| M4 | Abrir el enlace de invitación (`#t=…`) y escribir el código «123 456» en el portal | Mismo destino; con un código erróneo, «Código no válido»; con 11 intentos seguidos, un freno temporal |
| M5 | Formulario del tutor, con y sin datos de salud, con y sin A4 | Cada casilla con **su** texto y desmarcada; con salud y sin A4 no se envía y explica el consentimiento expreso; A3 abre la privacidad **en pestaña nueva sin perder lo rellenado** |
| M6 | Introducir el código, fallar, pedir otro, acertar | Mensajes que dicen qué hacer; «Reenviar» no se puede pulsar dos veces en un minuto; al acertar, la pantalla confirma y llega el correo de pago |
| M7 | Cerrar la página del código y volver desde el enlace del correo | Se puede pedir un código nuevo **sin rellenar de nuevo** |
| M8 | Panel del capitán (`#g=…`) | Solo nombres y estados; **ni correos, ni teléfonos, ni fechas, ni DNI, ni salud**; el enlace de invitación **no** lleva al panel |
| M9 | Doble clic en «Enviar» en cada formulario | Un solo equipo o jugador y un solo correo |
| M10 | Cerrar con el panel y volver a abrir; llenar una categoría | Mensajes de «plazo terminado» y «sin plazas»; el botón de esa categoría desaparece y la otra sigue abierta |
| M11 | Revisar en cada pantalla: etiquetas, errores asociados al campo, zonas de 44 px, estado entendible **sin color** | Cumple (verificarlo también con `/impeccable audit`) |
| M12 | Pestaña de red y código fuente de las páginas públicas | **Ninguna** petición fallida; **ningún** nombre de equipo ni dato personal en el HTML (SC-004) |

## 5. Panel de webmaster

1. Crear a mano un usuario en la pila local y añadirlo a `webmaster`; comprobar que **no hay registro público**. Al entrar por primera vez, dar de alta el segundo factor TOTP con una aplicación de autenticación; comprobar que sin el código no se ve nada (`403 mfa_requerida`) y que el 6.º intento de contraseña en 10 minutos da `429` (FR-109).
2. Entrar en `/admin/`: abrir las inscripciones; marcar un pago de un adulto y de un menor; probar los filtros y la búsqueda; renombrar y sacar a un jugador; reenviar un correo fallido.
3. Entrar con un usuario de Auth que **no** está en `webmaster`.

**Debe verse**: el contacto solo con el filtro «inscrito, pendiente de pago»; marcar el pago envía **C6 o C7 una sola vez** (desmarcar y marcar no reenvía); un menor sin verificar **no se puede marcar**; el usuario fuera de la tabla recibe 403; con las inscripciones cerradas se sigue marcando.

## 6. Plazos y borrados

Sin esperar días reales: **se mueven las fechas de los datos** (no el reloj).

| Prueba | Cómo | Debe verse |
|---|---|---|
| Recordatorio a las 24 h | Poner `creado_en` de una inscripción pendiente 25 h atrás y ejecutar la tarea programada **dos veces** | **Un** C3 |
| Borrado a las 48 h | `creado_en` 49 h atrás y ejecutar `purgar_caducados` | La inscripción y todo lo suyo desaparecen; el código ya no vale |
| Cierre automático | Poner `cierre_efectivo` en el pasado | La vista pública da `inscripciones_abiertas = false` y los formularios dicen que el plazo terminó, **sin ejecutar nada** |
| Borrado de inscripciones | Mover `ultimo_dia` para que `ahora ≥ ultimo_dia + 3 meses` | El panel avisa y activa el botón; al borrar **no** desaparecen registros de autorización, consentimientos de imagen vigentes ni la lista de futuras actividades |
| Borrado de registros | Mover `ultimo_dia` para que `ahora ≥ ultimo_dia + 1 año` | Se borran los registros de autorización y el de administración **menos la anotación de este borrado** |
| Antes de la fecha | Pulsar el botón y llamar al endpoint a mano | El botón está desactivado y el servidor responde `plazo_no_cumplido` |

## 7. Antes de abrir en producción (checklist de lanzamiento)

- [ ] **B-08**: la política de privacidad, el aviso legal y la de cookies publicados en `/privacitat`, `/avis-legal` y `/cookies` (y `/es/…`); el build de producción falla si `/privacitat` sigue siendo la página provisional (FR-099).
- [ ] A-32: el sitio de Netlify está en la cuenta de Montca. A-14: Supabase de Montca, región UE. A-33: Brevo a nombre de Montca, DPA aceptado y dominio verificado. A-12: dominio conectado a Netlify.
- [ ] SPF, DKIM y DMARC correctos: un correo de prueba llega a una bandeja real **y no a spam**, con las cabeceras en verde. Con la reescritura de enlaces de Brevo, el correo de prueba abre bien los enlaces con token: después de la redirección, la web recibe el fragmento (#…) completo. Si se pierde, no se abren inscripciones hasta resolverlo (por ejemplo, pasando el token en la ruta o en la query).
- [ ] En Supabase Auth: **registro público desactivado**; cuentas de webmaster creadas a mano; **verificación en dos pasos (TOTP) obligatoria y dada de alta por cada webmaster** (FR-109).
- [ ] Variables de Netlify solo para el contexto `production` y para Functions; las *deploy previews* **sin** claves de la base.
- [ ] `IBAN_ASOCIACION` con el IBAN real de Montca (y revisado por ellos).
- [ ] Los textos de `docs/legal/` sin `BORRADOR` (castellano aprobado por Montca y valenciano por Saúl, 28/11/2026) y el build de producción pasa; `privacidad.md` con `Versión: privacidad-v1` y Brevo, y `tratamientos.md` con Brevo (hecho en el PR #133); falta anotar el DPA de Brevo con su fecha (A-33).
- [x] Lista de términos ofensivos: **Montca no quiere lista** (O1, 20/12/2026). La tabla se queda vacía y el filtro no actúa; los nombres inadecuados se renombran desde el panel.
- [x] Montca sabe que **el plan gratuito de Supabase no tiene copia de seguridad automática** y que se pausa por inactividad; decisión anotada (O7, 20/12/2026: se sigue en el plan gratuito y se reactiva si Supabase avisa).
- [x] `docs/decisiones.md` con el proveedor de correo y `pg_cron` (PR #133).
- [ ] `docs/decisiones.md` con la aprobación de Pablo de la CLI de Supabase, Docker y `yaml` como `devDependency`.
- [ ] La cuenta atrás: abrir las inscripciones con el botón del panel y comprobar en la página del torneo que cambia a «obertes» sin publicar de nuevo.
- [ ] Repasar los mensajes de [spec.md](spec.md) uno por uno contra la checklist de [requirements.md](checklists/requirements.md).
