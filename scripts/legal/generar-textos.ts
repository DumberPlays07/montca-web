/**
 * Genera `src/content/legal/textos-legales.generated.json` a partir de los documentos de
 * `docs/legal/` y de los datos del evento (T018, contracts/textos-legales.md, research R8).
 *
 * Uso: `npm run generar:legal`. Se ejecuta antes de `npm test` y del build. El resultado no se
 * sube al repositorio (`.gitignore`).
 *
 * El script no escribe ningún texto legal: lee los bloques de los documentos aprobados y falla,
 * con un mensaje que dice qué arreglar, si un bloque no tiene la forma esperada. Nunca modifica
 * `docs/legal/`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import type { Idioma } from '../../src/components/textos-navegacion.ts';
import { datosEventoDeYaml } from '../../src/lib/inscripciones/datos-evento-legal.ts';
import {
	type Capa,
	type Casilla,
	type DatosEventoPorIdioma,
	type EnlaceCasilla,
	type TextoCasilla,
	type TextosLegales,
	leerTextosLegales,
} from '../../src/lib/inscripciones/textos-legales.ts';

export interface EntradaGenerador {
	/** Contenido de `docs/legal/consentimientos.md`. */
	consentimientos: string;
	/** Contenido de `docs/legal/capas-formularios.md`. */
	capas: string;
	/** Contenido de `docs/legal/privacidad.md`. */
	privacidad: string;
	/** YAML de cada evento ya leído, por `id` (el nombre del archivo sin extensión). */
	eventos: Record<string, unknown>;
	/** `scripts/legal/textos-publicados.json`: SHA-256 de cada texto que ya salió a producción. */
	publicados: Record<string, string>;
	/** Valor de `CONTEXT` de Netlify. Con `production` los textos en borrador hacen fallar. */
	contexto: string | undefined;
}

/** Las casillas de la spec (A1 a A7 y las cinco de adultos), por identificador de versión en castellano. */
const CASILLAS_ESPERADAS: readonly { id: string; codigo: string; formulario: 'tutor' | 'adulto' }[] = [
	{ id: 'normas-adulto-v1', codigo: 'normas', formulario: 'adulto' },
	{ id: 'aptitud-adulto-v1', codigo: 'aptitud', formulario: 'adulto' },
	{ id: 'proteccion-datos-adulto-v1', codigo: 'proteccion_datos', formulario: 'adulto' },
	{ id: 'imagen-adulto-v2', codigo: 'imagen', formulario: 'adulto' },
	{ id: 'info-actividades-v2', codigo: 'info_actividades', formulario: 'adulto' },
	{ id: 'representacion-tutor-v2', codigo: 'A1', formulario: 'tutor' },
	{ id: 'participacion-menor-v2', codigo: 'A2', formulario: 'tutor' },
	{ id: 'proteccion-datos-menor-v2', codigo: 'A3', formulario: 'tutor' },
	{ id: 'salud-menor-v2', codigo: 'A4', formulario: 'tutor' },
	{ id: 'emergencias-menor-v2', codigo: 'A5', formulario: 'tutor' },
	{ id: 'imagen-menor-v2', codigo: 'A6', formulario: 'tutor' },
	{ id: 'info-actividades-tutor-v2', codigo: 'A7', formulario: 'tutor' },
];

/** Los recuadros de `capas-formularios.md` (apartados 1 a 5) y el apartado en que están. El 1 es el formulario de solicitudes (spec 003). */
const CAPAS_ESPERADAS: readonly { apartado: number; id: string }[] = [
	{ apartado: 1, id: 'capa-solicitudes' },
	{ apartado: 2, id: 'capa-crear-equipo-juvenil-senior' },
	{ apartado: 3, id: 'capa-crear-equipo-infantil-cadet' },
	{ apartado: 4, id: 'capa-inscripcion-juvenil-senior' },
	{ apartado: 5, id: 'capa-inscripcion-infantil-cadet' },
];
/** Idiomas en el orden de `casillas` (valenciano, castellano). */
const IDIOMAS_NOTA: Idioma[] = ['ca', 'es'];
/**
 * Los recuadros que conservan su casilla «He leído la política»: crear equipo infantil/cadete y el formulario de
 * solicitudes (apartados 3 y 1). Solo la del apartado 3 lleva una nota («> Obligatoria. …») debajo.
 */
const CAPAS_CON_CASILLA: ReadonlySet<string> = new Set(['capa-crear-equipo-infantil-cadet', 'capa-solicitudes']);
const CAPA_CON_NOTA = 'capa-crear-equipo-infantil-cadet';

/** Las casillas que tienen que enlazar a la política de privacidad (FR-042). */
const CODIGOS_CON_ENLACE = new Set(['A3', 'proteccion_datos']);

/** Palabras de la casilla que forman el enlace a la política, por idioma. */
const TEXTO_ENLACE_POLITICA: Record<Idioma, string> = { ca: 'política de privacitat', es: 'política de privacidad' };
const IDIOMAS: readonly Idioma[] = ['ca', 'es'];
/** Ruta real de la política en cada idioma (`src/pages/privacitat` y `src/pages/es/privacitat`). */
const RUTA_POLITICA: Record<Idioma, string> = { ca: '/privacitat', es: '/es/privacitat' };
/** Ruta con la que los documentos de `docs/legal/` enlazan a la política. */
const RUTA_POLITICA_EN_DOCUMENTOS = '/privacidad';
const ENLACE_POLITICA = /\[([^\]]+)\]\(\/privacidad\)/;
const ENLACE_POLITICA_GLOBAL = /\]\(\/privacidad\)/g;
const SUFIJO_VALENCIANO = '-ca';
const MARCA_BORRADOR = /BORRADOR/;

const CABECERA_CASILLA = /^###\s+(?:(A\d)\s·\s)?(.+?)\s·\s`([a-z0-9-]+)`\s·\s(.+?)\s*$/;
const MARCADOR_VALENCIANO = /^\*\*Versió en valencià · `([a-z0-9-]+)`\*\*\s*$/;
const FIN_DE_BLOQUE = /^(#{1,3}\s|---\s*$)/;
const LINEA_CASILLA = '- [ ] ';
// Las notas pensadas para quien se inscribe empiezan por la obligatoriedad.
const NOTA_PARA_EL_USUARIO = /^(Obligatoria|Obligatòria|Opcional)\b/;
// Instrucciones para quien programa el componente: nunca se muestran.
const NOTA_DE_INSTRUCCION = /\]\(|\bDebe enlazar\b|\bHa d'enllaçar\b/;

/** SHA-256 en hexadecimal de un texto, la huella que guarda `textos-publicados.json`. */
export function huellaTexto(texto: string): string {
	return createHash('sha256').update(texto, 'utf8').digest('hex');
}

function enlacePolitica(idioma: Idioma): string {
	return RUTA_POLITICA[idioma];
}

// ---------------------------------------------------------------------------------------------
// consentimientos.md
// ---------------------------------------------------------------------------------------------

interface TextoLeido {
	plantilla: string;
	nota: string | null;
	enlace?: EnlaceCasilla;
	borrador: boolean;
}

interface BloqueCasilla {
	id: string;
	obligatoria: boolean | 'si-salud';
	es: string[];
	ca: string[];
	idValenciano: string | null;
}

function obligatoriedad(texto: string, id: string): boolean | 'si-salud' {
	if (/^obligatoria solo si\b/.test(texto)) {
		return 'si-salud';
	}
	if (texto === 'obligatoria') {
		return true;
	}
	if (texto === 'opcional') {
		return false;
	}
	throw new Error(`consentimientos.md: la casilla «${id}» dice «${texto}»; tiene que decir «obligatoria», «opcional» o «obligatoria solo si…».`);
}

/** Parte `consentimientos.md` en los bloques `### … · \`id\` · obligatoria|opcional`. */
function leerBloquesDeCasillas(documento: string): BloqueCasilla[] {
	const lineas = documento.split('\n');
	const bloques: BloqueCasilla[] = [];
	for (let i = 0; i < lineas.length; i += 1) {
		const cabecera = CABECERA_CASILLA.exec(lineas[i]);
		if (!cabecera) {
			continue;
		}
		const id = cabecera[3];
		let fin = i + 1;
		while (fin < lineas.length && !FIN_DE_BLOQUE.test(lineas[fin])) {
			fin += 1;
		}
		const cuerpo = lineas.slice(i + 1, fin);
		const marcador = cuerpo.findIndex((linea) => MARCADOR_VALENCIANO.test(linea));
		const partesEs = [lineas[i], ...(marcador === -1 ? cuerpo : cuerpo.slice(0, marcador))];
		bloques.push({
			id,
			obligatoria: obligatoriedad(cabecera[4].toLowerCase(), id),
			es: partesEs,
			ca: marcador === -1 ? [] : cuerpo.slice(marcador + 1),
			idValenciano: marcador === -1 ? null : (MARCADOR_VALENCIANO.exec(cuerpo[marcador])?.[1] ?? null),
		});
		i = fin - 1;
	}
	return bloques;
}

/** Casilla (`- [ ] …`) y nota (`> …`) de un trozo de bloque. */
function leerTexto(lineas: string[], id: string, idioma: Idioma, conEnlace: boolean): TextoLeido {
	const posicion = lineas.findIndex((linea) => linea.startsWith(LINEA_CASILLA));
	if (posicion === -1) {
		throw new Error(`consentimientos.md: a la casilla «${id}» (${idioma}) le falta la línea «- [ ] texto».`);
	}
	const casilla = lineas[posicion].slice(LINEA_CASILLA.length).trim();
	const nota = lineas
		.slice(posicion + 1)
		.filter((linea) => linea.startsWith('>'))
		.map((linea) => linea.replace(/^>\s?/, '').trim())
		.join(' ')
		.trim();
	const borrador = lineas.some((linea) => MARCA_BORRADOR.test(linea));

	// El texto guardado va sin Markdown: si el documento trae el enlace dentro (adultos), se reduce a su texto.
	const plantilla = casilla.replace(new RegExp(ENLACE_POLITICA.source, 'g'), '$1');
	// El enlace a la política va aparte: las palabras son fijas por idioma y tienen que estar en la casilla.
	let enlace: EnlaceCasilla | undefined;
	if (conEnlace) {
		enlace = { texto: TEXTO_ENLACE_POLITICA[idioma], href: enlacePolitica(idioma) };
		if (!plantilla.includes(enlace.texto)) {
			throw new Error(
				`consentimientos.md: la casilla «${id}» (${idioma}) tiene que enlazar a la política y su texto no contiene literalmente «${enlace.texto}».`,
			);
		}
	}
	const esDeInstruccion = nota === '' || NOTA_DE_INSTRUCCION.test(nota) || !NOTA_PARA_EL_USUARIO.test(nota);
	return { plantilla, nota: esDeInstruccion ? null : nota, enlace, borrador };
}

function textoDeCasilla(leido: TextoLeido, idTexto: string): TextoCasilla {
	const texto: TextoCasilla = { idTexto, plantilla: leido.plantilla, borrador: leido.borrador, nota: leido.nota };
	if (leido.enlace) {
		texto.enlace = leido.enlace;
	}
	return texto;
}

function generarCasillas(consentimientos: string): Record<string, Casilla> {
	const bloques = leerBloquesDeCasillas(consentimientos);

	const vistos = new Set<string>();
	for (const bloque of bloques) {
		if (vistos.has(bloque.id)) {
			throw new Error(`consentimientos.md: el identificador de versión «${bloque.id}» aparece dos veces (repetido). Cada versión de un texto lleva su propio identificador.`);
		}
		vistos.add(bloque.id);
		if (!CASILLAS_ESPERADAS.some((esperada) => esperada.id === bloque.id)) {
			throw new Error(
				`consentimientos.md: la casilla «${bloque.id}» no está en la spec. Si es una casilla nueva, hay que añadirla a CASILLAS_ESPERADAS en scripts/legal/generar-textos.ts y a la spec.`,
			);
		}
	}

	const casillas: Record<string, Casilla> = {};
	for (const esperada of CASILLAS_ESPERADAS) {
		const bloque = bloques.find((candidato) => candidato.id === esperada.id);
		if (!bloque) {
			throw new Error(`consentimientos.md: falta la casilla «${esperada.id}» (${esperada.codigo}). Hay que dejar su bloque «### … · \`${esperada.id}\` · obligatoria|opcional».`);
		}
		const idValenciano = `${esperada.id}${SUFIJO_VALENCIANO}`;
		if (bloque.idValenciano !== idValenciano) {
			throw new Error(
				`consentimientos.md: a la casilla «${esperada.id}» le falta el texto en valenciano. Debajo del texto en castellano tiene que ir «**Versió en valencià · \`${idValenciano}\`**».`,
			);
		}
		const es = leerTexto(bloque.es, esperada.id, 'es', CODIGOS_CON_ENLACE.has(esperada.codigo));
		const ca = leerTexto(bloque.ca, idValenciano, 'ca', CODIGOS_CON_ENLACE.has(esperada.codigo));
		casillas[esperada.id] = {
			codigo: esperada.codigo,
			formulario: esperada.formulario,
			obligatoria: bloque.obligatoria,
			ca: textoDeCasilla(ca, idValenciano),
			es: textoDeCasilla(es, esperada.id),
		};
	}
	return casillas;
}

// ---------------------------------------------------------------------------------------------
// capas-formularios.md
// ---------------------------------------------------------------------------------------------

/** Pasa los enlaces de la política de los documentos a la ruta real del idioma. */
function conRutaReal(texto: string, idioma: Idioma): string {
	return texto.replace(ENLACE_POLITICA_GLOBAL, `](${enlacePolitica(idioma)})`);
}

/** Primer grupo seguido de líneas `>` de un trozo, sin el `>`; las líneas `>` vacías separan párrafos. */
function leerCita(lineas: string[]): string | null {
	const inicio = lineas.findIndex((linea) => linea.startsWith('>'));
	if (inicio === -1) {
		return null;
	}
	const cita: string[] = [];
	for (let i = inicio; i < lineas.length && lineas[i].startsWith('>'); i += 1) {
		cita.push(lineas[i].replace(/^>\s?/, '').trimEnd());
	}
	return cita.join('\n');
}

function generarCapas(documento: string): Record<string, Capa> {
	const lineas = documento.split('\n');
	const capas: Record<string, Capa> = {};

	for (const { apartado, id } of CAPAS_ESPERADAS) {
		const inicio = lineas.findIndex((linea) => new RegExp(`^##\\s+${apartado}\\.\\s`).test(linea));
		if (inicio === -1) {
			throw new Error(`capas-formularios.md: falta el apartado ${apartado} («## ${apartado}. …») del recuadro «${id}».`);
		}
		let fin = inicio + 1;
		while (fin < lineas.length && !/^(##\s|---\s*$)/.test(lineas[fin])) {
			fin += 1;
		}
		const seccion = lineas.slice(inicio + 1, fin);
		const idValenciano = `${id}${SUFIJO_VALENCIANO}`;
		const marcador = seccion.findIndex((linea) => MARCADOR_VALENCIANO.exec(linea)?.[1] === idValenciano);
		if (marcador === -1) {
			throw new Error(
				`capas-formularios.md: al recuadro «${id}» (apartado ${apartado}) le falta el texto en valenciano. Tiene que ir «**Versió en valencià · \`${idValenciano}\`**».`,
			);
		}
		const trozos: Record<Idioma, string[]> = { es: seccion.slice(0, marcador), ca: seccion.slice(marcador + 1) };

		const capa = {} as Capa;
		for (const idioma of IDIOMAS) {
			const cita = leerCita(trozos[idioma]);
			if (cita === null) {
				throw new Error(`capas-formularios.md: el recuadro «${id}» (${idioma}) no tiene su texto en una cita («> …»).`);
			}
			capa[idioma] = { plantilla: conRutaReal(cita, idioma), borrador: trozos[idioma].some((linea) => MARCA_BORRADOR.test(linea)) };
		}

		const casillas = IDIOMAS.map((idioma) => trozos[idioma].find((linea) => linea.startsWith(LINEA_CASILLA)));
		if (CAPAS_CON_CASILLA.has(id)) {
			if (!casillas[0] || !casillas[1]) {
				throw new Error(`capas-formularios.md: el recuadro «${id}» tiene que llevar su casilla «- [ ] He leído la política de privacidad» en los dos idiomas.`);
			}
			capa.casilla = {
				ca: conRutaReal(casillas[0].slice(LINEA_CASILLA.length).trim(), 'ca'),
				es: conRutaReal(casillas[1].slice(LINEA_CASILLA.length).trim(), 'es'),
			};
			// La nota visible bajo la casilla es la cita («> Obligatoria. …») que sigue a la línea de la casilla.
			if (id !== CAPA_CON_NOTA) {
				capas[id] = capa;
				continue;
			}
			const [notaCa, notaEs] = IDIOMAS_NOTA.map((idioma, i) => {
				const lineas = trozos[idioma];
				const nota = lineas.slice(lineas.indexOf(casillas[i] as string) + 1).find((linea) => linea.trim() !== '');
				if (nota === undefined || !nota.startsWith('> ')) {
					throw new Error(`capas-formularios.md: a la casilla del recuadro «${id}» (${idioma}) le falta su nota («> Obligatoria. …») justo debajo.`);
				}
				return nota.slice(2).trim();
			});
			capa.notaCasilla = { ca: notaCa, es: notaEs };
		} else if (casillas[0] || casillas[1]) {
			throw new Error(
				`capas-formularios.md: el recuadro «${id}» lleva una casilla propia, y el contrato solo la prevé en «${[...CAPAS_CON_CASILLA].join('» y «')}». Actualiza contracts/textos-legales.md antes de añadirla.`,
			);
		}
		capas[id] = capa;
	}
	return capas;
}

// ---------------------------------------------------------------------------------------------
// privacidad.md
// ---------------------------------------------------------------------------------------------

export function leerVersionPrivacidad(documento: string): string {
	const es = /^Versión: (privacidad-v\d+) · Fecha: \d{2}\/\d{2}\/\d{4}\s*$/m.exec(documento);
	if (!es) {
		throw new Error('privacidad.md: falta la línea «Versión: privacidad-v1 · Fecha: dd/mm/aaaa» (o ha cambiado de forma).');
	}
	const ca = /^Versió: (privacidad-v\d+) · Data: \d{2}\/\d{2}\/\d{4}\s*$/m.exec(documento);
	if (!ca) {
		throw new Error('privacidad.md: falta la línea «Versió: privacidad-v1 · Data: dd/mm/aaaa» del texto en valenciano (o ha cambiado de forma).');
	}
	if (ca[1] !== es[1]) {
		throw new Error(`privacidad.md: el castellano dice «${es[1]}» y el valenciano «${ca[1]}». Las dos versiones llevan siempre el mismo identificador.`);
	}
	return es[1];
}

// ---------------------------------------------------------------------------------------------
// Reglas del contrato
// ---------------------------------------------------------------------------------------------

/** Regla 2: un texto que ya salió a producción no puede cambiar bajo el mismo identificador. */
function comprobarPublicados(casillas: Record<string, Casilla>, publicados: Record<string, string>): void {
	for (const casilla of Object.values(casillas)) {
		for (const idioma of IDIOMAS) {
			const { idTexto, plantilla } = casilla[idioma];
			const publicada = publicados[idTexto];
			if (publicada !== undefined && publicada !== huellaTexto(plantilla)) {
				throw new Error(
					`El texto «${idTexto}» ya se publicó y ha cambiado. Crea una versión nueva (otro identificador, por ejemplo «-v3») en docs/legal/consentimientos.md y deja el texto anterior; no se cambia un texto publicado.`,
				);
			}
		}
	}
}

/** Regla 4: con `CONTEXT=production` no se publica ningún texto marcado `BORRADOR`. */
function comprobarBorradores(casillas: Record<string, Casilla>, capas: Record<string, Capa>): void {
	const borradores: string[] = [];
	for (const casilla of Object.values(casillas)) {
		for (const idioma of IDIOMAS) {
			if (casilla[idioma].borrador) {
				borradores.push(casilla[idioma].idTexto);
			}
		}
	}
	for (const [id, capa] of Object.entries(capas)) {
		for (const idioma of IDIOMAS) {
			if (capa[idioma].borrador) {
				borradores.push(idioma === 'ca' ? `${id}${SUFIJO_VALENCIANO}` : id);
			}
		}
	}
	if (borradores.length > 0) {
		throw new Error(
			`Con CONTEXT=production no se puede publicar texto con la marca BORRADOR: ${borradores.join(', ')}. Hay que revisarlo y quitar la marca en docs/legal/ (FR-098, FR-099).`,
		);
	}
}

/**
 * Genera el JSON de textos legales. No toca el disco: recibe los documentos ya leídos.
 * @throws Error con un mensaje que dice qué documento y qué bloque hay que arreglar.
 */
export function generarTextosLegales(entrada: EntradaGenerador): TextosLegales {
	const normalizar = (documento: string) => documento.replace(/\r\n/g, '\n');
	const casillas = generarCasillas(normalizar(entrada.consentimientos));
	const capas = generarCapas(normalizar(entrada.capas));
	const versionPrivacidad = leerVersionPrivacidad(normalizar(entrada.privacidad));

	const datosEvento: Record<string, DatosEventoPorIdioma> = {};
	for (const [id, yaml] of Object.entries(entrada.eventos)) {
		try {
			datosEvento[id] = datosEventoDeYaml(yaml);
		} catch (error) {
			throw new Error(`Evento «${id}»: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	comprobarPublicados(casillas, entrada.publicados);
	if (entrada.contexto === 'production') {
		comprobarBorradores(casillas, capas);
	}

	// Se pasa por el lector del contrato: lo que sale de aquí es lo que las páginas y las Functions aceptan.
	return leerTextosLegales({ versionPrivacidad, casillas, capas, datosEvento });
}

// ---------------------------------------------------------------------------------------------
// Programa (npm run generar:legal)
// ---------------------------------------------------------------------------------------------

function ejecutar(): void {
	const raiz = new URL('../../', import.meta.url);
	const leerArchivo = (ruta: string) => readFileSync(new URL(ruta, raiz), 'utf8');

	const carpetaEventos = new URL('src/content/eventos/', raiz);
	const eventos: Record<string, unknown> = {};
	for (const archivo of readdirSync(carpetaEventos).filter((nombre) => /\.ya?ml$/.test(nombre))) {
		eventos[archivo.replace(/\.ya?ml$/, '')] = parse(readFileSync(new URL(archivo, carpetaEventos), 'utf8'));
	}

	const textos = generarTextosLegales({
		consentimientos: leerArchivo('docs/legal/consentimientos.md'),
		capas: leerArchivo('docs/legal/capas-formularios.md'),
		privacidad: leerArchivo('docs/legal/privacidad.md'),
		eventos,
		publicados: JSON.parse(leerArchivo('scripts/legal/textos-publicados.json')),
		contexto: process.env.CONTEXT,
	});

	const carpetaSalida = new URL('src/content/legal/', raiz);
	mkdirSync(carpetaSalida, { recursive: true });
	writeFileSync(new URL('textos-legales.generated.json', carpetaSalida), `${JSON.stringify(textos, null, 2)}\n`, 'utf8');
	console.log(`Textos legales generados: ${Object.keys(textos.casillas).length} casillas, ${Object.keys(textos.capas).length} recuadros, política ${textos.versionPrivacidad}.`);
}

if (import.meta.main) {
	try {
		ejecutar();
	} catch (error) {
		console.error(`No se han podido generar los textos legales: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
