# Textos de las casillas y autorización del tutor

Textos de A-18 en castellano, **aprobados por Montca el 29/11/2026**. Traducción al valenciano revisada y aprobada el 28/11/2026; los textos `-ca` van debajo de cada casilla en castellano. B-08 los pasa a `src/content`. Sale de [tratamientos.md](tratamientos.md) (T4, T5, T6 y T9) y de las [historias de usuario de las inscripciones](../historias-usuario-inscripciones.md) v3.1 (HU-06, HU-08 y Anexo A), y completa la [política de privacidad](privacidad.md) y la [información de cada formulario](capas-formularios.md). Adaptado el 2026-11-28.

Notas para quien mantenga estos textos (no forman parte de los textos):

- Cada texto tiene un **identificador de versión**. La web guarda qué versión aceptó cada persona (T4, T5, T6, T9). Si un texto cambia después de publicarse, se crea una versión nueva y la anterior no se borra de este archivo.
- **Los textos `-v1` anteriores a esta actualización quedan sustituidos** por los `-v2` (`autorizacion-tutor-v1`, `imagen-menor-v1`, `info-actividades-tutor-v1`, `imagen-adulto-v1` e `info-actividades-v1`) y no se usan. Ya no existe la autorización en papel.
- Los textos de las casillas de menores (A1 a A7) son **los literales del Anexo A de las historias de usuario**, sin cambiar ni una palabra. Cualquier cambio crea una versión nueva.
- Los textos de las casillas del formulario juvenil/sénior (apartado 1) están **aprobados por Montca (28/11/2026)**. Se redactaron a partir de los de menores, adaptados a un adulto que se inscribe a sí mismo. Las casillas de imagen y de futuras actividades no repiten que el permiso se puede retirar: eso se dice en el recuadro informativo del formulario ([capas-formularios.md](capas-formularios.md)) y en la [política de privacidad](privacidad.md).
- En todos los formularios, **ninguna casilla viene marcada** y no hay una casilla de "aceptar todo".
- Los huecos entre llaves se rellenan con los datos de cada evento. Así los textos sirven para el siguiente evento sin cambiarlos. Para el torneo de Navidad:
  - `{evento}`: Torneo Multideporte de Invierno de Montca Sports
  - `{fechas}`: los días 27 de diciembre de 2026 y 3 de enero de 2027
  - `{lugar}`: el Poliesportiu Municipal de Cocentaina
- **Imagen de menores de 14 a 17 años** (decidido el 29/11/2026). En **juvenil/sénior** (16 y 17 años) el permiso lo da el propio jugador con su casilla `imagen-adulto-v2`: el art. 7 LOPDGDD permite consentir desde los 14 años y la LO 1/1982 deja que el menor con madurez suficiente consienta sobre su imagen. En **infantil/cadete** (12 a 15 años) lo da el tutor con A6 (`imagen-menor-v2`), "respetando la opinión del menor", porque es el tutor quien rellena todo el formulario.
- El enlace a las normas va a la página de la normativa de cada idioma (`/esdeveniments/torneig-nadal-2026/normes/` y `/es/esdeveniments/torneig-nadal-2026/normes/`).
- Las casillas opcionales llevan debajo el aviso "Opcional". No marcarlas no impide inscribirse.
- **Una sola casilla de privacidad por formulario** (decidido el 28/11/2026). En los formularios de inscripción, la casilla de protección de datos (`proteccion-datos-adulto-v1` en adultos y A3 en menores) es la que deja constancia de que se ha informado, y el recuadro de [capas-formularios.md](capas-formularios.md) va sin casilla propia. Ya no hay una casilla "He leído la política de privacidad" aparte en estos formularios. Ni una ni otra **son un consentimiento**: la base legal es la inscripción que se solicita (art. 6.1.b RGPD).

---

## 1. Formulario juvenil/sénior · aprobado por Montca (28/11/2026)

Lo rellena el propio jugador. No se piden datos de salud.

| Casilla | Identificador | Obligatoria |
| --- | --- | --- |
| Normas y condiciones del torneo | `normas-adulto-v1` | Sí |
| Declaración de aptitud para participar | `aptitud-adulto-v1` | Sí |
| Protección de datos | `proteccion-datos-adulto-v1` | Sí |
| Derechos de imagen | `imagen-adulto-v2` | No |
| Información sobre futuras actividades | `info-actividades-v2` | No |

### Normas y condiciones del torneo · `normas-adulto-v1` · obligatoria

- [ ] Conozco y acepto las [normas y condiciones de participación del {evento}](/es/esdeveniments/torneig-nadal-2026/normes/) y sus medidas de seguridad. El torneo se celebra {fechas} en {lugar}.

> Obligatoria. Sin marcarla no puede inscribirse.

**Versió en valencià · `normas-adulto-v1-ca`**

- [ ] Conec i accepte les [normes i condicions de participació del {evento}](/esdeveniments/torneig-nadal-2026/normes/) i les seues mesures de seguretat. El torneig se celebra {fechas} en {lugar}.

> Obligatòria. Sense marcar-la no pot inscriure's.

### Declaración de aptitud · `aptitud-adulto-v1` · obligatoria

- [ ] Declaro que estoy en condiciones de participar en el {evento} y que los datos que facilito son correctos.

> Obligatoria. Sin marcarla no puede inscribirse.

**Versió en valencià · `aptitud-adulto-v1-ca`**

- [ ] Declare que estic en condicions de participar en el {evento} i que les dades que facilite són correctes.

> Obligatòria. Sense marcar-la no pot inscriure's.

### Protección de datos · `proteccion-datos-adulto-v1` · obligatoria

- [ ] He leído la información sobre protección de datos y la [política de privacidad](/privacidad) de Montca Actiu.

> Obligatoria. Sin marcarla no puede inscribirse.

**Versió en valencià · `proteccion-datos-adulto-v1-ca`**

- [ ] He llegit la informació sobre protecció de dades i la [política de privacitat](/privacidad) de Montca Actiu.

> Obligatòria. Sense marcar-la no pot inscriure's.

### Derechos de imagen · `imagen-adulto-v2` · opcional

- [ ] Autorizo a Montca Actiu a realizar y publicar fotografías y vídeos en los que yo aparezca durante el {evento}, en la web y en los perfiles oficiales de la asociación.

> Opcional. Puede inscribirse igualmente sin marcar esta casilla.

**Versió en valencià · `imagen-adulto-v2-ca`**

- [ ] Autoritze Montca Actiu a fer i publicar fotografies i vídeos en què jo aparega durant el {evento}, en la web i en els perfils oficials de l'associació.

> Opcional. Pot inscriure's igualment sense marcar aquesta casella.

### Información sobre futuras actividades · `info-actividades-v2` · opcional

- [ ] Quiero recibir por correo electrónico información sobre futuras actividades y eventos organizados por Montca Actiu.

> Opcional. Puede inscribirse igualmente sin marcar esta casilla.

**Versió en valencià · `info-actividades-v2-ca`**

- [ ] Vull rebre per correu electrònic informació sobre futures activitats i esdeveniments organitzats per Montca Actiu.

> Opcional. Pot inscriure's igualment sense marcar aquesta casella.

---

## 2. Formulario infantil/cadete (tutor)

Lo rellena el padre, la madre o el tutor legal del menor. Los textos son los literales del Anexo A de las historias de usuario.

| # | Casilla | Identificador | Obligatoria |
| --- | --- | --- | --- |
| A1 | Declaración de representación legal | `representacion-tutor-v2` | Sí |
| A2 | Autorización de participación | `participacion-menor-v2` | Sí |
| A3 | Protección de datos | `proteccion-datos-menor-v2` | Sí |
| A4 | Consentimiento específico de datos de salud | `salud-menor-v2` | **Solo si** se rellena algún campo de salud |
| A5 | Emergencias médicas | `emergencias-menor-v2` | Sí |
| A6 | Derechos de imagen | `imagen-menor-v2` | No |
| A7 | Información sobre futuras actividades | `info-actividades-tutor-v2` | No |

Los campos de salud del menor (alergias, lesiones actuales, enfermedad o circunstancia relevante para la práctica deportiva, medicación de emergencia y otras observaciones) son todos opcionales. Si no se rellena ninguno, no se exige A4 y no se guarda ningún dato de salud.

### A1 · Declaración de representación legal · `representacion-tutor-v2` · obligatoria

- [ ] Declaro que soy el padre, la madre o el tutor legal del menor cuyos datos facilito y que estoy autorizado/a para realizar esta inscripción. Confirmo que los datos proporcionados son correctos.

> Obligatoria. Sin esta declaración el menor no queda inscrito.

**Versió en valencià · `representacion-tutor-v2-ca`**

- [ ] Declare que sóc el pare, la mare o el tutor legal del menor les dades del qual facilite i que estic autoritzat/ada per a fer aquesta inscripció. Confirme que les dades proporcionades són correctes.

> Obligatòria. Sense aquesta declaració el menor no queda inscrit.

### A2 · Autorización de participación · `participacion-menor-v2` · obligatoria

- [ ] Autorizo al menor a participar en el torneo organizado por la Associació Juvenil i Esportiva Montca Actiu y manifiesto que conozco y acepto sus [normas, condiciones de participación](/es/esdeveniments/torneig-nadal-2026/normes/) y medidas de seguridad.

> Obligatoria. Sin esta autorización el menor no queda inscrito.

**Versió en valencià · `participacion-menor-v2-ca`**

- [ ] Autoritze el menor a participar en el torneig organitzat per l'Associació Juvenil i Esportiva Montca Actiu i manifeste que conec i accepte les seues [normes, condicions de participació](/esdeveniments/torneig-nadal-2026/normes/) i mesures de seguretat.

> Obligatòria. Sense aquesta autorització el menor no queda inscrit.

### A3 · Protección de datos · `proteccion-datos-menor-v2` · obligatoria

- [ ] He leído la información sobre protección de datos y la política de privacidad de Montca Actiu.

> Obligatoria. Sin marcarla el menor no queda inscrito.

**Versió en valencià · `proteccion-datos-menor-v2-ca`**

- [ ] He llegit la informació sobre protecció de dades i la política de privacitat de Montca Actiu.

> Obligatòria. Sense marcar-la el menor no queda inscrit.

### A4 · Datos de salud · `salud-menor-v2` · obligatoria solo si se rellenan datos de salud

- [ ] Autorizo expresamente el tratamiento de los datos de salud que facilito sobre el menor, exclusivamente para valorar y atender las necesidades de seguridad y asistencia durante el torneo, conforme a la información de privacidad.

> Obligatoria solo si rellena algún dato de salud. Si no rellena ninguno, no se guarda ningún dato de salud.

**Versió en valencià · `salud-menor-v2-ca`**

- [ ] Autoritze expressament el tractament de les dades de salut que facilite sobre el menor, exclusivament per a valorar i atendre les necessitats de seguretat i assistència durant el torneig, conforme a la informació de privacitat.

> Obligatòria només si emplena alguna dada de salut. Si no n'emplena cap, no es guarda cap dada de salut.

### A5 · Emergencias médicas · `emergencias-menor-v2` · obligatoria

- [ ] Autorizo a Montca Actiu a contactar con los servicios de emergencia cuando resulte necesario, facilitar a los profesionales sanitarios la información relevante disponible y avisar a los contactos de emergencia indicados.

> Obligatoria. Sin esta autorización el menor no queda inscrito.

**Versió en valencià · `emergencias-menor-v2-ca`**

- [ ] Autoritze Montca Actiu a contactar amb els serveis d'emergència quan siga necessari, facilitar als professionals sanitaris la informació rellevant disponible i avisar els contactes d'emergència indicats.

> Obligatòria. Sense aquesta autorització el menor no queda inscrit.

### A6 · Derechos de imagen · `imagen-menor-v2` · opcional

- [ ] Como tutor legal, y respetando la opinión del menor, autorizo a Montca Actiu a realizar y publicar fotografías y vídeos en los que aparezca durante el torneo, en la web y en los perfiles oficiales de la asociación.

> Opcional. El menor puede inscribirse igualmente sin marcar esta casilla.

**Versió en valencià · `imagen-menor-v2-ca`**

- [ ] Com a tutor legal, i respectant l'opinió del menor, autoritze Montca Actiu a fer i publicar fotografies i vídeos en què aparega durant el torneig, en la web i en els perfils oficials de l'associació.

> Opcional. El menor pot inscriure's igualment sense marcar aquesta casella.

### A7 · Información sobre futuras actividades · `info-actividades-tutor-v2` · opcional

- [ ] Quiero recibir por correo electrónico información sobre futuras actividades y eventos organizados por Montca Actiu.

> Opcional. El menor puede inscribirse igualmente sin marcar esta casilla.

**Versió en valencià · `info-actividades-tutor-v2-ca`**

- [ ] Vull rebre per correu electrònic informació sobre futures activitats i esdeveniments organitzats per Montca Actiu.

> Opcional. El menor pot inscriure's igualment sense marcar aquesta casella.

---

## Términos decididos en valenciano

Traducción revisada y aprobada por Saúl (28/11/2026). Para B-08 y los textos futuros, se usa siempre:

- «cookies», no «galetes».
- «privacitat», no «privadesa».
- «base legal», no «base jurídica».
- «esdeveniment», no «event».
- «la web» y «en la web», no «el web» ni «a la web».
- «emplenar», no «omplir».
- «ací», no «aquí»; «tindre», no «tenir».
- «interés legítim», no «interès».

Valores de los huecos en valenciano (los huecos se quedan como `{evento}`, `{fechas}` y `{lugar}`). Para el torneo de Navidad:

- `{evento}`: Torneig Multiesportiu d'Hivern de Montca Sports
- `{fechas}`: els dies 27 de desembre de 2026 i 3 de gener de 2027
- `{lugar}`: el Poliesportiu Municipal de Cocentaina
