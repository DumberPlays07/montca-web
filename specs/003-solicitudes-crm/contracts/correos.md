# Contrato: correos del Apps Script

Los textos viven en `apps-script/solicitudes/Textos.js` (`{ ca, es }`). Formato: la **Plantilla de correo** de `DESIGN.md` (HTML con tablas y estilos en línea, sin imágenes, más texto plano con el mismo orden). Todo texto que escribió el solicitante se escapa. Remitente: la cuenta de Montca, con el nombre «Montca Actiu».

## S1 · Aviso a Montca

- **A**: todas las direcciones de `CORREOS_AVISO`. **Responder a**: el correo del solicitante.
- **Idioma**: valenciano (es interno), con el idioma del solicitante entre los datos.
- **Asunto**: `Nova sol·licitud: <tipus> · <nom>` (el punto entre datos va como carácter en el asunto: es texto plano).
- **Contenido**: frase «Ha arribat una sol·licitud nova pel formulari de la web.»; botón «Obrir la fila al full» con el enlace a la fila (y la dirección debajo); todos los datos («**Rótulo:** valor»), con el mensaje entero respetando los saltos de línea; recordatorio «Responeu a aquest correu per a escriure directament a la persona.»

## S2 · Respuesta automática

- **A**: el correo del solicitante. **Responder a**: la cuenta de Montca (por defecto).
- **Idioma**: el de la solicitud. **Trato de usted.** No repite el mensaje (D12).
- **ca**: asunto «Hem rebut la seua sol·licitud · Montca Actiu». Títol «Hem rebut la seua sol·licitud». Text: «Gràcies per escriure'ns. Li responem en menys de 24 hores, per correu o per WhatsApp si ens ha deixat el telèfon.» Aviso: «Si li corre pressa, escriga'ns per WhatsApp:» y el enlace `wa.me` con el número principal. Pie: «Associació Juvenil i Esportiva Montca Actiu · montcactiu.com».
- **es**: asunto «Hemos recibido su solicitud · Montca Actiu». Título «Hemos recibido su solicitud». Texto: «Gracias por escribirnos. Le respondemos en menos de 24 horas, por correo o por WhatsApp si nos ha dejado el teléfono.» Aviso: «Si tiene prisa, escríbanos por WhatsApp:» y el enlace. Pie igual.

## S3 · Aviso de plazos (mensual)

- **A**: `CORREOS_AVISO`. Solo si hay alguna fila caducada.
- **Asunto**: `Sol·licituds per esborrar: <n>`.
- **Contenido**: «Hi ha <n> sol·licituds tancades fa més de 12 mesos (marcades en roig al full). Cal esborrar-les, i també els correus d'avís d'aquestes sol·licituds (registre de tractaments, T1).» y el enlace al Sheet.

## Cuota y fallos

Antes de enviar se mira la cuota restante. Si no llega para los dos, sale primero S1. Cada envío va en su propio `try`; lo que falle se apunta en la columna R (FR-038). La fila ya está guardada antes de intentar ningún correo.
