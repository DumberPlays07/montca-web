import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listarArchivosDeTextos } from '../../../../scripts/comprobar-textos-pendientes.ts';
import * as plantillas from './plantillas.ts';
import { construirC1, construirC2, construirC3, construirC4, construirC5, construirC6, construirC7, construirC8, construirCorreo, type ContenidoCorreo, type DatosC1, type DatosC2, type DatosC3, type DatosC6, type DatosC7, type DatosC8, type DatosPago } from './plantillas.ts';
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

// --- C1 · equipo creado (T066, FR-022, contracts/correos.md, diseno.md pieza 10) -------------------

const ENLACE_INVITACION = 'https://montca.example/inscripcio/equip/#t=Hk3AbCdEfGhIjKlMnOpQrS';
const ENLACE_GESTION = 'https://montca.example/inscripcio/gestio/#g=Zx9YwVuTsRqPoNmLkJiHgF';

const C1_JUVENIL: DatosC1 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
	codigo: '048213',
	enlaceInvitacion: ENLACE_INVITACION,
	enlaceGestion: ENLACE_GESTION,
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

const C1_INFANTIL: DatosC1 = { ...C1_JUVENIL, equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' } };

/** Lo que el programa de correo enseña en la bandeja antes de abrirlo: el `div` oculto del principio. */
/** El apóstrofo y las comillas como salen en el HTML. */
function enHtml(texto: string): string {
	return texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/** Rótulo en negrita con «:» y, en la misma línea, el valor sin negrita; en texto plano, «Rótulo: valor». */
function compruebaDato({ html, texto }: { html: string; texto: string }, rotulo: string, valor: string): void {
	assert.ok(texto.split('\n').includes(`${rotulo}: ${valor}`), `texto plano · ${rotulo}: ${valor}`);
	const linea = `<div><strong>${enHtml(rotulo)}:</strong> <span style="user-select:all;">${enHtml(valor)}</span></div>`;
	assert.ok(html.includes(linea), `html · ${linea}`);
}

/** Las celdas y líneas con datos no heredan negrita ni letra grande. */
function sinNegritaNiLetraGrandeAlrededor(html: string): void {
	assert.doesNotMatch(html, /font-size:20px/);
	assert.doesNotMatch(html, /<td style="[^"]*font-weight:700;[^"]*"><div><strong>/);
}

function vistaPreviaDelHtml(html: string): string {
	return html.match(/<div style="display:none[^>]*>([^<]*)<\/div>/)?.[1] ?? '';
}

describe('construirC1 · juvenil/sénior (al capitán)', () => {
	it('llevaNombreCategoriaEnlaceDeInvitacionCodigoYEnlaceDeGestion', () => {
		const { asunto, html, texto } = construirC1(C1_JUVENIL);
		assert.equal(asunto, 'Equip creat: Los Rayos');
		for (const cuerpo of [html, texto]) {
			assert.ok(cuerpo.includes('Los Rayos'));
			assert.ok(cuerpo.includes(textosCorreos.ca.categoria_juvenil_senior));
			assert.ok(cuerpo.includes(ENLACE_INVITACION));
			assert.ok(cuerpo.includes(ENLACE_GESTION));
		}
		assert.ok(texto.includes(textosCorreos.ca.c1_intro), 'instrucciones para compartir');
		// El HTML escapa el apóstrofo del valenciano.
		assert.ok(html.includes(textosCorreos.ca.c1_intro.replaceAll("'", '&#39;')), 'instrucciones para compartir (html)');
	});

	it('elCodigoSaleEnDosGruposDeTresEnElBloqueClave', () => {
		const { html, texto } = construirC1(C1_JUVENIL);
		assert.ok(html.includes('048 213'));
		assert.ok(texto.includes('048 213'));
		assert.ok(texto.includes(`${textosCorreos.ca.c1_codigo}: 048 213`));
	});

	it('elEnlaceDeInvitacionVaEnElBloqueClaveYElDelPanelFuera', () => {
		for (const datos of [C1_JUVENIL, C1_INFANTIL]) {
			for (const idioma of ['ca', 'es'] as const) {
				const { html, texto } = construirC1({ ...datos, idioma });
				const rotulo = textosCorreos[idioma].c1_enlace_invitacion;

				// El bloque clave es la única celda con fondo Herba clara.
				const bloque = /background-color:#dff3d7[^>]*>(.*?)<\/td>/.exec(html)?.[1] ?? '';
				assert.ok(bloque.includes('048 213'));
				assert.ok(bloque.includes(`<strong>${rotulo.replaceAll("'", '&#39;')}:</strong>`));
				assert.match(bloque, new RegExp(`<a href="${ENLACE_INVITACION}"[^>]*>${ENLACE_INVITACION}</a>`));
				assert.ok(!bloque.includes(ENLACE_GESTION), 'el panel es privado: no va con lo que se comparte');

				// En texto plano, código y enlace seguidos, una línea por dato.
				assert.ok(texto.includes(`${textosCorreos[idioma].c1_codigo}: 048 213\n${rotulo}: ${ENLACE_INVITACION}\n\n`));
			}
		}
	});

	it('elCodigoYLosDetallesVanConElRotuloEnNegritaYElValorSin', () => {
		const correo = construirC1(C1_JUVENIL);
		compruebaDato(correo, textosCorreos.ca.c1_codigo, '048 213');
		compruebaDato(correo, textosCorreos.ca.detalle_equipo, 'Los Rayos');
		compruebaDato(correo, textosCorreos.ca.detalle_categoria, textosCorreos.ca.categoria_juvenil_senior);
		sinNegritaNiLetraGrandeAlrededor(correo.html);
	});

	it('noTieneBotonPrincipalYNiAvisaDeQueElCapitanNoEstaInscrito', () => {
		const { html, texto } = construirC1(C1_JUVENIL);
		assert.ok(!html.includes('data-boton'), 'solo enlaces de texto, ningún botón (pieza 10)');
		assert.ok(!texto.includes(textosCorreos.ca.c1_aviso_capitan_no_inscrito));
		assert.ok(!texto.includes(textosCorreos.ca.boton_inscribir_capitan));
	});

	it('avisaDeQueElPanelEsPrivadoYQueElPagoLlegaEnOtroCorreo', () => {
		const { html, texto } = construirC1(C1_JUVENIL);
		assert.ok(texto.includes(textosCorreos.ca.c1_aviso_panel));
		assert.ok(texto.includes(textosCorreos.ca.c1_aviso_pago));
		assert.ok(html.includes(textosCorreos.ca.titulo_aviso));
	});

	it('enCastellano_usaElDiccionarioEnEspanol', () => {
		const { asunto, html, texto } = construirC1({ ...C1_JUVENIL, idioma: 'es' });
		assert.equal(asunto, 'Equipo creado: Los Rayos');
		assert.match(html, /<html lang="es">/);
		assert.ok(texto.includes(textosCorreos.es.categoria_juvenil_senior));
		assert.ok(texto.includes(textosCorreos.es.c1_intro));
		assert.ok(texto.includes(`${textosCorreos.es.c1_codigo}: 048 213`));
		assert.ok(html.includes('https://montca.example/es/privacitat'));
	});
});

describe('construirC1 · infantil/cadete (al tutor)', () => {
	it('avisaDeQueElCapitanAunNoEstaInscritoYOfreceElEnlaceParaInscribirlo', () => {
		const { html, texto } = construirC1(C1_INFANTIL);
		for (const cuerpo of [html, texto]) {
			assert.ok(cuerpo.includes(textosCorreos.ca.c1_aviso_capitan_no_inscrito));
			assert.ok(cuerpo.includes(textosCorreos.ca.boton_inscribir_capitan));
			assert.ok(cuerpo.includes(textosCorreos.ca.categoria_infantil_cadet));
		}
		assert.equal(html.match(/data-boton="principal"/g)?.length, 1, 'una sola acción principal');
		// El tutor inscribe al capitán con el mismo formulario que el resto: el enlace de invitación.
		assert.match(html, new RegExp(`<a href="${ENLACE_INVITACION}" data-boton="principal"`));
	});

	it('tambienLlevaCodigoEnlaceDeInvitacionYEnlaceDeGestion', () => {
		const { html, texto } = construirC1(C1_INFANTIL);
		for (const cuerpo of [html, texto]) {
			assert.ok(cuerpo.includes('048 213'));
			assert.ok(cuerpo.includes(ENLACE_INVITACION));
			assert.ok(cuerpo.includes(ENLACE_GESTION));
		}
		assert.ok(texto.includes(textosCorreos.ca.c1_aviso_panel));
	});

	it('enCastellano_usaElDiccionarioEnEspanol', () => {
		const { asunto, texto } = construirC1({ ...C1_INFANTIL, idioma: 'es' });
		assert.equal(asunto, 'Equipo creado: Els Xicotets');
		assert.ok(texto.includes(textosCorreos.es.c1_aviso_capitan_no_inscrito));
		assert.ok(texto.includes(textosCorreos.es.boton_inscribir_capitan));
	});
});

describe('construirC1 · reglas de seguridad y de contenido', () => {
	const VARIANTES: [string, DatosC1][] = [
		['juvenil ca', C1_JUVENIL],
		['juvenil es', { ...C1_JUVENIL, idioma: 'es' }],
		['infantil ca', C1_INFANTIL],
		['infantil es', { ...C1_INFANTIL, idioma: 'es' }],
	];

	for (const [nombre, datos] of VARIANTES) {
		it(`elCodigoNuncaEstaEnElAsuntoNiEnLaVistaPrevia · ${nombre}`, () => {
			const { asunto, html } = construirC1(datos);
			const vistaPrevia = vistaPreviaDelHtml(html);
			assert.notEqual(vistaPrevia, '', 'C1 lleva vista previa');
			for (const lugar of [asunto, vistaPrevia]) {
				assert.ok(!lugar.replace(/\D/g, '').includes('048213'), lugar);
			}
		});

		it(`losEnlacesSonAbsolutosYLlevanElTokenEnElFragmento · ${nombre}`, () => {
			const { html, texto } = construirC1(datos);
			const enlaces = [...html.matchAll(/href="(https?:\/\/[^"]+\/inscripcio\/[^"]+)"/g)].map((coincidencia) => coincidencia[1]);
			assert.ok(enlaces.length >= 2, 'invitación y gestión');
			for (const enlace of enlaces) {
				assert.match(enlace, /^https:\/\/montca\.example\/inscripcio\/(equip|gestio)\/#[tg]=[\w-]{22}$/);
			}
			// Sin el fragmento el enlace no llevaría a ninguna parte: el texto plano tampoco lo pierde.
			assert.match(texto, /\/inscripcio\/equip\/#t=[\w-]{22}/);
			assert.match(texto, /\/inscripcio\/gestio\/#g=[\w-]{22}/);
		});

		it(`nuncaUnaFechaLimiteDePago · ${nombre}`, () => {
			const { html, texto } = construirC1(datos);
			for (const cuerpo of [html, texto]) {
				assert.ok(!/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/.test(cuerpo.replace(/https?:\/\/\S+/g, '')), 'sin fechas');
				assert.ok(!/(data|fecha|plazo|termini)\s+l[ií]mit/i.test(cuerpo));
			}
		});
	}

	it('escapaElNombreDelEquipoEnElHtmlPeroNoEnElTextoPlano', () => {
		const { html, texto } = construirC1({ ...C1_JUVENIL, equipo: { nombre: '<b>Los</b> "Rayos" & Co', categoria: 'juvenil-senior' } });
		assert.ok(!html.includes('<b>Los</b>'));
		assert.ok(html.includes('&lt;b&gt;Los&lt;/b&gt; &quot;Rayos&quot; &amp; Co'));
		assert.ok(texto.includes('<b>Los</b> "Rayos" & Co'));
	});

	it('conUnaCategoriaDesconocida_noInventaUnNombreYFalla', () => {
		assert.throws(() => construirC1({ ...C1_JUVENIL, equipo: { nombre: 'X', categoria: 'veterano' } }), /categor/i);
	});

	it('unEnlaceRelativoSeRechaza', () => {
		assert.throws(() => construirC1({ ...C1_JUVENIL, enlaceInvitacion: '/inscripcio/equip/#t=ABC' }), /enlace/i);
	});

	it('laVistaPreviaLlevaElNombreDelEquipoEnLosDosIdiomas_yEsLaAprobada', () => {
		const ca = vistaPreviaDelHtml(construirC1(C1_JUVENIL).html).replaceAll('&#39;', "'");
		assert.equal(ca, "L'equip Los Rayos ja està creat. Ací té l'enllaç i el codi per a convidar la resta de jugadors.");
		const es = vistaPreviaDelHtml(construirC1({ ...C1_JUVENIL, idioma: 'es' }).html);
		assert.equal(es, 'El equipo Los Rayos ya está creado. Aquí tiene el enlace y el código para invitar al resto de jugadores.');
	});

	it('elRecordatorioDelPagoSoloVaEnJuvenilSenior_yEsElAprobado', () => {
		assert.equal(textosCorreos.ca.c1_aviso_pago, "Com que vosté també s'ha inscrit com a jugador, rebrà un altre correu amb les dades per a pagar la seua inscripció.");
		assert.equal(textosCorreos.es.c1_aviso_pago, 'Como usted también se ha inscrito como jugador, recibirá otro correo con los datos para pagar su inscripción.');
		for (const idioma of ['ca', 'es'] as const) {
			assert.ok(construirC1({ ...C1_JUVENIL, idioma }).texto.includes(textosCorreos[idioma].c1_aviso_pago));
			assert.ok(!construirC1({ ...C1_INFANTIL, idioma }).texto.includes(textosCorreos[idioma].c1_aviso_pago));
		}
	});
});

// --- C2 · código de verificación del tutor (T109) -----------------------------------------------

const C2: DatosC2 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Els Xicotets' },
	codigo: '048213',
	enlaceReanudacion: 'https://montca.example/inscripcio/verificar/#v=TokenReanudacion00001',
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

describe('construirC2 · código de verificación (contracts/correos.md, diseno.md pieza 10)', () => {
	it('llevaElTituloElCodigoEnDosGruposYElEnlaceDeReanudacionSinBoton', () => {
		for (const idioma of ['ca', 'es'] as const) {
			const { asunto, texto, html } = construirC2({ ...C2, idioma });
			const textos = textosCorreos[idioma];
			assert.equal(asunto, textos.titulo_c2);
			for (const salida of [texto, html]) {
				assert.ok(salida.includes('048 213'), idioma);
				assert.ok(salida.includes(C2.enlaceReanudacion), idioma);
				assert.ok(salida.includes(textos.c2_enlace_verificacion), idioma);
			}
			assert.ok(!html.includes('data-boton="principal"'), 'C2 no tiene acción principal, solo el enlace de texto');
		}
	});

	it('avisaDeQueCaducaEn30MinutosYDeQueSinElCodigoNoSeInscribeANadie', () => {
		assert.equal(
			textosCorreos.ca.c2_aviso,
			"El codi caduca en 30 minuts. Si vosté no ha emplenat cap inscripció, pot ignorar aquest correu: sense aquest codi no s'inscriu ningú.",
		);
		assert.equal(
			textosCorreos.es.c2_aviso,
			'El código caduca en 30 minutos. Si usted no ha rellenado ninguna inscripción, puede ignorar este correo: sin este código no se inscribe a nadie.',
		);
		assert.equal(textosCorreos.ca.c2_enlace_verificacion, 'Tornar a la verificació');
		assert.equal(textosCorreos.es.c2_enlace_verificacion, 'Volver a la verificación');
		for (const idioma of ['ca', 'es'] as const) {
			assert.ok(construirC2({ ...C2, idioma }).texto.includes(textosCorreos[idioma].c2_aviso));
		}
	});

	it('elCodigoNoVaEnElAsuntoNiEnLaVistaPrevia_queEsElAviso', () => {
		// Sin vista previa propia, los programas de correo enseñan el principio del cuerpo, donde está el código.
		for (const idioma of ['ca', 'es'] as const) {
			const { asunto, texto, html } = construirC2({ ...C2, idioma });
			const aviso = textosCorreos[idioma].c2_aviso;
			const vistaPrevia = vistaPreviaDelHtml(html).replaceAll('&#39;', "'");
			assert.equal(vistaPrevia, aviso, idioma);
			assert.ok(html.indexOf('display:none') < html.indexOf('<table'), 'la vista previa va al principio del cuerpo');
			// Lo que un programa lee para la bandeja: todo el texto del cuerpo en orden, también el oculto.
			const principioDelHtml = html.slice(html.indexOf('<body')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200);
			for (const lugar of [asunto, vistaPrevia, principioDelHtml, texto.slice(0, 200)]) {
				assert.doesNotMatch(lugar, /048\s?213/, `${idioma}: ${lugar}`);
			}
			assert.ok(texto.indexOf(aviso) < texto.indexOf('048 213'), 'en texto plano, el aviso antes del código');
			assert.equal(texto.split(aviso).length, 2, 'el aviso sale una sola vez en el texto plano');
		}
	});

	it('noLlevaElNombreDelMenorNiNingunOtroDatoSuyoAunqueSeLeCuelen', () => {
		// El correo del tutor está escrito a mano y puede estar equivocado: C2 no dice nada del menor.
		const conMenor = {
			...C2,
			menor: { nombre: 'Xènia Provamenor Inventada', fechaNacimiento: '2013-04-05' },
			nombreMenor: 'Xènia Provamenor Inventada',
		} as DatosC2;
		for (const idioma of ['ca', 'es'] as const) {
			const { asunto, texto, html } = construirC2({ ...conMenor, idioma });
			for (const salida of [asunto, texto, html]) {
				assert.doesNotMatch(salida, /Provamenor|Xènia|2013-04-05|05\/04\/2013/, idioma);
			}
		}
	});

	it('elCodigoSinRotuloSigueEnGrande', () => {
		assert.match(construirC2(C2).html, /<div style="font-size:20px;font-weight:700;">048 213<\/div>/);
	});

	it('rechazaUnEnlaceRelativo', () => {
		assert.throws(() => construirC2({ ...C2, enlaceReanudacion: '/inscripcio/verificar/#v=abc' }), /enlace/i);
	});
});

// --- C4 y C5 · cómo pagar (T140, FR-057 a FR-059) -----------------------------------------------

/** Inventado y a la vista de que no es real: el de Montca no está en el repositorio (FR-060). */
const IBAN_DE_PRUEBA = 'ES00 PRUEBA NO REAL 0000';

const PAGO: DatosPago = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Los Rayos' },
	jugador: { nombre: 'Marta García' },
	importeCentimos: 1000,
	iban: IBAN_DE_PRUEBA,
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

const AVISO_DE_VALIDEZ = {
	ca: 'La plaça només és vàlida quan Montca confirma el pagament. Quan el confirme, rebrà un correu.',
	es: 'La plaza solo es válida cuando Montca confirma el pago. Cuando lo confirme, recibirá un correo.',
};

const DATOS_DEL_PAGO = {
	ca: { metodo: ['Mètode', 'Transferència bancària'], importe: 'Import', concepto: 'Concepte' },
	es: { metodo: ['Método', 'Transferencia bancaria'], importe: 'Importe', concepto: 'Concepto' },
};

for (const [tipo, construir] of [['C4', construirC4], ['C5', construirC5]] as const) {
	describe(`construir${tipo} · cómo pagar (contracts/correos.md, diseno.md pieza 10)`, () => {
		for (const idioma of ['ca', 'es'] as const) {
			it(`llevaImporteMetodoIbanYConceptoExacto_cadaDatoEnUnaLineaConSuRotulo · ${idioma}`, () => {
				const correo = construir({ ...PAGO, idioma });
				const rotulos = DATOS_DEL_PAGO[idioma];
				assert.equal(correo.asunto, textosCorreos[idioma].titulo_c4_c5);
				compruebaDato(correo, rotulos.metodo[0], rotulos.metodo[1]);
				compruebaDato(correo, rotulos.importe, '10 €');
				compruebaDato(correo, 'IBAN', IBAN_DE_PRUEBA);
				compruebaDato(correo, rotulos.concepto, 'Los Rayos - Marta García');
				sinNegritaNiLetraGrandeAlrededor(correo.html);
				assert.ok(!correo.html.includes('data-boton'), 'C4 y C5 no tienen acción principal');
			});

			it(`avisaDeQueLaPlazaValeCuandoMontcaConfirmaElPagoYDeQueLlegaraUnCorreo · ${idioma}`, () => {
				assert.ok(construir({ ...PAGO, idioma }).texto.includes(AVISO_DE_VALIDEZ[idioma]));
			});
		}

		it('elImporteSaleDeLosCentimosQueSeLePasan', () => {
			assert.ok(construir({ ...PAGO, importeCentimos: 1250 }).texto.split('\n').includes('Import: 12,50 €'));
			assert.ok(construir({ ...PAGO, importeCentimos: 1200 }).texto.split('\n').includes('Import: 12 €'));
		});

		it('elConceptoUsaLosNombresTalCualEstan_escapadosEnElHtml', () => {
			const { texto, html } = construir({ ...PAGO, equipo: { nombre: 'Els "Llamps" & Co' }, jugador: { nombre: "Pau d'Alòs" } });
			assert.ok(texto.split('\n').includes(`Concepte: Els "Llamps" & Co - Pau d'Alòs`));
			assert.ok(html.includes('Els &quot;Llamps&quot; &amp; Co - Pau d&#39;Alòs'));
		});

		it('sinIbanOSinImporteNoSeConstruye_yElMensajeNoRepiteElIban', () => {
			for (const iban of ['', '   ']) {
				assert.throws(() => construir({ ...PAGO, iban }), /IBAN/);
			}
			for (const importeCentimos of [0, -100, 10.5, Number.NaN]) {
				assert.throws(
					() => construir({ ...PAGO, importeCentimos }),
					(error: Error) => /importe/i.test(error.message) && !error.message.includes(IBAN_DE_PRUEBA),
				);
			}
		});

		it('elAsuntoYLaVistaPreviaNoLlevanNiElIbanNiElNombreDelJugador', () => {
			const { asunto, html } = construir(PAGO);
			for (const lugar of [asunto, vistaPreviaDelHtml(html)]) {
				assert.ok(!lugar.includes('PRUEBA') && !lugar.includes('Marta'), lugar);
			}
		});
	});
}

describe('C4 y C5 · el motivo del pie los distingue', () => {
	it('c4AlJugadorYC5AlTutorTrasVerificar', () => {
		const motivo = (clave: 'pie_motivo_c4' | 'pie_motivo_c5') => rellenar(textosCorreos.es[clave], { equipo: 'Los Rayos' });
		assert.ok(construirC4({ ...PAGO, idioma: 'es' }).texto.includes(motivo('pie_motivo_c4')));
		assert.ok(construirC5({ ...PAGO, idioma: 'es' }).texto.includes(motivo('pie_motivo_c5')));
	});
});

// --- C3 · recordatorio a las 24 h (T125, FR-049) -------------------------------------------------

const C3: DatosC3 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Els Xicotets' },
	menor: { nombre: 'Xènia Provamenor Inventada' },
	enlaceReanudacion: 'https://montca.example/inscripcio/verificar/#v=TokenReanudacion00001',
	borradoEn: new Date('2026-12-04T17:30:00Z'),
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

const AVISO_DE_BORRADO = {
	ca: "Si no verifica el seu correu abans d'aquesta hora, esborrarem la inscripció i totes les dades que va enviar.",
	es: 'Si no verifica su correo antes de esa hora, borraremos la inscripción y todos los datos que envió.',
};

/** El instante del borrado en la hora de Madrid, con la zona escrita. */
const BORRADO = { ca: '4 de desembre del 2026, a les 18:30 CET', es: '4 de diciembre de 2026 a las 18:30 CET' };

describe('construirC3 · recordatorio de verificación (contracts/correos.md, diseno.md pieza 10)', () => {
	for (const idioma of ['ca', 'es'] as const) {
		it(`llevaElEnlaceDeReanudacionComoBoton_laHoraDelBorradoConZonaYElAvisoDelBorrado · ${idioma}`, () => {
			const { asunto, texto, html } = construirC3({ ...C3, idioma });
			const textos = textosCorreos[idioma];
			assert.equal(asunto, textos.titulo_c3);
			compruebaDato({ texto, html }, idioma === 'ca' ? 'Esborrat previst' : 'Borrado previsto', BORRADO[idioma]);
			compruebaDato({ texto, html }, textos.detalle_equipo, 'Els Xicotets');
			compruebaDato({ texto, html }, textos.detalle_menor, 'Xènia Provamenor Inventada');
			sinNegritaNiLetraGrandeAlrededor(html);
			assert.ok(texto.includes(AVISO_DE_BORRADO[idioma]));
			assert.match(html, new RegExp(`<a href="${C3.enlaceReanudacion}" data-boton="principal"`));
			assert.ok(texto.includes(`${textos.boton_verificar_ahora}\n${C3.enlaceReanudacion}`));
			assert.ok(texto.includes(rellenar(textos.pie_motivo_c3, { equipo: 'Els Xicotets' })));
		});

		it(`nadaDelMenorEnElAsuntoNiEnLaVistaPrevia_peroSiEnElCuerpo · ${idioma}`, () => {
			const { asunto, texto, html } = construirC3({ ...C3, idioma });
			const vistaPrevia = vistaPreviaDelHtml(html).replaceAll('&#39;', "'");
			assert.equal(vistaPrevia, AVISO_DE_BORRADO[idioma]);
			// Lo que un programa lee para la bandeja: el principio del cuerpo, también lo oculto.
			const principioDelHtml = html.slice(html.indexOf('<body')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200);
			for (const lugar of [asunto, vistaPrevia, principioDelHtml, texto.slice(0, 200)]) {
				assert.doesNotMatch(lugar, /Xènia|Provamenor/, lugar);
			}
			assert.ok(texto.includes(`${textosCorreos[idioma].detalle_menor}: Xènia Provamenor Inventada`), 'el tutor sabe de quién es');
		});
	}

	it('laHoraEsLaDeMadridTambienEnVerano', () => {
		assert.ok(construirC3({ ...C3, idioma: 'es', borradoEn: new Date('2027-07-01T16:30:00Z') }).texto.includes('1 de julio de 2027 a las 18:30 CEST'));
	});

	it('rechazaUnEnlaceRelativoYUnaFechaQueNoEsValida', () => {
		assert.throws(() => construirC3({ ...C3, enlaceReanudacion: '/inscripcio/verificar/#v=abc' }), /enlace/i);
		assert.throws(() => construirC3({ ...C3, borradoEn: new Date('ayer') }), /C3/);
	});
});

// --- C6 · justificante del menor (T157, FR-061) --------------------------------------------------

/** Como las guarda `registro_autorizacion`: el texto que vio el tutor y si marcó la casilla. */
const AUTORIZACIONES_DEL_TUTOR = [
	{ texto: 'Declare que soc el pare, la mare o el tutor legal del menor.', aceptada: true },
	{ texto: "Autoritze el menor a participar en el torneig i n'accepte les normes.", aceptada: true },
	{ texto: "Autoritze a fer fotografies i vídeos en què aparega l'infant.", aceptada: false },
	{ texto: 'Vull rebre informació sobre futures activitats.', aceptada: false },
];

const C6: DatosC6 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Els Xicotets', categoria: 'infantil-cadet' },
	menor: { nombre: 'Xènia Provamenor Inventada', fechaNacimiento: '2013-04-05' },
	correoVerificado: 'tutora.provamenor@example.test',
	autorizadoEn: new Date('2026-12-04T17:30:00Z'),
	versionPrivacidad: 'privacidad-v1',
	autorizaciones: AUTORIZACIONES_DEL_TUTOR,
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

/** Como la escribe `Intl`: en valenciano, con el apóstrofo tipográfico. */
const NACIMIENTO = { ca: '5 d’abril del 2013', es: '5 de abril de 2013' };
const ROTULOS_C6 = {
	ca: ['Naixement', "Data i hora de l'autorització", 'Correu verificat', 'Versió de la política de privacitat'],
	es: ['Nacimiento', 'Fecha y hora de la autorización', 'Correo verificado', 'Versión de la política de privacidad'],
};
/** Nada de esto puede verse en la bandeja antes de abrir el correo. */
const DATOS_DEL_MENOR = /Xènia|Provamenor|provamenor|2013|abril/;

function principioDelHtml(html: string): string {
	return html.slice(html.indexOf('<body')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200);
}

describe('construirC6 · justificante al tutor (contracts/correos.md, diseno.md pieza 10)', () => {
	for (const idioma of ['ca', 'es'] as const) {
		const textos = textosCorreos[idioma];

		it(`llevaElMenorElEquipoLaFechaConZonaElCorreoVerificadoYLaVersionDeLaPolitica · ${idioma}`, () => {
			const { texto, html } = construirC6({ ...C6, idioma });
			for (const dato of [
				`${textos.detalle_menor}: Xènia Provamenor Inventada`,
				`${textos.detalle_equipo}: Els Xicotets`,
				`${textos.detalle_categoria}: ${textos.categoria_infantil_cadet}`,
				BORRADO[idioma],
				'tutora.provamenor@example.test',
				'privacidad-v1',
			]) {
				assert.ok(texto.includes(dato), `falta «${dato}»`);
			}
			assert.ok(texto.includes(NACIMIENTO[idioma]), `falta la fecha de nacimiento ${NACIMIENTO[idioma]}`);
			// Cada dato con su rótulo, con las palabras aprobadas.
			const [nacimiento, autorizado, correo, version] = ROTULOS_C6[idioma];
			for (const linea of [
				`${nacimiento}: ${NACIMIENTO[idioma]}`,
				`${autorizado}: ${BORRADO[idioma]}`,
				`${correo}: tutora.provamenor@example.test`,
				`${version}: privacidad-v1`,
			]) {
				assert.ok(texto.includes(`${linea}`), `falta «${linea}»`);
			}
			for (const dato of ['Xènia Provamenor Inventada', 'Els Xicotets', BORRADO[idioma], 'tutora.provamenor@example.test', 'privacidad-v1']) {
				assert.ok(html.includes(dato), `falta «${dato}» (html)`);
			}
		});

		it(`cadaDatoDelJustificanteVaConElRotuloEnNegritaYElValorSin · ${idioma}`, () => {
			const correo = construirC6({ ...C6, idioma });
			const [nacimiento, autorizado, correoVerificado, version] = ROTULOS_C6[idioma];
			compruebaDato(correo, textos.detalle_equipo, 'Els Xicotets');
			compruebaDato(correo, textos.detalle_categoria, textos.categoria_infantil_cadet);
			compruebaDato(correo, textos.detalle_menor, 'Xènia Provamenor Inventada');
			compruebaDato(correo, nacimiento, NACIMIENTO[idioma]);
			compruebaDato(correo, autorizado, BORRADO[idioma]);
			compruebaDato(correo, correoVerificado, 'tutora.provamenor@example.test');
			compruebaDato(correo, version, 'privacidad-v1');
			sinNegritaNiLetraGrandeAlrededor(correo.html);
		});

		it(`cadaAutorizacionVaConSuPalabraYSuTextoCompleto · ${idioma}`, () => {
			const { texto, html } = construirC6({ ...C6, idioma });
			for (const autorizacion of AUTORIZACIONES_DEL_TUTOR) {
				const palabra = autorizacion.aceptada ? textos.autorizacion_aceptada : textos.autorizacion_no_aceptada;
				assert.ok(texto.includes(`${palabra}: ${autorizacion.texto}\n`), `${palabra}: ${autorizacion.texto}`);
				const escapado = autorizacion.texto.replaceAll("'", '&#39;');
				assert.ok(html.includes(`<strong>${palabra}</strong>: ${escapado}`), `html · ${autorizacion.texto}`);
			}
			assert.doesNotMatch(`${texto}${html}`, /[✓✔✗✘☐☑☒]/, 'la palabra, no una marca');
			assert.ok(texto.indexOf('privacidad-v1') < texto.indexOf(AUTORIZACIONES_DEL_TUTOR[0].texto), 'las autorizaciones, tras el justificante');
		});

		it(`nadaDelMenorEnElAsuntoNiEnLaVistaPrevia · ${idioma}`, () => {
			const { asunto, texto, html } = construirC6({ ...C6, idioma });
			assert.equal(asunto, textos.titulo_c6);
			const vistaPrevia = vistaPreviaDelHtml(html).replaceAll('&#39;', "'");
			assert.equal(vistaPrevia, textos.pie_motivo_c6);
			for (const lugar of [asunto, vistaPrevia, principioDelHtml(html), texto.slice(0, 100)]) {
				assert.doesNotMatch(lugar, DATOS_DEL_MENOR, lugar);
			}
		});
	}

	it('noTieneBotonNiAvisoNiNadaDeSaludQueNoSeaElTextoDeUnaCasilla', () => {
		const conSalud = { ...C6, salud: { alergias: 'Alergia Inventada' } } as DatosC6;
		const { texto, html } = construirC6(conSalud);
		assert.doesNotMatch(`${texto}${html}`, /Alergia Inventada/);
		assert.ok(!html.includes('data-boton'));
		assert.ok(!texto.includes(textosCorreos.ca.titulo_aviso));
	});

	it('losTextosDelRegistroVanEscapadosEnElHtml', () => {
		const { html } = construirC6({ ...C6, menor: { nombre: '<b>Menor</b>', fechaNacimiento: '2013-04-05' } });
		assert.ok(!html.includes('<b>Menor</b>'));
		assert.ok(html.includes('&lt;b&gt;Menor&lt;/b&gt;'));
	});

	it('sinJustificanteCompletoNoSeConstruye', () => {
		for (const cambios of [
			{ autorizaciones: [] },
			{ autorizaciones: [{ texto: ' ', aceptada: true }] },
			{ autorizadoEn: new Date('ayer') },
			{ menor: { nombre: 'Xènia', fechaNacimiento: 'ayer' } },
			{ correoVerificado: '' },
			{ versionPrivacidad: '' },
		]) {
			assert.throws(() => construirC6({ ...C6, ...cambios }), /C6/, JSON.stringify(cambios));
		}
	});
});

// --- C7 · confirmación al adulto (T160, FR-062) --------------------------------------------------

/** Los títulos cortos de `textos-inscripciones.ts`, en el orden del formulario. */
const TITULOS_ADULTO = {
	ca: ['Normes i condicions', "Declaració d'aptitud", 'Protecció de dades', "Drets d'imatge", 'Informació sobre futures activitats'],
	es: ['Normas y condiciones', 'Declaración de aptitud', 'Protección de datos', 'Derechos de imagen', 'Información sobre futuras actividades'],
};

const C7: DatosC7 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Los Rayos', categoria: 'juvenil-senior' },
	celebracion: { fechas: 'els dies 27 de desembre de 2026 i 3 de gener de 2027', lugar: 'el Poliesportiu Municipal de Cocentaina' },
	consentimientos: [
		{ casilla: 'normas', aceptada: true },
		{ casilla: 'aptitud', aceptada: true },
		{ casilla: 'proteccion_datos', aceptada: true },
		{ casilla: 'imagen', aceptada: false },
		{ casilla: 'info_actividades', aceptada: true },
	],
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

describe('construirC7 · confirmación al jugador adulto (contracts/correos.md, diseno.md pieza 10)', () => {
	for (const idioma of ['ca', 'es'] as const) {
		it(`llevaEquipoCategoriaFechasYLugar · ${idioma}`, () => {
			const { asunto, texto, html } = construirC7({ ...C7, idioma });
			const textos = textosCorreos[idioma];
			assert.equal(asunto, textos.titulo_c7);
			for (const dato of [
				`${textos.detalle_equipo}: Los Rayos`,
				`${textos.detalle_categoria}: ${textos.categoria_juvenil_senior}`,
				C7.celebracion.fechas,
				`${textos.detalle_lugar}: ${C7.celebracion.lugar}`,
			]) {
				assert.ok(texto.includes(dato), `falta «${dato}»`);
			}
			assert.ok(html.includes(C7.celebracion.fechas) && html.includes(C7.celebracion.lugar));
			assert.ok(texto.includes(textos.pie_motivo_c7));
		});

		it(`cadaDatoVaConElRotuloEnNegritaYElValorSin · ${idioma}`, () => {
			const correo = construirC7({ ...C7, idioma });
			const textos = textosCorreos[idioma];
			compruebaDato(correo, textos.detalle_equipo, 'Los Rayos');
			compruebaDato(correo, textos.detalle_categoria, textos.categoria_juvenil_senior);
			compruebaDato(correo, textos.detalle_fechas, C7.celebracion.fechas);
			compruebaDato(correo, textos.detalle_lugar, C7.celebracion.lugar);
			sinNegritaNiLetraGrandeAlrededor(correo.html);
		});

		it(`resumeConLosTitulosCortos_yLasOpcionalesSoloSiSeMarcaron · ${idioma}`, () => {
			const { texto, html } = construirC7({ ...C7, idioma });
			const palabra = textosCorreos[idioma].autorizacion_aceptada;
			const [normas, aptitud, datos, imagen, actividades] = TITULOS_ADULTO[idioma];
			for (const titulo of [normas, aptitud, datos, actividades]) {
				assert.ok(texto.includes(`${palabra}: ${titulo}
`), titulo);
				assert.ok(html.includes(`<strong>${palabra}</strong>: ${titulo.replaceAll("'", '&#39;')}`), `html · ${titulo}`);
			}
			assert.ok(!texto.includes(imagen), 'la opcional sin marcar no sale');
			assert.ok(!texto.includes(textosCorreos[idioma].autorizacion_no_aceptada));

			const todas = construirC7({ ...C7, idioma, consentimientos: C7.consentimientos.map((c) => ({ ...c, aceptada: true })) });
			assert.ok(todas.texto.includes(`${palabra}: ${imagen}
`), 'marcada, sí sale');
		});

		it(`lasFechasVanConSuRotulo · ${idioma}`, () => {
			const rotulo = idioma === 'ca' ? 'Dates' : 'Fechas';
			assert.ok(construirC7({ ...C7, idioma }).texto.includes(`${rotulo}: ${C7.celebracion.fechas}`));
		});
	}

	it('sinNadaAceptadoOSinFechasNoSeConstruye', () => {
		for (const cambios of [
			{ consentimientos: [] },
			{ consentimientos: [{ casilla: 'normas', aceptada: false }] },
			// Una casilla sin título no sale como código suelto.
			{ consentimientos: [{ casilla: 'otra', aceptada: true }] },
			{ celebracion: { fechas: '', lugar: 'x' } },
			{ celebracion: { fechas: 'x', lugar: ' ' } },
		]) {
			assert.throws(() => construirC7({ ...C7, ...cambios }), /C7/, JSON.stringify(cambios));
		}
	});
});

// --- Ninguna fecha límite de pago (FR-059) -------------------------------------------------------

const HABLA_DEL_PAGO = /pagar|pago|pagament|pague|transfer/i;
const FECHA_O_PLAZO =
	/antes del?\s|abans d|hasta el|fins (al|el)|l[ií]mit|plazo|termini|venc|venç|m[àá]xim|\d{1,2}\/\d{1,2}|\b(gener|febrer|març|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre|enero|febrero|marzo|mayo|junio|julio|agosto|septiembre|noviembre|diciembre)\b|\d+\s*(h\b|hor|d[ií]as?\b|di(es|a)\b)/i;

/** Todas las cadenas de un diccionario, estén a la profundidad que estén. */
function cadenas(valor: unknown): string[] {
	if (typeof valor === 'string') {
		return [valor];
	}
	return typeof valor === 'object' && valor !== null ? Object.values(valor).flatMap(cadenas) : [];
}

describe('FR-059 · ninguna fecha límite de pago', () => {
	it('enNingunDiccionarioDeLasInscripciones', async () => {
		const raiz = fileURLToPath(new URL('../../../../', import.meta.url));
		const archivos = listarArchivosDeTextos(raiz).filter((archivo) => !archivo.endsWith('.test.ts'));
		assert.ok(archivos.length >= 3, 'se recorren los diccionarios de verdad');
		for (const archivo of archivos) {
			const modulo = await import(pathToFileURL(archivo).href);
			for (const cadena of cadenas({ ...modulo })) {
				assert.ok(!/(data|fecha) l[ií]mit|termini de pagament|plazo de pago/i.test(cadena), `${archivo}: ${cadena}`);
				// Frase a frase: el plazo de 48 h de la verificación no es un plazo de pago.
				for (const frase of cadena.split(/(?<=[.!?])\s+/).filter((trozo) => HABLA_DEL_PAGO.test(trozo))) {
					assert.doesNotMatch(frase, FECHA_O_PLAZO, `${archivo}: ${frase}`);
				}
			}
		}
	});

	// Una plantilla nueva sin su muestra aquí hace fallar la prueba: ninguna se queda sin mirar.
	const MUESTRAS: Record<string, (idioma: 'ca' | 'es') => { asunto: string; texto: string; html: string }> = {
		construirC1: (idioma) => construirC1({ ...C1_JUVENIL, idioma }),
		construirC2: (idioma) => construirC2({ ...C2, idioma }),
		construirC3: (idioma) => construirC3({ ...C3, idioma }),
		construirC4: (idioma) => construirC4({ ...PAGO, idioma }),
		construirC5: (idioma) => construirC5({ ...PAGO, idioma }),
		construirC6: (idioma) => construirC6({ ...C6, idioma }),
		construirC7: (idioma) => construirC7({ ...C7, idioma }),
		construirC8: (idioma) => construirC8({ ...C8, idioma }),
	};

	it('hayUnaMuestraDeCadaPlantilla', () => {
		const exportadas = Object.keys(plantillas).filter((nombre) => /^construirC\d$/.test(nombre));
		assert.deepEqual(Object.keys(MUESTRAS).sort(), exportadas.sort());
	});

	it('enNingunaPlantilla', () => {
		for (const [nombre, construir] of Object.entries(MUESTRAS)) {
			for (const idioma of ['ca', 'es'] as const) {
				const { asunto, texto } = construir(idioma);
				for (const frase of `${asunto}\n${texto}`.replace(/https?:\/\/\S+/g, '').split(/\n|(?<=[.!?])\s+/)) {
					assert.doesNotMatch(frase, /(data|fecha|termini|plazo)\s+(de\s+|l[ií]mit)/i, `${nombre} ${idioma}: ${frase}`);
					if (HABLA_DEL_PAGO.test(frase)) {
						assert.doesNotMatch(frase, FECHA_O_PLAZO, `${nombre} ${idioma}: ${frase}`);
					}
				}
			}
		}
	});

	it('losCorreosDePagoNoLlevanNingunaFecha', () => {
		for (const nombre of ['construirC4', 'construirC5']) {
			for (const idioma of ['ca', 'es'] as const) {
				const { texto } = MUESTRAS[nombre](idioma);
				assert.doesNotMatch(texto.replace(/https?:\/\/\S+/g, ''), FECHA_O_PLAZO, `${nombre} ${idioma}`);
			}
		}
	});
});

// --- C8 · enlace del panel (T187, US20 crit. 8, FR-075) ------------------------------------------

const C8: DatosC8 = {
	idioma: 'ca',
	evento: 'Torneig de Nadal',
	equipo: { nombre: 'Els Xicotets' },
	enlaceGestion: ENLACE_GESTION,
	urlBase: 'https://montca.example',
	responderA: 'contacto@montca.example',
};

describe('construirC8 · enlace del panel del equipo (contracts/correos.md, diseno.md pieza 10)', () => {
	for (const idioma of ['ca', 'es'] as const) {
		it(`elBotonAbreElPanel_conElAvisoDePrivadoYElMotivo · ${idioma}`, () => {
			const { asunto, texto, html } = construirC8({ ...C8, idioma });
			const textos = textosCorreos[idioma];
			assert.equal(asunto, textos.titulo_c8);
			compruebaDato({ texto, html }, textos.detalle_equipo, 'Els Xicotets');
			assert.match(html, new RegExp(`<a href="${ENLACE_GESTION}" data-boton="principal"`));
			assert.ok(texto.includes(`${textos.boton_abrir_panel}
${ENLACE_GESTION}`));
			assert.ok(texto.includes(textos.c1_aviso_panel));
			assert.ok(texto.includes(rellenar(textos.pie_motivo_c8, { equipo: 'Els Xicotets' })));
		});

		it(`nadaPrivadoEnElAsuntoNiEnLaVistaPrevia_niElEnlaceDeInvitacionNiElCodigo · ${idioma}`, () => {
			const { asunto, texto, html } = construirC8({ ...C8, idioma });
			const vistaPrevia = vistaPreviaDelHtml(html).replaceAll('&#39;', "'");
			assert.equal(vistaPrevia, textosCorreos[idioma].c1_aviso_panel);
			assert.doesNotMatch(`${asunto} ${vistaPrevia}`, /Xicotets|#g=/);
			assert.doesNotMatch(`${texto} ${html}`, /#t=|\d{3} \d{3}/);
		});
	}

	it('rechazaUnEnlaceRelativo', () => {
		assert.throws(() => construirC8({ ...C8, enlaceGestion: '/inscripcio/gestio/#g=abc' }), /enlace/i);
	});
});

describe('aviso de borrado a los webmasters (T181, FR-081, FR-085, diseno.md pieza 10)', () => {
	const DATOS = {
		tipo: 'inscripciones' as const,
		evento: 'Torneig de Nadal',
		desde: new Date('2027-04-02T22:00:00Z'),
		urlBase: 'https://montca.example/',
		responderA: 'contacto@montca.example',
	};

	it('diceQueSePuedeBorrar_conQueBoton_yDesdeCuandoEnHoraDeMadrid', () => {
		const { asunto, texto } = plantillas.construirAvisoBorrado(DATOS);
		assert.equal(asunto, "Ja es poden esborrar les dades d'inscripció");
		assert.ok(texto.includes("Des del 03/04/2027 es pot usar el botó «Esborrar les dades d'inscripció» del panell."));
		assert.ok(texto.includes('Obrir el panell\nhttps://montca.example/admin/'));
		assert.ok(texto.includes('Rep aquest correu perquè és webmaster de la web de Montca Actiu.'));
	});

	it('recuerdaBorrarTambienLasExportaciones', () => {
		for (const tipo of ['inscripciones', 'registros'] as const) {
			const { texto, html } = plantillas.construirAvisoBorrado({ ...DATOS, tipo });
			const aviso = "Cal esborrar també les exportacions fetes fora de la web (fulls de càlcul, llistes per a l'asseguradora…).";
			assert.ok(texto.includes(aviso));
			assert.ok(html.includes('fulls de càlcul'));
		}
	});

	it('elDeRegistrosNombraSuBoton', () => {
		const { asunto, texto } = plantillas.construirAvisoBorrado({ ...DATOS, tipo: 'registros', desde: new Date('2028-01-02T23:00:00Z') });
		assert.equal(asunto, "Ja es poden esborrar els registres d'autorització");
		assert.ok(texto.includes("Des del 03/01/2028 es pot usar el botó «Esborrar els registres d'autorització» del panell."));
	});

	it('unaFechaQueNoSeEntiende_noSeEnvia', () => {
		assert.throws(() => plantillas.construirAvisoBorrado({ ...DATOS, desde: new Date('no') }));
	});
});
