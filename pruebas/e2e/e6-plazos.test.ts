/**
 * E6, los plazos (T136, plan §4, US11, FR-049, FR-050, FR-102) contra la base local, sin navegador. A las 24 horas
 * sale un solo C3; a las 48 se borra todo. El reloj no se falsea (data-model §8): se mueve `jugador.creado_en`, el
 * momento del envío del formulario.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import apiPublica from '../../netlify/functions/api-publica.mts';
import textosLegalesGenerados from '../../src/content/legal/textos-legales.generated.json' with { type: 'json' };
import type { Context } from '../../src/lib/inscripciones/netlify-tipos.ts';
import { encolarRecordatorios, reintentarCorreosPendientes } from '../../src/lib/inscripciones/tareas-programadas.ts';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { TORNEO_ACTUAL } from '../../src/lib/inscripciones/torneo-actual.ts';
import { casoInscribirMenor } from '../../src/lib/inscripciones/casos-de-uso/inscribir-menor.ts';
import { casoReenviar } from '../../src/lib/inscripciones/casos-de-uso/reenviar.ts';
import { manejarApiPublica, type CasoDeUso } from '../../src/lib/inscripciones/api-publica.ts';
import type { CorreoSaliente } from '../../src/lib/inscripciones/correo/proveedor.ts';
import {
	crearPeticion,
	ejecutarSql,
	entornoDeFunciones,
	entornoLocal,
	moverFecha,
	proveedorMemoria,
	reiniciarBase,
} from '../utilidades.ts';

const MENOR = 'Menor Plazos Prueba';
const CORREO = 'tutora.plazos.e6@example.test';
const IP = '203.0.113.171';

let variablesGuardadas: Record<string, string | undefined> = {};
let tokenReanudacion = '';
let codigo = '';

const opciones = () => ({
	textosLegales: leerTextosLegales(textosLegalesGenerados),
	torneo: TORNEO_ACTUAL,
	origen: 'https://montca.test',
});

async function pedir(ruta: string, cuerpo: object, caso?: CasoDeUso): Promise<{ estado: number; datos: Record<string, any> }> {
	const respuesta =
		caso === undefined
			? await apiPublica(crearPeticion(`/api/${ruta}`, cuerpo), { ip: IP } as Context)
			: await manejarApiPublica(crearPeticion(`/api/${ruta}`, cuerpo), { ip: IP }, { entorno: process.env, casos: { [ruta]: caso } });
	return { estado: respuesta.status, datos: (await respuesta.json()) as Record<string, any> };
}

/** Una pasada de la función programada, en su orden. Devuelve lo que salió. */
async function pasada(): Promise<CorreoSaliente[]> {
	const proveedor = proveedorMemoria();
	await encolarRecordatorios(process.env);
	const { textosLegales, torneo, origen } = opciones();
	await reintentarCorreosPendientes(process.env, { textosLegales: () => textosLegales, torneo, origen, proveedor });
	return proveedor.enviados.filter((correo) => correo.para === CORREO);
}

function codigoDe(correo: CorreoSaliente): string {
	const coincidencia = /\b(\d{3}) (\d{3})\b/.exec(correo.texto);
	assert.ok(coincidencia, 'C2 lleva el código');
	return coincidencia[1] + coincidencia[2];
}

function envejecer(desplazamiento: string): void {
	assert.equal(moverFecha({ tabla: 'jugador', columna: 'creado_en', donde: { nombre_completo: MENOR }, desplazamiento }), 1);
}

function filasDelMenor(): string {
	return ejecutarSql(
		`select concat_ws(',',
		   (select count(*) from inscripciones.jugador where nombre_completo = :'menor'),
		   (select count(*) from inscripciones.tutor where correo = :'correo'),
		   (select count(*) from inscripciones.verificacion where token_reanudacion = :'token'),
		   (select count(*) from inscripciones.autorizacion_pendiente),
		   (select count(*) from inscripciones.datos_salud),
		   (select count(*) from inscripciones.registro_autorizacion))`,
		{ menor: MENOR, correo: CORREO, token: tokenReanudacion },
	);
}

before(async () => {
	await reiniciarBase();
	variablesGuardadas = { ...process.env };
	Object.assign(process.env, entornoDeFunciones(entornoLocal(), { URL: 'https://montca.test' }));

	const equipo = await pedir('equipos', {
		idioma: 'ca',
		claveEnvio: randomUUID(),
		categoria: 'infantil-cadet',
		fechaNacimientoCapitan: '2012-03-14',
		equipo: { nombre: 'Els Terminis E6' },
		contacto: { correo: 'contacte.e6@example.test', telefono: '600111222' },
		privacidadLeida: true,
	});
	assert.equal(equipo.estado, 200, JSON.stringify(equipo.datos));

	const proveedor = proveedorMemoria();
	const alta = await pedir(
		'inscripciones/menor',
		{
			idioma: 'es',
			claveEnvio: randomUUID(),
			token: /#t=([\w-]{22})$/.exec(equipo.datos.enlaceInvitacion)?.[1],
			menor: { nombre: MENOR, fechaNacimiento: '2013-04-05' },
			tutor: { nombre: 'Tutora Inventada Prueba', dni: '12345678Z', fechaNacimiento: '1985-04-02', correo: CORREO, telefono: '600999888', relacion: 'madre' },
			casillas: { a1: true, a2: true, a3: true, a4: true, a5: true, a6: true, a7: true },
			salud: { observaciones: 'TEXTO-DE-SALUD-DE-PRUEBA' },
		},
		casoInscribirMenor({ ...opciones(), proveedor }),
	);
	assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
	tokenReanudacion = alta.datos.tokenReanudacion;
	codigo = codigoDe(proveedor.enviados[0]);
});

after(() => {
	for (const clave of Object.keys(process.env)) {
		if (!(clave in variablesGuardadas)) {
			delete process.env[clave];
		}
	}
	Object.assign(process.env, variablesGuardadas);
});

// Los pasos van en orden: cada uno parte de lo que dejó el anterior.
describe('E6 · recordatorio a las 24 h y borrado a las 48 h', () => {
	it('recién enviado, la tarea no manda ningún recordatorio', async () => {
		assert.deepEqual(await pasada(), []);
	});

	it('a las 25 h del formulario sale un C3, aunque se haya reenviado el código, y solo uno', async () => {
		envejecer('-25 hours');
		ejecutarSql(`update inscripciones.verificacion set ultimo_envio_en = ultimo_envio_en - interval '2 minutes'`);
		const proveedor = proveedorMemoria();
		const reenvio = await pedir('inscripciones/menor/reenviar', { tokenReanudacion, idioma: 'es' }, casoReenviar({ ...opciones(), proveedor }));
		assert.equal(reenvio.estado, 200, JSON.stringify(reenvio.datos));
		codigo = codigoDe(proveedor.enviados[0]);

		const primera = await pasada();
		assert.equal(primera.length, 1);
		const [c3] = primera;
		assert.ok(c3.texto.includes(`/es/inscripcio/verificar/#v=${tokenReanudacion}`), c3.texto);
		assert.ok(c3.texto.includes('La inscripción se borrará el'), c3.texto);
		assert.ok(!c3.asunto.includes(MENOR));
		assert.ok(!c3.texto.includes(codigo) && !c3.texto.includes('TEXTO-DE-SALUD-DE-PRUEBA'));

		assert.deepEqual(await pasada(), [], 'la segunda pasada no repite el recordatorio');
	});

	it('a las 49 h el código ya no vale aunque la purga no haya corrido', async () => {
		envejecer('-24 hours');
		assert.equal(filasDelMenor(), '1,1,1,1,0,0');
		const estado = await pedir('inscripciones/menor/estado', { tokenReanudacion });
		assert.equal(estado.datos.estado, 'caducado');
		const acceso = await pedir('acceso', { tokenReanudacion });
		assert.equal(acceso.datos.error, 'enlace_no_valido');
		// Con un código reenviado hace nada: lo que manda es el envío del formulario.
		ejecutarSql(`update inscripciones.verificacion set ultimo_envio_en = now(), caduca_en = now() + interval '30 minutes'`);
		assert.equal(filasDelMenor(), '1,1,1,1,0,0');
	});

	it('purgar_caducados lo borra todo y el enlace queda como caducado', async () => {
		ejecutarSql('select public.purgar_caducados()');
		assert.equal(filasDelMenor(), '0,0,0,0,0,0');
		assert.equal(ejecutarSql('select count(*) from inscripciones.consentimiento_imagen'), '0');
		assert.equal(ejecutarSql('select count(*) from inscripciones.lista_futuras_actividades'), '0');
		const estado = await pedir('inscripciones/menor/estado', { tokenReanudacion });
		assert.equal(estado.datos.estado, 'caducado');
		const verificar = await pedir('inscripciones/menor/verificar', { tokenReanudacion, codigo });
		assert.deepEqual(verificar.datos, { ok: false, error: 'enlace_no_valido' });
		assert.deepEqual(await pasada(), []);
	});

	it('el código tampoco vale antes de la purga: se rechaza como caducada y se borra', async () => {
		// Otra inscripción del mismo menor, para no repetir todo el montaje: la base la crea la RPC del formulario.
		const equipo = ejecutarSql(`select token_invitacion from inscripciones.equipo where nombre = 'Els Terminis E6'`);
		const proveedor = proveedorMemoria();
		const alta = await pedir(
			'inscripciones/menor',
			{
				idioma: 'es',
				claveEnvio: randomUUID(),
				token: equipo,
				menor: { nombre: MENOR, fechaNacimiento: '2013-04-05' },
				tutor: { nombre: 'Tutora Inventada Prueba', dni: '12345678Z', fechaNacimiento: '1985-04-02', correo: CORREO, telefono: '600999888', relacion: 'madre' },
				casillas: { a1: true, a2: true, a3: true, a4: false, a5: true, a6: false, a7: false },
			},
			casoInscribirMenor({ ...opciones(), proveedor }),
		);
		assert.equal(alta.estado, 200, JSON.stringify(alta.datos));
		tokenReanudacion = alta.datos.tokenReanudacion;
		envejecer('-49 hours');

		const verificar = await pedir('inscripciones/menor/verificar', { tokenReanudacion, codigo: codigoDe(proveedor.enviados[0]) });
		assert.equal(verificar.estado, 410, JSON.stringify(verificar.datos));
		assert.deepEqual(verificar.datos, { ok: false, error: 'inscripcion_caducada' });
		assert.equal(filasDelMenor(), '0,0,0,0,0,0');
	});
});
