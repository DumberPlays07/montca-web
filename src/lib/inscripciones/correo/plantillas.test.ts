import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { construirC1, construirC2, construirCorreo, type ContenidoCorreo, type DatosC1, type DatosC2 } from './plantillas.ts';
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

	it('noTieneBotonPrincipalYNiAvisaDeQueElCapitanNoEstaInscrito', () => {
		const { html, texto } = construirC1(C1_JUVENIL);
		assert.ok(!html.includes('data-boton'), 'dos enlaces de texto, ningún botón (pieza 10)');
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

	it('rechazaUnEnlaceRelativo', () => {
		assert.throws(() => construirC2({ ...C2, enlaceReanudacion: '/inscripcio/verificar/#v=abc' }), /enlace/i);
	});
});
