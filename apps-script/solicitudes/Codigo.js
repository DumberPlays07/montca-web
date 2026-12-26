/**
 * Codigo.js — la capa de Google del CRM de solicitudes de Montca (spec 003, contracts/apps-script.md).
 *
 * Usa los servicios de Apps Script (hoja, caché, bloqueo, correo, propiedades), así que no se prueba en Node:
 * se prueba a mano siguiendo docs/guia-solicitudes-apps-script.md. Todo lo que se puede probar sin Google
 * vive en Logica.js y Textos.js.
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script), nunca en este archivo:
 * - SECRETO: el mismo valor que SOLICITUDES_SECRETO en Netlify.
 * - CORREOS_AVISO: direcciones que reciben el aviso, separadas por comas.
 * - RESPONSABLES (opcional): nombres para el desplegable «Responsable», separados por comas.
 *
 * Funciones que lanza Montca a mano desde el editor: prepararHoja, crearActivador y probarCorreo.
 * Google lanza doPost (la web), onEdit (al editar la hoja) y revisarPlazos (el activador mensual).
 */

var HOJA_SOLICITUDES = 'Sol·licituds';
var HOJA_RESUMEN = 'Resum';
var REMITENTE = 'Montca Actiu';
var ESPERA_BLOQUEO_MS = 10000;
// Números fijos y no `Logica.…`: Apps Script no garantiza que Logica.js se cargue antes que este archivo, así
// que el código de fuera de las funciones no puede usarlo. Son las columnas N, Q y R de Logica.COLUMNAS.
var COLUMNA_ESTADO = 14;
var COLUMNA_CIERRE = 17;
var COLUMNA_AVISO = 18;
var FORMATO_FECHA = 'dd/mm/yyyy hh:mm';
var FORMATO_HASH = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------------------------
// Aplicación web: POST de la Function /api/solicitud
// ---------------------------------------------------------------------------------------------

function doPost(e) {
	try {
		return responder(procesarSolicitud(e));
	} catch (error) {
		// En las ejecuciones del script queda el tipo de error, nunca los datos de la solicitud.
		console.error('doPost: ' + (error && error.name ? error.name : 'error'));
		return responder({ ok: false, error: 'error_interno' });
	}
}

function responder(cuerpo) {
	return ContentService.createTextOutput(JSON.stringify(cuerpo)).setMimeType(ContentService.MimeType.JSON);
}

/** El orden de contracts/apps-script.md: secreto, límite, validar, guardar, correos. */
function procesarSolicitud(e) {
	var peticion;
	try {
		peticion = JSON.parse(e && e.postData ? e.postData.contents : '');
	} catch (error) {
		return { ok: false, error: 'datos_no_validos' };
	}
	if (typeof peticion !== 'object' || peticion === null) {
		return { ok: false, error: 'datos_no_validos' };
	}

	var propiedades = PropertiesService.getScriptProperties();
	if (!Logica.secretoValido(peticion.secreto, propiedades.getProperty('SECRETO') || '')) {
		return { ok: false, error: 'no_autorizado' };
	}
	if (typeof peticion.ipHash !== 'string' || !FORMATO_HASH.test(peticion.ipHash)) {
		return { ok: false, error: 'datos_no_validos' };
	}
	if (!intentoPermitido(peticion.ipHash)) {
		return { ok: false, error: 'limite_intentos' };
	}

	var validacion = Logica.validarSolicitud(peticion.solicitud);
	if (!validacion.ok) {
		return { ok: false, error: 'datos_no_validos', campos: validacion.campos };
	}
	var datos = validacion.datos;

	var hoja;
	var fila;
	try {
		hoja = hojaSolicitudes();
		fila = guardarFila(hoja, Logica.filaDeSolicitud(datos, new Date()));
	} catch (error) {
		console.error('guardarFila: ' + (error && error.name ? error.name : 'error'));
		return { ok: false, error: 'no_guardada' };
	}

	// La fila ya está guardada: si un correo falla, se apunta en la columna R y la solicitud sigue valiendo (D13).
	var enlace = Logica.enlaceFila(SpreadsheetApp.getActiveSpreadsheet().getUrl(), hoja.getSheetId(), fila);
	var aviso = Logica.avisoNoEnviado(enviarCorreos(datos, enlace, propiedades));
	if (aviso !== '') {
		hoja.getRange(fila, COLUMNA_AVISO).setValue(aviso);
	}
	return { ok: true, fila: fila, avisoNoEnviado: aviso };
}

/**
 * 5 solicitudes por IP y hora (G1). Si la caché o el bloqueo fallan, deja pasar: es mejor recibir una
 * solicitud de más que perder una buena.
 */
function intentoPermitido(ipHash) {
	var bloqueo = LockService.getScriptLock();
	try {
		if (!bloqueo.tryLock(ESPERA_BLOQUEO_MS)) {
			return true;
		}
		var cache = CacheService.getScriptCache();
		var ahora = new Date();
		var clave = Logica.claveIntentos(ipHash, ahora);
		var decision = Logica.decidirIntento(cache.get(clave));
		if (decision.permitido) {
			cache.put(clave, String(decision.nuevaCuenta), Logica.segundosHastaFinDeHora(ahora));
		}
		return decision.permitido;
	} catch (error) {
		console.warn('intentoPermitido: ' + (error && error.name ? error.name : 'error'));
		return true;
	} finally {
		try {
			bloqueo.releaseLock();
		} catch (error) {
			// Sin bloqueo que soltar: no pasa nada.
		}
	}
}

/** Añade la fila al final y devuelve su número. Con bloqueo: dos solicitudes a la vez no se cruzan el número. */
function guardarFila(hoja, valores) {
	var bloqueo = LockService.getScriptLock();
	bloqueo.waitLock(ESPERA_BLOQUEO_MS);
	try {
		hoja.appendRow(valores);
		return hoja.getLastRow();
	} finally {
		bloqueo.releaseLock();
	}
}

/** Aviso a Montca y respuesta automática, cada uno en su try. Devuelve qué ha fallado. */
function enviarCorreos(datos, enlace, propiedades) {
	var fallos = { aviso: false, respuesta: false };
	var destinatarios = Logica.destinatarios(propiedades.getProperty('CORREOS_AVISO'));
	var cuota = cuotaRestante();

	if (destinatarios.length === 0 || cuota < destinatarios.length) {
		fallos.aviso = true;
	} else {
		try {
			var aviso = Textos.avisoMontca(datos, enlace);
			MailApp.sendEmail({
				to: destinatarios.join(','),
				replyTo: datos.correo,
				subject: aviso.asunto,
				body: aviso.texto,
				htmlBody: aviso.html,
				name: REMITENTE,
			});
			cuota -= destinatarios.length;
		} catch (error) {
			console.warn('aviso: ' + (error && error.name ? error.name : 'error'));
			fallos.aviso = true;
		}
	}

	if (cuota < 1) {
		fallos.respuesta = true;
	} else {
		try {
			var respuesta = Textos.respuestaAutomatica(datos.idioma);
			MailApp.sendEmail({ to: datos.correo, subject: respuesta.asunto, body: respuesta.texto, htmlBody: respuesta.html, name: REMITENTE });
		} catch (error) {
			console.warn('respuesta: ' + (error && error.name ? error.name : 'error'));
			fallos.respuesta = true;
		}
	}
	return fallos;
}

function cuotaRestante() {
	try {
		return MailApp.getRemainingDailyQuota();
	} catch (error) {
		return 0;
	}
}

function hojaSolicitudes() {
	var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_SOLICITUDES);
	if (hoja === null) {
		throw new Error('Falta la pestanya «' + HOJA_SOLICITUDES + '». Executeu prepararHoja.');
	}
	return hoja;
}

// ---------------------------------------------------------------------------------------------
// Fecha de cierre (Google lo lanza al editar la hoja)
// ---------------------------------------------------------------------------------------------

function onEdit(e) {
	if (!e || !e.range) {
		return;
	}
	var rango = e.range;
	var hoja = rango.getSheet();
	if (hoja.getName() !== HOJA_SOLICITUDES || rango.getColumn() > COLUMNA_ESTADO || rango.getLastColumn() < COLUMNA_ESTADO) {
		return;
	}
	var ahora = new Date();
	var primeraFila = Math.max(rango.getRow(), 2);
	var unaCelda = rango.getNumRows() === 1 && rango.getNumColumns() === 1;
	for (var fila = primeraFila; fila <= rango.getLastRow(); fila++) {
		var nuevo = hoja.getRange(fila, COLUMNA_ESTADO).getValue();
		// Solo con una celda sabe Google el valor anterior; al pegar varias, se decide por el estado nuevo.
		var anterior = unaCelda ? e.oldValue : undefined;
		var cambio = Logica.fechaDeCierre(anterior, nuevo, ahora);
		if (cambio.cambiar) {
			hoja.getRange(fila, COLUMNA_CIERRE).setValue(cambio.valor);
		}
	}
}

// ---------------------------------------------------------------------------------------------
// Plazos (activador mensual, D17): cuenta y avisa, nunca borra
// ---------------------------------------------------------------------------------------------

function revisarPlazos() {
	var hoja = hojaSolicitudes();
	var ultima = hoja.getLastRow();
	if (ultima < 2) {
		return;
	}
	var filas = hoja.getRange(2, 1, ultima - 1, Logica.COLUMNAS.length).getValues();
	var cuantas = Logica.filasCaducadas(filas, new Date());
	if (cuantas === 0) {
		return;
	}
	var destinatarios = Logica.destinatarios(PropertiesService.getScriptProperties().getProperty('CORREOS_AVISO'));
	if (destinatarios.length === 0) {
		console.warn('revisarPlazos: no hi ha CORREOS_AVISO');
		return;
	}
	var correo = Textos.avisoPlazos(cuantas, SpreadsheetApp.getActiveSpreadsheet().getUrl());
	MailApp.sendEmail({ to: destinatarios.join(','), subject: correo.asunto, body: correo.texto, htmlBody: correo.html, name: REMITENTE });
}

/** Crea el activador de revisarPlazos (día 1 de cada mes a las 9 h). Borra antes los que ya hubiera. */
function crearActivador() {
	ScriptApp.getProjectTriggers().forEach(function (activador) {
		if (activador.getHandlerFunction() === 'revisarPlazos') {
			ScriptApp.deleteTrigger(activador);
		}
	});
	ScriptApp.newTrigger('revisarPlazos').timeBased().onMonthDay(1).atHour(9).create();
}

/** Envía un aviso de prueba a CORREOS_AVISO, con datos inventados. */
function probarCorreo() {
	var destinatarios = Logica.destinatarios(PropertiesService.getScriptProperties().getProperty('CORREOS_AVISO'));
	if (destinatarios.length === 0) {
		throw new Error('Falta la propietat CORREOS_AVISO.');
	}
	var datos = {
		tipoNombre: 'Escola o AMPA',
		nombre: 'Prova del formulari',
		correo: destinatarios[0],
		telefono: '',
		entidad: 'Centre de prova',
		personas: 20,
		edades: '10 anys',
		fecha: 'maig',
		actividadNombre: 'Dia de Campament',
		mensaje: 'Açò és una prova. Es pot esborrar.',
		idioma: 'ca',
	};
	var aviso = Textos.avisoMontca(datos, SpreadsheetApp.getActiveSpreadsheet().getUrl());
	MailApp.sendEmail({ to: destinatarios.join(','), subject: '[PROVA] ' + aviso.asunto, body: aviso.texto, htmlBody: aviso.html, name: REMITENTE });
}

// ---------------------------------------------------------------------------------------------
// Preparar el Sheet (contracts/sheet-crm.md). Se puede lanzar otra vez: no borra filas ni duplica nada.
//
// Fórmulas: siempre con «;» entre argumentos, nunca con comas. Google las lee como si alguien las escribiera en
// la hoja, según su configuración regional (celdas, colores y vistas de filtro por igual). Con España, la coma es
// el decimal y la fórmula falla; el «;» vale en todas. Tampoco se usan decimales ni matrices {…}, que sí cambian.
// ---------------------------------------------------------------------------------------------

function prepararHoja() {
	var libro = SpreadsheetApp.getActiveSpreadsheet();
	var hoja = libro.getSheetByName(HOJA_SOLICITUDES) || libro.insertSheet(HOJA_SOLICITUDES, 0);
	var columnas = Logica.COLUMNAS.length;

	hoja.getRange(1, 1, 1, columnas).setValues([Logica.COLUMNAS]).setFontWeight('bold');
	hoja.setFrozenRows(1);
	if (hoja.getMaxColumns() > columnas) {
		hoja.hideColumns(columnas + 1, hoja.getMaxColumns() - columnas);
	}
	formatearColumnas(hoja);
	validarColumnas(hoja);
	colorearFilas(hoja);
	crearVistasDeFiltro(libro, hoja);
	prepararResumen(libro);
}

function formatearColumnas(hoja) {
	var filas = hoja.getMaxRows() - 1;
	['C', 'D', 'E', 'F', 'H', 'I', 'J', 'K', 'L', 'M', 'O', 'P', 'R'].forEach(function (letra) {
		hoja.getRange(letra + '2:' + letra).setNumberFormat('@');
	});
	hoja.getRange(2, 1, filas, 1).setNumberFormat(FORMATO_FECHA);
	hoja.getRange(2, COLUMNA_CIERRE, filas, 1).setNumberFormat(FORMATO_FECHA);
	hoja.getRange('K2:K').setWrap(true);
}

function validarColumnas(hoja) {
	var estados = SpreadsheetApp.newDataValidation().requireValueInList(Logica.ESTADOS, true).setAllowInvalid(false).build();
	hoja.getRange('N2:N').setDataValidation(estados);

	var responsables = Logica.destinatarios(PropertiesService.getScriptProperties().getProperty('RESPONSABLES'));
	var rangoResponsable = hoja.getRange('O2:O');
	if (responsables.length === 0) {
		rangoResponsable.clearDataValidations();
	} else {
		// Avisa pero no rechaza: puede encargarse alguien que todavía no está en la lista.
		rangoResponsable.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(responsables, true).setAllowInvalid(true).build());
	}
}

/**
 * Colores por estado (por orden de prioridad: la primera regla que se cumple gana). Se sustituyen todas las
 * reglas de la pestaña: lanzar esto otra vez no las duplica.
 */
function colorearFilas(hoja) {
	var filas = hoja.getRange('A2:R');
	var avisos = hoja.getRange('R2:R');
	var regla = function (formula, fondo, texto, rango) {
		var constructor = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula).setBackground(fondo).setRanges([rango]);
		if (texto) {
			constructor.setFontColor(texto);
		}
		return constructor.build();
	};
	hoja.setConditionalFormatRules([
		regla('=AND($N2="tancada";$Q2<>"";$Q2<=EDATE(TODAY();-12))', '#f4c7c3', '#7a1d12', filas),
		regla('=$R2<>""', '#f4c7c3', null, avisos),
		regla('=$N2="nova"', '#fde9c9', null, filas),
		regla('=$N2="contestada"', '#d9ead3', null, filas),
		regla('=$N2="en curs"', '#cfe2f3', null, filas),
		regla('=$N2="tancada"', '#eeeeee', null, filas),
	]);
}

/** Vistas de filtro con el servicio avanzado Sheets. Si no está activado, se saltan y se avisa. */
function crearVistasDeFiltro(libro, hoja) {
	if (typeof Sheets === 'undefined') {
		console.warn('prepararHoja: el servei avançat Sheets no està activat; no es creen les vistes de filtre.');
		return;
	}
	var id = libro.getId();
	var idHoja = hoja.getSheetId();
	var existentes = {};
	(Sheets.Spreadsheets.get(id, { fields: 'sheets(properties.sheetId,filterViews.title)' }).sheets || []).forEach(function (pestana) {
		if (pestana.properties.sheetId === idHoja) {
			(pestana.filterViews || []).forEach(function (vista) {
				existentes[vista.title] = true;
			});
		}
	});

	var nombres = Logica.NOMBRES_TIPOS;
	var porFormula = function (formula) {
		return [{ columnIndex: 1, filterCriteria: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] } } }];
	};
	var porEstado = function (estado) {
		return [{ columnIndex: Logica.COLUMNA_ESTADO, filterCriteria: { condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: estado }] } } }];
	};
	var vistas = [
		{ titulo: 'Per estat: nova', filtros: porEstado('nova') },
		{ titulo: 'Per estat: en curs', filtros: porEstado('en curs') },
		{ titulo: 'Per tipus: escoles', filtros: porFormula('=$B2="' + nombres.escola + '"') },
		{ titulo: 'Per tipus: empreses i entitats', filtros: porFormula('=OR($B2="' + nombres.empresa + '";$B2="' + nombres.entitat + '")') },
		{ titulo: 'Per tipus: particulars i grups', filtros: porFormula('=OR($B2="' + nombres.particular + '";$B2="' + nombres.grup + '")') },
	];
	var peticiones = vistas
		.filter(function (vista) {
			return !existentes[vista.titulo];
		})
		.map(function (vista) {
			return {
				addFilterView: {
					filter: {
						title: vista.titulo,
						range: { sheetId: idHoja, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: Logica.COLUMNAS.length },
						filterSpecs: vista.filtros,
					},
				},
			};
		});
	if (peticiones.length > 0) {
		Sheets.Spreadsheets.batchUpdate({ requests: peticiones }, id);
	}
}

/** Pestaña «Resum»: recuentos por estado y por tipo, y las caducadas. Se reescribe entera. */
function prepararResumen(libro) {
	var hoja = libro.getSheetByName(HOJA_RESUMEN) || libro.insertSheet(HOJA_RESUMEN);
	hoja.clear();
	var origen = "'" + HOJA_SOLICITUDES + "'!";
	var filas = [['Per estat', '']];
	Logica.ESTADOS.forEach(function (estado) {
		filas.push([estado, '=COUNTIF(' + origen + 'N:N;"' + estado + '")']);
	});
	filas.push(['Total', '=SUM(B2:B' + (Logica.ESTADOS.length + 1) + ')']);
	filas.push(['', '']);
	var inicioTipos = filas.length + 1;
	filas.push(['Per tipus', '']);
	Object.keys(Logica.NOMBRES_TIPOS).forEach(function (tipo) {
		filas.push([Logica.NOMBRES_TIPOS[tipo], '=COUNTIF(' + origen + 'B:B;"' + Logica.NOMBRES_TIPOS[tipo] + '")']);
	});
	filas.push(['Total', '=SUM(B' + (inicioTipos + 1) + ':B' + filas.length + ')']);
	filas.push(['', '']);
	filas.push(['Caducades (tancades fa més de 12 mesos)', '=COUNTIFS(' + origen + 'N:N;"tancada";' + origen + 'Q:Q;"<="&EDATE(TODAY();-12))']);

	hoja.getRange(1, 1, filas.length, 2).setValues(filas);
	hoja.getRange('A1').setFontWeight('bold');
	hoja.getRange(inicioTipos, 1).setFontWeight('bold');
	hoja.autoResizeColumn(1);
}
