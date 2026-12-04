import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { CorreoSaliente, ProveedorCorreo } from '../correo/proveedor.ts';
import type { ParametrosRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { leerTextosLegales } from '../textos-legales.ts';
import { manejarApiPublica } from '../api-publica.ts';
import { casoCrearEquipo, crearEquipo, type DependenciasCrearEquipo } from './crear-equipo.ts';

// El JSON lo genera `npm run generar:legal` (lo ejecuta `npm test` antes); es el mismo que usa la Function.
const TEXTOS = leerTextosLegales(
	readFileSync(new URL('../../../content/legal/textos-legales.generated.json', import.meta.url), 'utf8'),
);

const FECHA_CAPITAN_INFANTIL = '2012-03-14';
const FECHA_CAPITAN_ADULTO = '1995-05-17';
const CLAVE = '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f';
const IP_HASH = 'hash-de-la-ip';

const TOKEN_INVITACION = 'TokenInvitacion000001';
const TOKEN_GESTION = 'TokenGestion0000000002';

const RPC_OK: ResultadoRpc = {
	ok: true,
	equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
	codigo: '048213',
	token_invitacion: TOKEN_INVITACION,
	token_gestion: TOKEN_GESTION,
	reutilizado: false,
	importe_centimos: 1000,
	correos: [
		{ id: 'c1-id', tipo: 'C1' },
		{ id: 'c4-id', tipo: 'C4' },
	],
};

const RPC_OK_INFANTIL: ResultadoRpc = {
	...RPC_OK,
	equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' },
	correos: [{ id: 'c1-id', tipo: 'C1' }],
};

function cuerpoJuvenil(cambios: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		idioma: 'es',
		claveEnvio: CLAVE,
		categoria: 'juvenil-senior',
		equipo: { nombre: 'Los Rayos' },
		capitan: {
			nombre: 'Ana Pérez',
			fechaNacimiento: FECHA_CAPITAN_ADULTO,
			correo: 'Ana@Example.test',
			telefono: '600 123 456',
		},
		casillas: { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false },
		...cambios,
	};
}

function cuerpoInfantil(cambios: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		idioma: 'ca',
		claveEnvio: CLAVE,
		categoria: 'infantil-cadet',
		fechaNacimientoCapitan: FECHA_CAPITAN_INFANTIL,
		equipo: { nombre: 'Els Xicotets' },
		contacto: { correo: 'tutor@example.test', telefono: '600123456' },
		privacidadLeida: true,
		...cambios,
	};
}

interface Montaje {
	dependencias: DependenciasCrearEquipo;
	llamadas: LlamadaRegistrada[];
	proveedor: ReturnType<typeof proveedorMemoria>;
}

type RespuestaPreparada = ResultadoRpc | ((parametros: ParametrosRpc) => ResultadoRpc);

function montar(
	respuestas: { crear_equipo?: RespuestaPreparada; registrar_intento?: RespuestaPreparada } = {},
	opciones: { conCorreos?: boolean } = {},
): Montaje {
	const { repositorio, llamadas } = repositorioEnMemoria({
		registrar_intento: respuestas.registrar_intento ?? { ok: true, permitido: true, intentos: 0, reintentar_en: 3600 },
		crear_equipo: respuestas.crear_equipo ?? RPC_OK,
		marcar_correo: { ok: true },
	});
	const proveedor = proveedorMemoria();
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
			torneo: 'torneig-nadal-2026',
			origen: 'https://montca.example',
			hoy: () => new Date('2026-12-01T10:00:00Z'),
			construirCorreo: opciones.conCorreos ? { C1: () => correo('C1'), C4: () => correo('C4') } : {},
		},
	};
}

async function leer(respuesta: Response): Promise<Record<string, any>> {
	return (await respuesta.json()) as Record<string, any>;
}

function llamadasA(llamadas: LlamadaRegistrada[], nombre: string): LlamadaRegistrada[] {
	return llamadas.filter((llamada) => llamada.nombre === nombre);
}

describe('crearEquipo · capitán infantil/cadete (FR-014)', () => {
	it('crearEquipo_infantil_laFechaDelCapitanNuncaLlegaALaRpcNiALaRespuesta', async () => {
		const { dependencias, llamadas } = montar({ crear_equipo: RPC_OK_INFANTIL });
		const respuesta = await crearEquipo({ cuerpo: cuerpoInfantil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		const todo = JSON.stringify(llamadas) + JSON.stringify(await leer(respuesta));
		assert.equal(todo.includes(FECHA_CAPITAN_INFANTIL), false, 'la fecha completa no puede aparecer');
		assert.equal(todo.includes('2012'), false, 'ni siquiera el año');
		assert.equal(todo.includes('14/03'), false);
		const rpc = llamadasA(llamadas, 'crear_equipo')[0].parametros;
		assert.equal(rpc.p_categoria, 'infantil-cadet');
		assert.equal(rpc.p_correo, 'tutor@example.test');
		assert.equal(rpc.p_capitan ?? null, null, 'sin capitán: no se inscribe como jugador');
	});

	it('crearEquipo_infantil_sinPrivacidadLeida_casillaObligatoriaSinLlamarALaBase', async () => {
		const { dependencias, llamadas } = montar();
		for (const privacidadLeida of [undefined, false]) {
			const respuesta = await crearEquipo({ cuerpo: cuerpoInfantil({ privacidadLeida }), ipHash: IP_HASH }, dependencias);
			assert.equal(respuesta.status, 400);
			const cuerpo = await leer(respuesta);
			assert.equal(cuerpo.error, 'casilla_obligatoria');
			assert.equal(cuerpo.campos.privacidadLeida, 'obligatoria');
		}
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_infantil_conLaCategoriaEquivocada_fueraDeCategoriaConLaCorrecta', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await crearEquipo(
			{ cuerpo: cuerpoInfantil({ categoria: 'juvenil-senior' }), ipHash: IP_HASH },
			dependencias,
		);
		assert.equal(respuesta.status, 409);
		const cuerpo = await leer(respuesta);
		assert.equal(cuerpo.error, 'fuera_de_categoria');
		assert.equal(cuerpo.categoriaCorrecta, 'infantil-cadet');
		assert.deepEqual(llamadas, []);
		assert.equal(JSON.stringify(cuerpo).includes('2012'), false);
	});

	it('crearEquipo_nacidoEn2015_sinCategoria', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await crearEquipo(
			{ cuerpo: cuerpoInfantil({ fechaNacimientoCapitan: '2015-01-01' }), ipHash: IP_HASH },
			dependencias,
		);
		assert.equal(respuesta.status, 409);
		assert.equal((await leer(respuesta)).error, 'sin_categoria');
		assert.deepEqual(llamadas, []);
	});
});

describe('crearEquipo · capitán juvenil/sénior (FR-013, FR-041)', () => {
	it('crearEquipo_juvenil_mandaALaRpcLasCincoCasillasConSuTextoYSuHash', async () => {
		const { dependencias, llamadas } = montar();
		const casillas = { normas: true, aptitud: true, proteccionDatos: true, imagen: true, infoActividades: false };
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ casillas }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		const rpc = llamadasA(llamadas, 'crear_equipo')[0].parametros;
		assert.equal(rpc.p_nombre, 'Los Rayos');
		assert.equal(rpc.p_nombre_norm, 'los rayos');
		assert.equal(rpc.p_correo, 'ana@example.test');
		assert.equal(rpc.p_idioma, 'es');
		assert.equal(rpc.p_clave_envio, CLAVE);
		const capitan = rpc.p_capitan as Record<string, any>;
		assert.equal(capitan.nombre, 'Ana Pérez');
		assert.equal(capitan.fecha_nacimiento, FECHA_CAPITAN_ADULTO);
		assert.equal(capitan.identidad_norm, `ana perez|${FECHA_CAPITAN_ADULTO}`);
		assert.equal(capitan.correo_norm, 'ana@example.test');
		const guardadas = capitan.casillas as Record<string, any>[];
		assert.deepEqual(
			guardadas.map((c) => c.codigo),
			['normas', 'aptitud', 'proteccion_datos', 'imagen', 'info_actividades'],
		);
		assert.deepEqual(
			guardadas.map((c) => c.aceptada),
			[true, true, true, true, false],
		);
		for (const casilla of guardadas) {
			assert.equal(casilla.idioma, 'es');
			assert.equal(casilla.sha256, createHash('sha256').update(casilla.texto, 'utf8').digest('hex'));
			assert.equal(/\{[a-z]+\}/.test(casilla.texto), false, 'sin huecos sin rellenar');
		}
		assert.equal(guardadas[2].id_texto, 'proteccion-datos-adulto-v1');
		assert.equal(guardadas[0].obligatoria, true);
		assert.equal(guardadas[3].obligatoria, false);
	});

	it('crearEquipo_juvenil_elTextoGuardadoEsElDelIdiomaDeLaPeticionNoElDelNavegador', async () => {
		const { dependencias, llamadas } = montar();
		const peticion = { cuerpo: cuerpoJuvenil({ idioma: 'ca' }), ipHash: IP_HASH, idiomaNavegador: 'es-ES' };
		await crearEquipo(peticion, dependencias);
		const capitan = llamadasA(llamadas, 'crear_equipo')[0].parametros.p_capitan as Record<string, any>;
		assert.equal(capitan.casillas[0].idioma, 'ca');
		assert.match(capitan.casillas[0].id_texto, /-ca$/);
	});

	it('crearEquipo_juvenil_sinUnaCasillaObligatoria_casillaObligatoriaConElCampo', async () => {
		const { dependencias, llamadas } = montar();
		for (const casilla of ['normas', 'aptitud', 'proteccionDatos']) {
			const casillas = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false, [casilla]: false };
			const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ casillas }), ipHash: IP_HASH }, dependencias);
			assert.equal(respuesta.status, 400);
			const cuerpo = await leer(respuesta);
			assert.equal(cuerpo.error, 'casilla_obligatoria');
			assert.equal(cuerpo.campos[`casillas.${casilla}`], 'obligatoria');
		}
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_juvenil_unaFechaDeInfantil_fueraDeCategoria', async () => {
		const { dependencias } = montar();
		const capitan = { nombre: 'Ana Pérez', fechaNacimiento: '2012-03-14', correo: 'a@example.test', telefono: '600123456' };
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ capitan }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 409);
		assert.equal((await leer(respuesta)).error, 'fuera_de_categoria');
	});
});

describe('crearEquipo · validación en el servidor (FR-017, FR-030)', () => {
	it('crearEquipo_conCamposVaciosOMalFormados_400ConUnCodigoPorCampo', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await crearEquipo(
			{
				cuerpo: cuerpoJuvenil({
					equipo: { nombre: '   ' },
					capitan: { nombre: '', fechaNacimiento: 'ayer', correo: 'sin-arroba', telefono: '12' },
				}),
				ipHash: IP_HASH,
			},
			dependencias,
		);
		assert.equal(respuesta.status, 400);
		const { campos } = await leer(respuesta);
		assert.equal(campos['equipo.nombre'], 'obligatorio');
		assert.equal(campos['capitan.nombre'], 'obligatorio');
		assert.equal(campos['capitan.fechaNacimiento'], 'formato');
		assert.equal(campos['capitan.correo'], 'formato');
		assert.equal(campos['capitan.telefono'], 'formato');
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_conLaFechaEnElFuturo_fechaFutura', async () => {
		const { dependencias } = montar();
		const capitan = { nombre: 'Ana Pérez', fechaNacimiento: '2026-12-02', correo: 'a@example.test', telefono: '600123456' };
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ capitan }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).campos['capitan.fechaNacimiento'], 'futura');
	});

	it('crearEquipo_nombreDeEquipoDeMasDeCienCaracteres_demasiadoLargo', async () => {
		const { dependencias } = montar();
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ equipo: { nombre: 'a'.repeat(101) } }), ipHash: IP_HASH }, dependencias);
		assert.equal((await leer(respuesta)).campos['equipo.nombre'], 'demasiado_largo');
	});

	it('crearEquipo_conElContactoDeEmergenciaALaMitad_pideElTelefono', async () => {
		const { dependencias } = montar();
		const capitan = {
			nombre: 'Ana Pérez',
			fechaNacimiento: FECHA_CAPITAN_ADULTO,
			correo: 'a@example.test',
			telefono: '600123456',
			contactoEmergencia: { nombre: 'Marta', telefono: '' },
		};
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ capitan }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.equal((await leer(respuesta)).campos['capitan.contactoEmergencia.telefono'], 'obligatorio');
	});

	it('crearEquipo_conElContactoDeEmergenciaSoloConTelefono_pideElNombre', async () => {
		const { dependencias, llamadas } = montar();
		const capitan = {
			nombre: 'Ana Pérez',
			fechaNacimiento: FECHA_CAPITAN_ADULTO,
			correo: 'a@example.test',
			telefono: '600123456',
			contactoEmergencia: { nombre: '   ', telefono: '611222333' },
		};
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ capitan }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.deepEqual((await leer(respuesta)).campos, { 'capitan.contactoEmergencia.nombre': 'obligatorio' });
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_conIdiomaClaveOCategoriaInvalidos_400SinLlamarALaBase', async () => {
		const { dependencias, llamadas } = montar();
		const invalidos = [{ idioma: 'en' }, { claveEnvio: 'no-es-un-uuid' }, { claveEnvio: undefined }, { categoria: 'otra' }];
		for (const cambios of invalidos) {
			const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(cambios), ipHash: IP_HASH }, dependencias);
			assert.equal(respuesta.status, 400, JSON.stringify(cambios));
		}
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_conElCuerpoVacio_400SinLlamarALaBase', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await crearEquipo({ cuerpo: {}, ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 400);
		assert.deepEqual(llamadas, []);
	});
});

describe('crearEquipo · errores de la RPC (api-publica.md)', () => {
	const casos: [string, number][] = [
		['inscripciones_cerradas', 409],
		['categoria_completa', 409],
		['nombre_repetido', 409],
		['nombre_ofensivo', 409],
		['jugador_duplicado', 409],
		['sin_categoria', 409],
		['fuera_de_categoria', 409],
		['casilla_obligatoria', 400],
		['no_disponible', 503],
	];
	for (const [error, estado] of casos) {
		it(`crearEquipo_laRpcDa_${error}_respondeConSuCodigoYSuEstado`, async () => {
			const { dependencias, llamadas } = montar({ crear_equipo: { ok: false, error } });
			const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
			assert.equal(respuesta.status, estado);
			assert.equal((await leer(respuesta)).error, error);
			// Un alta rechazada no gasta el límite por IP ni despacha correos.
			assert.deepEqual(
				llamadasA(llamadas, 'registrar_intento').map((l) => l.parametros.p_contar),
				[false],
			);
			assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0);
		});
	}

	it('crearEquipo_unErrorDeLaRpcQueNoEsDelContrato_sePasaAServicioCaido', async () => {
		const { dependencias } = montar({ crear_equipo: { ok: false, error: 'algo_raro_de_postgres' } });
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 503);
		assert.equal((await leer(respuesta)).error, 'no_disponible');
	});

	it('crearEquipo_elErrorNoLlevaTextoParaLaPersona', async () => {
		const { dependencias } = montar({ crear_equipo: { ok: false, error: 'nombre_repetido', mensaje: 'Detalle interno' } });
		const cuerpo = await leer(await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias));
		assert.deepEqual(Object.keys(cuerpo).sort(), ['error', 'ok']);
	});
});

describe('crearEquipo · límite por IP (FR-106)', () => {
	it('crearEquipo_consultaElLimiteAntesDeLaRpcSinContarYLoCuentaDespuesSiElAltaEsNueva', async () => {
		const { dependencias, llamadas } = montar();
		await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		const orden = llamadas.filter((l) => l.nombre !== 'marcar_correo').map((l) => [l.nombre, l.parametros.p_contar ?? null]);
		assert.deepEqual(orden, [
			['registrar_intento', false],
			['crear_equipo', null],
			['registrar_intento', true],
		]);
		for (const llamada of llamadasA(llamadas, 'registrar_intento')) {
			assert.equal(llamada.parametros.p_ip_hash, IP_HASH);
			assert.equal(llamada.parametros.p_accion, 'crear_equipo');
		}
	});

	it('crearEquipo_elCuartoEquipoNuevoEnUnaHora_limiteDeIntentosYNoLlamaALaRpc', async () => {
		const { dependencias, llamadas } = montar({
			registrar_intento: { ok: true, permitido: false, intentos: 3, reintentar_en: 2400 },
		});
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 429);
		const cuerpo = await leer(respuesta);
		assert.equal(cuerpo.error, 'limite_intentos');
		assert.equal(cuerpo.reintentarEnSegundos, 2400);
		assert.equal(llamadasA(llamadas, 'crear_equipo').length, 0);
	});

	it('crearEquipo_unEnvioReutilizado_noGastaElLimiteNiEnviaOtroCorreo', async () => {
		const { dependencias, llamadas, proveedor } = montar(
			{ crear_equipo: { ...RPC_OK, reutilizado: true, correos: [] } },
			{ conCorreos: true },
		);
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		const cuerpo = await leer(respuesta);
		assert.equal(cuerpo.reutilizado, true);
		assert.deepEqual(
			llamadasA(llamadas, 'registrar_intento').map((l) => l.parametros.p_contar),
			[false],
		);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(cuerpo.avisoCorreo, undefined);
	});

	it('crearEquipo_sinIpHash_noDisponibleSinTocarLaBase', async () => {
		const { dependencias, llamadas } = montar();
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: '' }, dependencias);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(llamadas, []);
	});

	it('crearEquipo_siElContadorDeIntentosNoResponde_noCreaElEquipo', async () => {
		const { dependencias, llamadas } = montar({ registrar_intento: { ok: false, error: 'no_disponible' } });
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 503);
		assert.equal(llamadasA(llamadas, 'crear_equipo').length, 0);
	});
});

describe('crearEquipo · respuesta y correos (FR-022 a FR-024)', () => {
	it('crearEquipo_ok_devuelveElEnlaceElCodigoYElEnlaceDeGestionParaLaPantalla', async () => {
		const { dependencias } = montar();
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil({ idioma: 'ca' }), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		const cuerpo = await leer(respuesta);
		assert.equal(cuerpo.ok, true);
		assert.deepEqual(cuerpo.equipo, { nombre: 'Los Rayos', categoria: 'juvenil-senior' });
		assert.equal(cuerpo.codigo, '048213');
		assert.equal(cuerpo.enlaceInvitacion, `https://montca.example/inscripcio/equip/#t=${TOKEN_INVITACION}`);
		assert.equal(cuerpo.enlaceGestion, `https://montca.example/inscripcio/gestio/#g=${TOKEN_GESTION}`);
		assert.equal(cuerpo.reutilizado, false);
	});

	it('crearEquipo_enCastellano_losEnlacesLlevanElPrefijoEs', async () => {
		const { dependencias } = montar();
		const cuerpo = await leer(await crearEquipo({ cuerpo: cuerpoJuvenil({ idioma: 'es' }), ipHash: IP_HASH }, dependencias));
		assert.equal(cuerpo.enlaceInvitacion, `https://montca.example/es/inscripcio/equip/#t=${TOKEN_INVITACION}`);
		assert.equal(cuerpo.enlaceGestion, `https://montca.example/es/inscripcio/gestio/#g=${TOKEN_GESTION}`);
	});

	it('crearEquipo_sinOrigenConocido_devuelveLasRutasRelativas', async () => {
		const { dependencias } = montar();
		const cuerpo = await leer(await crearEquipo({ cuerpo: cuerpoJuvenil({ idioma: 'ca' }), ipHash: IP_HASH }, { ...dependencias, origen: '' }));
		assert.equal(cuerpo.enlaceInvitacion, `/inscripcio/equip/#t=${TOKEN_INVITACION}`);
	});

	it('crearEquipo_laRespuestaNoLlevaMasQueLoDelContrato', async () => {
		const { dependencias } = montar({}, { conCorreos: true });
		const cuerpo = await leer(await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias));
		assert.deepEqual(Object.keys(cuerpo).sort(), ['codigo', 'enlaceGestion', 'enlaceInvitacion', 'equipo', 'ok', 'reutilizado']);
	});

	it('crearEquipo_conPlantillas_despachaC1YC4YMarcaLosDosCorreos', async () => {
		const { dependencias, llamadas, proveedor } = montar({}, { conCorreos: true });
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(
			proveedor.enviados.map((c) => c.asunto),
			['C1', 'C4'],
		);
		const marcas = llamadasA(llamadas, 'marcar_correo').map((l) => [l.parametros.p_id, l.parametros.p_resultado]);
		assert.deepEqual(marcas, [
			['c1-id', 'ok'],
			['c4-id', 'ok'],
		]);
		assert.equal((await leer(respuesta)).avisoCorreo, undefined);
	});

	it('crearEquipo_siFallaElProveedor_200ConAvisoCorreoYElEquipoSigueCreado', async () => {
		const { dependencias, llamadas, proveedor } = montar({}, { conCorreos: true });
		proveedor.preparar({ ok: false, codigo: 'proveedor_fallo', reintentable: true });
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		const cuerpo = await leer(respuesta);
		assert.equal(cuerpo.ok, true);
		assert.equal(cuerpo.avisoCorreo, true);
		assert.equal(llamadasA(llamadas, 'crear_equipo').length, 1);
		assert.equal(llamadasA(llamadas, 'marcar_correo')[0].parametros.p_resultado, 'error');
	});

	it('crearEquipo_sinPlantillaDeUnCorreo_loDejaPendienteSinInventarlo', async () => {
		const { dependencias, llamadas, proveedor } = montar();
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(llamadasA(llamadas, 'marcar_correo').length, 0, 'la fila queda pendiente, sin sumar un intento');
	});

	/**
	 * No responde a ningún envío hasta tener los dos en marcha: si C4 esperase a que acabase C1, C1 se quedaría sin
	 * respuesta y saldría por tiempo agotado.
	 */
	function proveedorQueEsperaALosDos(fallan: readonly string[]): ProveedorCorreo {
		const enEspera: (() => void)[] = [];
		return {
			enviar: (correo) =>
				new Promise((resolver) => {
					enEspera.push(() => resolver(fallan.includes(correo.asunto) ? { ok: false, codigo: 'proveedor_fallo', reintentable: true } : { ok: true }));
					if (enEspera.length === 2) {
						enEspera.forEach((responder) => responder());
					}
				}),
		};
	}

	for (const [caso, fallan] of [
		['soloFallaC1', ['C1']],
		['soloFallaC4', ['C4']],
		['fallanLosDos', ['C1', 'C4']],
	] as const) {
		it(`crearEquipo_enviaC1YC4ALaVez_${caso}_avisaYElQueFalloQuedaParaElReintento`, async () => {
			const { dependencias, llamadas } = montar({}, { conCorreos: true });
			dependencias.proveedor = proveedorQueEsperaALosDos(fallan);
			const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
			assert.equal(respuesta.status, 200);
			assert.equal((await leer(respuesta)).avisoCorreo, true);
			const marcas = Object.fromEntries(llamadasA(llamadas, 'marcar_correo').map((l) => [l.parametros.p_id, l.parametros]));
			for (const [tipo, id] of [['C1', 'c1-id'], ['C4', 'c4-id']]) {
				const esperada = (fallan as readonly string[]).includes(tipo)
					? { p_id: id, p_resultado: 'error', p_error: 'proveedor_fallo', p_reintentable: true }
					: { p_id: id, p_resultado: 'ok' };
				assert.deepEqual(marcas[id], esperada, tipo);
			}
		});
	}

	it('crearEquipo_infantil_despachaSoloC1', async () => {
		const { dependencias, proveedor } = montar({ crear_equipo: RPC_OK_INFANTIL }, { conCorreos: true });
		await crearEquipo({ cuerpo: cuerpoInfantil(), ipHash: IP_HASH }, dependencias);
		assert.deepEqual(
			proveedor.enviados.map((c) => c.asunto),
			['C1'],
		);
	});
});

describe('crearEquipo · C1 enviado y C4 todavía sin plantilla (T069, US13 pendiente)', () => {
	it('crearEquipo_conC1YSinPlantillaDeC4_noAvisaDelCorreoYDejaC4Pendiente', async () => {
		const { dependencias, llamadas, proveedor } = montar({}, { conCorreos: true });
		dependencias.construirCorreo = { C1: dependencias.construirCorreo.C1 };
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(
			proveedor.enviados.map((c) => c.asunto),
			['C1'],
		);
		assert.equal((await leer(respuesta)).avisoCorreo, undefined, 'C1 salió: nada que avisar');
		assert.deepEqual(
			llamadasA(llamadas, 'marcar_correo').map((l) => [l.parametros.p_id, l.parametros.p_resultado]),
			[['c1-id', 'ok']],
			'C4 no se toca: sigue pendiente, sin sumar un intento',
		);
	});

	it('crearEquipo_conC1QueFallaYSinPlantillaDeC4_avisaDelCorreo', async () => {
		const { dependencias, proveedor } = montar({}, { conCorreos: true });
		dependencias.construirCorreo = { C1: dependencias.construirCorreo.C1 };
		proveedor.preparar({ ok: false, codigo: 'proveedor_fallo', reintentable: true });
		const respuesta = await crearEquipo({ cuerpo: cuerpoJuvenil(), ipHash: IP_HASH }, dependencias);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
	});
});

describe('POST /api/equipos · C4 al capitán adulto, con las plantillas de verdad (T142, FR-057)', () => {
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

	async function llamar(rpc: ResultadoRpc, proveedor = proveedorMemoria()) {
		const marcas: Record<string, unknown>[] = [];
		const registro: string[] = [];
		globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
			const nombre = String(url).split('/').pop();
			if (nombre === 'marcar_correo') {
				marcas.push(JSON.parse(String(init?.body)));
			}
			const respuesta = nombre === 'crear_equipo' ? rpc : { ok: true, permitido: true };
			return new Response(JSON.stringify(respuesta), { status: 200, headers: { 'content-type': 'application/json' } });
		}) as typeof fetch;
		console.log = (linea: string) => {
			registro.push(linea);
		};
		const caso = casoCrearEquipo({
			textosLegales: TEXTOS,
			torneo: 'torneig-nadal-2026',
			origen: 'https://montca.example',
			proveedor,
			hoy: () => new Date('2026-12-01T10:00:00Z'),
		});
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/equipos', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(cuerpoJuvenil()),
			}),
			{ ip: '203.0.113.7' },
			{ entorno: ENTORNO, casos: { equipos: caso } },
		);
		return { respuesta, proveedor, marcas, registro };
	}

	it('saleAlMomentoDespuesDeC1_conElIbanElImporteDeLaBaseYElConceptoExacto', async () => {
		const { respuesta, proveedor, marcas } = await llamar({ ...RPC_OK, importe_centimos: 1250 });
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, undefined);
		assert.equal(proveedor.enviados.length, 2);
		const c4 = proveedor.enviados[1];
		assert.equal(c4.para, 'ana@example.test');
		assert.equal(c4.asunto, 'Cómo pagar la inscripción');
		for (const dato of [`IBAN: ${IBAN_DE_PRUEBA}`, 'Importe: 12,50 €', 'Concepto: Los Rayos - Ana Pérez']) {
			assert.ok(c4.texto.split('\n').includes(dato), dato);
		}
		assert.deepEqual(marcas.map((m) => [m.p_id, m.p_resultado]), [['c1-id', 'ok'], ['c4-id', 'ok']]);
	});

	it('siElProveedorFallaEnC4_200ConAvisoCorreoYLaFilaQuedaParaElReintento_sinElIbanEnElRegistro', async () => {
		const proveedor = proveedorMemoria();
		proveedor.preparar({ ok: true });
		proveedor.preparar({ ok: false, codigo: 'proveedor_fallo', reintentable: true });
		const { respuesta, marcas, registro } = await llamar(RPC_OK, proveedor);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		assert.deepEqual(marcas[1], { p_id: 'c4-id', p_resultado: 'error', p_error: 'proveedor_fallo', p_reintentable: true });
		assert.ok(!(registro.join('\n') + JSON.stringify(marcas)).includes('PRUEBA'));
	});
});
