/**
 * Los casos de uso del panel de webmaster (T148, US14, contracts/api-admin.md). La sesión se prueba en
 * `sesion-admin.test.ts`; aquí, que cada acción la exige, lee bien la petición y responde con los nombres del contrato.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import textosLegalesGenerados from '../../../content/legal/textos-legales.generated.json' with { type: 'json' };
import type { PeticionAdmin } from '../api-admin.ts';
import type { Configuracion } from '../configuracion.ts';
import { proveedorMemoria } from '../correo/memoria.ts';
import type { ProveedorCorreo } from '../correo/proveedor.ts';
import { exito } from '../http.ts';
import type { NombreRpc, ResultadoRpc } from '../repositorio.ts';
import { repositorioEnMemoria } from '../repositorio-memoria.ts';
import { COOKIE_ACCESO, COOKIE_REFRESCO, type ClienteAuth } from '../sesion-admin.ts';
import { leerTextosLegales } from '../textos-legales.ts';
import { TORNEO_ACTUAL } from '../torneo-actual.ts';
import { casoAdmin } from './admin-comun.ts';
import { accionCorreos } from './admin-correos.ts';
import { accionBorrarEquipo, accionRenombrarEquipo } from './admin-equipo.ts';
import { accionDetalleJugador, accionSacarJugador } from './admin-jugador.ts';
import { accionMarcarPago } from './admin-pago.ts';
import { accionPanel } from './admin-panel.ts';
import { accionSinImagen } from './admin-sin-imagen.ts';
import { casoMfa, casoMfaAlta, casoSesion } from './admin-sesion.ts';

const WEBMASTER = '00000000-0000-0000-0000-00000000aa01';
const JUGADOR = '11111111-1111-4111-8111-111111111111';
const EQUIPO = '22222222-2222-4222-8222-222222222222';
const CONFIGURACION: Configuracion = {
	supabaseUrl: 'https://x.supabase.co',
	claveServicio: 'clave-servicio',
	iban: 'IBAN-DE-PRUEBA',
	correo: null,
	clavePublica: 'clave-publica',
};

const leer = async (respuesta: Response) => (await respuesta.json()) as Record<string, any>;

/** `POST /api/admin/pago` con un proveedor de correo que la prueba puede leer. */
function marcarPago(proveedor: ProveedorCorreo = proveedorMemoria()) {
	return accionMarcarPago({
		textosLegales: leerTextosLegales(textosLegalesGenerados),
		torneo: TORNEO_ACTUAL,
		origen: 'https://montca.example',
		proveedor,
	});
}
const CON_CORREO: Configuracion = {
	...CONFIGURACION,
	correo: { proveedor: 'memoria', apiKey: '', remitente: 'montca@example.test', responderA: 'contacto@montca.example' },
};

function montar(respuestas: Partial<Record<NombreRpc, ResultadoRpc>>) {
	return repositorioEnMemoria(respuestas);
}

function ejecutar(accion: typeof accionPanel, cuerpo: Record<string, unknown>, respuestas: Partial<Record<NombreRpc, ResultadoRpc>>, configuracion = CONFIGURACION) {
	const montaje = montar(respuestas);
	return { montaje, respuesta: accion({ cuerpo, webmasterId: WEBMASTER, configuracion }, { repositorio: montaje.repositorio }) };
}

const EQUIPO_RPC = {
	id: EQUIPO,
	nombre: 'Los Rayos',
	categoria: 'infantil-cadet',
	estado: 'inscrito',
	minimo: 5,
	maximo: 10,
	inscritos: 7,
	pagados: 4,
	destacado: false,
	jugadores: [
		{ id: JUGADOR, nombre: 'Marta García', estado: 'pagado', pagado: true, es_capitan: true, confirmacion_enviada: true },
		{
			id: 'j2',
			nombre: 'Pau Llinares',
			estado: 'inscrito_pendiente_pago',
			pagado: false,
			es_capitan: false,
			confirmacion_enviada: false,
			contacto: { correo: 'tutor@example.test', telefono: '600000000', tutor: true },
		},
	],
};
const EQUIPO_API = {
	id: EQUIPO,
	nombre: 'Los Rayos',
	estado: 'inscrito',
	minimo: 5,
	maximo: 10,
	inscritos: 7,
	pagados: 4,
	destacado: false,
	jugadores: [
		{ id: JUGADOR, nombre: 'Marta García', estado: 'pagado', pagado: true, esCapitan: true, confirmacionEnviada: true },
		{
			id: 'j2',
			nombre: 'Pau Llinares',
			estado: 'inscrito_pendiente_pago',
			pagado: false,
			esCapitan: false,
			confirmacionEnviada: false,
			contacto: { correo: 'tutor@example.test', telefono: '600000000', tutor: true },
		},
	],
};

describe('casoAdmin · cada acción exige la sesión', () => {
	function auth(opciones: { valido: boolean; aal?: 'aal1' | 'aal2' }): ClienteAuth {
		const no = async () => ({ ok: false, motivo: 'rechazado' }) as const;
		return {
			accederConContrasena: no,
			renovar: async () => ({ ok: true, datos: { acceso: 'nuevo', refresco: 'r-nuevo' } }),
			usuario: async (acceso) =>
				opciones.valido || acceso === 'nuevo' ? { ok: true, datos: { id: WEBMASTER, aal: opciones.aal ?? 'aal2', factores: [] } } : { ok: false, motivo: 'rechazado' },
			altaTotp: no,
			borrarFactor: no,
			verificarTotp: no,
			salir: async () => {},
		};
	}
	function peticion(cuerpo: Record<string, unknown>, cookies: Record<string, string>): PeticionAdmin {
		return { ruta: 'panel', metodo: 'POST', cuerpo, cookies, ipHash: 'h', configuracion: CONFIGURACION };
	}

	it('sin sesión, 401 y la acción no se ejecuta', async () => {
		let ejecutada = false;
		const caso = casoAdmin(async () => ((ejecutada = true), exito()), () => ({ auth: auth({ valido: false }), repositorio: montar({ admin_es_webmaster: { ok: true } }).repositorio }));
		assert.equal((await caso(peticion({}, {}))).status, 401);
		assert.equal(ejecutada, false);
	});

	it('sin el segundo paso, 403 mfa_requerida y la acción no se ejecuta', async () => {
		let ejecutada = false;
		const caso = casoAdmin(async () => ((ejecutada = true), exito()), () => ({ auth: auth({ valido: true, aal: 'aal1' }), repositorio: montar({ admin_es_webmaster: { ok: true } }).repositorio }));
		const respuesta = await caso(peticion({}, { [COOKIE_ACCESO]: 'a' }));
		assert.deepEqual([respuesta.status, (await leer(respuesta)).error], [403, 'mfa_requerida']);
		assert.equal(ejecutada, false);
	});

	it('el webmaster sale de la sesión aunque el cuerpo diga otro', async () => {
		let visto = '';
		const caso = casoAdmin(async (entrada) => ((visto = entrada.webmasterId), exito()), () => ({ auth: auth({ valido: true }), repositorio: montar({ admin_es_webmaster: { ok: true } }).repositorio }));
		await caso(peticion({ webmasterId: 'otro', p_webmaster: 'otro' }, { [COOKIE_ACCESO]: 'a' }));
		assert.equal(visto, WEBMASTER);
	});

	it('si hubo que renovar el token, la respuesta lleva las cookies nuevas', async () => {
		const caso = casoAdmin(async () => exito({ dato: 1 }), () => ({ auth: auth({ valido: false }), repositorio: montar({ admin_es_webmaster: { ok: true } }).repositorio }));
		const respuesta = await caso(peticion({}, { [COOKIE_ACCESO]: 'viejo', [COOKIE_REFRESCO]: 'r' }));
		assert.equal(respuesta.status, 200);
		assert.deepEqual(await leer(respuesta), { ok: true, dato: 1 });
		assert.equal(respuesta.headers.getSetCookie().length, 2);
		assert.match(respuesta.headers.getSetCookie()[0], /^montca_admin_acceso=nuevo;/);
	});
});

describe('POST /api/admin/sesion', () => {
	it('DELETE cierra la sesión y borra las cookies sin pasar por el límite', async () => {
		const montaje = montar({});
		const auth = { salir: async () => {} } as unknown as ClienteAuth;
		const caso = casoSesion(() => ({ auth, repositorio: montaje.repositorio }));
		const respuesta = await caso({ ruta: 'sesion', metodo: 'DELETE', cuerpo: {}, cookies: {}, ipHash: 'h', configuracion: CONFIGURACION });
		assert.equal(respuesta.status, 200);
		assert.equal(respuesta.headers.getSetCookie().length, 2);
		assert.equal(montaje.llamadas.length, 0);
	});
});

describe('POST /api/admin/sesion/mfa y /sesion/mfa/alta', () => {
	it('el código cuenta el intento con la IP de la petición y usa las cookies de la sesión', async () => {
		const montaje = montar({ registrar_intento: { ok: true, permitido: true, intentos: 1, reintentar_en: 600 } });
		const vistos: string[] = [];
		const auth = { usuario: async (acceso: string) => (vistos.push(acceso), { ok: false, motivo: 'rechazado' }) } as unknown as ClienteAuth;
		const respuesta = await casoMfa(() => ({ auth, repositorio: montaje.repositorio }))({
			ruta: 'sesion/mfa', metodo: 'POST', cuerpo: { codigo: '123456' }, cookies: { [COOKIE_ACCESO]: 'a' }, ipHash: 'hmac', configuracion: CONFIGURACION,
		});
		assert.equal(respuesta.status, 401);
		assert.deepEqual(montaje.llamadas[0].parametros, { p_ip_hash: 'hmac', p_accion: 'sesion_admin', p_contar: true });
		assert.deepEqual(vistos, ['a']);
	});

	it('el alta, sin sesión, es 401', async () => {
		const auth = {} as ClienteAuth;
		const respuesta = await casoMfaAlta(() => ({ auth, repositorio: montar({}).repositorio }))({
			ruta: 'sesion/mfa/alta', metodo: 'POST', cuerpo: {}, cookies: {}, ipHash: 'h', configuracion: CONFIGURACION,
		});
		assert.equal(respuesta.status, 401);
	});
});

describe('POST /api/admin/panel', () => {
	const PANEL = {
		ok: true,
		torneo: { nombre: 'Torneig de Nadal', inscripciones_abiertas: true, cierre_efectivo: '2026-12-20T22:59:00+00:00', cerrada_a_mano: false },
		categorias: [{ id: 'infantil-cadet', equipos: 5, max_equipos: 8, equipos_lista: [EQUIPO_RPC] }],
		avisos_borrado: [{ tipo: 'inscripciones', fecha: '2027-04-03T00:00:00+02:00', disponible: false, hecho: false, hecho_en: null }],
		correos_fallidos: 3,
	} as const;

	it('responde con los nombres del contrato y dice si hay IBAN', async () => {
		const { respuesta } = ejecutar(accionPanel, {}, { admin_panel: PANEL });
		assert.deepEqual(await leer(await respuesta), {
			ok: true,
			torneo: { nombre: 'Torneig de Nadal', inscripcionesAbiertas: true, cierreEfectivo: '2026-12-20T22:59:00+00:00', cerradaAMano: false, ibanConfigurado: true },
			categorias: [{ id: 'infantil-cadet', equipos: 5, maxEquipos: 8, equiposList: [EQUIPO_API] }],
			avisosBorrado: [{ tipo: 'inscripciones', fecha: '2027-04-03T00:00:00+02:00', disponible: false, hecho: false, hechoEn: null }],
			correosFallidos: 3,
		});
		const sinIban = ejecutar(accionPanel, {}, { admin_panel: PANEL }, { ...CONFIGURACION, iban: null });
		assert.equal((await leer(await sinIban.respuesta)).torneo.ibanConfigurado, false);
	});

	it('pasa el webmaster de la sesión, el torneo, el filtro y la búsqueda normalizada', async () => {
		const { montaje, respuesta } = ejecutar(accionPanel, { filtro: 'pendiente_pago', busqueda: '  Los RÁYOS - Marta ' }, { admin_panel: PANEL });
		await respuesta;
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL, p_filtro: 'pendiente_pago', p_busqueda: 'los rayos - marta' });
	});

	it('sin filtro, «todos»; sin búsqueda, nula', async () => {
		const { montaje, respuesta } = ejecutar(accionPanel, {}, { admin_panel: PANEL });
		await respuesta;
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL, p_filtro: 'todos', p_busqueda: null });
	});

	for (const [caso, cuerpo, campo] of [
		['un filtro que no existe', { filtro: 'pagados' }, 'filtro'],
		['un filtro que no es texto', { filtro: 1 }, 'filtro'],
		['una búsqueda que no es texto', { busqueda: ['x'] }, 'busqueda'],
		['una búsqueda de más de 100 caracteres', { busqueda: 'x'.repeat(101) }, 'busqueda'],
	] as const) {
		it(`${caso}: 400 sin llamar a la base`, async () => {
			const { montaje, respuesta } = ejecutar(accionPanel, cuerpo, { admin_panel: PANEL });
			const r = await respuesta;
			assert.equal(r.status, 400);
			assert.deepEqual((await leer(r)).campos, { [campo]: 'formato' });
			assert.equal(montaje.llamadas.length, 0);
		});
	}
});

describe('POST /api/admin/jugador · detalle', () => {
	it('jugador, tutor con DNI y salud, con los nombres del contrato', async () => {
		const { respuesta } = ejecutar(accionDetalleJugador, { jugadorId: JUGADOR }, {
			admin_detalle_jugador: {
				ok: true,
				jugador: {
					id: JUGADOR, nombre: 'Marta García', fecha_nacimiento: '2012-03-01', estado: 'pagado', es_capitan: false, equipo: 'Los Rayos',
					categoria: 'infantil-cadet', correo: null, telefono: null, contacto_emergencia_nombre: null, contacto_emergencia_telefono: null, imagen_aceptada: true,
				},
				tutor: {
					nombre_completo: 'María García', dni: '00000000T', fecha_nacimiento: '1985-05-05', correo: 'm@example.test', telefono: '600',
					relacion: 'madre', contacto2_nombre: 'Juan', contacto2_telefono: '601', contacto2_relacion: 'padre',
				},
				salud: { alergias: 'polen', lesiones: null, enfermedad: null, medicacion: null, observaciones: null },
			},
		});
		assert.deepEqual(await leer(await respuesta), {
			ok: true,
			jugador: {
				id: JUGADOR, nombre: 'Marta García', fechaNacimiento: '2012-03-01', estado: 'pagado', esCapitan: false, equipo: 'Los Rayos',
				categoria: 'infantil-cadet', correo: null, telefono: null, contactoEmergencia: null, imagenAceptada: true,
			},
			tutor: {
				nombre: 'María García', dni: '00000000T', fechaNacimiento: '1985-05-05', correo: 'm@example.test', telefono: '600', relacion: 'madre',
				contacto2: { nombre: 'Juan', telefono: '601', relacion: 'padre' },
			},
			salud: { alergias: 'polen', lesiones: null, enfermedad: null, medicacion: null, observaciones: null },
		});
	});

	it('un adulto: sin tutor ni salud, con su contacto de emergencia', async () => {
		const { respuesta } = ejecutar(accionDetalleJugador, { jugadorId: JUGADOR }, {
			admin_detalle_jugador: {
				ok: true,
				jugador: { id: JUGADOR, contacto_emergencia_nombre: 'Ana', contacto_emergencia_telefono: '602' },
				tutor: null,
				salud: null,
			},
		});
		const datos = await leer(await respuesta);
		assert.deepEqual([datos.tutor, datos.salud, datos.jugador.contactoEmergencia], [null, null, { nombre: 'Ana', telefono: '602' }]);
	});

	it('un id que no es un uuid: 400 sin llamar a la base; uno que no existe, 404', async () => {
		const malo = ejecutar(accionDetalleJugador, { jugadorId: 'x' }, {});
		assert.deepEqual((await leer(await malo.respuesta)).campos, { jugadorId: 'formato' });
		assert.equal(malo.montaje.llamadas.length, 0);
		const noEsta = ejecutar(accionDetalleJugador, { jugadorId: JUGADOR }, { admin_detalle_jugador: { ok: false, error: 'no_encontrado' } });
		assert.equal((await noEsta.respuesta).status, 404);
	});
});

describe('POST /api/admin/pago', () => {
	it('marca y devuelve el jugador actualizado', async () => {
		const { montaje, respuesta } = ejecutar(marcarPago(), { jugadorId: JUGADOR, pagado: true }, {
			admin_marcar_pago: {
				ok: true,
				enviar_confirmacion: true,
				jugador: { id: JUGADOR, nombre: 'Marta García', estado: 'pagado', pagado: true, confirmacion_enviada: true },
				correos: [{ id: 'c', tipo: 'C6' }],
			},
		});
		assert.deepEqual(await leer(await respuesta), {
			ok: true,
			jugador: { id: JUGADOR, estado: 'pagado', pagado: true, confirmacionEnviada: true },
		});
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_jugador: JUGADOR, p_pagado: true });
	});

	it('un pendiente de verificación: 409 jugador_no_verificado', async () => {
		const { respuesta } = ejecutar(marcarPago(), { jugadorId: JUGADOR, pagado: true }, { admin_marcar_pago: { ok: false, error: 'jugador_no_verificado' } });
		const r = await respuesta;
		assert.deepEqual([r.status, (await leer(r)).error], [409, 'jugador_no_verificado']);
	});

	it('pagado que no es booleano: 400 sin llamar a la base', async () => {
		for (const pagado of ['true', 1, undefined]) {
			const { montaje, respuesta } = ejecutar(marcarPago(), { jugadorId: JUGADOR, pagado }, {});
			assert.deepEqual((await leer(await respuesta)).campos, { pagado: 'formato' });
			assert.equal(montaje.llamadas.length, 0);
		}
	});

	const FILA_C7 = {
		id: 'fila-c7',
		tipo: 'C7',
		equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
		jugador: { nombre: 'Marta García', correo: 'marta@example.test', idioma: 'es' },
		consentimientos: [{ casilla: 'normas', aceptada: true }],
	};
	const marcado = (correos: unknown[]): ResultadoRpc => ({
		ok: true,
		enviar_confirmacion: correos.length > 0,
		jugador: { id: JUGADOR, nombre: 'Marta García', estado: 'pagado', pagado: true, confirmacion_enviada: true },
		correos,
	});

	it('la primera vez envía la confirmación al momento y la marca', async () => {
		const proveedor = proveedorMemoria();
		const { montaje, respuesta } = ejecutar(marcarPago(proveedor), { jugadorId: JUGADOR, pagado: true }, { admin_marcar_pago: marcado([FILA_C7]), marcar_correo: { ok: true } }, CON_CORREO);
		assert.equal((await respuesta).status, 200);
		assert.equal(proveedor.enviados.length, 1);
		assert.equal(proveedor.enviados[0].para, 'marta@example.test');
		assert.equal(proveedor.enviados[0].responderA, 'contacto@montca.example');
		assert.match(proveedor.enviados[0].texto, /Torneo de Navidad|los días/);
		assert.deepEqual(montaje.llamadas[1], { nombre: 'marcar_correo', parametros: { p_id: 'fila-c7', p_resultado: 'ok' } });
	});

	it('sin correo en la respuesta de la base no envía nada', async () => {
		const proveedor = proveedorMemoria();
		const { montaje, respuesta } = ejecutar(marcarPago(proveedor), { jugadorId: JUGADOR, pagado: true }, { admin_marcar_pago: marcado([]) }, CON_CORREO);
		assert.equal((await respuesta).status, 200);
		assert.equal(proveedor.enviados.length, 0);
		assert.equal(montaje.llamadas.length, 1);
	});

	it('si el correo no sale, el pago queda marcado igual y la fila se anota para el reintento', async () => {
		const caido: ProveedorCorreo = { enviar: async () => ({ ok: false, codigo: 'proveedor_caido', reintentable: true }) };
		const { montaje, respuesta } = ejecutar(marcarPago(caido), { jugadorId: JUGADOR, pagado: true }, { admin_marcar_pago: marcado([FILA_C7]), marcar_correo: { ok: true } }, CON_CORREO);
		const r = await respuesta;
		assert.equal(r.status, 200);
		assert.deepEqual(Object.keys(await leer(r)).sort(), ['jugador', 'ok']);
		assert.deepEqual(montaje.llamadas[1].parametros, { p_id: 'fila-c7', p_resultado: 'error', p_error: 'proveedor_caido', p_reintentable: true });
	});
});

describe('POST /api/admin/equipo/renombrar y /equipo/borrar', () => {
	it('renombrar: nombre limpio y normalizado, devuelve el equipo actualizado', async () => {
		const { montaje, respuesta } = ejecutar(accionRenombrarEquipo, { equipoId: EQUIPO, nombre: '  Los Ráyos  ' }, {
			admin_renombrar_equipo: { ok: true, equipo: EQUIPO_RPC },
		});
		assert.deepEqual(await leer(await respuesta), { ok: true, equipo: EQUIPO_API });
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_equipo: EQUIPO, p_nombre: 'Los Ráyos', p_nombre_norm: 'los rayos' });
	});

	for (const error of ['nombre_repetido', 'nombre_ofensivo']) {
		it(`renombrar: ${error} sale tal cual (409)`, async () => {
			const { respuesta } = ejecutar(accionRenombrarEquipo, { equipoId: EQUIPO, nombre: 'X' }, { admin_renombrar_equipo: { ok: false, error } });
			const r = await respuesta;
			assert.deepEqual([r.status, (await leer(r)).error], [409, error]);
		});
	}

	it('renombrar con el nombre vacío: 400 con el campo', async () => {
		const { respuesta } = ejecutar(accionRenombrarEquipo, { equipoId: EQUIPO, nombre: '  ' }, {});
		assert.deepEqual((await leer(await respuesta)).campos, { nombre: 'obligatorio' });
	});

	it('borrar: devuelve el id y las plazas de su categoría', async () => {
		const { respuesta } = ejecutar(accionBorrarEquipo, { equipoId: EQUIPO }, {
			admin_borrar_equipo: { ok: true, equipo_id: EQUIPO, categoria: { id: 'infantil-cadet', equipos: 4, max_equipos: 8 } },
		});
		assert.deepEqual(await leer(await respuesta), { ok: true, equipoId: EQUIPO, categoria: { id: 'infantil-cadet', equipos: 4, maxEquipos: 8 } });
	});
});

describe('POST /api/admin/jugador/sacar', () => {
	it('devuelve el equipo ya actualizado', async () => {
		const { montaje, respuesta } = ejecutar(accionSacarJugador, { jugadorId: JUGADOR }, { admin_sacar_jugador: { ok: true, equipo: EQUIPO_RPC } });
		assert.deepEqual(await leer(await respuesta), { ok: true, jugadorId: JUGADOR, equipo: EQUIPO_API });
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_jugador: JUGADOR });
	});
});

describe('POST /api/admin/correos', () => {
	it('listar', async () => {
		const { montaje, respuesta } = ejecutar(accionCorreos, { accion: 'listar' }, {
			admin_correos_fallidos: {
				ok: true,
				correos: [{ id: 'c1', tipo: 'C2', equipo: 'Los Rayos', jugador: 'Pau', intentos: 5, error: 'x', creado_en: '2026-12-01T10:00:00+00:00', reenviable: false }],
			},
		});
		assert.deepEqual(await leer(await respuesta), {
			ok: true,
			correos: [{ id: 'c1', tipo: 'C2', equipo: 'Los Rayos', jugador: 'Pau', creadoEn: '2026-12-01T10:00:00+00:00', reenviable: false }],
		});
		assert.deepEqual(montaje.llamadas[0].parametros, { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL, p_accion: 'listar', p_id: null });
	});

	it('reenviar uno; C2 no (409 correo_no_reenviable)', async () => {
		const ID = '33333333-3333-4333-8333-333333333333';
		const bien = ejecutar(accionCorreos, { accion: 'reenviar', id: ID }, { admin_correos_fallidos: { ok: true, correo: { id: ID, tipo: 'C1', estado: 'pendiente' } } });
		assert.deepEqual(await leer(await bien.respuesta), { ok: true, correo: { id: ID, tipo: 'C1', estado: 'pendiente' } });
		assert.equal(bien.montaje.llamadas[0].parametros.p_id, ID);
		const c2 = ejecutar(accionCorreos, { accion: 'reenviar', id: ID }, { admin_correos_fallidos: { ok: false, error: 'correo_no_reenviable' } });
		const r = await c2.respuesta;
		assert.deepEqual([r.status, (await leer(r)).error], [409, 'correo_no_reenviable']);
	});

	it('una acción desconocida o reenviar sin id: 400 sin llamar a la base', async () => {
		for (const [cuerpo, campo] of [[{ accion: 'borrar' }, 'accion'], [{ accion: 'reenviar' }, 'id']] as const) {
			const { montaje, respuesta } = ejecutar(accionCorreos, cuerpo, {});
			assert.deepEqual((await leer(await respuesta)).campos, { [campo]: 'formato' });
			assert.equal(montaje.llamadas.length, 0);
		}
	});
});

describe('POST /api/admin/sin-imagen', () => {
	it('solo nombre y equipo de cada jugador, aunque la base mandase más', async () => {
		const { montaje, respuesta } = ejecutar(accionSinImagen, {}, {
			admin_sin_imagen: { ok: true, jugadores: [{ nombre: 'Ana', equipo: 'Alfa', correo: 'ana@example.test', estado: 'pagado' }] },
		});
		assert.deepEqual(await leer(await respuesta), { ok: true, jugadores: [{ nombre: 'Ana', equipo: 'Alfa' }] });
		assert.deepEqual(montaje.llamadas[0], { nombre: 'admin_sin_imagen', parametros: { p_webmaster: WEBMASTER, p_torneo: TORNEO_ACTUAL } });
	});

	it('sin nadie, la lista vacía', async () => {
		const { respuesta } = ejecutar(accionSinImagen, {}, { admin_sin_imagen: { ok: true, jugadores: [] } });
		assert.deepEqual(await leer(await respuesta), { ok: true, jugadores: [] });
	});
});

describe('respuestas raras de la base', () => {
	it('un error que la RPC no debería dar es 503, no se pasa tal cual', async () => {
		const { respuesta } = ejecutar(accionPanel, {}, { admin_panel: { ok: false, error: 'algo_raro' } });
		assert.equal((await respuesta).status, 503);
	});

	it('no_autorizado de una RPC es 403', async () => {
		const { respuesta } = ejecutar(accionSacarJugador, { jugadorId: JUGADOR }, { admin_sacar_jugador: { ok: false, error: 'no_autorizado' } });
		assert.equal((await respuesta).status, 403);
	});
});
