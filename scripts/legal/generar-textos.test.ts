import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { leerTextosLegales } from '../../src/lib/inscripciones/textos-legales.ts';
import { type EntradaGenerador, generarTextosLegales } from './generar-textos.ts';

const RAIZ = new URL('../../', import.meta.url);
const ID_TORNEO = 'torneig-nadal-2026';

function leer(ruta: string): string {
	return readFileSync(new URL(ruta, RAIZ), 'utf8').replace(/\r\n/g, '\n');
}

const CONSENTIMIENTOS = leer('docs/legal/consentimientos.md');
const CAPAS = leer('docs/legal/capas-formularios.md');
const PRIVACIDAD = leer('docs/legal/privacidad.md');
const HISTORIAS = leer('docs/historias-usuario-inscripciones.md');

function entrada(cambios: Partial<EntradaGenerador> = {}): EntradaGenerador {
	return {
		consentimientos: CONSENTIMIENTOS,
		capas: CAPAS,
		privacidad: PRIVACIDAD,
		eventos: { [ID_TORNEO]: parse(leer(`src/content/eventos/${ID_TORNEO}.yaml`)) },
		publicados: {},
		contexto: undefined,
		...cambios,
	};
}

/** Cambia un texto del documento y comprueba que el cambio existía (si no, la prueba no probaría nada). */
function cambiar(documento: string, de: string, a: string): string {
	assert.ok(documento.includes(de), `el documento no contiene «${de}»`);
	return documento.replace(de, a);
}

const ESPERADAS: [id: string, codigo: string, formulario: 'tutor' | 'adulto'][] = [
	['normas-adulto-v1', 'normas', 'adulto'],
	['aptitud-adulto-v1', 'aptitud', 'adulto'],
	['proteccion-datos-adulto-v1', 'proteccion_datos', 'adulto'],
	['imagen-adulto-v2', 'imagen', 'adulto'],
	['info-actividades-v2', 'info_actividades', 'adulto'],
	['representacion-tutor-v2', 'A1', 'tutor'],
	['participacion-menor-v2', 'A2', 'tutor'],
	['proteccion-datos-menor-v2', 'A3', 'tutor'],
	['salud-menor-v2', 'A4', 'tutor'],
	['emergencias-menor-v2', 'A5', 'tutor'],
	['imagen-menor-v2', 'A6', 'tutor'],
	['info-actividades-tutor-v2', 'A7', 'tutor'],
];

const CAPAS_ESPERADAS = [
	'capa-solicitudes',
	'capa-crear-equipo-juvenil-senior',
	'capa-crear-equipo-infantil-cadet',
	'capa-inscripcion-juvenil-senior',
	'capa-inscripcion-infantil-cadet',
];

/** Líneas `- [ ] texto` de un documento, con los enlaces a la política reducidos a su texto. */
function lineasDeCasilla(documento: string): Set<string> {
	const lineas = documento
		.split('\n')
		.filter((linea) => linea.startsWith('- [ ] '))
		.map((linea) => linea.slice('- [ ] '.length).replace(/\[([^\]]+)\]\(\/privacidad\)/g, '$1'));
	return new Set(lineas);
}

describe('las casillas (prueba 1 y 2 del contrato)', () => {
	const json = generarTextosLegales(entrada());

	it('están las 12 casillas, cada una con su código, su formulario y los dos idiomas', () => {
		assert.deepEqual(Object.keys(json.casillas).sort(), ESPERADAS.map(([id]) => id).sort());
		for (const [id, codigo, formulario] of ESPERADAS) {
			const casilla = json.casillas[id];
			assert.equal(casilla.codigo, codigo, id);
			assert.equal(casilla.formulario, formulario, id);
			assert.equal(casilla.es.idTexto, id);
			assert.equal(casilla.ca.idTexto, `${id}-ca`);
		}
	});

	it('la obligatoriedad es la de consentimientos.md: A4 solo si hay datos de salud, imagen e info opcionales', () => {
		const obligatoria = (id: string) => json.casillas[id].obligatoria;
		assert.equal(obligatoria('salud-menor-v2'), 'si-salud');
		for (const id of ['imagen-adulto-v2', 'info-actividades-v2', 'imagen-menor-v2', 'info-actividades-tutor-v2']) {
			assert.equal(obligatoria(id), false, id);
		}
		for (const id of ['normas-adulto-v1', 'aptitud-adulto-v1', 'proteccion-datos-adulto-v1', 'representacion-tutor-v2', 'participacion-menor-v2', 'proteccion-datos-menor-v2', 'emergencias-menor-v2']) {
			assert.equal(obligatoria(id), true, id);
		}
	});

	it('el texto castellano es idéntico al de consentimientos.md (sin los enlaces a la política, que van aparte)', () => {
		const delDocumento = lineasDeCasilla(CONSENTIMIENTOS);
		for (const [id] of ESPERADAS) {
			assert.ok(delDocumento.has(json.casillas[id].es.plantilla), `${id}: el texto en castellano no está tal cual en consentimientos.md`);
		}
	});

	it('el texto valenciano es idéntico al del bloque «Versió en valencià»', () => {
		const delDocumento = lineasDeCasilla(CONSENTIMIENTOS);
		for (const [id] of ESPERADAS) {
			assert.ok(delDocumento.has(json.casillas[id].ca.plantilla), `${id}-ca: el texto en valenciano no está tal cual en consentimientos.md`);
		}
	});

	it('A1 a A7 son los literales del Anexo A de las historias de usuario', () => {
		const anexo = HISTORIAS.slice(HISTORIAS.indexOf('## Anexo A'));
		for (const [id, codigo] of ESPERADAS.filter(([, c]) => /^A\d$/.test(c))) {
			const literal = new RegExp(`\\*\\*${codigo} · [^\\n]*\\n\\s+«([^»]+)»`).exec(anexo)?.[1];
			assert.ok(literal, `no encuentro ${codigo} en el Anexo A`);
			// El Anexo A fija las palabras; el enlace a las normas (A2) no cambia ninguna.
			assert.equal(json.casillas[id].es.plantilla.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'), `${literal}.`, `${codigo} no coincide con el Anexo A`);
		}
	});

	it('los huecos {evento}, {fechas} y {lugar} se quedan en la plantilla, sin rellenar', () => {
		assert.match(json.casillas['normas-adulto-v1'].es.plantilla, /\{evento\}.*\{fechas\}.*\{lugar\}/);
	});

	it('los datos del evento salen del YAML, en los dos idiomas', () => {
		assert.equal(json.datosEvento[ID_TORNEO].ca.evento, "Torneig Multiesportiu d'Hivern de Montca Sports");
		assert.equal(json.datosEvento[ID_TORNEO].es.fechas, 'los días 27 de diciembre de 2026 y 3 de enero de 2027');
		assert.equal(json.datosEvento[ID_TORNEO].es.lugar, 'el Poliesportiu Municipal de Cocentaina');
	});

	it('el resultado cumple la forma del contrato (lo valida leerTextosLegales)', () => {
		assert.doesNotThrow(() => leerTextosLegales(JSON.parse(JSON.stringify(json))));
	});

	it('la versión de la política es la de la cabecera de privacidad.md', () => {
		assert.equal(json.versionPrivacidad, 'privacidad-v1');
	});

	it('ningún texto está marcado como borrador mientras los documentos no lleven BORRADOR', () => {
		for (const casilla of Object.values(json.casillas)) {
			assert.equal(casilla.ca.borrador, false);
			assert.equal(casilla.es.borrador, false);
		}
		for (const capa of Object.values(json.capas)) {
			assert.equal(capa.ca.borrador, false);
			assert.equal(capa.es.borrador, false);
		}
	});
});

describe('el enlace a la política de privacidad', () => {
	const json = generarTextosLegales(entrada());

	it('A3 lleva el texto literal y el enlace aparte, con la ruta real de cada idioma', () => {
		const a3 = json.casillas['proteccion-datos-menor-v2'];
		assert.equal(a3.es.plantilla, 'He leído la información sobre protección de datos y la política de privacidad de Montca Actiu.');
		assert.deepEqual(a3.es.enlace, { texto: 'política de privacidad', href: '/es/privacitat' });
		assert.deepEqual(a3.ca.enlace, { texto: 'política de privacitat', href: '/privacitat' });
	});

	it('el equivalente adulto hace lo mismo: texto sin Markdown y el enlace aparte', () => {
		const adulto = json.casillas['proteccion-datos-adulto-v1'];
		assert.equal(adulto.es.plantilla, 'He leído la información sobre protección de datos y la política de privacidad de Montca Actiu.');
		assert.deepEqual(adulto.es.enlace, { texto: 'política de privacidad', href: '/es/privacitat' });
		assert.deepEqual(adulto.ca.enlace, { texto: 'política de privacitat', href: '/privacitat' });
	});

	it('el resto de casillas no llevan enlace a la política', () => {
		for (const [id, casilla] of Object.entries(json.casillas)) {
			if (id.startsWith('proteccion-datos')) {
				continue;
			}
			assert.equal(casilla.es.enlace, undefined, id);
			assert.equal(casilla.ca.enlace, undefined, id);
		}
	});

	it('ninguna plantilla conserva la ruta del documento (/privacidad)', () => {
		const todas = JSON.stringify(json);
		assert.doesNotMatch(todas, /\(\/privacidad\)/);
	});

	it('las normas mantienen su enlace propio dentro del texto', () => {
		assert.match(json.casillas['normas-adulto-v1'].es.plantilla, /\[normas y condiciones de participación del \{evento\}\]\(\/es\/esdeveniments\/torneig-nadal-2026\/normes\/\)/);
	});

	it('falla si el texto de A3 ya no contiene «política de privacidad»', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'datos y la política de privacidad de Montca Actiu.', 'datos y la normativa de privacidad de Montca Actiu.');
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /proteccion-datos-menor-v2.*política de privacidad/);
	});

	it('falla si el valenciano de la casilla adulta ya no contiene «política de privacitat»', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'i la [política de privacitat](/privacidad) de Montca Actiu.', 'i la normativa de privacitat de Montca Actiu.');
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /proteccion-datos-adulto-v1-ca.*política de privacitat/);
	});

	it('el enlace sale del texto de la casilla, no de la nota: la nota de A3 no lo necesita', () => {
		const a3 = json.casillas['proteccion-datos-menor-v2'];
		assert.doesNotMatch(a3.es.nota ?? '', /\]\(/);
		assert.deepEqual(a3.es.enlace, { texto: 'política de privacidad', href: '/es/privacitat' });
	});
});

describe('las notas de debajo de las casillas', () => {
	const json = generarTextosLegales(entrada());

	it('las notas para quien se inscribe llegan tal cual', () => {
		assert.equal(json.casillas['normas-adulto-v1'].es.nota, 'Obligatoria. Sin marcarla no puede inscribirse.');
		assert.equal(json.casillas['normas-adulto-v1'].ca.nota, "Obligatòria. Sense marcar-la no pot inscriure's.");
		assert.equal(json.casillas['imagen-menor-v2'].es.nota, 'Opcional. El menor puede inscribirse igualmente sin marcar esta casilla.');
		assert.equal(
			json.casillas['salud-menor-v2'].es.nota,
			'Obligatoria solo si rellena algún dato de salud. Si no rellena ninguno, no se guarda ningún dato de salud.',
		);
	});

	it('A3 lleva una nota para quien se inscribe, como las demás', () => {
		const a3 = json.casillas['proteccion-datos-menor-v2'];
		assert.equal(a3.es.nota, 'Obligatoria. Sin marcarla el menor no queda inscrito.');
		assert.equal(a3.ca.nota, 'Obligatòria. Sense marcar-la el menor no queda inscrit.');
	});

	it('ninguna nota visible lleva enlaces ni instrucciones', () => {
		for (const [id, casilla] of Object.entries(json.casillas)) {
			for (const idioma of ['ca', 'es'] as const) {
				const nota = casilla[idioma].nota;
				if (nota !== null) {
					assert.doesNotMatch(nota, /\]\(|Debe enlazar|Ha d'enllaçar/, `${id} ${idioma}`);
				}
			}
		}
	});

	it('todas las casillas tienen nota visible en los dos idiomas', () => {
		for (const [id, casilla] of Object.entries(json.casillas)) {
			assert.ok(casilla.es.nota, `${id} (es)`);
			assert.ok(casilla.ca.nota, `${id} (ca)`);
		}
	});

	it('una nota con una instrucción para programar no llega como nota visible', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'Obligatoria. Sin marcarla el menor no queda inscrito.', 'Obligatoria. Debe enlazar a la política.');
		const a3 = generarTextosLegales(entrada({ consentimientos: documento })).casillas['proteccion-datos-menor-v2'];
		assert.equal(a3.es.nota, null);
	});
});

describe('los recuadros informativos (capas-formularios.md, apartados 1 a 5)', () => {
	const json = generarTextosLegales(entrada());

	it('están los cuatro, en los dos idiomas', () => {
		assert.deepEqual(Object.keys(json.capas).sort(), [...CAPAS_ESPERADAS].sort());
	});

	it('el texto va completo, con su título en negrita y un párrafo por apartado', () => {
		const capa = json.capas['capa-crear-equipo-juvenil-senior'];
		assert.ok(capa.es.plantilla.startsWith('**Información básica sobre protección de datos**\n\n**Responsable:** Associació Juvenil i Esportiva Montca Actiu.\n\n**Finalidad:**'));
		assert.ok(capa.ca.plantilla.startsWith('**Informació bàsica sobre protecció de dades**\n\n**Responsable:**'));
		assert.match(capa.es.plantilla, /\*\*Conservación:\*\* hasta tres meses después del evento\./);
	});

	it('el enlace de la política va a la ruta real de cada idioma', () => {
		for (const id of CAPAS_ESPERADAS) {
			const capa = json.capas[id];
			assert.match(capa.es.plantilla, /\[política de privacidad\]\(\/es\/privacitat\)/, id);
			assert.match(capa.ca.plantilla, /\[política de privacitat\]\(\/privacitat\)/, id);
		}
	});

	it('el texto de los recuadros no arrastra lo que no es suyo: introducción, «Sin casilla propia» ni «Casilla obligatoria»', () => {
		for (const capa of Object.values(json.capas)) {
			assert.doesNotMatch(capa.es.plantilla, /Lo rellena|Sin casilla propia|Casilla obligatoria/);
			assert.doesNotMatch(capa.ca.plantilla, /Sense casella|Casella obligatòria/);
		}
	});

	it('solo «crear equipo infantil/cadete» y el formulario de solicitudes llevan casilla propia, «He leído la política de privacidad»', () => {
		assert.deepEqual(json.capas['capa-crear-equipo-infantil-cadet'].casilla, {
			es: 'He leído la [política de privacidad](/es/privacitat).',
			ca: 'He llegit la [política de privacitat](/privacitat).',
		});
		assert.deepEqual(json.capas['capa-solicitudes'].casilla, {
			es: 'He leído la [política de privacidad](/es/privacitat).',
			ca: 'He llegit la [política de privacitat](/privacitat).',
		});
		for (const id of CAPAS_ESPERADAS.filter((id) => id !== 'capa-crear-equipo-infantil-cadet' && id !== 'capa-solicitudes')) {
			assert.equal(json.capas[id].casilla, undefined, id);
		}
	});

	it('la casilla propia lleva su nota aprobada en los dos idiomas, y solo ella', () => {
		assert.deepEqual(json.capas['capa-crear-equipo-infantil-cadet'].notaCasilla, {
			es: 'Obligatoria. Sin marcarla no se puede crear el equipo.',
			ca: "Obligatòria. Sense marcar-la no es pot crear l'equip.",
		});
		for (const id of CAPAS_ESPERADAS.filter((id) => id !== 'capa-crear-equipo-infantil-cadet')) {
			assert.equal(json.capas[id].notaCasilla, undefined, id);
		}
	});

	it('el recuadro de solicitudes (apartado 1) es el aprobado, con su plazo de doce meses', () => {
		const capa = json.capas['capa-solicitudes'];
		assert.ok(capa.es.plantilla.startsWith('**Información básica sobre protección de datos**\n\n**Responsable:** Associació Juvenil i Esportiva Montca Actiu.\n\n**Finalidad:** responder a su solicitud'));
		assert.match(capa.es.plantilla, /\*\*Conservación:\*\* doce meses desde que cerramos su solicitud\./);
		assert.match(capa.ca.plantilla, /\*\*Conservació:\*\* dotze mesos des que tanquem la seua sol·licitud\./);
		assert.equal(capa.es.borrador, false);
		assert.equal(capa.ca.borrador, false);
	});

	it('falla si a la casilla propia le falta su nota', () => {
		const sinNota = CAPAS.replace(/\r?\n> Obligatoria\. Sin marcarla no se puede crear el equipo\./, '');
		assert.notEqual(sinNota, CAPAS);
		assert.throws(() => generarTextosLegales(entrada({ capas: sinNota })), /capa-crear-equipo-infantil-cadet.*nota/);
	});

	it('falla si falta el valenciano de un recuadro', () => {
		const sinValenciano = CAPAS.replace(/\*\*Versió en valencià · `capa-inscripcion-juvenil-senior-ca`\*\*/, '**Otra cosa**');
		assert.notEqual(sinValenciano, CAPAS);
		assert.throws(() => generarTextosLegales(entrada({ capas: sinValenciano })), /capa-inscripcion-juvenil-senior/);
	});
});

describe('versión de la política (research R8)', () => {
	it('falla si falta la línea «Versión:» de privacidad.md', () => {
		const documento = cambiar(PRIVACIDAD, 'Versión: privacidad-v1 · Fecha: 28/11/2026', '');
		assert.throws(() => generarTextosLegales(entrada({ privacidad: documento })), /Versión: privacidad-v1/);
	});

	it('falla si la línea cambia de forma', () => {
		const documento = cambiar(PRIVACIDAD, 'Versión: privacidad-v1 · Fecha: 28/11/2026', 'Versión 1 (28/11/2026)');
		assert.throws(() => generarTextosLegales(entrada({ privacidad: documento })), /Versión: privacidad-v1/);
	});

	it('falla si el valenciano lleva otra versión que el castellano', () => {
		const documento = cambiar(PRIVACIDAD, 'Versió: privacidad-v1 · Data: 28/11/2026', 'Versió: privacidad-v2 · Data: 28/11/2026');
		assert.throws(() => generarTextosLegales(entrada({ privacidad: documento })), /privacidad-v2/);
	});

	it('una versión nueva (privacidad-v2) en las dos líneas se acepta y se guarda', () => {
		let documento = cambiar(PRIVACIDAD, 'Versión: privacidad-v1 · Fecha: 28/11/2026', 'Versión: privacidad-v2 · Fecha: 05/12/2026');
		documento = cambiar(documento, 'Versió: privacidad-v1 · Data: 28/11/2026', 'Versió: privacidad-v2 · Data: 05/12/2026');
		assert.equal(generarTextosLegales(entrada({ privacidad: documento })).versionPrivacidad, 'privacidad-v2');
	});
});

describe('reglas del generador (contrato, reglas 1 a 4)', () => {
	it('regla 1: falla con un valenciano ausente y dice qué casilla', () => {
		const documento = cambiar(CONSENTIMIENTOS, '**Versió en valencià · `aptitud-adulto-v1-ca`**', '**Texto sin identificar**');
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /aptitud-adulto-v1/);
	});

	it('regla 1: falla si falta una casilla de la spec', () => {
		const documento = cambiar(CONSENTIMIENTOS, '### A5 · Emergencias médicas · `emergencias-menor-v2` · obligatoria', '### A5 · Emergencias médicas · obligatoria');
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /emergencias-menor-v2/);
	});

	it('regla 1: falla con una casilla que la spec no prevé', () => {
		const documento = `${CONSENTIMIENTOS}\n### Otra · \`otra-v1\` · obligatoria\n\n- [ ] Algo.\n\n> Obligatoria.\n\n**Versió en valencià · \`otra-v1-ca\`**\n\n- [ ] Alguna cosa.\n\n> Obligatòria.\n`;
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /otra-v1/);
	});

	it('regla 2: falla con un identificador de versión repetido', () => {
		const bloque = CONSENTIMIENTOS.slice(CONSENTIMIENTOS.indexOf('### Declaración de aptitud'), CONSENTIMIENTOS.indexOf('### Protección de datos · `proteccion-datos-adulto-v1`'));
		assert.ok(bloque.includes('aptitud-adulto-v1'));
		const documento = cambiar(CONSENTIMIENTOS, '### Protección de datos · `proteccion-datos-adulto-v1`', `${bloque}### Protección de datos · \`proteccion-datos-adulto-v1\``);
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento })), /aptitud-adulto-v1.*(repetid|dos veces)/);
	});

	describe('regla 2: textos ya publicados', () => {
		const json = generarTextosLegales(entrada());
		const huella = (texto: string) => createHash('sha256').update(texto).digest('hex');
		const publicados = () => ({
			'aptitud-adulto-v1': huella(json.casillas['aptitud-adulto-v1'].es.plantilla),
			'aptitud-adulto-v1-ca': huella(json.casillas['aptitud-adulto-v1'].ca.plantilla),
		});

		it('si el texto publicado no ha cambiado, se genera con normalidad', () => {
			assert.doesNotThrow(() => generarTextosLegales(entrada({ publicados: publicados() })));
		});

		it('si el texto en castellano cambia, falla y pide un identificador nuevo', () => {
			const documento = cambiar(CONSENTIMIENTOS, 'y que los datos que facilito son correctos.', 'y que mis datos son correctos.');
			assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento, publicados: publicados() })), /aptitud-adulto-v1.*(identificador nuevo|versión nueva)/);
		});

		it('si el texto en valenciano cambia, falla también', () => {
			const documento = cambiar(CONSENTIMIENTOS, 'que les dades que facilite són correctes.', 'que les meues dades són correctes.');
			assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento, publicados: publicados() })), /aptitud-adulto-v1-ca/);
		});

		it('un texto que no está en la lista de publicados se puede seguir editando', () => {
			const documento = cambiar(CONSENTIMIENTOS, 'y que los datos que facilito son correctos.', 'y que mis datos son correctos.');
			assert.doesNotThrow(() => generarTextosLegales(entrada({ consentimientos: documento, publicados: {} })));
		});
	});

	it('regla 3: un texto con BORRADOR sale con borrador: true, en su idioma', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'Declare que estic en condicions', 'BORRADOR Declare que estic en condicions');
		const casilla = generarTextosLegales(entrada({ consentimientos: documento })).casillas['aptitud-adulto-v1'];
		assert.equal(casilla.ca.borrador, true);
		assert.equal(casilla.es.borrador, false);
	});

	it('regla 3: también en los recuadros de capas-formularios.md', () => {
		const capas = cambiar(CAPAS, '**Conservación:** hasta tres meses después del evento.\n>\n> **Derechos:** acceso, rectificación, supresión y demás derechos escribiendo a montcaadventure@gmail.com. Si marca', '**Conservación:** BORRADOR hasta tres meses después del evento.\n>\n> **Derechos:** acceso, rectificación, supresión y demás derechos escribiendo a montcaadventure@gmail.com. Si marca');
		const json = generarTextosLegales(entrada({ capas }));
		assert.equal(json.capas['capa-crear-equipo-juvenil-senior'].es.borrador, true);
	});

	it('regla 4: con CONTEXT=production y un BORRADOR, falla', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'Declare que estic en condicions', 'BORRADOR Declare que estic en condicions');
		assert.throws(() => generarTextosLegales(entrada({ consentimientos: documento, contexto: 'production' })), /BORRADOR.*aptitud-adulto-v1-ca|aptitud-adulto-v1-ca.*BORRADOR/);
	});

	it('regla 4: con CONTEXT=production y un BORRADOR en un recuadro, falla', () => {
		const capas = cambiar(CAPAS, '**Responsable:** Associació Juvenil i Esportiva Montca Actiu.\n>\n> **Finalidad:** gestionar la inscripción del menor', '**Responsable:** BORRADOR Associació Juvenil i Esportiva Montca Actiu.\n>\n> **Finalidad:** gestionar la inscripción del menor');
		assert.throws(() => generarTextosLegales(entrada({ capas, contexto: 'production' })), /capa-inscripcion-infantil-cadet/);
	});

	it('regla 4: fuera de producción (vista previa, local) un BORRADOR no impide generar', () => {
		const documento = cambiar(CONSENTIMIENTOS, 'Declare que estic en condicions', 'BORRADOR Declare que estic en condicions');
		for (const contexto of [undefined, 'deploy-preview', 'branch-deploy', 'dev']) {
			assert.doesNotThrow(() => generarTextosLegales(entrada({ consentimientos: documento, contexto })));
		}
	});

	it('regla 4: con CONTEXT=production y los documentos de hoy (sin BORRADOR), se genera', () => {
		assert.doesNotThrow(() => generarTextosLegales(entrada({ contexto: 'production' })));
	});
});
