/**
 * E3 (T086 y T093, plan §4, US5 y US6): entrar con el enlace y con el código contra la base local, llamando al
 * handler real de `netlify/functions/api-publica.mts` con una `Request`. Sin navegador.
 *
 * Parte del enlace (T086): el token de cada categoría lleva a su formulario (`adulto` o `tutor`) con el nombre del
 * equipo; un token roto da `enlace_no_valido`; con las inscripciones cerradas o el equipo completo la respuesta lleva
 * el motivo y no da acceso (FR-026). Con `token` la respuesta no lleva ningún token ni el código del equipo.
 *
 * Los equipos se crean con `POST /api/equipos`; los jugadores que llenan un equipo se insertan por SQL de prueba,
 * porque los formularios de unirse llegan con US8 y US9. Las inscripciones se cierran moviendo `torneo.cerrada_a_mano`
 * (el reloj no se falsea, data-model §8).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { crearPeticion, ejecutarSql, entornoDeFunciones, entornoLocal, reiniciarBase } from '../utilidades.ts';

const CASILLAS = { normas: true, aptitud: true, proteccionDatos: true, imagen: false, infoActividades: false };
const TORNEO = 'torneig-nadal-2026';

let variablesGuardadas: Record<string, string | undefined> = {};

interface Equipo {
	nombre: string;
	codigo: string;
	token: string;
	tokenGestion: string;
}

async function llamar(ruta: string, cuerpo: object, ip: string): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta = await apiPublica(crearPeticion(ruta, cuerpo), { ip } as Context);
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

/** El token del enlace que devuelve `POST /api/equipos` (`…/#t=<token>`). */
function tokenDe(enlace: string, clave: 't' | 'g'): string {
	const coincidencia = new RegExp(`#${clave}=([\\w-]{22})$`).exec(enlace);
	assert.ok(coincidencia, `un enlace con #${clave}=: ${enlace}`);
	return coincidencia[1];
}

async function crearEquipo(cuerpo: object, ip: string): Promise<Equipo> {
	const { estado, datos } = await llamar('/api/equipos', cuerpo, ip);
	assert.equal(estado, 200, JSON.stringify(datos));
	return {
		nombre: datos.equipo.nombre,
		codigo: datos.codigo,
		token: tokenDe(datos.enlaceInvitacion, 't'),
		tokenGestion: tokenDe(datos.enlaceGestion, 'g'),
	};
}

function llenar(nombre: string, prefijo: string, cantidad: number, anio: number): void {
	ejecutarSql(
		`insert into inscripciones.jugador
		   (equipo_id, torneo, nombre_completo, fecha_nacimiento, identidad_norm, correo, correo_norm, estado, idioma, clave_envio)
		 select e.id, e.torneo, :'prefijo' || ' ' || n, make_date(:anio, 3, 14), :'prefijo' || ' ' || n || '|' || :anio,
		        :'prefijo' || n || '@ejemplo.test', :'prefijo' || n || '@ejemplo.test', 'inscrito_pendiente_pago', 'es', gen_random_uuid()
		   from inscripciones.equipo e, generate_series(1, :cantidad) n
		  where e.nombre = :'nombre'`,
		{ nombre, prefijo, cantidad: String(cantidad), anio: String(anio) },
	);
}

function cerrarInscripciones(cerrada: boolean): void {
	ejecutarSql('update inscripciones.torneo set cerrada_a_mano = :cerrada where id = :\'torneo\'', { cerrada: String(cerrada), torneo: TORNEO });
}

let rayos: Equipo;
let xicotets: Equipo;

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));
	// La base nace cerrada (research R3): se abre como lo haría un webmaster.
	ejecutarSql("update inscripciones.torneo set cerrada_a_mano = false, cierre_efectivo = now() + interval '30 days' where id = :'torneo'", { torneo: TORNEO });
	rayos = await crearEquipo(
		{
			idioma: 'es',
			claveEnvio: '33333333-aaaa-4bbb-8ccc-000000000001',
			categoria: 'juvenil-senior',
			equipo: { nombre: 'Los Rayos E3' },
			capitan: { nombre: 'Ana Pérez', fechaNacimiento: '1995-05-17', correo: 'ana.e3@example.test', telefono: '600123456' },
			casillas: CASILLAS,
		},
		'203.0.113.81',
	);
	xicotets = await crearEquipo(
		{
			idioma: 'ca',
			claveEnvio: '33333333-aaaa-4bbb-8ccc-000000000002',
			categoria: 'infantil-cadet',
			fechaNacimientoCapitan: '2012-03-14',
			equipo: { nombre: 'Els Xicotets E3' },
			contacto: { correo: 'tutor.e3@example.test', telefono: '600111222' },
			privacidadLeida: true,
		},
		'203.0.113.82',
	);
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

describe('E3 · entrar con el enlace (US5)', () => {
	const IP = '203.0.113.90';

	it('el enlace de un equipo juvenil/sénior lleva al formulario de adulto, con el nombre del equipo', async () => {
		const { estado, datos } = await llamar('/api/acceso', { token: rayos.token }, IP);
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			equipo: { nombre: 'Los Rayos E3', categoria: 'juvenil-senior' },
			formulario: 'adulto',
			admite: true,
		});
	});

	it('el enlace de un equipo infantil/cadete lleva al formulario del tutor', async () => {
		const { estado, datos } = await llamar('/api/acceso', { token: xicotets.token }, IP);
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			equipo: { nombre: 'Els Xicotets E3', categoria: 'infantil-cadet' },
			formulario: 'tutor',
			admite: true,
		});
	});

	it('con el token la respuesta no lleva ningún token ni el código del equipo (FR-028)', async () => {
		for (const equipo of [rayos, xicotets]) {
			const { datos } = await llamar('/api/acceso', { token: equipo.token }, IP);
			const texto = JSON.stringify(datos);
			for (const secreto of [equipo.codigo, equipo.token, equipo.tokenGestion]) {
				assert.equal(texto.includes(secreto), false);
			}
			assert.equal('token' in datos, false);
		}
	});

	it('un enlace roto da enlace_no_valido: uno que no existe, uno cortado y el de gestión', async () => {
		for (const token of ['aaaaaaaaaaaaaaaaaaaaaa', rayos.token.slice(0, 10), rayos.tokenGestion, 'no es un token']) {
			const { estado, datos } = await llamar('/api/acceso', { token }, IP);
			assert.equal(estado, 409, token);
			assert.deepEqual(datos, { ok: false, error: 'enlace_no_valido' }, token);
		}
	});

	it('sin token ni código: 400, y una petición con las dos cosas no se resuelve', async () => {
		assert.equal((await llamar('/api/acceso', {}, IP)).estado, 400);
		assert.equal((await llamar('/api/acceso', { token: rayos.token, codigo: rayos.codigo }, IP)).estado, 400);
	});

	it('con el token no se gasta el límite de intentos del código: 15 consultas seguidas siguen valiendo', async () => {
		for (let vez = 0; vez < 15; vez += 1) {
			assert.equal((await llamar('/api/acceso', { token: rayos.token }, '203.0.113.91')).estado, 200, `consulta ${vez + 1}`);
		}
	});

	it('el equipo completo muestra su motivo y no da acceso al formulario (FR-026)', async () => {
		// Infantil/cadete: 10 jugadores. El capitán infantil no cuenta, así que hacen falta los 10.
		llenar('Els Xicotets E3', 'xic', 10, 2012);
		const { estado, datos } = await llamar('/api/acceso', { token: xicotets.token }, IP);
		assert.equal(estado, 200);
		assert.equal(datos.admite, false);
		assert.equal(datos.motivo, 'equipo_completo');
		assert.equal(datos.equipo.nombre, 'Els Xicotets E3', 'se ve de qué equipo se trata');
	});

	it('con las inscripciones cerradas el motivo es inscripciones_cerradas, también en un equipo con sitio y en uno completo', async () => {
		cerrarInscripciones(true);
		try {
			for (const equipo of [rayos, xicotets]) {
				const { estado, datos } = await llamar('/api/acceso', { token: equipo.token }, IP);
				assert.equal(estado, 200);
				assert.equal(datos.admite, false);
				assert.equal(datos.motivo, 'inscripciones_cerradas', equipo.nombre);
			}
			// Un enlace roto sigue siendo un enlace roto.
			assert.equal((await llamar('/api/acceso', { token: 'aaaaaaaaaaaaaaaaaaaaaa' }, IP)).datos.error, 'enlace_no_valido');
		} finally {
			cerrarInscripciones(false);
		}
		assert.equal((await llamar('/api/acceso', { token: rayos.token }, IP)).datos.admite, true, 'al reabrir vuelve a admitir');
	});
});

describe('E3 · entrar con el código (US6)', () => {
	const IP = '203.0.113.100';

	it('«123 456» vale: /api/acceso lo canjea por el token de invitación del equipo', async () => {
		// Un código con un espacio en medio, escrito como lo escribiría una persona.
		const escrito = `${rayos.codigo.slice(0, 3)} ${rayos.codigo.slice(3)}`;
		const { estado, datos } = await llamar('/api/acceso', { codigo: escrito }, IP);
		assert.equal(estado, 200);
		assert.deepEqual(datos, {
			ok: true,
			equipo: { nombre: 'Los Rayos E3', categoria: 'juvenil-senior' },
			formulario: 'adulto',
			admite: true,
			token: rayos.token,
		});
	});

	it('el token canjeado abre el mismo destino que el enlace y la respuesta no lleva el código ni el token de gestión', async () => {
		const { datos } = await llamar('/api/acceso', { codigo: rayos.codigo }, IP);
		assert.equal(datos.token, rayos.token);
		const texto = JSON.stringify(datos);
		assert.equal(texto.includes(rayos.tokenGestion), false);
		assert.equal(texto.includes(rayos.codigo), false);
		const conEnlace = await llamar('/api/acceso', { token: datos.token }, IP);
		assert.equal(conEnlace.estado, 200);
		assert.equal(conEnlace.datos.formulario, 'adulto');
		assert.equal('token' in conEnlace.datos, false, 'con el token nunca se devuelve otro token');
	});

	it('el código de un equipo infantil/cadete lleva al formulario del tutor', async () => {
		const { datos } = await llamar('/api/acceso', { codigo: xicotets.codigo }, IP);
		assert.equal(datos.formulario, 'tutor');
		assert.equal(datos.token, xicotets.token);
	});

	it('con las inscripciones cerradas o el equipo completo, el código también canjea y da el motivo', async () => {
		// Els Xicotets quedó completo en la parte del enlace.
		const completo = await llamar('/api/acceso', { codigo: xicotets.codigo }, IP);
		assert.equal(completo.datos.motivo, 'equipo_completo');
		assert.equal(completo.datos.token, xicotets.token);
		cerrarInscripciones(true);
		try {
			const cerradas = await llamar('/api/acceso', { codigo: rayos.codigo }, IP);
			assert.equal(cerradas.datos.motivo, 'inscripciones_cerradas');
			assert.equal(cerradas.datos.token, rayos.token);
		} finally {
			cerrarInscripciones(false);
		}
	});

	it('un código mal formado es un error de campo y no gasta intentos', async () => {
		const ip = '203.0.113.101';
		const antes = contadorGlobal();
		for (const codigo of ['12345', '1234567', '12a456', '']) {
			const { estado, datos } = await llamar('/api/acceso', { codigo }, ip);
			assert.equal(estado, 400, JSON.stringify(codigo));
			assert.deepEqual(datos.campos, { codigo: 'formato' });
		}
		assert.equal(contadorGlobal(), antes, 'ningún intento nuevo');
	});

	it('«4217» no es «004217»: se compara como texto, no como número', async () => {
		const ip = '203.0.113.102';
		// Un equipo con un código con ceros delante: se fuerza por SQL, porque el generador los produce al azar.
		ejecutarSql("update inscripciones.equipo set codigo = '004217' where nombre = 'Los Rayos E3'");
		try {
			assert.equal((await llamar('/api/acceso', { codigo: '004217' }, ip)).datos.token, rayos.token);
			assert.equal((await llamar('/api/acceso', { codigo: '004 217' }, ip)).datos.token, rayos.token);
			assert.deepEqual((await llamar('/api/acceso', { codigo: '042170' }, ip)).datos, { ok: false, error: 'codigo_no_valido' });
		} finally {
			ejecutarSql("update inscripciones.equipo set codigo = :'codigo' where nombre = 'Los Rayos E3'", { codigo: rayos.codigo });
		}
	});

	it('un código inexistente: codigo_no_valido, y el 11.º intento desde la misma IP → limite_intentos', async () => {
		const ip = '203.0.113.110';
		const inexistente = rayos.codigo === '000000' ? '000001' : '000000';
		for (let intento = 1; intento <= 10; intento += 1) {
			const { estado, datos } = await llamar('/api/acceso', { codigo: inexistente }, ip);
			assert.equal(estado, 409, `intento ${intento}`);
			assert.deepEqual(datos, { ok: false, error: 'codigo_no_valido' }, `intento ${intento}`);
		}
		const frenado = await llamar('/api/acceso', { codigo: inexistente }, ip);
		assert.equal(frenado.estado, 429);
		assert.equal(frenado.datos.error, 'limite_intentos');
		assert.ok(frenado.datos.reintentarEnSegundos > 0 && frenado.datos.reintentarEnSegundos <= 600, String(frenado.datos.reintentarEnSegundos));
	});

	it('pasado el límite, ni un código válido entra: el freno no dice si algún código existe', async () => {
		const ip = '203.0.113.110';
		const conValido = await llamar('/api/acceso', { codigo: rayos.codigo }, ip);
		const conInventado = await llamar('/api/acceso', { codigo: rayos.codigo === '000000' ? '000001' : '000000' }, ip);
		assert.equal(conValido.estado, 429);
		assert.deepEqual(Object.keys(conValido.datos).sort(), Object.keys(conInventado.datos).sort());
		assert.equal(conValido.datos.error, conInventado.datos.error);
		assert.equal('token' in conValido.datos, false);
	});

	it('el límite es por IP: otra IP sigue entrando, y el enlace con token no se frena', async () => {
		assert.equal((await llamar('/api/acceso', { codigo: rayos.codigo }, '203.0.113.111')).estado, 200);
		assert.equal((await llamar('/api/acceso', { token: rayos.token }, '203.0.113.110')).estado, 200);
	});

	it('la base guarda el hash de la IP y no la IP (FR-028)', () => {
		assert.equal(ejecutarSql("select count(*) from inscripciones.intento_acceso where ip_hash like '%203.0.113.%'"), '0');
		assert.ok(Number(ejecutarSql("select count(*) from inscripciones.intento_acceso where accion = 'codigo_equipo'")) > 0);
	});

	it('un código de equipo escrito en `token` no se canjea: solo el campo `codigo` lo hace (FR-028)', async () => {
		// Que `/api/jugadores/adulto` y `/api/inscripciones/menor` rechacen un `codigo` se prueba con US8 y US9, que
		// todavía no tienen caso de uso. Aquí: /api/acceso solo canjea por el campo `codigo` y bajo su límite.
		const { estado, datos } = await llamar('/api/acceso', { token: rayos.codigo }, '203.0.113.112');
		assert.equal(estado, 409);
		assert.equal(datos.error, 'enlace_no_valido');
	});
});

/** Suma de los contadores de `codigo_equipo` ahora mismo, para comprobar que una petición no la mueve. */
function contadorGlobal(): string {
	return ejecutarSql("select coalesce(sum(contador), 0) from inscripciones.intento_acceso where accion = 'codigo_equipo'");
}
