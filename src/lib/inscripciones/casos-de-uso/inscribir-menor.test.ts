/**
 * «Inscribir a un menor como tutor» (`POST /api/inscripciones/menor`): el caso de uso y la ruta
 * (T108, US9; T116, US10: la matriz de salud). Los valores de salud son marcadores de prueba, no datos que
 * parezcan reales.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { manejarApiPublica } from '../api-publica.ts';
import { hashearCodigoVerificacion, hashearIp } from '../codigos.ts';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { ParametrosRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria, type LlamadaRegistrada } from '../repositorio-memoria.ts';
import { leerTextosLegales, renderizarCasilla } from '../textos-legales.ts';
import { casoInscribirMenor, inscribirMenor, type DependenciasInscribirMenor } from './inscribir-menor.ts';

const TEXTOS = leerTextosLegales(
	readFileSync(new URL('../../../content/legal/textos-legales.generated.json', import.meta.url), 'utf8'),
);

const TORNEO = 'torneig-nadal-2026';
const CLAVE = '3f1c2a9e-8f0b-4d57-9d7e-0a1b2c3d4e5f';
const TOKEN = 'TokenInvitacion000001';
const REANUDACION = 'TokenReanudacion000001';
const CODIGO = '048213';
const PEPPERS = { CODIGO_HASH_PEPPER: 'pepper-codigo-de-prueba', IP_HASH_PEPPER: 'pepper-ip-de-prueba' };

const RPC_OK: ResultadoRpc = {
	ok: true,
	token_reanudacion: REANUDACION,
	caduca_codigo: '2026-12-02T10:30:00+00:00',
	caduca_inscripcion: '2026-12-04T10:00:00+00:00',
	sustituida: false,
	reutilizado: false,
	equipo: { nombre: 'Els Xicotets' },
	correos: [{ id: 'c2-id', tipo: 'C2' }],
};

const CASILLAS = { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false };
const SALUD = { alergias: 'marcador-alergias', lesiones: '', enfermedad: '', medicacion: '', observaciones: '' };

function cuerpo(cambios: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		idioma: 'es',
		claveEnvio: CLAVE,
		token: TOKEN,
		tutor: {
			nombre: '  Tutora de Prueba ',
			dni: ' 00000000-t ',
			fechaNacimiento: '1985-05-05',
			correo: 'Tutora@Example.test',
			telefono: '600 111 222',
			relacion: 'madre',
		},
		menor: { nombre: ' Xènia  Prova ', fechaNacimiento: '2013-04-05' },
		casillas: { ...CASILLAS },
		...cambios,
	};
}

const conTutor = (cambios: Record<string, unknown>) => cuerpo({ tutor: { ...(cuerpo().tutor as object), ...cambios } });
const conMenor = (cambios: Record<string, unknown>) => cuerpo({ menor: { ...(cuerpo().menor as object), ...cambios } });
const sin = (clave: string, base = cuerpo()) => Object.fromEntries(Object.entries(base).filter(([nombre]) => nombre !== clave));

interface Montaje {
	dependencias: DependenciasInscribirMenor;
	llamadas: LlamadaRegistrada[];
	proveedor: ReturnType<typeof proveedorMemoria>;
}

type Preparada = ResultadoRpc | ((parametros: ParametrosRpc) => ResultadoRpc);

function montar(respuesta: Preparada = RPC_OK, opciones: { proveedor?: ReturnType<typeof proveedorMemoria>; permitido?: Preparada } = {}): Montaje {
	const { repositorio, llamadas } = repositorioEnMemoria({
		inscribir_menor: respuesta,
		marcar_correo: { ok: true },
		registrar_intento: opciones.permitido ?? { ok: true, permitido: true, intentos: 0, reintentar_en: 1200 },
	});
	const proveedor = opciones.proveedor ?? proveedorMemoria();
	return {
		llamadas,
		proveedor,
		dependencias: {
			repositorio,
			proveedor,
			textosLegales: TEXTOS,
			torneo: TORNEO,
			origen: 'https://montca.example',
			responderA: 'contacto@montca.example',
			hoy: () => new Date('2026-12-02T10:00:00Z'),
			generarCodigo: () => CODIGO,
			hashearCodigo: (codigo) => hashearCodigoVerificacion(codigo, PEPPERS),
		},
	};
}

const ejecutar = (montaje: Montaje, datos: Record<string, unknown> = cuerpo()) =>
	inscribirMenor({ cuerpo: datos, ipHash: 'hmac-de-la-ip' }, montaje.dependencias);
const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;
const rpcDe = (llamadas: LlamadaRegistrada[]) => llamadas.filter((llamada) => llamada.nombre === 'inscribir_menor');
const intentos = (llamadas: LlamadaRegistrada[]) =>
	llamadas.filter((llamada) => llamada.nombre === 'registrar_intento').map((llamada) => llamada.parametros);

describe('inscribirMenor · el caso normal (US9)', () => {
	it('mandaALaRpcElTokenYLosDatosNormalizadosYResponderSoloLoDelContrato', async () => {
		const montaje = montar({ ...RPC_OK, token_invitacion: 'secreto', codigo: '999999' });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), {
			ok: true,
			tokenReanudacion: REANUDACION,
			caduca: { codigoEn: '2026-12-02T10:30:00+00:00', inscripcionEn: '2026-12-04T10:00:00+00:00' },
			reutilizado: false,
			sustituida: false,
		});
		const rpc = rpcDe(montaje.llamadas)[0].parametros as Record<string, any>;
		assert.equal(rpc.p_token, TOKEN);
		assert.equal(rpc.p_token_reanudacion ?? null, null);
		assert.equal(rpc.p_idioma, 'es');
		assert.equal(rpc.p_clave_envio, CLAVE);
		assert.equal(rpc.p_version_privacidad, TEXTOS.versionPrivacidad);
		assert.deepEqual(rpc.p_menor, { nombre: 'Xènia  Prova', fecha_nacimiento: '2013-04-05', identidad_norm: 'xenia prova|2013-04-05' });
		assert.deepEqual(rpc.p_tutor, {
			nombre: 'Tutora de Prueba',
			dni: '00000000T',
			fecha_nacimiento: '1985-05-05',
			correo: 'tutora@example.test',
			telefono: '600 111 222',
			relacion: 'madre',
			contacto2_nombre: null,
			contacto2_telefono: null,
			contacto2_relacion: null,
		});
	});

	it('conSegundoContacto_loMandaEntero', async () => {
		const montaje = montar();
		await ejecutar(montaje, cuerpo({ contacto2: { nombre: 'Abuelo de Prueba', telefono: '611222333', relacion: 'abuelo' } }));
		const tutor = rpcDe(montaje.llamadas)[0].parametros.p_tutor as Record<string, any>;
		assert.deepEqual([tutor.contacto2_nombre, tutor.contacto2_telefono, tutor.contacto2_relacion], ['Abuelo de Prueba', '611222333', 'abuelo']);
	});

	it('segundoContactoAMedias_400ConLoQueFalta', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje, cuerpo({ contacto2: { nombre: 'Abuelo de Prueba', telefono: '', relacion: '' } }));
		assert.equal(respuesta.status, 400);
		assert.deepEqual((await leer(respuesta)).campos, { 'contacto2.telefono': 'obligatorio', 'contacto2.relacion': 'obligatorio' });
		assert.deepEqual(montaje.llamadas, []);
	});

	it('conTokenReanudacion_mandaEseYNoElDeInvitacion', async () => {
		const montaje = montar();
		await ejecutar(montaje, { ...sin('token'), tokenReanudacion: REANUDACION });
		const rpc = rpcDe(montaje.llamadas)[0].parametros;
		assert.equal(rpc.p_token_reanudacion, REANUDACION);
		assert.equal(rpc.p_token ?? null, null);
	});
});

describe('inscribirMenor · el código y C2 (FR-045)', () => {
	it('alaRpcSoloLlegaElHmacDelCodigo_yElCodigoSoloVaEnElCorreoAlTutor', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje);
		const rpc = rpcDe(montaje.llamadas)[0].parametros;
		assert.equal(rpc.p_codigo_hash, hashearCodigoVerificacion(CODIGO, PEPPERS));
		assert.doesNotMatch(JSON.stringify(montaje.llamadas), /048213|048 213/);
		assert.doesNotMatch(JSON.stringify(await leer(respuesta)), /048213/);
		assert.equal(montaje.proveedor.enviados.length, 1);
		const [correo] = montaje.proveedor.enviados;
		assert.equal(correo.para, 'tutora@example.test');
		assert.ok(correo.texto.includes('048 213'));
		assert.ok(correo.texto.includes(`https://montca.example/es/inscripcio/verificar/#v=${REANUDACION}`));
		assert.doesNotMatch(`${correo.asunto}\n${correo.texto}\n${correo.html}`, /Xènia|Prova/, 'sin ningún dato del menor');
	});

	it('cadaEnvioGeneraSuCodigo', async () => {
		let generados = 0;
		const montaje = montar();
		montaje.dependencias.generarCodigo = () => String(++generados).padStart(6, '0');
		await ejecutar(montaje);
		await ejecutar(montaje);
		const [uno, dos] = rpcDe(montaje.llamadas).map((llamada) => llamada.parametros.p_codigo_hash);
		assert.notEqual(uno, dos);
	});

	it('siElCorreoFalla_loEnviadoSeGuarda_seAvisaYNoSeReintenta', async () => {
		const proveedor = proveedorMemoria();
		proveedor.enviar = async () => ({ ok: false, codigo: 'red', reintentable: true });
		const montaje = montar(RPC_OK, { proveedor });
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 200);
		assert.equal((await leer(respuesta)).avisoCorreo, true);
		const marca = montaje.llamadas.find((llamada) => llamada.nombre === 'marcar_correo')?.parametros;
		assert.deepEqual(marca, { p_id: 'c2-id', p_resultado: 'error', p_error: 'red', p_reintentable: false });
	});
});

describe('inscribirMenor · reenvío y límite por IP (FR-018, FR-106)', () => {
	it('consultaElLimiteSinContarYCuentaDespuesSoloSiElAltaEsNueva', async () => {
		const montaje = montar();
		await ejecutar(montaje);
		assert.deepEqual(intentos(montaje.llamadas), [
			{ p_ip_hash: 'hmac-de-la-ip', p_accion: 'formulario_tutor', p_contar: false },
			{ p_ip_hash: 'hmac-de-la-ip', p_accion: 'formulario_tutor', p_contar: true },
		]);
		assert.deepEqual(montaje.llamadas.map((llamada) => llamada.nombre).slice(0, 2), ['registrar_intento', 'inscribir_menor']);
	});

	it('mismaClaveEnvio_reutilizadoSinSustitucionSinCorreoYSinGastarElLimite', async () => {
		const montaje = montar({ ...RPC_OK, reutilizado: true, sustituida: false, correos: [] });
		const datos = await leer(await ejecutar(montaje));
		assert.equal(datos.reutilizado, true);
		assert.equal(datos.sustituida, false);
		assert.equal('avisoCorreo' in datos, false);
		assert.equal(montaje.proveedor.enviados.length, 0);
		assert.deepEqual(intentos(montaje.llamadas).map((parametros) => parametros.p_contar), [false]);
	});

	it('siSustituye_loDice', async () => {
		assert.equal((await leer(await ejecutar(montar({ ...RPC_OK, sustituida: true })))).sustituida, true);
	});

	it('elUndecimoFormularioEnUnaHora_limiteIntentos', async () => {
		let contados = 0;
		const montaje = montar(RPC_OK, {
			permitido: (parametros) => {
				if (parametros.p_contar === true) {
					contados += 1;
				}
				return { ok: true, permitido: contados < 10 || parametros.p_contar === true, intentos: contados, reintentar_en: 1200 };
			},
		});
		for (let envio = 1; envio <= 10; envio++) {
			assert.equal((await ejecutar(montaje)).status, 200, `envío ${envio}`);
		}
		const respuesta = await ejecutar(montaje);
		assert.equal(respuesta.status, 429);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'limite_intentos', reintentarEnSegundos: 1200 });
		assert.equal(rpcDe(montaje.llamadas).length, 10);
	});

	it('sinHmacDeLaIp_503SinLlamarALaBase', async () => {
		const montaje = montar();
		const respuesta = await inscribirMenor({ cuerpo: cuerpo(), ipHash: ' ' }, montaje.dependencias);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(montaje.llamadas, []);
	});
});

describe('inscribirMenor · el equipo solo por token (FR-028, FR-104)', () => {
	async function rechazo(datos: Record<string, unknown>, estado: number): Promise<Record<string, any>> {
		const montaje = montar();
		const respuesta = await ejecutar(montaje, datos);
		assert.equal(respuesta.status, estado, JSON.stringify(datos.codigo ?? datos.token ?? datos.tokenReanudacion));
		assert.deepEqual(montaje.llamadas, []);
		return leer(respuesta);
	}

	it('conCodigo_400', async () => {
		for (const datos of [cuerpo({ codigo: CODIGO }), { ...sin('token'), codigo: CODIGO }]) {
			assert.equal((await rechazo(datos, 400)).campos.codigo, 'formato');
		}
	});

	it('sinNingunToken_oConLosDos_400', async () => {
		assert.equal((await rechazo(sin('token'), 400)).campos.token, 'obligatorio');
		assert.equal((await rechazo(cuerpo({ tokenReanudacion: REANUDACION }), 400)).campos.tokenReanudacion, 'formato');
	});

	it('tokenSinLaFormaDeUnToken_enlaceNoValido', async () => {
		assert.equal((await rechazo(cuerpo({ token: 'con espacios' }), 409)).error, 'enlace_no_valido');
		assert.equal((await rechazo({ ...sin('token'), tokenReanudacion: 12 }, 409)).error, 'enlace_no_valido');
	});
});

describe('inscribirMenor · validación del tutor y del menor (FR-030, FR-036)', () => {
	const CASOS: Array<[string, Record<string, unknown>, string, string]> = [
		['DNI con letra errónea', conTutor({ dni: '00000000A' }), 'tutor.dni', 'dni_no_valido'],
		['DNI mal formado', conTutor({ dni: '1234' }), 'tutor.dni', 'dni_no_valido'],
		['sin DNI', conTutor({ dni: ' ' }), 'tutor.dni', 'obligatorio'],
		['tutor de 17 años', conTutor({ fechaNacimiento: '2008-12-03' }), 'tutor.fechaNacimiento', 'tutor_menor_de_edad'],
		['fecha del tutor futura', conTutor({ fechaNacimiento: '2027-01-01' }), 'tutor.fechaNacimiento', 'futura'],
		['fecha del tutor imposible', conTutor({ fechaNacimiento: '1985-02-30' }), 'tutor.fechaNacimiento', 'formato'],
		['sin nombre del tutor', conTutor({ nombre: '' }), 'tutor.nombre', 'obligatorio'],
		['correo roto', conTutor({ correo: 'tutora' }), 'tutor.correo', 'formato'],
		['teléfono con letras', conTutor({ telefono: 'abc' }), 'tutor.telefono', 'formato'],
		['sin relación', conTutor({ relacion: '' }), 'tutor.relacion', 'obligatorio'],
		['relación inventada', conTutor({ relacion: 'vecino' }), 'tutor.relacion', 'formato'],
		['sin nombre del menor', conMenor({ nombre: ' ' }), 'menor.nombre', 'obligatorio'],
		['sin fecha del menor', conMenor({ fechaNacimiento: '' }), 'menor.fechaNacimiento', 'obligatorio'],
		['idioma', cuerpo({ idioma: 'fr' }), 'idioma', 'formato'],
		['claveEnvio', cuerpo({ claveEnvio: 'x' }), 'claveEnvio', 'formato'],
	];
	for (const [descripcion, datos, campo, codigo] of CASOS) {
		it(`${descripcion}: ${campo} = ${codigo}`, async () => {
			const montaje = montar();
			const respuesta = await ejecutar(montaje, datos);
			assert.equal(respuesta.status, 400);
			const salida = await leer(respuesta);
			assert.equal(salida.error, 'datos_no_validos');
			assert.equal(salida.campos[campo], codigo);
			assert.deepEqual(montaje.llamadas, []);
		});
	}

	it('tutorQueCumple18Hoy_yNie_seAdmiten', async () => {
		assert.equal((await ejecutar(montar(), conTutor({ fechaNacimiento: '2008-12-02' }))).status, 200);
		assert.equal((await ejecutar(montar(), conTutor({ dni: 'x0000000t' }))).status, 200);
	});

	it('menorFueraDe2011a2014_seRechazaSinLlamarALaBase', async () => {
		for (const [fecha, error] of [['2010-12-31', 'fuera_de_categoria'], ['2015-01-01', 'sin_categoria']]) {
			const montaje = montar();
			const respuesta = await ejecutar(montaje, conMenor({ fechaNacimiento: fecha }));
			assert.equal(respuesta.status, 409, fecha);
			assert.equal((await leer(respuesta)).error, error);
			assert.deepEqual(montaje.llamadas, []);
		}
	});

	for (const [error, estado] of [
		['enlace_no_valido', 409],
		['inscripciones_cerradas', 409],
		['jugador_duplicado', 409],
		['casilla_obligatoria', 400],
		['salud_sin_consentimiento', 400],
	] as const) {
		it(`rpcDice_${error}: ${estado}, sin correo ni contar el intento`, async () => {
			const montaje = montar({ ok: false, error });
			const respuesta = await ejecutar(montaje);
			assert.equal(respuesta.status, estado);
			assert.deepEqual(await leer(respuesta), { ok: false, error });
			assert.equal(montaje.proveedor.enviados.length, 0);
			assert.deepEqual(intentos(montaje.llamadas).map((parametros) => parametros.p_contar), [false]);
		});
	}

	it('rpcConUnErrorQueNoEsDeNegocio_503', async () => {
		assert.equal((await ejecutar(montar({ ok: false, error: 'no_disponible' }))).status, 503);
	});
});

// --- T116 · salud y casillas --------------------------------------------------------------------

const casillasDe = (llamadas: LlamadaRegistrada[]) => rpcDe(llamadas)[0].parametros.p_casillas as Record<string, any>[];

describe('inscribirMenor · matriz de salud (FR-039, FR-040, SC-008)', () => {
	it('sinCamposDeSalud_noMandaSaludNiExigeA4', async () => {
		for (const salud of [undefined, {}, { alergias: '', lesiones: '' }, null]) {
			const montaje = montar();
			const respuesta = await ejecutar(montaje, cuerpo({ salud }));
			assert.equal(respuesta.status, 200, JSON.stringify(salud));
			assert.equal('p_salud' in rpcDe(montaje.llamadas)[0].parametros, false, JSON.stringify(salud));
		}
	});

	it('soloEspaciosCuentaComoVacio', async () => {
		const montaje = montar();
		const respuesta = await ejecutar(montaje, cuerpo({ salud: { alergias: '   ', observaciones: ' \n\t ' } }));
		assert.equal(respuesta.status, 200);
		assert.equal('p_salud' in rpcDe(montaje.llamadas)[0].parametros, false);
	});

	it('conUnCampoYSinA4_saludSinConsentimiento_sinLlamarALaBaseNiDevolverLaSalud', async () => {
		for (const campo of ['alergias', 'lesiones', 'enfermedad', 'medicacion', 'observaciones']) {
			const montaje = montar();
			const respuesta = await ejecutar(montaje, cuerpo({ salud: { [campo]: 'marcador-salud' } }));
			assert.equal(respuesta.status, 400, campo);
			const salida = await leer(respuesta);
			assert.deepEqual(salida, { ok: false, error: 'salud_sin_consentimiento', campos: { 'casillas.a4': 'obligatoria' } });
			assert.deepEqual(montaje.llamadas, []);
		}
	});

	it('sinA4YFaltandoOtra_saludSinConsentimientoMarcandoLasDos', async () => {
		const respuesta = await ejecutar(montar(), cuerpo({ salud: SALUD, casillas: { ...CASILLAS, a1: false } }));
		const salida = await leer(respuesta);
		assert.equal(salida.error, 'salud_sin_consentimiento');
		assert.deepEqual(salida.campos, { 'casillas.a1': 'obligatoria', 'casillas.a4': 'obligatoria' });
	});

	it('conSaludYA4_mandaLosCincoCamposConNuloEnLosVacios_yA4ConstaComoObligatoria', async () => {
		const montaje = montar();
		await ejecutar(montaje, cuerpo({ salud: { alergias: '  marcador-alergias ' }, casillas: { ...CASILLAS, a4: true } }));
		assert.deepEqual(rpcDe(montaje.llamadas)[0].parametros.p_salud, {
			alergias: 'marcador-alergias',
			lesiones: null,
			enfermedad: null,
			medicacion: null,
			observaciones: null,
		});
		const a4 = casillasDe(montaje.llamadas).find((casilla) => casilla.codigo === 'A4');
		assert.deepEqual([a4?.obligatoria, a4?.aceptada], [true, true]);
	});

	it('campoDeSaludQueNoEsTexto_400SinRepetirElContenido', async () => {
		const respuesta = await ejecutar(montar(), cuerpo({ salud: { alergias: ['marcador-salud'] } }));
		assert.equal(respuesta.status, 400);
		assert.deepEqual(await leer(respuesta), { ok: false, error: 'datos_no_validos', campos: { 'salud.alergias': 'formato' } });
	});

	it('A1A2A3A5SonObligatorias', async () => {
		for (const campo of ['a1', 'a2', 'a3', 'a5']) {
			for (const valor of [false, undefined, 'true']) {
				const montaje = montar();
				const respuesta = await ejecutar(montaje, cuerpo({ casillas: { ...CASILLAS, [campo]: valor } }));
				assert.equal(respuesta.status, 400, `${campo}=${String(valor)}`);
				assert.deepEqual(await leer(respuesta), { ok: false, error: 'casilla_obligatoria', campos: { [`casillas.${campo}`]: 'obligatoria' } });
				assert.deepEqual(montaje.llamadas, []);
			}
		}
	});

	it('A6yA7SonOpcionales_yLasSieteSeGuardanConSuTextoYSuHash', async () => {
		for (const idioma of ['ca', 'es'] as const) {
			const montaje = montar();
			await ejecutar(montaje, cuerpo({ idioma, casillas: { ...CASILLAS, a7: true } }));
			const guardadas = casillasDe(montaje.llamadas);
			assert.deepEqual(
				guardadas.map((casilla) => [casilla.codigo, casilla.obligatoria, casilla.aceptada]),
				[['A1', true, true], ['A2', true, true], ['A3', true, true], ['A4', false, false], ['A5', true, true], ['A6', false, false], ['A7', false, true]],
			);
			for (const guardada of guardadas) {
				const casilla = Object.values(TEXTOS.casillas).find((c) => c.codigo === guardada.codigo && c.formulario === 'tutor');
				assert.ok(casilla, guardada.codigo);
				const esperado = renderizarCasilla(casilla, TEXTOS.datosEvento[TORNEO], idioma);
				assert.deepEqual(
					[guardada.idioma, guardada.id_texto, guardada.texto, guardada.sha256],
					[idioma, esperado.idTexto, esperado.texto, createHash('sha256').update(esperado.texto, 'utf8').digest('hex')],
				);
			}
		}
	});
});

// --- La ruta ------------------------------------------------------------------------------------

describe('POST /api/inscripciones/menor · la ruta', () => {
	const fetchOriginal = globalThis.fetch;
	const logOriginal = console.log;
	afterEach(() => {
		globalThis.fetch = fetchOriginal;
		console.log = logOriginal;
	});

	const ENTORNO = {
		SUPABASE_URL: 'https://ejemplo.supabase.co',
		SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa',
		IBAN_ASOCIACION: 'IBAN-DE-PRUEBA',
		CORREO_PROVEEDOR: 'memoria',
		CORREO_RESPONDER_A: 'contacto@montca.example',
		...PEPPERS,
	};

	async function llamar(entorno: Record<string, string> = ENTORNO, datos: Record<string, unknown> = cuerpo()) {
		const peticiones: Array<{ url: string; cuerpo: string }> = [];
		const registro: string[] = [];
		globalThis.fetch = (async (url: string, opciones: RequestInit) => {
			peticiones.push({ url, cuerpo: String(opciones.body) });
			const salida = url.endsWith('registrar_intento')
				? { ok: true, permitido: true, intentos: 0, reintentar_en: 60 }
				: url.endsWith('inscribir_menor')
					? RPC_OK
					: { ok: true };
			return new Response(JSON.stringify(salida));
		}) as typeof fetch;
		console.log = (linea: string) => void registro.push(linea);
		const proveedor = proveedorMemoria();
		const respuesta = await manejarApiPublica(
			new Request('https://montca.example/api/inscripciones/menor', { method: 'POST', body: JSON.stringify(datos) }),
			{ ip: '203.0.113.7' },
			{
				entorno,
				casos: {
					'inscripciones/menor': casoInscribirMenor({
						textosLegales: TEXTOS,
						torneo: TORNEO,
						origen: 'https://montca.example',
						proveedor,
						entorno,
						hoy: () => new Date('2026-12-02T10:00:00Z'),
					}),
				},
			},
		);
		return { respuesta, peticiones, registro, proveedor };
	}

	it('sinIban_503AntesDeLlamarALaBase', async () => {
		const { IBAN_ASOCIACION: _iban, ...sinIban } = ENTORNO;
		const { respuesta, peticiones } = await llamar(sinIban);
		assert.equal(respuesta.status, 503);
		assert.deepEqual(peticiones, []);
	});

	it('laIpSoloViajaComoHmac_yElRegistroNoLlevaDatosPersonales', async () => {
		const datos = cuerpo({ salud: { alergias: 'marcador-alergias' }, casillas: { ...CASILLAS, a4: true } });
		const { respuesta, peticiones, registro, proveedor } = await llamar(ENTORNO, datos);
		assert.equal(respuesta.status, 200);
		const enviado = JSON.stringify(peticiones);
		assert.equal(enviado.includes('203.0.113.7'), false);
		assert.ok(enviado.includes(hashearIp('203.0.113.7', PEPPERS)));
		const codigo = /\d{3} \d{3}/.exec(proveedor.enviados[0].texto)?.[0].replace(' ', '') ?? '';
		assert.match(codigo, /^\d{6}$/);
		assert.ok(enviado.includes(hashearCodigoVerificacion(codigo, PEPPERS)));
		assert.equal(registro.length, 1);
		assert.deepEqual(Object.keys(JSON.parse(registro[0])), ['endpoint', 'error', 'duracionMs']);
		// La duración cambia en cada ejecución y puede contener «600»: se busca en el resto de la línea.
		const { duracionMs: _duracion, ...sinDuracion } = JSON.parse(registro[0]);
		assert.doesNotMatch(JSON.stringify(sinDuracion), /Tutora|tutora|Xènia|00000000|600|marcador|203\.0|Token/);
	});

	it('rechazoPorSalud_elRegistroSoloLlevaElCodigoDeError', async () => {
		const { respuesta, registro } = await llamar(ENTORNO, cuerpo({ salud: { alergias: 'marcador-alergias' } }));
		assert.equal(respuesta.status, 400);
		assert.equal(JSON.parse(registro[0]).error, 'salud_sin_consentimiento');
		assert.doesNotMatch(registro[0], /marcador/);
	});
});
