/**
 * Logica.js — funciones puras del CRM de solicitudes de Montca (spec 003).
 *
 * Se pega tal cual en el editor de Apps Script (guía: docs/guia-solicitudes-apps-script.md). No usa ningún
 * servicio de Google, así que se prueba en Node (apps-script/solicitudes/logica.test.ts). Las reglas de
 * forma son las mismas que las de la web (src/lib/solicitudes/validacion.ts): las dos pasan la tabla
 * casos-validacion.json. Si cambia una regla, se cambia en los dos sitios.
 *
 * Aquí no hay ninguna dirección, secreto ni URL: viven en las propiedades del script.
 */
var Logica = (function () {
	var COLUMNAS = [
		'Data',
		'Tipus',
		'Nom',
		'Correu',
		'Telèfon',
		'Entitat',
		'Persones',
		'Edats',
		'Data aproximada',
		'Activitat',
		'Missatge',
		'Idioma',
		'Privacitat',
		'Estat',
		'Responsable',
		'Notes',
		'Data de tancament',
		'Avís no enviat',
	];
	var ESTADOS = ['nova', 'contestada', 'en curs', 'tancada'];
	/** Nombres en valenciano de los tipos, como llegan en `tipoNombre` (src/lib/solicitudes/catalogo.ts). */
	var NOMBRES_TIPOS = {
		particular: 'Particular',
		grup: "Grup d'amics o família",
		escola: 'Escola o AMPA',
		empresa: 'Empresa',
		entitat: 'Ajuntament o entitat',
	};
	var ESTADO_INICIAL = 'nova';
	var ESTADO_CERRADO = 'tancada';
	/** Posición (desde 0) de las columnas que leen otras funciones. */
	var COLUMNA_ESTADO = 13;
	var COLUMNA_CIERRE = 16;

	var LIMITE_POR_HORA = 5;
	var MESES_DE_CONSERVACION = 12;

	var CAMPOS_POR_TIPO = {
		particular: [],
		grup: ['personas', 'edades', 'fecha'],
		escola: ['entidad', 'personas', 'edades', 'fecha'],
		empresa: ['entidad', 'personas', 'edades', 'fecha'],
		entitat: ['entidad', 'personas', 'edades', 'fecha'],
	};
	var LIMITES = { nombre: 200, entidad: 200, edades: 200, fecha: 100, mensaje: 3000, correo: 254, nombres: 200, personasMinimo: 1, personasMaximo: 1000 };
	var FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
	var FORMATO_ENTERO = /^\d+$/;

	function texto(valor) {
		return typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim() : '';
	}

	/** Longitud en caracteres, no en unidades de UTF-16. */
	function largo(valor) {
		return Array.from(valor).length;
	}

	/** Compara sin salir antes en la primera diferencia, para no dar pistas por el tiempo de respuesta. */
	function secretoValido(recibido, guardado) {
		if (typeof recibido !== 'string' || typeof guardado !== 'string' || guardado === '' || recibido.length !== guardado.length) {
			return false;
		}
		var diferencia = 0;
		for (var i = 0; i < guardado.length; i++) {
			diferencia |= recibido.charCodeAt(i) ^ guardado.charCodeAt(i);
		}
		return diferencia === 0;
	}

	function comprobarTexto(campos, campo, valor, maximo, obligatorio) {
		if (valor === '') {
			if (obligatorio) {
				campos[campo] = 'obligatorio';
			}
			return;
		}
		if (largo(valor) > maximo) {
			campos[campo] = 'demasiado_largo';
		}
	}

	function telefonoValido(telefono) {
		var sinEspacios = telefono.replace(/\s/g, '');
		var cifras = sinEspacios.charAt(0) === '+' ? sinEspacios.slice(1) : sinEspacios;
		return FORMATO_ENTERO.test(cifras) && cifras.length >= 9 && cifras.length <= 15;
	}

	/**
	 * Vuelve a comprobar la forma de lo que manda la Function (FR-032). La actividad y la casilla de
	 * privacidad las comprueba solo la Function: aquí llegan ya resueltas (actividadNombre, versionPrivacidad).
	 * Devuelve { ok: true, datos } o { ok: false, campos }.
	 */
	function validarSolicitud(entrada) {
		if (typeof entrada !== 'object' || entrada === null) {
			return { ok: false, campos: { solicitud: 'obligatorio' } };
		}
		var campos = {};
		var tipo = texto(entrada.tipo);
		if (tipo === '') {
			campos.tipo = 'obligatorio';
		} else if (!Object.prototype.hasOwnProperty.call(CAMPOS_POR_TIPO, tipo)) {
			campos.tipo = 'no_valido';
		}
		var extra = CAMPOS_POR_TIPO[tipo] || [];
		var pide = function (campo) {
			return extra.indexOf(campo) !== -1;
		};

		var nombre = texto(entrada.nombre);
		comprobarTexto(campos, 'nombre', nombre, LIMITES.nombre, true);

		var correo = texto(entrada.correo);
		if (correo === '') {
			campos.correo = 'obligatorio';
		} else if (largo(correo) > LIMITES.correo) {
			campos.correo = 'demasiado_largo';
		} else if (!FORMATO_CORREO.test(correo)) {
			campos.correo = 'formato';
		}

		var telefono = texto(entrada.telefono);
		if (telefono !== '' && !telefonoValido(telefono)) {
			campos.telefono = 'formato';
		}

		var entidad = pide('entidad') ? texto(entrada.entidad) : '';
		if (pide('entidad')) {
			comprobarTexto(campos, 'entidad', entidad, LIMITES.entidad, true);
		}

		var personas = null;
		if (pide('personas')) {
			var personasTexto = typeof entrada.personas === 'number' ? String(entrada.personas) : texto(entrada.personas);
			if (personasTexto === '') {
				campos.personas = 'obligatorio';
			} else if (!FORMATO_ENTERO.test(personasTexto)) {
				campos.personas = 'formato';
			} else {
				personas = Number(personasTexto);
				if (personas < LIMITES.personasMinimo || personas > LIMITES.personasMaximo) {
					campos.personas = 'fuera_de_rango';
				}
			}
		}

		var edades = pide('edades') ? texto(entrada.edades) : '';
		if (pide('edades')) {
			comprobarTexto(campos, 'edades', edades, LIMITES.edades, false);
		}

		var fecha = pide('fecha') ? texto(entrada.fecha) : '';
		if (pide('fecha')) {
			comprobarTexto(campos, 'fecha', fecha, LIMITES.fecha, true);
		}

		var mensaje = texto(entrada.mensaje);
		comprobarTexto(campos, 'mensaje', mensaje, LIMITES.mensaje, true);

		var idioma = texto(entrada.idioma);
		if (idioma !== 'ca' && idioma !== 'es') {
			campos.idioma = 'no_valido';
		}

		var tipoNombre = texto(entrada.tipoNombre);
		var actividadNombre = texto(entrada.actividadNombre);
		var versionPrivacidad = texto(entrada.versionPrivacidad);
		comprobarTexto(campos, 'tipoNombre', tipoNombre, LIMITES.nombres, true);
		comprobarTexto(campos, 'actividadNombre', actividadNombre, LIMITES.nombres, true);
		comprobarTexto(campos, 'versionPrivacidad', versionPrivacidad, LIMITES.nombres, true);

		if (Object.keys(campos).length > 0) {
			return { ok: false, campos: campos };
		}
		return {
			ok: true,
			datos: {
				tipo: tipo,
				tipoNombre: tipoNombre,
				nombre: nombre,
				correo: correo,
				telefono: telefono,
				entidad: entidad,
				personas: personas,
				edades: edades,
				fecha: fecha,
				actividadNombre: actividadNombre,
				mensaje: mensaje,
				idioma: idioma,
				versionPrivacidad: versionPrivacidad,
			},
		};
	}

	/** Un texto que la hoja calcularía (=, +, -, @) se guarda con un apóstrofo delante: se ve tal cual. */
	function textoSeguro(valor) {
		var limpio = valor === undefined || valor === null ? '' : String(valor);
		return /^[=+\-@]/.test(limpio) ? "'" + limpio : limpio;
	}

	/** La fila A–R de data-model §4. El hash de la IP no va en el Sheet. */
	function filaDeSolicitud(datos, ahora) {
		return [
			ahora,
			textoSeguro(datos.tipoNombre),
			textoSeguro(datos.nombre),
			textoSeguro(datos.correo),
			textoSeguro(datos.telefono),
			textoSeguro(datos.entidad),
			typeof datos.personas === 'number' ? datos.personas : '',
			textoSeguro(datos.edades),
			textoSeguro(datos.fecha),
			textoSeguro(datos.actividadNombre),
			textoSeguro(datos.mensaje),
			textoSeguro(datos.idioma),
			'Sí (' + datos.versionPrivacidad + ')',
			ESTADO_INICIAL,
			'',
			'',
			'',
			'',
		];
	}

	function enlaceFila(url, gid, fila) {
		return url + '#gid=' + gid + '&range=A' + fila;
	}

	/** «a@x.es, b@x.es» → ['a@x.es', 'b@x.es']. También sirve para la lista de RESPONSABLES. */
	function destinatarios(valor) {
		if (typeof valor !== 'string') {
			return [];
		}
		return valor
			.split(',')
			.map(function (parte) {
				return parte.trim();
			})
			.filter(function (parte) {
				return parte !== '';
			});
	}

	/**
	 * Qué hacer con la fecha de cierre al cambiar «Estat». Sin estado anterior (pegar, deshacer), se decide
	 * por el estado nuevo. Devuelve { cambiar: false } o { cambiar: true, valor: Date | '' }.
	 */
	function fechaDeCierre(anterior, nuevo, ahora) {
		if (anterior === nuevo) {
			return { cambiar: false };
		}
		if (nuevo === ESTADO_CERRADO) {
			return { cambiar: true, valor: ahora };
		}
		if (anterior === ESTADO_CERRADO || anterior === undefined) {
			return { cambiar: true, valor: '' };
		}
		return { cambiar: false };
	}

	/** Sin `instanceof`: una fecha que llega de otro contexto (la hoja, las pruebas) también vale. */
	function esFecha(valor) {
		return Object.prototype.toString.call(valor) === '[object Date]' && !isNaN(valor.getTime());
	}

	function dosCifras(numero) {
		return (numero < 10 ? '0' : '') + numero;
	}

	/** Clave del contador de una IP en una hora (UTC; las horas de Madrid empiezan y acaban a la vez). */
	function claveIntentos(ipHash, ahora) {
		var hora =
			ahora.getUTCFullYear() + dosCifras(ahora.getUTCMonth() + 1) + dosCifras(ahora.getUTCDate()) + dosCifras(ahora.getUTCHours());
		return 'sol:' + ipHash + ':' + hora;
	}

	function segundosHastaFinDeHora(ahora) {
		var restantes = 3600 - ahora.getUTCMinutes() * 60 - ahora.getUTCSeconds() - ahora.getUTCMilliseconds() / 1000;
		return Math.max(1, Math.floor(restantes));
	}

	/** La cuenta guardada (o lo que haya en la caché) → si pasa y la cuenta nueva. */
	function decidirIntento(cuenta) {
		var numero = Number(cuenta);
		var anterior = Number.isFinite(numero) && numero > 0 ? Math.floor(numero) : 0;
		if (anterior >= LIMITE_POR_HORA) {
			return { permitido: false, nuevaCuenta: anterior };
		}
		return { permitido: true, nuevaCuenta: anterior + 1 };
	}

	/** Lo que se escribe en la columna R según los correos que no han salido. */
	function avisoNoEnviado(fallos) {
		if (fallos.aviso && fallos.respuesta) {
			return 'avís i resposta';
		}
		if (fallos.aviso) {
			return 'avís';
		}
		return fallos.respuesta ? 'resposta' : '';
	}

	/** Las filas «tancada» con fecha de cierre de hace 12 meses o más (las que salen en rojo). */
	function filasCaducadas(filas, ahora) {
		var limite = new Date(ahora.getTime());
		limite.setMonth(limite.getMonth() - MESES_DE_CONSERVACION);
		var cuenta = 0;
		for (var i = 0; i < filas.length; i++) {
			var cierre = filas[i][COLUMNA_CIERRE];
			if (filas[i][COLUMNA_ESTADO] === ESTADO_CERRADO && esFecha(cierre) && cierre.getTime() <= limite.getTime()) {
				cuenta++;
			}
		}
		return cuenta;
	}

	return {
		COLUMNAS: COLUMNAS,
		ESTADOS: ESTADOS,
		NOMBRES_TIPOS: NOMBRES_TIPOS,
		COLUMNA_ESTADO: COLUMNA_ESTADO,
		COLUMNA_CIERRE: COLUMNA_CIERRE,
		secretoValido: secretoValido,
		validarSolicitud: validarSolicitud,
		textoSeguro: textoSeguro,
		filaDeSolicitud: filaDeSolicitud,
		enlaceFila: enlaceFila,
		destinatarios: destinatarios,
		fechaDeCierre: fechaDeCierre,
		claveIntentos: claveIntentos,
		segundosHastaFinDeHora: segundosHastaFinDeHora,
		decidirIntento: decidirIntento,
		avisoNoEnviado: avisoNoEnviado,
		filasCaducadas: filasCaducadas,
	};
})();
