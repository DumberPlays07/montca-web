/**
 * Tests de las utilidades de extremo a extremo (T046, plan §3 y §4, research R12). Van en `pruebas/`
 * y no en `npm test`: la segunda mitad necesita la pila local de Supabase (`supabase start` y Docker).
 * Si la base no está arrancada, esos tests fallan con un mensaje que lo dice: no se saltan, porque
 * un E2E que no se ejecuta no prueba nada.
 *
 * `npm run test:e2e`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerConfiguracion } from '../src/lib/inscripciones/configuracion.ts';
import {
	correosPara,
	crearContexto,
	crearPeticion,
	entornoDeFunciones,
	entornoLocal,
	ejecutarSql,
	lanzarSimultaneas,
	moverFecha,
	proveedorMemoria,
	reiniciarBase,
	repositorioLocal,
	sinValoresAleatorios,
} from './utilidades.ts';

// --- Sin base de datos -------------------------------------------------------------------------------

describe('crearPeticion y crearContexto', () => {
	it('crea un POST de JSON a una ruta de /api/, como lo recibe un handler', async () => {
		const peticion = crearPeticion('/api/equipos', { idioma: 'ca', nombre: 'Ñandú' });
		assert.equal(peticion.method, 'POST');
		assert.equal(new URL(peticion.url).pathname, '/api/equipos');
		assert.equal(peticion.headers.get('content-type'), 'application/json');
		assert.deepEqual(await peticion.json(), { idioma: 'ca', nombre: 'Ñandú' });
	});

	it('admite otro método y cabeceras (el panel de administración exige X-Montca-Panel)', () => {
		const peticion = crearPeticion('/api/admin/pagos', {}, { metodo: 'GET', cabeceras: { 'x-montca-panel': '1' } });
		assert.equal(peticion.method, 'GET');
		assert.equal(peticion.headers.get('x-montca-panel'), '1');
	});

	it('el contexto lleva la IP que se le diga y una por defecto', () => {
		assert.equal(crearContexto('203.0.113.7').ip, '203.0.113.7');
		assert.ok(crearContexto().ip.length > 0);
	});

	it('cada llamada sin IP usa la misma, para que un test pueda agotar el límite de una IP', () => {
		assert.equal(crearContexto().ip, crearContexto().ip);
	});
});

describe('sinValoresAleatorios', () => {
	// Código y tokens elegidos para que contengan «2012».
	const equipo = {
		codigo: '120127',
		enlaceInvitacion: 'https://montca.test/inscripcio/equip/#t=abc2012defghijklmnopqr',
		enlaceGestion: 'https://montca.test/inscripcio/gestio/#g=rqponmlkjihgfed2012cba',
	};
	const aleatorios = `${equipo.codigo} · 120 127 · ${equipo.enlaceInvitacion} · ${equipo.enlaceGestion}`;

	it('quita el código y los tokens, así que su azar no cuenta como una fecha filtrada', () => {
		assert.equal(sinValoresAleatorios(aleatorios, equipo).includes('2012'), false);
	});

	it('deja lo que no es aleatorio: una fecha filtrada se sigue viendo', () => {
		assert.ok(sinValoresAleatorios(`${aleatorios} · 2012-03-14`, equipo).includes('2012-03-14'));
	});

	it('falla si falta un valor, en vez de no limpiar nada', () => {
		assert.throws(() => sinValoresAleatorios('x', { ...equipo, codigo: '' }));
		assert.throws(() => sinValoresAleatorios('x', { ...equipo, enlaceGestion: 'https://montca.test/' }));
	});
});

describe('lanzarSimultaneas', () => {
	it('arranca las N tareas antes de que ninguna termine (no es una detrás de otra)', async () => {
		const total = 20;
		let arrancadas = 0;
		let maximoAlTerminar = 0;
		const resultados = await lanzarSimultaneas(total, async (i) => {
			arrancadas += 1;
			// Ninguna avanza hasta que han arrancado todas: en serie, esto no terminaría nunca.
			while (arrancadas < total) {
				await new Promise((resolver) => setTimeout(resolver, 1));
			}
			maximoAlTerminar = Math.max(maximoAlTerminar, arrancadas);
			return i * 2;
		});
		assert.equal(maximoAlTerminar, total);
		assert.deepEqual(resultados, Array.from({ length: total }, (_, i) => i * 2));
	});

	it('devuelve los resultados en el orden de la tarea, no en el de llegada', async () => {
		const resultados = await lanzarSimultaneas(3, async (i) => {
			await new Promise((resolver) => setTimeout(resolver, (3 - i) * 5));
			return `tarea ${i}`;
		});
		assert.deepEqual(resultados, ['tarea 0', 'tarea 1', 'tarea 2']);
	});

	it('si una tarea falla, no se pierden las demás: devuelve el fallo como resultado', async () => {
		const resultados = await lanzarSimultaneas(3, async (i) => {
			if (i === 1) {
				throw new Error('boom');
			}
			return 'bien';
		});
		assert.equal(resultados[0], 'bien');
		assert.ok(resultados[1] instanceof Error);
		assert.equal(resultados[2], 'bien');
	});

	it('con cero tareas, devuelve una lista vacía', async () => {
		assert.deepEqual(await lanzarSimultaneas(0, async () => 1), []);
	});
});

describe('entornoDeFunciones', () => {
	const local = { supabaseUrl: 'http://127.0.0.1:54321', claveServicio: 'clave-de-prueba-local', clavePublica: 'clave-publica-local', contenedorDb: 'x' };

	it('cumple lo que pide la configuración de las Functions, con el proveedor de correo en memoria', () => {
		const resultado = leerConfiguracion(entornoDeFunciones(local), { iban: true, correo: true });
		assert.equal(resultado.ok, true);
		assert.equal(resultado.ok && resultado.configuracion.correo?.proveedor, 'memoria');
		assert.equal(resultado.ok && resultado.configuracion.supabaseUrl, 'http://127.0.0.1:54321');
	});

	it('lleva la clave pública que pide el panel de webmaster', () => {
		const resultado = leerConfiguracion(entornoDeFunciones(local), { auth: true });
		assert.equal(resultado.ok && resultado.configuracion.clavePublica, 'clave-publica-local');
	});

	it('no es de producción: así el proveedor de pruebas es válido', () => {
		assert.notEqual(entornoDeFunciones(local).CONTEXT, 'production');
	});

	it('se puede cambiar una variable para probar un fallo de configuración', () => {
		const sinIban = leerConfiguracion(entornoDeFunciones(local, { IBAN_ASOCIACION: '' }), { iban: true });
		assert.deepEqual(sinIban, { ok: false, faltan: ['IBAN_ASOCIACION'] });
	});
});

describe('proveedor de correo en memoria', () => {
	it('correosPara filtra lo enviado por destinatario', async () => {
		const proveedor = proveedorMemoria();
		const base = { asunto: 'a', texto: 't', html: '<p>t</p>', responderA: 'r@montca.test' };
		await proveedor.enviar({ ...base, para: 'una@ejemplo.test' });
		await proveedor.enviar({ ...base, para: 'otra@ejemplo.test' });
		await proveedor.enviar({ ...base, para: 'UNA@ejemplo.test' });
		assert.equal(correosPara(proveedor, 'una@ejemplo.test').length, 2, 'sin distinguir mayúsculas');
		assert.equal(correosPara(proveedor, 'nadie@ejemplo.test').length, 0);
	});
});

// --- Con la pila local de Supabase -------------------------------------------------------------------

describe('pila local de Supabase', () => {
	it('entornoLocal da la URL de la API y la clave del servidor', () => {
		const local = entornoLocal();
		assert.match(local.supabaseUrl, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
		assert.ok(local.claveServicio.length > 20);
		assert.match(local.contenedorDb, /^supabase_db_/);
	});

	it('ejecutarSql devuelve el resultado y trata las variables como valores, nunca como SQL', () => {
		assert.equal(ejecutarSql('select 1 + 1'), '2');
		assert.equal(ejecutarSql("select :'texto'", { texto: "O'Brien; drop table x; --" }), "O'Brien; drop table x; --");
	});

	it('ejecutarSql falla con un mensaje si la sentencia está mal, en vez de seguir como si nada', () => {
		assert.throws(() => ejecutarSql('select * from tabla_que_no_existe'), /tabla_que_no_existe/);
	});

	it('reiniciarBase deja la base como recién creada y la API responde', async () => {
		await reiniciarBase();
		assert.equal(ejecutarSql('select count(*) from inscripciones.torneo'), '1');
		// La semilla de desarrollo trae dos equipos de ejemplo (uno por categoría) y nadie inscrito.
		assert.equal(ejecutarSql('select count(*) from inscripciones.equipo'), '2');
		for (const tabla of ['jugador', 'correo_pendiente', 'intento_acceso']) {
			assert.equal(ejecutarSql(`select count(*) from inscripciones.${tabla}`), '0', tabla);
		}
		const respuesta = await repositorioLocal().registrar_intento({ p_ip_hash: 'e2e-ip', p_accion: 'codigo_equipo' });
		assert.equal(respuesta.ok, true);
		assert.equal(respuesta.intentos, 1);
	});

	it('moverFecha cambia la fecha de los datos y no el reloj: la purga de intentos la ve vieja', async () => {
		const repositorio = repositorioLocal();
		await repositorio.registrar_intento({ p_ip_hash: 'e2e-vieja', p_accion: 'codigo_equipo' });
		const movidas = moverFecha({
			tabla: 'intento_acceso',
			columna: 'ventana',
			donde: { ip_hash: 'e2e-vieja' },
			desplazamiento: '-3 hours',
		});
		assert.equal(movidas, 1);
		assert.equal(ejecutarSql("select (public.purgar_intentos() ->> 'borrados')::int >= 1"), 't');
		assert.equal(ejecutarSql("select count(*) from inscripciones.intento_acceso where ip_hash = 'e2e-vieja'"), '0');
	});

	it('moverFecha rechaza nombres que no son identificadores (no se puede colar SQL por la tabla ni la columna)', () => {
		const mover = (cambios: Record<string, unknown>) =>
			moverFecha({ tabla: 'intento_acceso', columna: 'ventana', donde: { ip_hash: 'x' }, desplazamiento: '1 hour', ...cambios });
		assert.throws(() => mover({ tabla: 'intento_acceso; drop table x' }), /tabla/);
		assert.throws(() => mover({ columna: 'ventana = now(); --' }), /columna/);
		assert.throws(() => mover({ donde: { 'ip_hash = ip_hash or true; --': 'x' } }), /donde/);
		assert.throws(() => mover({ donde: {} }), /donde/);
	});

	it('moverFecha puede cerrar las inscripciones por fecha sin tocar el reloj', async () => {
		const movidas = moverFecha({
			tabla: 'torneo',
			columna: 'cierre_efectivo',
			donde: { id: 'torneig-nadal-2026' },
			desplazamiento: '-60 days',
		});
		assert.equal(movidas, 1);
		assert.equal(ejecutarSql("select inscripciones.inscripciones_abiertas('torneig-nadal-2026')"), 'f');
		await reiniciarBase();
		assert.equal(ejecutarSql("select inscripciones.inscripciones_abiertas('torneig-nadal-2026')"), 't');
	});
});
