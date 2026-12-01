/**
 * Tests de los reintentos de la función programada (T070, research R7, FR-024): reclama los correos
 * pendientes, construye cada uno desde los datos de la fila, lo envía y lo marca. Con el repositorio y el
 * proveedor falsos; la base real la prueba el E2E (T074).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { proveedorMemoria } from './memoria.ts';
import { TIPOS_QUE_SE_REINTENTAN, reintentarCorreos } from './reintentos.ts';

const ID_1 = '00000000-0000-0000-0000-0000000000a1';
const ID_2 = '00000000-0000-0000-0000-0000000000a2';
const TOKEN_INVITACION = 'Hk3AbCdEfGhIjKlMnOpQrS';
const TOKEN_GESTION = 'Zx9YwVuTsRqPoNmLkJiHgF';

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

function montar(correos: Record<string, unknown>[] | { ok: false; error: string }) {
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
			eventos: { ca: 'Torneig de Nadal', es: 'Torneo de Navidad' },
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
		assert.deepEqual(reclamo.parametros.p_tipos, ['C1']);
		assert.deepEqual(TIPOS_QUE_SE_REINTENTAN, ['C1']);
		assert.ok(!TIPOS_QUE_SE_REINTENTAN.includes('C2'), 'el código de C2 no se guarda: no se puede volver a construir (research R7)');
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
