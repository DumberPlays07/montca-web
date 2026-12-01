import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { construirCorreo, type ContenidoCorreo } from './plantillas.ts';
import { rellenar, textosCorreos } from './textos-correos.ts';

const BASE: ContenidoCorreo = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	titulo: 'Equip creat: Los Rayos',
	vistaPrevia: 'Ja pot compartir l’enllaç amb els jugadors.',
	introduccion: 'Frase de context.',
	bloqueClave: ['048 213'],
	codigoSecreto: '048213',
	accionPrincipal: { texto: 'Inscriure el capità', url: 'https://montca.example/inscripcio/equip/#t=ABC' },
	enlaces: [{ texto: 'Panell privat', url: 'https://montca.example/inscripcio/gestio/#g=XYZ' }],
	detalles: [
		{ etiqueta: 'Equip', valor: 'Los Rayos' },
		{ etiqueta: 'Categoria', valor: 'Juvenil/sènior' },
	],
	pasos: ['Primer paso', 'Segundo paso'],
	aviso: 'Panel privado: no lo pase al grupo.',
	motivoPie: 'Rep aquest correu perquè ha creat l’equip Los Rayos.',
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

describe('construirCorreo · estructura común (diseno.md pieza 10)', () => {
	it('asuntoEsElTitulo', () => {
		assert.equal(construirCorreo(BASE).asunto, 'Equip creat: Los Rayos');
	});

	it('columnaDe600pxConTablasYEstilosEnLinea', () => {
		const { html } = construirCorreo(BASE);
		assert.match(html, /max-width:\s*600px/);
		assert.match(html, /<table/);
		assert.match(html, /style="/);
		assert.ok(!/<style[\s>]/i.test(html), 'sin hoja de estilos');
		assert.ok(!/<script/i.test(html));
	});

	it('sinImagenes', () => {
		const { html } = construirCorreo(BASE);
		assert.ok(!/<img/i.test(html));
		assert.ok(!/url\(/i.test(html));
	});

	it('laMarcaEsTextoYLlevaElNombreDelEvento', () => {
		const { html, texto } = construirCorreo(BASE);
		const marca = rellenar(textosCorreos.ca.marca, { evento: 'Torneig de Nadal' });
		assert.ok(html.includes(marca));
		assert.ok(texto.startsWith(marca));
	});

	it('tipografiaOverpassConAlternativa', () => {
		assert.match(construirCorreo(BASE).html, /font-family:\s*Overpass,\s*Arial,\s*Helvetica,\s*sans-serif/);
	});

	it('usaLosColoresDelSistema', () => {
		const { html } = construirCorreo(BASE);
		for (const color of ['#f1f6ef', '#dff3d7', '#f3e6c8', '#1f3324', '#375639', '#9c5530']) {
			assert.ok(html.includes(color), color);
		}
	});

	it('avisaALosProgramasDeCorreoDelModoOscuro', () => {
		assert.match(construirCorreo(BASE).html, /<meta name="color-scheme" content="light dark">/);
	});

	it('hayUnaSolaAccionPrincipalComoBotonDe44pxConTextoBlancoSobreTeula', () => {
		const { html } = construirCorreo(BASE);
		assert.equal(html.match(/data-boton="principal"/g)?.length, 1);
		assert.match(html, /data-boton="principal"[^>]*background-color:\s*#9c5530/);
		assert.match(html, /data-boton="principal"[^>]*color:\s*#ffffff/);
		assert.match(html, /data-boton="principal"[^>]*min-height:\s*44px/);
	});

	it('lasDemasAccionesSonEnlacesDeTextoConLaDireccionCompletaDebajo', () => {
		const { html, texto } = construirCorreo(BASE);
		assert.ok(html.includes('>Panell privat</a>'));
		assert.ok(html.includes('https://montca.example/inscripcio/gestio/#g=XYZ</'));
		assert.ok(texto.includes('Panell privat'));
		assert.ok(texto.includes('https://montca.example/inscripcio/gestio/#g=XYZ'));
		// La dirección de la acción principal también va en claro por si el botón no se pinta.
		assert.ok(html.includes('https://montca.example/inscripcio/equip/#t=ABC</'));
	});

	it('laVistaPreviaVaOcultaAlPrincipio', () => {
		const { html } = construirCorreo(BASE);
		const posicionVista = html.indexOf('Ja pot compartir');
		assert.ok(posicionVista > 0);
		assert.match(html.slice(0, posicionVista), /display:\s*none/);
		assert.ok(posicionVista < html.indexOf('Equip creat'));
	});

	it('sinVistaPrevia_noInventaUna', () => {
		const { html } = construirCorreo({ ...BASE, vistaPrevia: undefined });
		assert.ok(!html.includes('display:none'));
	});

	it('losBloquesSalenEnElOrdenDeLaPieza10', () => {
		const { html } = construirCorreo(BASE);
		const orden = [
			'Ja pot compartir',
			'Montca Actiu',
			'Equip creat: Los Rayos',
			'Frase de context.',
			'048 213',
			'Inscriure el capità',
			'Categoria',
			'Què passa ara',
			'Primer paso',
			'Panel privado',
			'Rep aquest correu',
		];
		let anterior = -1;
		for (const fragmento of orden) {
			const posicion = html.indexOf(fragmento, anterior + 1);
			assert.ok(posicion > anterior, `${fragmento} fuera de orden`);
			anterior = posicion;
		}
	});

	it('elTextoPlanoSigueElMismoOrden', () => {
		const { texto } = construirCorreo(BASE);
		const orden = [
			'Montca Actiu',
			'Equip creat: Los Rayos',
			'Frase de context.',
			'048 213',
			'Inscriure el capità',
			'Categoria',
			'Què passa ara',
			'Primer paso',
			'Panel privado',
			'Rep aquest correu',
		];
		let anterior = -1;
		for (const fragmento of orden) {
			const posicion = texto.indexOf(fragmento, anterior + 1);
			assert.ok(posicion > anterior, `${fragmento} fuera de orden`);
			anterior = posicion;
		}
		assert.ok(!/<[a-z]/i.test(texto), 'sin marcado HTML');
	});

	it('losBloquesOpcionalesQueNoSeDanNoSalen', () => {
		const minimo: ContenidoCorreo = {
			idioma: 'es',
			evento: 'Torneo de Navidad',
			titulo: 'Enlace del panel del equipo',
			motivoPie: 'Recibe este correo porque…',
			urlBase: 'https://montca.example',
			responderA: 'contacto@montca.example',
		};
		const { html, texto } = construirCorreo(minimo);
		assert.ok(!html.includes(textosCorreos.es.titulo_siguientes_pasos));
		assert.ok(!html.includes(textosCorreos.es.titulo_aviso));
		assert.ok(!html.includes('data-boton'));
		assert.ok(!texto.includes(textosCorreos.es.titulo_siguientes_pasos));
	});

	it('elPieLlevaMotivoContactoYPoliticaEnElIdiomaDelCorreo', () => {
		const ca = construirCorreo(BASE);
		assert.ok(ca.html.includes('mailto:contacto@montca.example'));
		assert.ok(ca.html.includes('https://montca.example/privacitat'));
		assert.ok(ca.html.includes(textosCorreos.ca.pie_politica));
		const es = construirCorreo({ ...BASE, idioma: 'es' });
		assert.ok(es.html.includes('https://montca.example/es/privacitat'));
		assert.ok(es.html.includes(textosCorreos.es.pie_politica));
		assert.ok(es.texto.includes('https://montca.example/es/privacitat'));
		assert.match(es.html, /<html lang="es">/);
	});

	it('elTextoFijoSaleDelDiccionarioEnCadaIdioma', () => {
		const es = construirCorreo({ ...BASE, idioma: 'es' });
		assert.ok(es.html.includes(textosCorreos.es.titulo_siguientes_pasos));
		assert.ok(es.html.includes(textosCorreos.es.titulo_aviso));
		assert.ok(es.html.includes(textosCorreos.es.pie_contacto));
	});
});

describe('construirCorreo · reglas de seguridad', () => {
	it('elCodigoNuncaEstaEnElAsuntoNiEnLaVistaPrevia', () => {
		assert.throws(() => construirCorreo({ ...BASE, titulo: 'Su código 048213' }), /código/i);
		assert.throws(() => construirCorreo({ ...BASE, titulo: 'Su código 048 213' }), /código/i);
		assert.throws(() => construirCorreo({ ...BASE, vistaPrevia: 'Código: 048213' }), /código/i);
		// Un nombre de equipo con cifras que no es el código no debe romper el envío.
		assert.doesNotThrow(() => construirCorreo({ ...BASE, titulo: 'Equip creat: 123 456' }));
	});

	it('elCodigoSiSaleEnElCuerpo', () => {
		const { html, texto } = construirCorreo(BASE);
		assert.ok(html.includes('048 213'));
		assert.ok(texto.includes('048 213'));
	});

	it('escapaElHtmlDeLosTextosLibres', () => {
		const { html, texto } = construirCorreo({
			...BASE,
			titulo: 'Equip: <script>alert(1)</script>',
			detalles: [{ etiqueta: 'Equip', valor: '"Los" <b>Rayos</b> & Co' }],
		});
		assert.ok(!html.includes('<script>'));
		assert.ok(!html.includes('<b>Rayos'));
		assert.ok(html.includes('&lt;script&gt;'));
		assert.ok(html.includes('&quot;Los&quot; &lt;b&gt;Rayos&lt;/b&gt; &amp; Co'));
		assert.ok(texto.includes('<script>'), 'el texto plano no se escapa');
	});

	it('losEnlacesTienenQueSerAbsolutosYSeguros', () => {
		for (const url of ['javascript:alert(1)', '/inscripcio/equip/', 'ftp://x.test', 'data:text/html,hola']) {
			assert.throws(() => construirCorreo({ ...BASE, accionPrincipal: { texto: 'Ir', url } }), /enlace/i, url);
		}
	});

	it('elEnlaceSeEscapaDentroDelAtributoYConservaElFragmento', () => {
		const { html } = construirCorreo({
			...BASE,
			accionPrincipal: { texto: 'Ir', url: 'https://montca.example/a?x="1"&y=2#t=ABC' },
		});
		assert.ok(html.includes('href="https://montca.example/a?x=&quot;1&quot;&amp;y=2#t=ABC"'));
	});

	it('conUnaUrlBaseConBarraFinal_noDuplicaLaBarra', () => {
		const { html } = construirCorreo({ ...BASE, urlBase: 'https://montca.example/' });
		assert.ok(html.includes('https://montca.example/privacitat'));
		assert.ok(!html.includes('example//privacitat'));
	});
});
