/**
 * Correos del Apps Script de solicitudes (spec 003, contracts/correos.md: S1, S2 y S3).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cargarScript } from './cargar.ts';

const { Textos } = cargarScript();

const DATOS = {
	tipo: 'escola',
	tipoNombre: 'Escola o AMPA',
	nombre: 'Joan <b>Soler</b>',
	correo: 'joan@example.test',
	telefono: '',
	entidad: 'CEIP "El Castell" & co',
	personas: 25,
	edades: '10 i 11 anys',
	fecha: 'finals de maig',
	actividad: 'dia-de-campament',
	actividadNombre: 'Dia de Campament',
	mensaje: 'Primera línia\n<script>alert(1)</script>',
	idioma: 'es',
	versionPrivacidad: 'privacidad-v1',
};
const ENLACE = 'https://docs.example/d/ID/edit#gid=0&range=A2';

describe('S1 · aviso a Montca', () => {
	const correo = Textos.avisoMontca(DATOS, ENLACE);

	it('asunto con el tipo y el nombre', () => {
		assert.equal(correo.asunto, 'Nova sol·licitud: Escola o AMPA · Joan <b>Soler</b>');
	});

	it('lleva todos los datos y el enlace a la fila, en texto y en HTML', () => {
		for (const parte of [correo.texto, correo.html]) {
			assert.match(parte, /Ha arribat una sol·licitud nova pel formulari de la web\./);
			assert.ok(parte.includes(ENLACE.replace('&', parte === correo.html ? '&amp;' : '&')), 'enlace a la fila');
			assert.match(parte, /joan@example\.test/);
			assert.match(parte, /Dia de Campament/);
			assert.match(parte, /25/);
			assert.match(parte, /es/);
			assert.match(parte, /Responeu a aquest correu per a escriure directament a la persona\./);
		}
		assert.match(correo.html, /Obrir la fila al full/);
	});

	it('escapa en el HTML todo lo que escribió la persona y respeta los saltos de línea', () => {
		assert.ok(!correo.html.includes('<script>'));
		assert.ok(!correo.html.includes('<b>Soler'));
		assert.match(correo.html, /&lt;script&gt;/);
		assert.match(correo.html, /&quot;El Castell&quot; &amp; co/);
		assert.match(correo.html, /Primera línia<br>&lt;script&gt;/);
		assert.match(correo.texto, /Primera línia\n<script>alert\(1\)<\/script>/);
	});

	it('los campos vacíos no salen', () => {
		assert.doesNotMatch(correo.texto, /Telèfon:/);
	});
});

describe('S2 · respuesta automática (US3, D12)', () => {
	it('en valenciano, de vosté, con WhatsApp y sin el mensaje', () => {
		const correo = Textos.respuestaAutomatica('ca');
		assert.equal(correo.asunto, 'Hem rebut la seua sol·licitud · Montca Actiu');
		for (const parte of [correo.texto, correo.html]) {
			assert.match(parte, /Hem rebut la seua sol·licitud/);
			assert.match(parte, /Gràcies per escriure'ns\. Li responem en menys de 24 hores, per correu o per WhatsApp si ens ha deixat el telèfon\./);
			assert.match(parte, /Si li corre pressa, escriga'ns per WhatsApp:/);
			assert.match(parte, /https:\/\/wa\.me\/34722796066/);
			assert.match(parte, /Associació Juvenil i Esportiva Montca Actiu · montcactiu\.com/);
		}
	});

	it('en castellano, de usted', () => {
		const correo = Textos.respuestaAutomatica('es');
		assert.equal(correo.asunto, 'Hemos recibido su solicitud · Montca Actiu');
		assert.match(correo.texto, /Gracias por escribirnos\. Le respondemos en menos de 24 horas/);
		assert.match(correo.texto, /Si tiene prisa, escríbanos por WhatsApp:/);
	});

	it('un idioma desconocido sale en valenciano', () => {
		assert.equal(Textos.respuestaAutomatica('en').asunto, Textos.respuestaAutomatica('ca').asunto);
		assert.equal(Textos.respuestaAutomatica(undefined).asunto, Textos.respuestaAutomatica('ca').asunto);
	});

	it('no depende de los datos de la solicitud: no puede repetir el mensaje', () => {
		assert.equal(Textos.respuestaAutomatica.length, 1);
	});

	it('sin tuteo', () => {
		const { texto } = Textos.respuestaAutomatica('es');
		assert.doesNotMatch(texto, /\b(tu|tus|te|escríbenos|tienes)\b/i);
	});
});

describe('S3 · aviso de plazos (US7)', () => {
	it('dice cuántas hay y enlaza al full', () => {
		const correo = Textos.avisoPlazos(3, 'https://docs.example/d/ID/edit');
		assert.equal(correo.asunto, 'Sol·licituds per esborrar: 3');
		assert.match(correo.texto, /Hi ha 3 sol·licituds tancades fa més de 12 mesos \(marcades en roig al full\)\./);
		assert.match(correo.texto, /registre de tractaments, T1/);
		assert.match(correo.texto, /https:\/\/docs\.example\/d\/ID\/edit/);
		assert.match(correo.html, /https:\/\/docs\.example\/d\/ID\/edit/);
	});
});
