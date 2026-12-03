import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	construirPeticionCrearEquipo,
	datosDeConfirmacion,
	erroresDeCamposCrearEquipo,
	fechaParaMostrar,
	idDeCampoCrearEquipo,
	leerFechaCapitan,
	textoDeErrorDeCampo,
	validarCrearEquipo,
	type ValoresCrearEquipo,
} from '../../scripts/inscripciones-cliente.ts';
import { categoriaPorFecha } from './categoria.ts';

const HOY = '2026-12-01';

function valores(cambios: Partial<ValoresCrearEquipo> = {}): ValoresCrearEquipo {
	return {
		nombre: 'Ana Pérez',
		correo: 'ana@example.test',
		telefono: '600 123 456',
		equipo: 'Los Rayos',
		emergenciaNombre: '',
		emergenciaTelefono: '',
		casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false },
		...cambios,
	};
}

describe('leerFechaCapitan (S1, paso de la fecha)', () => {
	it('lee tres campos y da AAAA-MM-DD, con ceros delante', () => {
		assert.deepEqual(leerFechaCapitan({ dia: '4', mes: '3', anyo: '2012' }, HOY), { ok: true, fecha: '2012-03-04', anio: 2012 });
	});

	it('conAlgunCampoVacio_oConLosTresVacios_obligatorioOFormato', () => {
		assert.deepEqual(leerFechaCapitan({ dia: '', mes: '', anyo: '' }, HOY), { ok: false, motivo: 'obligatorio' });
		assert.deepEqual(leerFechaCapitan({ dia: '4', mes: '', anyo: '2012' }, HOY), { ok: false, motivo: 'formato' });
	});

	it('conUnAnioDeDosCifras_oLetras_formato', () => {
		assert.deepEqual(leerFechaCapitan({ dia: '4', mes: '3', anyo: '12' }, HOY), { ok: false, motivo: 'formato' });
		assert.deepEqual(leerFechaCapitan({ dia: 'a', mes: '3', anyo: '2012' }, HOY), { ok: false, motivo: 'formato' });
	});

	it('conUnDiaQueNoExiste_formato', () => {
		assert.deepEqual(leerFechaCapitan({ dia: '30', mes: '2', anyo: '2012' }, HOY), { ok: false, motivo: 'formato' });
		assert.equal(leerFechaCapitan({ dia: '29', mes: '2', anyo: '2012' }, HOY).ok, true);
		assert.deepEqual(leerFechaCapitan({ dia: '29', mes: '2', anyo: '2013' }, HOY), { ok: false, motivo: 'formato' });
	});

	it('conUnaFechaDeManana_futura', () => {
		assert.deepEqual(leerFechaCapitan({ dia: '2', mes: '12', anyo: '2026' }, HOY), { ok: false, motivo: 'futura' });
		assert.equal(leerFechaCapitan({ dia: '1', mes: '12', anyo: '2026' }, HOY).ok, true);
	});

	it('losAniosLimiteDeLasCategorias_caenDondeToca', () => {
		const categoria = (anyo: string) => {
			const resultado = leerFechaCapitan({ dia: '1', mes: '1', anyo }, HOY);
			return resultado.ok ? categoriaPorFecha(resultado.fecha) : null;
		};
		assert.equal(categoria('2010'), 'juvenil-senior');
		assert.equal(categoria('2011'), 'infantil-cadet');
		assert.equal(categoria('2014'), 'infantil-cadet');
		assert.equal(categoria('2015'), 'sin-categoria');
	});

	it('fechaParaMostrar_daDiaMesAnio', () => {
		assert.equal(fechaParaMostrar('2012-03-04'), '04/03/2012');
	});
});

describe('validarCrearEquipo (S1, FR-017)', () => {
	it('conTodoBien_noHayErrores', () => {
		assert.deepEqual(validarCrearEquipo('juvenil-senior', valores()), {});
		const tutor = valores({ nombre: '', casillas: { privacidadLeida: true } });
		assert.deepEqual(validarCrearEquipo('infantil-cadet', tutor), {});
	});

	it('juvenil_conCamposVaciosYUnCorreoMalEscrito_unCodigoPorCampo', () => {
		const campos = validarCrearEquipo('juvenil-senior', valores({ nombre: '  ', correo: 'sin-arroba', telefono: '', equipo: '' }));
		assert.deepEqual(campos, {
			'equipo.nombre': 'obligatorio',
			'capitan.nombre': 'obligatorio',
			'capitan.correo': 'formato',
			'capitan.telefono': 'obligatorio',
		});
	});

	it('juvenil_sinLasCasillasObligatorias_lasPideYNoLasOpcionales', () => {
		const campos = validarCrearEquipo('juvenil-senior', valores({ casillas: { imagen: false, infoActividades: false } }));
		assert.deepEqual(campos, {
			'casillas.normas': 'obligatoria',
			'casillas.aptitud': 'obligatoria',
			'casillas.proteccionDatos': 'obligatoria',
		});
	});

	it('juvenil_elContactoDeEmergenciaConNombreExigeTelefono', () => {
		assert.deepEqual(validarCrearEquipo('juvenil-senior', valores({ emergenciaNombre: 'Marta' })), {
			'capitan.contactoEmergencia.telefono': 'obligatorio',
		});
		assert.deepEqual(validarCrearEquipo('juvenil-senior', valores({ emergenciaTelefono: '600111222' })), {
			'capitan.contactoEmergencia.nombre': 'obligatorio',
		});
		assert.deepEqual(validarCrearEquipo('juvenil-senior', valores({ emergenciaNombre: 'Marta', emergenciaTelefono: '12' })), {
			'capitan.contactoEmergencia.telefono': 'formato',
		});
	});

	it('infantil_pideElCorreoElTelefonoYLaCasillaDeLaPolitica', () => {
		const campos = validarCrearEquipo('infantil-cadet', valores({ correo: '', telefono: 'abc', casillas: {} }));
		assert.deepEqual(campos, { 'contacto.correo': 'obligatorio', 'contacto.telefono': 'formato', privacidadLeida: 'obligatoria' });
	});

	it('unNombreDeEquipoDeMasDeCienCaracteres_demasiadoLargo', () => {
		assert.equal(validarCrearEquipo('juvenil-senior', valores({ equipo: 'a'.repeat(101) }))['equipo.nombre'], 'demasiado_largo');
	});
});

describe('construirPeticionCrearEquipo (contracts/api-publica.md)', () => {
	const datos = { idioma: 'es' as const, claveEnvio: 'clave', categoria: 'juvenil-senior' as const, fechaNacimiento: '1995-05-17' };

	it('juvenil_llevaElCapitanLasCincoCasillasYNingunaFechaSuelta', () => {
		const peticion = construirPeticionCrearEquipo('juvenil-senior', valores(), datos);
		assert.deepEqual(peticion, {
			idioma: 'es',
			claveEnvio: 'clave',
			categoria: 'juvenil-senior',
			equipo: { nombre: 'Los Rayos' },
			capitan: { nombre: 'Ana Pérez', fechaNacimiento: '1995-05-17', correo: 'ana@example.test', telefono: '600 123 456' },
			casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false },
		});
	});

	it('juvenil_conContactoDeEmergencia_loIncluye', () => {
		const peticion = construirPeticionCrearEquipo('juvenil-senior', valores({ emergenciaNombre: ' Marta ', emergenciaTelefono: '600111222' }), datos);
		assert.deepEqual((peticion.capitan as Record<string, unknown>).contactoEmergencia, { nombre: 'Marta', telefono: '600111222' });
	});

	it('infantil_mandaLaFechaSoloParaLaCategoriaYElContactoDelTutor', () => {
		const peticion = construirPeticionCrearEquipo(
			'infantil-cadet',
			valores({ correo: ' tutor@example.test ', casillas: { privacidadLeida: true } }),
			{ ...datos, categoria: 'infantil-cadet', fechaNacimiento: '2012-03-04', idioma: 'ca' },
		);
		assert.deepEqual(peticion, {
			idioma: 'ca',
			claveEnvio: 'clave',
			categoria: 'infantil-cadet',
			equipo: { nombre: 'Los Rayos' },
			fechaNacimientoCapitan: '2012-03-04',
			contacto: { correo: 'tutor@example.test', telefono: '600 123 456' },
			privacidadLeida: true,
		});
		assert.equal('capitan' in peticion, false);
	});
});

describe('errores de campo de S1', () => {
	it('cadaRutaDeLaPeticionTieneElIdDeSuCampoEnElFormulario', () => {
		assert.equal(idDeCampoCrearEquipo('juvenil-senior', 'capitan.correo'), 'crear-juvenil-senior-correo');
		assert.equal(idDeCampoCrearEquipo('juvenil-senior', 'casillas.proteccionDatos'), 'crear-juvenil-senior-proteccionDatos');
		assert.equal(idDeCampoCrearEquipo('juvenil-senior', 'capitan.contactoEmergencia.telefono'), 'crear-juvenil-senior-emergencia-telefono');
		assert.equal(idDeCampoCrearEquipo('infantil-cadet', 'contacto.correo'), 'crear-infantil-cadet-correo');
		assert.equal(idDeCampoCrearEquipo('infantil-cadet', 'privacidadLeida'), 'crear-infantil-cadet-privacidad-leida');
		assert.equal(idDeCampoCrearEquipo('infantil-cadet', 'equipo.nombre'), 'crear-infantil-cadet-nombre-equipo');
		assert.equal(idDeCampoCrearEquipo('juvenil-senior', 'capitan.fechaNacimiento'), 'crear-fecha-dia');
		assert.equal(idDeCampoCrearEquipo('juvenil-senior', 'campo.desconocido'), null);
	});

	it('losCamposDeUnaRespuestaSePasanAListaConTextoYSaltanLosDesconocidos', () => {
		const errores = erroresDeCamposCrearEquipo('es', 'juvenil-senior', {
			'capitan.correo': 'formato',
			'casillas.normas': 'obligatoria',
			'campo.desconocido': 'formato',
		});
		assert.deepEqual(
			errores.map((error) => error.campo),
			['crear-juvenil-senior-correo', 'crear-juvenil-senior-normas'],
		);
		assert.equal(errores[1].texto, 'Debe marcar esta casilla para continuar');
		assert.ok(errores.every((error) => error.texto.trim() !== ''));
	});

	it('cadaCodigoDeCampoTieneTextoEnLosDosIdiomas', () => {
		for (const idioma of ['ca', 'es'] as const) {
			for (const codigo of ['obligatorio', 'formato', 'futura', 'demasiado_largo', 'obligatoria']) {
				const [error] = erroresDeCamposCrearEquipo(idioma, 'juvenil-senior', { 'capitan.nombre': codigo });
				assert.ok(error.texto.trim() !== '', `${idioma} ${codigo}`);
			}
		}
	});
});

describe('textos de error de campo', () => {
	it('demasiado_largo_diceElMaximoDeCaracteresYNoDejaHuecosSinRellenar', () => {
		const [es] = erroresDeCamposCrearEquipo('es', 'juvenil-senior', { 'equipo.nombre': 'demasiado_largo' });
		const [ca] = erroresDeCamposCrearEquipo('ca', 'juvenil-senior', { 'equipo.nombre': 'demasiado_largo' });
		assert.equal(es.texto, 'Como máximo 100 caracteres');
		assert.equal(ca.texto, 'Com a màxim 100 caràcters');
	});

	it('ningunTextoDeCampoLlevaHuecosSinRellenarNiMarcasPendientes', () => {
		for (const idioma of ['ca', 'es'] as const) {
			for (const codigo of ['obligatorio', 'formato', 'futura', 'demasiado_largo', 'obligatoria']) {
				const [error] = erroresDeCamposCrearEquipo(idioma, 'juvenil-senior', { 'capitan.correo': codigo });
				assert.doesNotMatch(error.texto, /[{}]|PENDIENTE/);
			}
		}
	});
});


describe('datosDeConfirmacion (S2, T073, FR-023)', () => {
	const ORIGEN = 'https://montca.example';
	const RESPUESTA = {
		ok: true,
		equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
		codigo: '048213',
		enlaceInvitacion: 'https://montca.example/inscripcio/equip/#t=Hk3AbCdEfGhIjKlMnOpQrS',
		enlaceGestion: 'https://montca.example/inscripcio/gestio/#g=Zx9YwVuTsRqPoNmLkJiHgF',
		reutilizado: false,
	};
	const OPCIONES = { lang: 'ca' as const, variante: 'juvenil-senior' as const, origen: ORIGEN, evento: 'Torneig de Nadal' };

	it('daElNombreLaCategoriaElEnlaceYElCodigoDeLaRespuesta', () => {
		const datos = datosDeConfirmacion(RESPUESTA, OPCIONES);
		assert.equal(datos.nombre, 'Los Rayos');
		assert.equal(datos.categoria, 'juvenil-senior');
		assert.equal(datos.enlaceInvitacion, RESPUESTA.enlaceInvitacion);
		assert.equal(datos.enlaceGestion, RESPUESTA.enlaceGestion);
	});

	it('elCodigoSeVeEnDosGruposDeTres_peroSeComparteJuntoYSinEspacio', () => {
		const datos = datosDeConfirmacion(RESPUESTA, OPCIONES);
		assert.deepEqual(datos.grupos, ['048', '213']);
		assert.equal(datos.codigo, '048213');
		assert.ok(datos.mensajeCompartir.includes('Codi: 048213'));
		assert.ok(!datos.mensajeCompartir.includes('048 213'));
	});

	it('elMensajeParaCompartirSaleDelDiccionarioEnCadaIdiomaYLlevaEnlaceYCodigo', () => {
		const ca = datosDeConfirmacion(RESPUESTA, OPCIONES);
		assert.equal(ca.mensajeCompartir, `Apunta't al nostre equip Los Rayos al Torneig de Nadal: ${RESPUESTA.enlaceInvitacion} · Codi: 048213`);
		const es = datosDeConfirmacion(RESPUESTA, { ...OPCIONES, lang: 'es', evento: 'Torneo de Navidad' });
		assert.equal(es.mensajeCompartir, `Apúntate a nuestro equipo Los Rayos en el Torneo de Navidad: ${RESPUESTA.enlaceInvitacion} · Código: 048213`);
	});

	it('elEnlaceDeGestionNuncaVaEnElMensajeParaCompartir', () => {
		const { mensajeCompartir } = datosDeConfirmacion(RESPUESTA, OPCIONES);
		assert.ok(!mensajeCompartir.includes('gestio'));
		assert.ok(!mensajeCompartir.includes('Zx9YwVuTsRqPoNmLkJiHgF'));
	});

	it('unEnlaceRelativoSeConvierteEnAbsolutoConElOrigenDeLaPagina', () => {
		const datos = datosDeConfirmacion(
			{ ...RESPUESTA, enlaceInvitacion: '/es/inscripcio/equip/#t=ABC', enlaceGestion: '/es/inscripcio/gestio/#g=XYZ' },
			OPCIONES,
		);
		assert.equal(datos.enlaceInvitacion, 'https://montca.example/es/inscripcio/equip/#t=ABC');
		assert.equal(datos.enlaceGestion, 'https://montca.example/es/inscripcio/gestio/#g=XYZ');
	});

	it('unCodigoQueEmpiezaPorCero_conservaLosCeros', () => {
		const datos = datosDeConfirmacion({ ...RESPUESTA, codigo: '007123' }, OPCIONES);
		assert.deepEqual(datos.grupos, ['007', '123']);
		assert.equal(datos.codigo, '007123');
	});

	it('avisoCorreo_soloSiLaRespuestaLoPideConUnTrueDeVerdad', () => {
		assert.equal(datosDeConfirmacion(RESPUESTA, OPCIONES).avisoCorreo, false);
		assert.equal(datosDeConfirmacion({ ...RESPUESTA, avisoCorreo: true }, OPCIONES).avisoCorreo, true);
		assert.equal(datosDeConfirmacion({ ...RESPUESTA, avisoCorreo: 'true' }, OPCIONES).avisoCorreo, false);
	});

	it('laCategoriaDeLaRespuestaManda_yUnaDesconocidaCaeEnLaVarianteDelFormulario', () => {
		const infantil = datosDeConfirmacion({ ...RESPUESTA, equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' } }, OPCIONES);
		assert.equal(infantil.categoria, 'infantil-cadet');
		const rara = datosDeConfirmacion({ ...RESPUESTA, equipo: { nombre: 'X', categoria: 'veterano' } }, OPCIONES);
		assert.equal(rara.categoria, 'juvenil-senior');
	});

	it('conUnNombreConComillasYSimbolos_seDejaTalCualParaQueSePongaComoTexto', () => {
		const datos = datosDeConfirmacion({ ...RESPUESTA, equipo: { nombre: '<b>Los</b> "Rayos" & Co', categoria: 'juvenil-senior' } }, OPCIONES);
		assert.equal(datos.nombre, '<b>Los</b> "Rayos" & Co');
	});
});

describe('contacto de emergencia a medias · cada parte que falta dice qué hacer', () => {
	const FRASES = [
		['ca', 'capitan.contactoEmergencia.telefono', "Escriga també el telèfon del contacte d'emergència, o esborre'n el nom."],
		['es', 'capitan.contactoEmergencia.telefono', 'Escriba también el teléfono del contacto de emergencia, o borre su nombre.'],
		['ca', 'jugador.contactoEmergencia.nombre', "Escriga també el nom del contacte d'emergència, o esborre'n el telèfon."],
		['es', 'jugador.contactoEmergencia.nombre', 'Escriba también el nombre del contacto de emergencia, o borre su teléfono.'],
	] as const;
	for (const [lang, ruta, frase] of FRASES) {
		it(`${lang} · ${ruta}`, () => {
			assert.equal(textoDeErrorDeCampo(lang, ruta, 'obligatorio'), frase);
		});
	}
});
