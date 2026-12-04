import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { CorreoSaliente } from '../correo/proveedor.ts';
import type { ParametrosRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { leerTextosLegales, renderizarCasilla } from '../textos-legales.ts';
import { manejarApiPublica } from '../api-publica.ts';
import { casoInscribirAdulto, inscribirAdulto, type DependenciasInscribirAdulto } from './inscribir-adulto.ts';

// El JSON lo genera `npm run generar:legal` (lo ejecuta `npm test` antes); es el mismo que usa la Function.
const TEXTOS = leerTextosLegales(
	readFileSync(new URL('../../../content/legal/textos-legales.generated.json', import.meta.url), 'utf8'),
);

const TORNEO = 'torneig-nadal-2026';
const CLAVE = '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f';
const TOKEN = 'TokenInvitacion000001';
const FECHA = '1995-05-17';

const RPC_OK: ResultadoRpc = {
	ok: true,
	jugador: { estado: 'inscrito_pendiente_pago' },
	equipo: { nombre: 'Los Rayos' },
	reutilizado: false,
	importe_centimos: 1000,
	correos: [{ id: 'c4-id', tipo: 'C4' }],
};

function cuerpo(cambios: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		idioma: 'es',
		claveEnvio: CLAVE,
		token: TOKEN,
		jugador: { nombre: '  Ana  Pérez ', fechaNacimiento: FECHA, correo: 'Ana@Example.test', telefono: '600 123 456' },
		casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false },
		...cambios,
	};
}

/** El cuerpo con otros datos del jugador (el resto de campos se conserva). */
function conJugador(cambios: Record<string, unknown>): Record<string, unknown> {
	return cuerpo({ jugador: { ...(cuerpo().jugador as Record<string, unknown>), ...cambios } });
}

interface Montaje {
	dependencias: DependenciasInscribirAdulto;
	llamadas: LlamadaRegistrada[];
	proveedor: ReturnType<typeof proveedorMemoria>;
}

type RespuestaPreparada = ResultadoRpc | ((parametros: ParametrosRpc) => ResultadoRpc);

function montar(respuesta: RespuestaPreparada = RPC_OK, opciones: { conCorreo?: boolean; proveedor?: ReturnType<typeof proveedorMemoria> } = {}): Montaje {
	const { repositorio, llamadas } = repositorioEnMemoria({
		inscribir_jugador_adulto: respuesta,
		marcar_correo: { ok: true },
	});
	const proveedor = opciones.proveedor ?? proveedorMemoria();
	const correo = (asunto: string): CorreoSaliente => ({
		para: 'destino@example.test',
		asunto,
		texto: asunto,
		html: asunto,
		responderA: 'montca@example.test',
	});
	return {
		llamadas,
		proveedor,
		dependencias: {
			repositorio,
			proveedor,
			textosLegales: TEXTOS,
			torneo: TORNEO,
			hoy: () => new Date('2026-12-01T10:00:00Z'),
			construirCorreo: opciones.conCorreo ? { C4: () => correo('C4') } : {},
		},
	};
}

async function leer(respuesta: Response): Promise<Record<string, any>> {
	return (await respuesta.json()) as Record<string, any>;
}

function llamadasARpc(llamadas: LlamadaRegistrada[]): LlamadaRegistrada[] {
	return llamadas.filter((llamada) => llamada.nombre === 'inscribir_jugador_adulto');
}

describe('inscribirAdulto · el caso normal (FR-032, FR-033)', () => {
	it('inscribirAdulto_datosValidos_llamaALaRpcConElTokenYLosDatosNormalizados', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), {
			ok: true,
			jugador: { estado: 'inscrito_pendiente_pago' },
			equipo: { nombre: 'Los Rayos' },
			reutilizado: false,
		});
		assert.equal(llamadasARpc(llamadas).length, 1, 'una sola llamada a la base');
		const rpc = llamadasARpc(llamadas)[0].parametros;
		assert.equal(rpc.p_token, TOKEN);
		assert.equal('p_categoria' in rpc, false, 'la RPC sabe sola que es la de los adultos');
		assert.equal(rpc.p_idioma, 'es');
		assert.equal(rpc.p_clave_envio, CLAVE);
		const jugador = rpc.p_jugador as Record<string, any>;
		assert.equal(jugador.nombre, 'Ana  Pérez', 'el nombre llega sin los espacios de los extremos');
		assert.equal(jugador.fecha_nacimiento, FECHA);
		assert.equal(jugador.identidad_norm, `ana perez|${FECHA}`, 'la identidad ignora tildes, mayúsculas y espacios de más');
		assert.equal(jugador.correo, 'ana@example.test');
		assert.equal(jugador.correo_norm, 'ana@example.test');
		assert.equal(jugador.telefono, '600 123 456');
		assert.equal(jugador.emergencia_nombre, null);
		assert.equal(jugador.emergencia_telefono, null);
	});

	it('inscribirAdulto_conContactoDeEmergencia_loMandaALaRpc', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto(
			{ cuerpo: conJugador({ contactoEmergencia: { nombre: 'Luis Pérez', telefono: '611222333' } }) },
			dependencias,
		);
		assert.equal(respuesta.status, 200);
		const jugador = llamadasARpc(llamadas)[0].parametros.p_jugador as Record<string, any>;
		assert.equal(jugador.emergencia_nombre, 'Luis Pérez');
		assert.equal(jugador.emergencia_telefono, '611222333');
	});

	it('inscribirAdulto_contactoDeEmergenciaSinTelefono_400ConElCampo', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto(
			{ cuerpo: conJugador({ contactoEmergencia: { nombre: 'Luis Pérez', telefono: '' } }) },
			dependencias,
		);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).campos['jugador.contactoEmergencia.telefono'], 'obligatorio');
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_contactoDeEmergenciaSinNombre_400ConElCampo', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: conJugador({ contactoEmergencia: { telefono: '611222333' } }) }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.deepEqual((await leer(respuesta)).campos, { 'jugador.contactoEmergencia.nombre': 'obligatorio' });
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_jugadoresDe16Y17Anios_seInscribenSinTutor', async () => {
		// 2010 es el último año juvenil/sénior: con 16 años en 2026 no hace falta tutor (FR-011).
		for (const fecha of ['2010-01-01', '2010-12-31', '2009-06-30']) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: conJugador({ fechaNacimiento: fecha }) }, dependencias);
			assert.equal(respuesta.status, 200, fecha);
			assert.equal(llamadasARpc(llamadas).length, 1, fecha);
		}
	});

	it('inscribirAdulto_respuesta_noLlevaDatosPersonalesNiTokensNiElCodigo', async () => {
		const { dependencias } = montar({ ...RPC_OK, token_invitacion: TOKEN, codigo: '048213', token_gestion: 'secreto', correo: 'ana@example.test' });
		const texto = JSON.stringify(await leer(await inscribirAdulto({ cuerpo: cuerpo() }, dependencias)));
		for (const prohibido of [TOKEN, '048213', 'secreto', 'ana@example.test', 'Ana', FECHA]) {
			assert.equal(texto.includes(prohibido), false, prohibido);
		}
	});
});

describe('inscribirAdulto · casillas y textos resueltos en el servidor (FR-033, SC-007)', () => {
	it('inscribirAdulto_casillaObligatoriaSinMarcar_400SinLlamarALaBase', async () => {
		for (const campo of ['normas', 'aptitud', 'proteccionDatos']) {
			for (const valor of [false, undefined, 'true', 1]) {
				const { dependencias, llamadas } = montar();
				const casillas = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false, [campo]: valor };
				const respuesta = await inscribirAdulto({ cuerpo: cuerpo({ casillas }) }, dependencias);
				assert.equal(respuesta.status, 400, `${campo}=${String(valor)}`);
				const datos = await leer(respuesta);
				assert.equal(datos.error, 'casilla_obligatoria');
				assert.equal(datos.campos[`casillas.${campo}`], 'obligatoria');
				assert.deepEqual(llamadas, []);
			}
		}
	});

	it('inscribirAdulto_sinCasillas_casillaObligatoriaConLasTres', async () => {
		const { dependencias, llamadas } = montar();
		const { casillas: _casillas, ...sinCasillas } = cuerpo();
		const respuesta = await inscribirAdulto({ cuerpo: sinCasillas }, dependencias);
		assert.equal(respuesta.status, 400);
		const datos = await leer(respuesta);
		assert.equal(datos.error, 'casilla_obligatoria');
		assert.deepEqual(Object.keys(datos.campos).sort(), ['casillas.aptitud', 'casillas.normas', 'casillas.proteccionDatos']);
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_opcionalesSinMarcar_seGuardanComoNoAceptadas', async () => {
		const { dependencias, llamadas } = montar();
		const casillas = { normas: true, aptitud: true, proteccionDatos: true };
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo({ casillas }) }, dependencias);
		assert.equal(respuesta.status, 200);
		const guardadas = (llamadasARpc(llamadas)[0].parametros.p_jugador as Record<string, any>).casillas as Record<string, any>[];
		assert.deepEqual(
			guardadas.map((c) => [c.codigo, c.obligatoria, c.aceptada]),
			[
				['normas', true, true],
				['aptitud', true, true],
				['proteccion_datos', true, true],
				['imagen', false, false],
				['info_actividades', false, false],
			],
		);
	});

	it('inscribirAdulto_opcionalesMarcadas_seGuardanComoAceptadas', async () => {
		const { dependencias, llamadas } = montar();
		const casillas = { normas: true, aptitud: true, proteccionDatos: true, imagen: true, infoActividades: true };
		await inscribirAdulto({ cuerpo: cuerpo({ casillas }) }, dependencias);
		const guardadas = (llamadasARpc(llamadas)[0].parametros.p_jugador as Record<string, any>).casillas as Record<string, any>[];
		assert.deepEqual(guardadas.map((c) => c.aceptada), [true, true, true, true, true]);
	});

	it('inscribirAdulto_cadaCasilla_guardaElTextoDelIdiomaDeLaPeticionYSuHash', async () => {
		for (const idioma of ['ca', 'es'] as const) {
			const { dependencias, llamadas } = montar();
			await inscribirAdulto({ cuerpo: cuerpo({ idioma }) }, dependencias);
			const guardadas = (llamadasARpc(llamadas)[0].parametros.p_jugador as Record<string, any>).casillas as Record<string, any>[];
			assert.equal(guardadas.length, 5);
			const datosEvento = TEXTOS.datosEvento[TORNEO];
			for (const guardada of guardadas) {
				const casilla = Object.values(TEXTOS.casillas).find((c) => c.codigo === guardada.codigo && c.formulario === 'adulto');
				assert.ok(casilla, guardada.codigo);
				const esperado = renderizarCasilla(casilla, datosEvento, idioma);
				assert.equal(guardada.idioma, idioma);
				assert.equal(guardada.id_texto, esperado.idTexto);
				assert.equal(guardada.texto, esperado.texto, `${guardada.codigo} en ${idioma}`);
				assert.equal(guardada.sha256, createHash('sha256').update(esperado.texto, 'utf8').digest('hex'));
				assert.doesNotMatch(guardada.texto, /\{[a-zA-Z]+\}/, 'ningún hueco sin rellenar');
			}
		}
	});

	it('inscribirAdulto_textosEnviadosPorElNavegador_seIgnoranYSeUsanLosDelServidor', async () => {
		const { dependencias, llamadas } = montar();
		const casillas = {
			normas: true,
			aptitud: true,
			proteccionDatos: true,
			textos: { normas: 'TEXTO INVENTADO' },
			textoNormas: 'TEXTO INVENTADO',
			sha256: 'hash-inventado',
		};
		await inscribirAdulto({ cuerpo: { ...cuerpo({ casillas }), textos: { normas: 'TEXTO INVENTADO' }, idTexto: 'v99' } }, dependencias);
		const enviado = JSON.stringify(llamadas);
		assert.equal(enviado.includes('INVENTADO'), false);
		assert.equal(enviado.includes('hash-inventado'), false);
		assert.equal(enviado.includes('v99'), false);
	});
});

describe('inscribirAdulto · el equipo solo por token (FR-028)', () => {
	it('inscribirAdulto_conCodigo_400SinLlamarALaBase', async () => {
		for (const codigo of ['048213', '048 213', 48213, null]) {
			const { token: _token, ...sinToken } = cuerpo();
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: { ...sinToken, codigo } }, dependencias);
			assert.equal(respuesta.status, 400, String(codigo));
			const datos = await leer(respuesta);
			assert.equal(datos.error, 'datos_no_validos');
			assert.equal(datos.campos.codigo, 'formato');
			assert.deepEqual(llamadas, []);
		}
	});

	it('inscribirAdulto_conCodigoYToken_400PorqueNoSeEligePorLaPersona', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo({ codigo: '048213' }) }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).campos.codigo, 'formato');
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_sinToken_400ConElCampo', async () => {
		const { token: _token, ...sinToken } = cuerpo();
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: sinToken }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).campos.token, 'obligatorio');
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_tokenSinLaFormaDeUnToken_enlaceNoValidoSinLlamarALaBase', async () => {
		for (const token of ['', '   ', 'con espacios dentro', 'a'.repeat(65), 'ñandú', 12345, {}, ['x']]) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: cuerpo({ token }) }, dependencias);
			assert.equal(respuesta.status, 409, JSON.stringify(token));
			assert.equal((await leer(respuesta)).error, 'enlace_no_valido');
			assert.deepEqual(llamadas, []);
		}
	});

	it('inscribirAdulto_tokenConEspaciosAlrededor_seLimpia', async () => {
		const { dependencias, llamadas } = montar();
		await inscribirAdulto({ cuerpo: cuerpo({ token: `  ${TOKEN}  ` }) }, dependencias);
		assert.equal(llamadasARpc(llamadas)[0].parametros.p_token, TOKEN);
	});
});

describe('inscribirAdulto · validación de campos (FR-030)', () => {
	it('inscribirAdulto_camposMalFormados_400ConUnCodigoPorCampoSinLlamarALaBase', async () => {
		const casos: Array<[string, Record<string, unknown>, string, string]> = [
			['nombre vacío', { nombre: '   ' }, 'jugador.nombre', 'obligatorio'],
			['nombre larguísimo', { nombre: 'a'.repeat(101) }, 'jugador.nombre', 'demasiado_largo'],
			['correo sin arroba', { correo: 'ana.example.test' }, 'jugador.correo', 'formato'],
			['correo vacío', { correo: '' }, 'jugador.correo', 'obligatorio'],
			['teléfono con letras', { telefono: 'abc' }, 'jugador.telefono', 'formato'],
			['teléfono vacío', { telefono: '' }, 'jugador.telefono', 'obligatorio'],
			['fecha vacía', { fechaNacimiento: '' }, 'jugador.fechaNacimiento', 'obligatorio'],
			['fecha que no existe', { fechaNacimiento: '1995-02-30' }, 'jugador.fechaNacimiento', 'formato'],
			['fecha con otro formato', { fechaNacimiento: '17/05/1995' }, 'jugador.fechaNacimiento', 'formato'],
			['fecha futura', { fechaNacimiento: '2026-12-02' }, 'jugador.fechaNacimiento', 'futura'],
		];
		for (const [descripcion, cambios, campo, codigo] of casos) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: conJugador(cambios) }, dependencias);
			assert.equal(respuesta.status, 400, descripcion);
			const datos = await leer(respuesta);
			assert.equal(datos.error, 'datos_no_validos', descripcion);
			assert.equal(datos.campos[campo], codigo, descripcion);
			assert.deepEqual(llamadas, [], descripcion);
		}
	});

	it('inscribirAdulto_idiomaOClaveInvalidos_400', async () => {
		for (const cambios of [{ idioma: 'fr' }, { idioma: undefined }, { claveEnvio: 'no-es-uuid' }, { claveEnvio: undefined }]) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: cuerpo(cambios) }, dependencias);
			assert.equal(respuesta.status, 400, JSON.stringify(cambios));
			assert.equal((await leer(respuesta)).error, 'datos_no_validos');
			assert.deepEqual(llamadas, []);
		}
	});

	it('inscribirAdulto_sinObjetoJugador_400ConTodosLosCamposObligatorios', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo({ jugador: 'Ana' }) }, dependencias);
		assert.equal(respuesta.status, 400);
		const campos = (await leer(respuesta)).campos;
		for (const campo of ['jugador.nombre', 'jugador.correo', 'jugador.telefono', 'jugador.fechaNacimiento']) {
			assert.equal(campos[campo], 'obligatorio', campo);
		}
		assert.deepEqual(llamadas, []);
	});

	it('inscribirAdulto_camposYCasillasRotas_ganaLosCampos', async () => {
		const { dependencias } = montar();
		const respuesta = await inscribirAdulto(
			{ cuerpo: { ...conJugador({ correo: 'mal' }), casillas: {} } },
			dependencias,
		);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).error, 'datos_no_validos', 'sin los datos, marcar una casilla no arregla nada');
	});
});

describe('inscribirAdulto · categoría por año (FR-029, FR-030)', () => {
	it('inscribirAdulto_nacidoEn2011OMas_fueraDeCategoriaConLaCorrectaSinLlamarALaBase', async () => {
		for (const fecha of ['2011-01-01', '2012-03-14', '2014-12-31']) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: conJugador({ fechaNacimiento: fecha }) }, dependencias);
			assert.equal(respuesta.status, 409, fecha);
			const datos = await leer(respuesta);
			assert.equal(datos.error, 'fuera_de_categoria');
			assert.equal(datos.categoriaCorrecta, 'infantil-cadet');
			assert.deepEqual(llamadas, []);
		}
	});

	it('inscribirAdulto_nacidoEn2015OPosterior_sinCategoria', async () => {
		for (const fecha of ['2015-01-01', '2020-06-30']) {
			const { dependencias, llamadas } = montar();
			const respuesta = await inscribirAdulto({ cuerpo: conJugador({ fechaNacimiento: fecha }) }, dependencias);
			assert.equal(respuesta.status, 409, fecha);
			assert.equal((await leer(respuesta)).error, 'sin_categoria');
			assert.deepEqual(llamadas, []);
		}
	});

	it('inscribirAdulto_errorDeCategoria_noDevuelveLaFechaNiElAnio', async () => {
		const { dependencias } = montar();
		const texto = JSON.stringify(await leer(await inscribirAdulto({ cuerpo: conJugador({ fechaNacimiento: '2012-03-14' }) }, dependencias)));
		assert.equal(texto.includes('2012'), false);
	});

	it('inscribirAdulto_conLimitesDelEvento_usaLosSuyos', async () => {
		const { dependencias, llamadas } = montar();
		dependencias.limites = { infantilDesde: 2012, infantilHasta: 2015 };
		const respuesta = await inscribirAdulto({ cuerpo: conJugador({ fechaNacimiento: '2011-06-01' }) }, dependencias);
		assert.equal(respuesta.status, 200, '2011 ya es juvenil/sénior con esos límites');
		assert.equal(llamadasARpc(llamadas).length, 1);
	});
});

describe('inscribirAdulto · traducción de los errores de la base (SC-007)', () => {
	const NEGOCIO: Array<[string, number]> = [
		['enlace_no_valido', 409],
		['inscripciones_cerradas', 409],
		['equipo_completo', 409],
		['jugador_duplicado', 409],
		['sin_categoria', 409],
		['casilla_obligatoria', 400],
	];
	for (const [error, estado] of NEGOCIO) {
		it(`inscribirAdulto_rpcDice_${error}_responde${estado}ConEseCodigo`, async () => {
			const { dependencias } = montar({ ok: false, error });
			const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
			assert.equal(respuesta.status, estado);
			assert.deepEqual(await leer(respuesta), { ok: false, error });
		});
	}

	it('inscribirAdulto_rpcDiceFueraDeCategoria_añadeLaCategoriaCorrectaDeLaFecha', async () => {
		// Un token de equipo infantil/cadete con una fecha de adulto: el servidor no dice «infantil» a quien ya lo sabe.
		const { dependencias } = montar({ ok: false, error: 'fuera_de_categoria' });
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 409);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'fuera_de_categoria', categoriaCorrecta: 'juvenil-senior' });
	});

	it('inscribirAdulto_rpcDiceUnIndiceUnicoDeJugador_jugadorDuplicado', async () => {
		for (const indice of ['jugador_identidad_inscrito_unica', 'jugador_identidad_pendiente_unica', 'jugador_correo_unico']) {
			const { dependencias } = montar({ ok: false, error: indice });
			const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
			assert.equal(respuesta.status, 409, indice);
			assert.deepEqual(await leer(respuesta), { ok: false, error: 'jugador_duplicado' });
		}
	});

	it('inscribirAdulto_rpcDiceAlgoQueNoEsDeNegocio_503SinElTextoDelFallo', async () => {
		for (const error of ['no_disponible', 'equipo_nombre_unico', 'violacion de la restriccion «x» en la tabla jugador de Ana']) {
			const { dependencias } = montar({ ok: false, error });
			const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
			assert.equal(respuesta.status, 503, error);
			assert.deepEqual(await leer(respuesta), { ok: false, error: 'no_disponible' });
		}
	});

	it('inscribirAdulto_rpcOkSinLaFormaDelContrato_503', async () => {
		const { dependencias } = montar({ ok: true });
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 503);
	});
});

describe('inscribirAdulto · correo C4 (FR-024)', () => {
	it('inscribirAdulto_conPlantillaDeC4_loDespachaYLoMarca', async () => {
		const { dependencias, llamadas, proveedor } = montar(RPC_OK, { conCorreo: true });
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, undefined);
		assert.equal(proveedor.enviados.length, 1);
		const marca = llamadas.filter((llamada) => llamada.nombre === 'marcar_correo');
		assert.equal(marca.length, 1);
		assert.equal(marca[0].parametros.p_id, 'c4-id');
		assert.equal(marca[0].parametros.p_resultado, 'ok');
	});

	it('inscribirAdulto_elC4LlevaElCorreoDelJugadorYElEquipo', async () => {
		let datosRecibidos: Record<string, unknown> | undefined;
		const { dependencias, proveedor } = montar();
		dependencias.construirCorreo = {
			C4: (datos) => {
				datosRecibidos = { ...datos };
				return { para: datos.para, asunto: 'C4', texto: 'C4', html: 'C4', responderA: 'montca@example.test' };
			},
		};
		await inscribirAdulto({ cuerpo: cuerpo({ idioma: 'ca' }) }, dependencias);
		assert.equal(datosRecibidos?.para, 'ana@example.test');
		assert.equal(datosRecibidos?.idioma, 'ca');
		assert.deepEqual(datosRecibidos?.equipo, { nombre: 'Los Rayos' });
		assert.equal(proveedor.enviados[0].para, 'ana@example.test');
	});

	it('inscribirAdulto_sinPlantillaDeC4_sigueSiendo200SinAvisoYSinEnviarNada', async () => {
		// C4 llega con US13: hasta entonces la fila queda pendiente y no es un fallo del proveedor.
		const { dependencias, proveedor } = montar();
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, undefined);
		assert.equal(proveedor.enviados.length, 0);
	});

	it('inscribirAdulto_fallaElProveedor_200ConAvisoCorreo', async () => {
		const proveedor = proveedorMemoria();
		proveedor.preparar({ ok: false, codigo: 'proveedor_caido', reintentable: true });
		const { dependencias } = montar(RPC_OK, { conCorreo: true, proveedor });
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 200);
		const datos = await leer(respuesta);
		assert.equal(datos.ok, true);
		assert.equal(datos.avisoCorreo, true);
	});

	it('inscribirAdulto_envioRepetido_noVuelveAEnviarElCorreo', async () => {
		const { dependencias, proveedor } = montar({ ...RPC_OK, reutilizado: true, correos: [] }, { conCorreo: true });
		const respuesta = await inscribirAdulto({ cuerpo: cuerpo() }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).reutilizado, true);
		assert.equal(proveedor.enviados.length, 0, 'FR-018: un doble clic no manda dos correos');
	});
});

describe('POST /api/jugadores/adulto · la ruta (FR-060, FR-091, research R4)', () => {
	const ENTORNO = {
		SUPABASE_URL: 'https://ejemplo.supabase.co',
		SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
		IP_HASH_PEPPER: 'pepper-ip-falso',
		CODIGO_HASH_PEPPER: 'pepper-codigo-falso',
		IBAN_ASOCIACION: 'IBAN-DE-PRUEBA',
		CORREO_PROVEEDOR: 'memoria',
	};
	const IP = '203.0.113.7';
	const fetchOriginal = globalThis.fetch;
	const consolaOriginal = console.log;

	afterEach(() => {
		globalThis.fetch = fetchOriginal;
		console.log = consolaOriginal;
	});

	/** Lanza la petición por el reparto real, con la base falsa por `fetch`, y devuelve lo que vio. */
	async function llamarALaRuta(entorno: Record<string, string | undefined>) {
		const peticionesALaBase: { url: string; cuerpo: string }[] = [];
		const registro: string[] = [];
		globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
			peticionesALaBase.push({ url: String(url), cuerpo: String(init?.body ?? '') });
			return new Response(JSON.stringify(RPC_OK), { status: 200, headers: { 'content-type': 'application/json' } });
		}) as typeof fetch;
		console.log = (linea: string) => {
			registro.push(linea);
		};
		const caso = casoInscribirAdulto({ textosLegales: TEXTOS, torneo: TORNEO, origen: 'https://montca.example', hoy: () => new Date('2026-12-01T10:00:00Z') });
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/jugadores/adulto', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(cuerpo()),
			}),
			{ ip: IP },
			{ entorno, casos: { 'jugadores/adulto': caso } },
		);
		return { respuesta, peticionesALaBase, registro };
	}

	it('rutaAdulto_sinIban_503AntesDeLlamarALaBase', async () => {
		const { IBAN_ASOCIACION: _quitado, ...sinIban } = ENTORNO;
		const { respuesta, peticionesALaBase } = await llamarALaRuta(sinIban);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'no_disponible' });
		assert.deepEqual(peticionesALaBase, [], 'no se guarda nada ni se encola ningún correo');
	});

	it('rutaAdulto_conTodo_llamaALaRpcPorSuNombreYResponde200', async () => {
		const { respuesta, peticionesALaBase } = await llamarALaRuta(ENTORNO);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(
			peticionesALaBase.map((peticion) => peticion.url.split('/rest/v1/rpc/')[1]),
			['inscribir_jugador_adulto', 'marcar_correo'],
			'el alta y la marca del C4 que sale al momento',
		);
	});

	it('rutaAdulto_elRegistroNoLlevaNingunDatoPersonalSoloEndpointErrorYDuracion', async () => {
		const { registro } = await llamarALaRuta(ENTORNO);
		assert.equal(registro.length, 1);
		const linea = JSON.parse(registro[0]) as Record<string, unknown>;
		assert.deepEqual(Object.keys(linea).sort(), ['duracionMs', 'endpoint', 'error']);
		assert.equal(linea.endpoint, 'jugadores/adulto');
		for (const privado of ['Ana', 'Pérez', 'example.test', '600', FECHA, TOKEN, IP, CLAVE]) {
			assert.equal(registro[0].includes(privado), false, privado);
		}
	});

	it('rutaAdulto_laIpNuncaLlegaALaBaseNiEnClaro', async () => {
		const { peticionesALaBase } = await llamarALaRuta(ENTORNO);
		assert.equal(peticionesALaBase[0].cuerpo.includes(IP), false);
		const parametros = Object.keys(JSON.parse(peticionesALaBase[0].cuerpo) as Record<string, unknown>);
		assert.deepEqual(parametros.filter((nombre) => /ip/i.test(nombre)), [], 'tampoco su hash: este endpoint no limita por IP');
	});

	it('rutaAdulto_unCodigoEnLaPeticion_400YNoLlegaALaBase', async () => {
		const peticionesALaBase: string[] = [];
		globalThis.fetch = (async (url: string | URL | Request) => {
			peticionesALaBase.push(String(url));
			return new Response('{}');
		}) as typeof fetch;
		console.log = () => {};
		const caso = casoInscribirAdulto({ textosLegales: TEXTOS, torneo: TORNEO, origen: 'https://montca.example' });
		const { token: _token, ...sinToken } = cuerpo();
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/jugadores/adulto', { method: 'POST', body: JSON.stringify({ ...sinToken, codigo: '048213' }) }),
			{ ip: IP },
			{ entorno: ENTORNO, casos: { 'jugadores/adulto': caso } },
		);
		assert.equal(respuesta.status, 400);
		assert.deepEqual(peticionesALaBase, []);
	});
});

describe('POST /api/jugadores/adulto · C4 con la plantilla de verdad (T142, FR-057)', () => {
	const IBAN_DE_PRUEBA = 'ES00 PRUEBA NO REAL 0000';
	const ENTORNO = {
		SUPABASE_URL: 'https://ejemplo.supabase.co',
		SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
		IP_HASH_PEPPER: 'pepper-ip-falso',
		CODIGO_HASH_PEPPER: 'pepper-codigo-falso',
		IBAN_ASOCIACION: IBAN_DE_PRUEBA,
		CORREO_PROVEEDOR: 'memoria',
		CORREO_RESPONDER_A: 'contacto@montca.example',
	};
	const fetchOriginal = globalThis.fetch;
	const consolaOriginal = console.log;

	afterEach(() => {
		globalThis.fetch = fetchOriginal;
		console.log = consolaOriginal;
	});

	async function llamar(proveedor = proveedorMemoria()) {
		const marcas: Record<string, unknown>[] = [];
		globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
			const esMarca = String(url).endsWith('/marcar_correo');
			if (esMarca) {
				marcas.push(JSON.parse(String(init?.body)));
			}
			return new Response(JSON.stringify(esMarca ? { ok: true } : RPC_OK), { status: 200, headers: { 'content-type': 'application/json' } });
		}) as typeof fetch;
		console.log = () => {};
		const caso = casoInscribirAdulto({
			textosLegales: TEXTOS,
			torneo: TORNEO,
			origen: 'https://montca.example',
			proveedor,
			hoy: () => new Date('2026-12-01T10:00:00Z'),
		});
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/jugadores/adulto', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(cuerpo()),
			}),
			{ ip: '203.0.113.7' },
			{ entorno: ENTORNO, casos: { 'jugadores/adulto': caso } },
		);
		return { respuesta, proveedor, marcas };
	}

	it('saleAlMomentoAlJugador_conElIbanElImporteYElConceptoExacto', async () => {
		const { respuesta, proveedor, marcas } = await llamar();
		assert.equal(respuesta.status, 200);
		assert.equal(proveedor.enviados.length, 1);
		const [c4] = proveedor.enviados;
		assert.equal(c4.para, 'ana@example.test');
		assert.equal(c4.responderA, 'contacto@montca.example');
		for (const dato of [`IBAN: ${IBAN_DE_PRUEBA}`, 'Importe: 10 €', 'Concepto: Los Rayos - Ana  Pérez']) {
			assert.ok(c4.texto.split('\n').includes(dato), dato);
		}
		assert.deepEqual(marcas, [{ p_id: 'c4-id', p_resultado: 'ok' }]);
	});

	it('siElProveedorFalla_200ConAvisoCorreoYLaFilaQuedaParaElReintento', async () => {
		const proveedor = proveedorMemoria();
		proveedor.preparar({ ok: false, codigo: 'proveedor_fallo', reintentable: true });
		const { respuesta, marcas } = await llamar(proveedor);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		assert.deepEqual(marcas, [{ p_id: 'c4-id', p_resultado: 'error', p_error: 'proveedor_fallo', p_reintentable: true }]);
	});
});
