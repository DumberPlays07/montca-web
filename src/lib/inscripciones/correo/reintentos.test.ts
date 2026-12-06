/**
 * Tests de los reintentos de la función programada (T070, research R7, FR-024): reclama los correos
 * pendientes, construye cada uno desde los datos de la fila, lo envía y lo marca. Con el repositorio y el
 * proveedor falsos; la base real la prueba el E2E (T074).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { proveedorMemoria } from './memoria.ts';
import { reintentarCorreos, tiposQueSeReintentan } from './reintentos.ts';

const ID_1 = '00000000-0000-0000-0000-0000000000a1';
const ID_2 = '00000000-0000-0000-0000-0000000000a2';
const TOKEN_INVITACION = 'Hk3AbCdEfGhIjKlMnOpQrS';
const TOKEN_GESTION = 'Zx9YwVuTsRqPoNmLkJiHgF';
const IBAN_DE_PRUEBA = 'ES00 PRUEBA NO REAL 0000';

const DATOS_EVENTO = {
	ca: { evento: 'Torneig de Nadal', fechas: 'els dies 27 i 28', lugar: 'el Poliesportiu' },
	es: { evento: 'Torneo de Navidad', fechas: 'los días 27 y 28', lugar: 'el Polideportivo' },
};

function fila(id: string, cambios: { tipo?: string; equipo?: Record<string, unknown> } = {}): Record<string, unknown> {
	return {
		id,
		tipo: cambios.tipo ?? 'C1',
		intentos: 1,
		equipo: {
			id: '00000000-0000-0000-0000-0000000000e1',
			nombre: 'Los Rayos',
			categoria: 'juvenil-senior',
			codigo: '048213',
			token_invitacion: TOKEN_INVITACION,
			token_gestion: TOKEN_GESTION,
			idioma: 'es',
			contacto_correo: 'capitan@ejemplo.test',
			...cambios.equipo,
		},
	};
}

function montar(correos: Record<string, unknown>[] | { ok: false; error: string }, iban: string | null = IBAN_DE_PRUEBA) {
	const { repositorio, llamadas } = repositorioEnMemoria({
		reclamar_correos: Array.isArray(correos) ? { ok: true, correos } : correos,
		marcar_correo: { ok: true },
	});
	const proveedor = proveedorMemoria();
	return {
		llamadas,
		proveedor,
		dependencias: {
			repositorio,
			proveedor,
			origen: 'https://montca.example',
			responderA: 'contacto@montca.example',
			iban,
			datosEvento: DATOS_EVENTO,
		},
	};
}

function llamadasA(llamadas: LlamadaRegistrada[], nombre: string): LlamadaRegistrada[] {
	return llamadas.filter((llamada) => llamada.nombre === nombre);
}

describe('reintentarCorreos · qué se reclama', () => {
	it('pideSoloLosTiposQueSabeConstruir_yNuncaC2', async () => {
		const { dependencias, llamadas } = montar([]);
		await reintentarCorreos(dependencias);
		const [reclamo] = llamadasA(llamadas, 'reclamar_correos');
		assert.deepEqual(reclamo.parametros.p_tipos, ['C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8']);
		assert.ok(!tiposQueSeReintentan(IBAN_DE_PRUEBA).includes('C2'), 'el código de C2 no se guarda: no se puede volver a construir (research R7)');
		assert.equal(typeof reclamo.parametros.p_limite, 'number');
	});

	it('sinNadaPendiente_noEnviaNiMarcaNada', async () => {
		const { dependencias, llamadas, proveedor } = montar([]);
		const resumen = await reintentarCorreos(dependencias);
		assert.deepEqual(resumen, { reclamados: 0, enviados: 0, noEnviados: 0, omitidos: 0, fallo: null });
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0);
	});

	it('siLaBaseNoResponde_noLanzaNiEnviaNada', async () => {
		const { dependencias, llamadas, proveedor } = montar({ ok: false, error: 'no_disponible' });
		const resumen = await reintentarCorreos(dependencias);
		assert.equal(resumen.fallo, 'no_disponible');
		assert.equal(resumen.reclamados, 0);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0);
	});
});

describe('reintentarCorreos · C1', () => {
	it('construyeElCorreoDesdeLaFilaLoEnviaAlContactoDelEquipoYLoMarcaOk', async () => {
		const { dependencias, llamadas, proveedor } = montar([fila(ID_1)]);
		const resumen = await reintentarCorreos(dependencias);

		assert.deepEqual(resumen, { reclamados: 1, enviados: 1, noEnviados: 0, omitidos: 0, fallo: null });
		assert.equal(proveedor.enviados.length, 1);
		const [correo] = proveedor.enviados;
		assert.equal(correo.para, 'capitan@ejemplo.test');
		assert.equal(correo.responderA, 'contacto@montca.example');
		assert.equal(correo.asunto, 'Equipo creado: Los Rayos');
		for (const cuerpo of [correo.texto, correo.html]) {
			assert.ok(cuerpo.includes('048 213'));
			assert.ok(cuerpo.includes(`https://montca.example/es/inscripcio/equip/#t=${TOKEN_INVITACION}`));
			assert.ok(cuerpo.includes(`https://montca.example/es/inscripcio/gestio/#g=${TOKEN_GESTION}`));
		}
		assert.ok(correo.texto.includes('Torneo de Navidad'), 'la marca lleva el nombre del evento en el idioma del equipo');
		assert.deepEqual(llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros), [{ p_id: ID_1, p_resultado: 'ok' }]);
	});

	it('enValenciano_usaElPrefijoDelIdiomaYElNombreDelEvento', async () => {
		const { dependencias, proveedor } = montar([fila(ID_1, { equipo: { idioma: 'ca' } })]);
		await reintentarCorreos(dependencias);
		const [correo] = proveedor.enviados;
		assert.equal(correo.asunto, 'Equip creat: Los Rayos');
		assert.ok(correo.texto.includes(`https://montca.example/inscripcio/equip/#t=${TOKEN_INVITACION}`));
		assert.ok(correo.texto.includes('Torneig de Nadal'));
	});

	it('enInfantilCadete_llevaElBotonParaInscribirAlCapitan', async () => {
		const { dependencias, proveedor } = montar([fila(ID_1, { equipo: { categoria: 'infantil-cadet', contacto_correo: 'tutor@ejemplo.test' } })]);
		await reintentarCorreos(dependencias);
		const [correo] = proveedor.enviados;
		assert.equal(correo.para, 'tutor@ejemplo.test');
		assert.ok(correo.html.includes('data-boton="principal"'));
	});

	it('esElMismoCorreoQueSaleAlCrearElEquipo_porqueUsaLaMismaPlantilla', async () => {
		const { construirC1 } = await import('./plantillas.ts');
		const { dependencias, proveedor } = montar([fila(ID_1)]);
		await reintentarCorreos(dependencias);
		const esperado = construirC1({
			idioma: 'es',
			evento: 'Torneo de Navidad',
			equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
			codigo: '048213',
			enlaceInvitacion: `https://montca.example/es/inscripcio/equip/#t=${TOKEN_INVITACION}`,
			enlaceGestion: `https://montca.example/es/inscripcio/gestio/#g=${TOKEN_GESTION}`,
			urlBase: 'https://montca.example',
			responderA: 'contacto@montca.example',
		});
		assert.equal(proveedor.enviados[0].html, esperado.html);
		assert.equal(proveedor.enviados[0].texto, esperado.texto);
	});
});

describe('reintentarCorreos · fallos', () => {
	it('conUnFalloReintentableDelProveedor_marcaErrorReintentableYSigue', async () => {
		const { dependencias, llamadas, proveedor } = montar([fila(ID_1), fila(ID_2)]);
		proveedor.preparar({ ok: false, codigo: 'proveedor_5xx', reintentable: true });
		const resumen = await reintentarCorreos(dependencias);

		assert.equal(resumen.reclamados, 2);
		assert.equal(resumen.enviados, 1);
		assert.equal(resumen.noEnviados, 1);
		const marcas = llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros);
		assert.ok(marcas.some((m) => m.p_id === ID_1 && m.p_resultado === 'error' && m.p_error === 'proveedor_5xx' && m.p_reintentable === true));
		assert.ok(marcas.some((m) => m.p_id === ID_2 && m.p_resultado === 'ok'));
	});

	it('conUnaDireccionRechazada_marcaErrorNoReintentable', async () => {
		const { dependencias, llamadas, proveedor } = montar([fila(ID_1)]);
		proveedor.preparar({ ok: false, codigo: 'direccion_rechazada', reintentable: false });
		await reintentarCorreos(dependencias);
		assert.equal(llamadasA(llamadas, 'marcar_correo')[0].parametros.p_reintentable, false);
	});

	it('unaFilaMalFormada_seMarcaConError_noSeEnvia_yNoImpideLasDemas', async () => {
		const { dependencias, llamadas, proveedor } = montar([
			fila(ID_1, { equipo: { token_gestion: null } }),
			fila(ID_2),
		]);
		const resumen = await reintentarCorreos(dependencias);

		assert.equal(proveedor.enviados.length, 1);
		assert.equal(resumen.enviados, 1);
		assert.equal(resumen.noEnviados, 1);
		const marcaMala = llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros).find((m) => m.p_id === ID_1);
		assert.equal(marcaMala?.p_resultado, 'error');
		assert.equal(marcaMala?.p_error, 'no_se_pudo_construir');
	});

	it('unIdiomaOCategoriaQueNoExisten_noSeEnvianConUnTextoInventado', async () => {
		const { dependencias, proveedor } = montar([
			fila(ID_1, { equipo: { idioma: 'fr' } }),
			fila(ID_2, { equipo: { categoria: 'veterano' } }),
		]);
		const resumen = await reintentarCorreos(dependencias);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(resumen.noEnviados, 2);
	});

	it('unTipoQueNoSabeConstruir_nuncaSeEnvia_niSeMarca_yQuedaContado', async () => {
		// No debería llegar (se pide `p_tipos`), pero si llega no se inventa un correo ni se gasta un intento.
		const { dependencias, llamadas, proveedor } = montar([fila(ID_1, { tipo: 'C2' })]);
		const resumen = await reintentarCorreos(dependencias);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0);
		assert.equal(resumen.omitidos, 1);
	});

	it('elResumenNoLlevaDatosPersonales', async () => {
		const { dependencias } = montar([fila(ID_1)]);
		const resumen = await reintentarCorreos(dependencias);
		const texto = JSON.stringify(resumen);
		for (const dato of ['capitan@ejemplo.test', 'Los Rayos', '048213', TOKEN_INVITACION, TOKEN_GESTION]) {
			assert.ok(!texto.includes(dato), dato);
		}
	});
});

describe('reintentarCorreos · C4 y C5 (T142, FR-057, FR-060)', () => {
	function filaDePago(id: string, tipo: 'C4' | 'C5', cambios: Record<string, unknown> = {}): Record<string, unknown> {
		return {
			...fila(id, { tipo }),
			jugador: { id: '00000000-0000-0000-0000-0000000000f1', nombre: 'Marta García', correo: 'quien.paga@ejemplo.test', idioma: 'ca' },
			importe_centimos: 1000,
			...cambios,
		};
	}

	for (const [tipo, motivo] of [['C4', 'pie_motivo_c4'], ['C5', 'pie_motivo_c5']] as const) {
		it(`${tipo}_seConstruyeAlEnviar_alCorreoYEnElIdiomaDeQuienPaga`, async () => {
			const { construirC4, construirC5 } = await import('./plantillas.ts');
			const { dependencias, llamadas, proveedor } = montar([filaDePago(ID_1, tipo)]);
			const resumen = await reintentarCorreos(dependencias);

			assert.equal(resumen.enviados, 1);
			const [correo] = proveedor.enviados;
			assert.equal(correo.para, 'quien.paga@ejemplo.test', 'no el contacto del equipo');
			const esperado = (tipo === 'C4' ? construirC4 : construirC5)({
				idioma: 'ca',
				evento: 'Torneig de Nadal',
				equipo: { nombre: 'Los Rayos' },
				jugador: { nombre: 'Marta García' },
				importeCentimos: 1000,
				iban: IBAN_DE_PRUEBA,
				urlBase: 'https://montca.example',
				responderA: 'contacto@montca.example',
			});
			assert.equal(correo.texto, esperado.texto, motivo);
			assert.equal(correo.html, esperado.html);
			assert.deepEqual(llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros), [{ p_id: ID_1, p_resultado: 'ok' }]);
		});
	}

	it('sinIban_niSePidenNiSeEnvian_niSumanUnFallo', async () => {
		for (const iban of [null, '', '  ']) {
			// Aunque la base los devolviera, no se envían ni se marcan: siguen pendientes.
			const { dependencias, llamadas, proveedor } = montar([filaDePago(ID_1, 'C4'), filaDePago(ID_2, 'C5')], iban);
			const resumen = await reintentarCorreos(dependencias);
			assert.deepEqual(llamadasA(llamadas, 'reclamar_correos')[0].parametros.p_tipos, ['C1', 'C3', 'C6', 'C7', 'C8']);
			assert.equal(proveedor.enviados.length, 0);
			assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0);
			assert.equal(resumen.noEnviados, 0);
			assert.equal(resumen.omitidos, 2);
		}
	});

	it('unaFilaDePagoSinDestinatarioOSinImporte_noSeEnvia_ySeMarcaSinElIban', async () => {
		const { dependencias, llamadas, proveedor } = montar([
			filaDePago(ID_1, 'C4', { importe_centimos: undefined }),
			filaDePago(ID_2, 'C5', { jugador: { id: 'x', nombre: 'Marta García', correo: null, idioma: 'ca' } }),
		]);
		const resumen = await reintentarCorreos(dependencias);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(resumen.noEnviados, 2);
		const marcas = llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros);
		assert.deepEqual(marcas.map((m) => m.p_error), ['no_se_pudo_construir', 'no_se_pudo_construir']);
		assert.ok(!JSON.stringify([marcas, resumen]).includes('PRUEBA'));
	});
});

describe('reintentarCorreos · C3, el recordatorio a las 24 h (T129, FR-049)', () => {
	const REANUDACION = 'TokenReanudacion000001';
	const filaC3 = (cambios: Record<string, unknown> = {}) => ({
		...fila(ID_1, { tipo: 'C3' }),
		jugador: { id: ID_2, nombre: 'Menor de Prueba', correo: 'tutora@example.test', idioma: 'ca' },
		importe_centimos: 1000,
		verificacion: { token_reanudacion: REANUDACION, borrado_en: '2026-12-04T10:00:00+00:00' },
		...cambios,
	});

	it('vaAlTutorEnSuIdiomaConElEnlaceDeReanudacionYLaFechaDelBorrado', async () => {
		const { dependencias, proveedor } = montar([filaC3()]);
		const resumen = await reintentarCorreos(dependencias);
		assert.equal(resumen.enviados, 1);
		const [c3] = proveedor.enviados;
		assert.equal(c3.para, 'tutora@example.test');
		assert.equal(c3.responderA, 'contacto@montca.example');
		assert.ok(c3.texto.includes(`https://montca.example/inscripcio/verificar/#v=${REANUDACION}`), c3.texto);
		assert.ok(c3.texto.includes('Esborrat previst: '), c3.texto);
		assert.match(c3.texto, /4 de desembre.*11:00/s);
		assert.ok(!c3.asunto.includes('Menor de Prueba'), 'el nombre del menor no va en el asunto');
	});

	it('saleTambienSinIban', async () => {
		const { dependencias, proveedor, llamadas } = montar([filaC3()], null);
		await reintentarCorreos(dependencias);
		assert.deepEqual(llamadasA(llamadas, 'reclamar_correos')[0].parametros.p_tipos, ['C1', 'C3', 'C6', 'C7', 'C8']);
		assert.equal(proveedor.enviados.length, 1);
	});

	it('sinEnlaceOSinFecha_noSeEnviaYSeMarca', async () => {
		for (const verificacion of [undefined, { token_reanudacion: REANUDACION }, { borrado_en: '2026-12-04T10:00:00+00:00' }]) {
			const { dependencias, proveedor, llamadas } = montar([filaC3({ verificacion })]);
			const resumen = await reintentarCorreos(dependencias);
			assert.equal(resumen.noEnviados, 1);
			assert.equal(proveedor.enviados.length, 0);
			assert.equal(llamadasA(llamadas, 'marcar_correo')[0].parametros.p_resultado, 'error');
		}
	});
});

describe('reintentarCorreos · C6 y C7 (T158 y T161, FR-061, FR-062)', () => {
	const filaC6 = (cambios: Record<string, unknown> = {}) => ({
		...fila(ID_1, { tipo: 'C6' }),
		// El nombre del equipo de hoy: el justificante usa el del registro.
		equipo: { nombre: 'Nombre De Hoy', categoria: 'infantil-cadet' },
		jugador: { id: ID_2, nombre: 'Menor de Prueba', correo: 'tutora.hoy@example.test', idioma: 'es' },
		registro: {
			tutor_correo: 'tutora.verificada@example.test',
			menor_nombre: 'Menor de Prueba',
			menor_fecha_nacimiento: '2013-04-05',
			equipo: 'Els Xicotets',
			categoria: 'infantil-cadet',
			autorizado_en: '2026-12-04T17:30:00+00:00',
			version_privacidad: 'privacidad-v1',
			casillas: [{ texto: 'Autorizo la participación.', aceptada: true }, { texto: 'Autorizo las fotos.', aceptada: false }],
		},
		...cambios,
	});
	const filaC7 = (cambios: Record<string, unknown> = {}) => ({
		...fila(ID_2, { tipo: 'C7' }),
		equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
		jugador: { id: ID_1, nombre: 'Marta García', correo: 'marta@example.test', idioma: 'ca' },
		consentimientos: [{ casilla: 'normas', aceptada: true }],
		...cambios,
	});

	it('c6VaAlCorreoVerificadoConLosDatosDelRegistro', async () => {
		const { construirC6 } = await import('./plantillas.ts');
		const { dependencias, proveedor, llamadas } = montar([filaC6()]);
		assert.equal((await reintentarCorreos(dependencias)).enviados, 1);
		const [c6] = proveedor.enviados;
		assert.equal(c6.para, 'tutora.verificada@example.test');
		const esperado = construirC6({
			idioma: 'es',
			evento: 'Torneo de Navidad',
			equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' },
			menor: { nombre: 'Menor de Prueba', fechaNacimiento: '2013-04-05' },
			correoVerificado: 'tutora.verificada@example.test',
			autorizadoEn: new Date('2026-12-04T17:30:00Z'),
			versionPrivacidad: 'privacidad-v1',
			autorizaciones: [{ texto: 'Autorizo la participación.', aceptada: true }, { texto: 'Autorizo las fotos.', aceptada: false }],
			urlBase: 'https://montca.example',
			responderA: 'contacto@montca.example',
		});
		assert.deepEqual([c6.asunto, c6.texto, c6.html, c6.responderA], [esperado.asunto, esperado.texto, esperado.html, 'contacto@montca.example']);
		assert.deepEqual(llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros), [{ p_id: ID_1, p_resultado: 'ok' }]);
	});

	it('c7VaAlJugadorConLasFechasYElLugarDeSuIdioma', async () => {
		const { dependencias, proveedor } = montar([filaC7()]);
		assert.equal((await reintentarCorreos(dependencias)).enviados, 1);
		const [c7] = proveedor.enviados;
		assert.equal(c7.para, 'marta@example.test');
		for (const dato of ['Torneig de Nadal', 'Los Rayos', 'els dies 27 i 28', 'el Poliesportiu', 'Acceptada: Normes i condicions']) {
			assert.ok(c7.texto.includes(dato), dato);
		}
	});

	it('salenTambienSinIban', async () => {
		const { dependencias, proveedor } = montar([filaC6(), filaC7()], null);
		await reintentarCorreos(dependencias);
		assert.equal(proveedor.enviados.length, 2);
	});

	it('sinRegistroSinResumenOConUnaCasillaRara_noSeEnvia_ySeMarcaSinDatos', async () => {
		for (const rota of [
			filaC6({ registro: undefined }),
			filaC6({ registro: { ...filaC6().registro, casillas: [{ texto: 'x', aceptada: 'true' }] } }),
			filaC7({ consentimientos: undefined }),
			filaC7({ consentimientos: [] }),
		]) {
			const { dependencias, proveedor, llamadas } = montar([rota]);
			const resumen = await reintentarCorreos(dependencias);
			assert.equal(proveedor.enviados.length, 0);
			assert.equal(resumen.noEnviados, 1);
			const marcas = llamadasA(llamadas, 'marcar_correo').map((l) => l.parametros);
			assert.deepEqual(marcas.map((m) => m.p_error), ['no_se_pudo_construir']);
			assert.doesNotMatch(JSON.stringify([marcas, resumen]), /Prueba|Marta|example/);
		}
	});
});

