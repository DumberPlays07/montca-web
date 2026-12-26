/**
 * Textos.js — correos del CRM de solicitudes de Montca (spec 003, contracts/correos.md).
 *
 * S1: aviso a Montca (en valenciano, interno). S2: respuesta automática al solicitante, en su idioma y de
 * usted, sin repetir su mensaje (D12). S3: aviso mensual de solicitudes por borrar (D17).
 *
 * Sigue la Plantilla de correo de DESIGN.md: HTML con tablas y estilos en línea, sin imágenes, más una
 * versión en texto plano con el mismo orden. Los colores van en hex porque un correo no lee las variables
 * CSS: si cambia un token de la web, se cambia también aquí. Todo lo que escribió el solicitante se escapa.
 * Se prueba en Node (apps-script/solicitudes/textos.test.ts).
 */
var Textos = (function () {
	var BOIRA = '#f1f6ef';
	var HERBA_CLARA = '#dff3d7';
	var PEDRA = '#f3e6c8';
	var TINTA = '#1f3324';
	var VERD_BOSC = '#375639';
	var TEULA = '#9c5530';
	var BLANCO = '#ffffff';
	var FUENTE = 'Overpass, Arial, Helvetica, sans-serif';

	/** Número principal de WhatsApp de Montca: es público (pie de la web, src/components/contacto.ts). */
	var WHATSAPP = 'https://wa.me/34722796066';
	var PIE = 'Associació Juvenil i Esportiva Montca Actiu · montcactiu.com';

	var RESPUESTA = {
		ca: {
			asunto: 'Hem rebut la seua sol·licitud · Montca Actiu',
			titulo: 'Hem rebut la seua sol·licitud',
			texto: "Gràcies per escriure'ns. Li responem en menys de 24 hores, per correu o per WhatsApp si ens ha deixat el telèfon.",
			aviso: "Si li corre pressa, escriga'ns per WhatsApp:",
		},
		es: {
			asunto: 'Hemos recibido su solicitud · Montca Actiu',
			titulo: 'Hemos recibido su solicitud',
			texto: 'Gracias por escribirnos. Le respondemos en menos de 24 horas, por correo o por WhatsApp si nos ha dejado el teléfono.',
			aviso: 'Si tiene prisa, escríbanos por WhatsApp:',
		},
	};

	/** Todos los atributos van entre comillas dobles: el apóstrofo no hace falta escaparlo (y se lee en valenciano). */
	function escapar(valor) {
		return String(valor === undefined || valor === null ? '' : valor)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	/** Escapa y respeta los saltos de línea. */
	function escaparConSaltos(valor) {
		return escapar(valor).replace(/\r?\n/g, '<br>');
	}

	function parrafo(html, estilo) {
		return '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:' + TINTA + ';' + (estilo || '') + '">' + html + '</p>';
	}

	function enlace(url) {
		return '<a href="' + escapar(url) + '" style="color:' + VERD_BOSC + ';text-decoration:underline;word-break:break-all">' + escapar(url) + '</a>';
	}

	function boton(texto, url) {
		return (
			'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 8px"><tr><td style="background:' +
			TEULA +
			'"><a href="' +
			escapar(url) +
			'" style="display:inline-block;padding:12px 24px;line-height:20px;font-size:16px;font-weight:700;color:' +
			BLANCO +
			';text-decoration:none">' +
			escapar(texto) +
			'</a></td></tr></table>' +
			parrafo(enlace(url), 'font-size:14px')
		);
	}

	function bloque(html, fondo) {
		return '<div style="margin:0 0 16px;padding:16px;background:' + fondo + '">' + html + '</div>';
	}

	/** Columna de 600 px sobre Boira: marca, título, contenido y pie tras una línea Verd bosc. */
	function plantilla(titulo, contenido) {
		return (
			'<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"></head>' +
			'<body style="margin:0;padding:0;background:' +
			BOIRA +
			'"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' +
			BOIRA +
			'"><tr><td style="padding:24px"><table role="presentation" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;margin:0 auto;font-family:' +
			FUENTE +
			'"><tr><td>' +
			'<p style="margin:0 0 16px;font-size:14px;font-weight:700;color:' +
			VERD_BOSC +
			'">Montca Actiu</p>' +
			'<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:700;color:' +
			VERD_BOSC +
			'">' +
			escapar(titulo) +
			'</h1>' +
			contenido +
			'<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ' +
			VERD_BOSC +
			';font-size:14px;line-height:1.5;color:' +
			TINTA +
			'">' +
			escapar(PIE) +
			'</p></td></tr></table></td></tr></table></body></html>'
		);
	}

	/** Los datos de la solicitud, sin los vacíos, como pares [rótulo, valor]. */
	function datosDeSolicitud(datos) {
		var personas = typeof datos.personas === 'number' ? String(datos.personas) : '';
		return [
			['Tipus', datos.tipoNombre],
			['Nom', datos.nombre],
			['Correu', datos.correo],
			['Telèfon', datos.telefono],
			['Entitat', datos.entidad],
			['Persones', personas],
			['Edats', datos.edades],
			['Data aproximada', datos.fecha],
			['Activitat', datos.actividadNombre],
			['Idioma', datos.idioma],
			['Missatge', datos.mensaje],
		].filter(function (par) {
			return par[1] !== undefined && par[1] !== null && String(par[1]).trim() !== '';
		});
	}

	/** S1 · Aviso a Montca. `enlace` es el de la fila en el Sheet. */
	function avisoMontca(datos, enlaceFila) {
		var pares = datosDeSolicitud(datos);
		var intro = 'Ha arribat una sol·licitud nova pel formulari de la web.';
		var recordatorio = 'Responeu a aquest correu per a escriure directament a la persona.';
		var texto =
			intro +
			'\n\nObrir la fila al full:\n' +
			enlaceFila +
			'\n\n' +
			pares
				.map(function (par) {
					return par[0] + ': ' + par[1];
				})
				.join('\n') +
			'\n\n' +
			recordatorio +
			'\n\n' +
			PIE;
		var detalles = pares
			.map(function (par) {
				return parrafo('<strong>' + escapar(par[0]) + ':</strong> ' + escaparConSaltos(par[1]));
			})
			.join('');
		var html = plantilla(
			'Nova sol·licitud',
			parrafo(escapar(intro)) + boton('Obrir la fila al full', enlaceFila) + bloque(detalles, HERBA_CLARA) + parrafo(escapar(recordatorio)),
		);
		return { asunto: 'Nova sol·licitud: ' + datos.tipoNombre + ' · ' + datos.nombre, texto: texto, html: html };
	}

	/** S2 · Respuesta automática. Solo depende del idioma: no puede repetir el mensaje del solicitante. */
	function respuestaAutomatica(idioma) {
		var t = RESPUESTA[idioma === 'es' ? 'es' : 'ca'];
		var texto = t.titulo + '\n\n' + t.texto + '\n\n' + t.aviso + '\n' + WHATSAPP + '\n\n' + PIE;
		var html = plantilla(t.titulo, parrafo(escapar(t.texto)) + bloque(parrafo(escapar(t.aviso), 'margin-bottom:8px') + parrafo(enlace(WHATSAPP), 'margin:0'), PEDRA));
		return { asunto: t.asunto, texto: texto, html: html };
	}

	/** S3 · Aviso mensual: cuántas solicitudes cerradas hace más de 12 meses hay que borrar. */
	function avisoPlazos(cuantas, urlSheet) {
		var frase =
			'Hi ha ' +
			cuantas +
			" sol·licituds tancades fa més de 12 mesos (marcades en roig al full). Cal esborrar-les, i també els correus d'avís d'aquestes sol·licituds (registre de tractaments, T1).";
		var texto = frase + '\n\n' + urlSheet + '\n\n' + PIE;
		var html = plantilla('Sol·licituds per esborrar', parrafo(escapar(frase)) + parrafo(enlace(urlSheet)));
		return { asunto: 'Sol·licituds per esborrar: ' + cuantas, texto: texto, html: html };
	}

	return { avisoMontca: avisoMontca, respuestaAutomatica: respuestaAutomatica, avisoPlazos: avisoPlazos };
})();
