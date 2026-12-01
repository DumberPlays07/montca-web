import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	type DatosEventoPorIdioma,
	type TextosLegales,
	conEnlace,
	leerTextosLegales,
	renderizarCasilla,
	renderizarTexto,
} from './textos-legales.ts';

const DATOS: DatosEventoPorIdioma = {
	ca: {
		evento: 'Torneig de Nadal de Montca Sports',
		fechas: 'els dies 27 de desembre de 2026 i 3 de gener de 2027',
		lugar: 'el Poliesportiu Municipal de Cocentaina',
	},
	es: {
		evento: 'Torneo de Navidad de Montca Sports',
		fechas: 'los días 27 de diciembre de 2026 y 3 de enero de 2027',
		lugar: 'el Poliesportiu Municipal de Cocentaina',
	},
};

/** JSON mínimo con la forma del contrato (contracts/textos-legales.md). */
function jsonValido(): TextosLegales {
	return {
		versionPrivacidad: 'privacidad-v1',
		datosEvento: { 'torneig-nadal-2026': DATOS },
		casillas: {
			'aptitud-adulto-v1': {
				codigo: 'aptitud',
				formulario: 'adulto',
				obligatoria: true,
				ca: { idTexto: 'aptitud-adulto-v1-ca', plantilla: 'Declare que puc participar en el {evento}.', borrador: false, nota: "Obligatòria. Sense marcar-la no pot inscriure's." },
				es: { idTexto: 'aptitud-adulto-v1', plantilla: 'Declaro que puedo participar en el {evento}.', borrador: false, nota: 'Obligatoria. Sin marcarla no puede inscribirse.' },
			},
			'salud-menor-v2': {
				codigo: 'A4',
				formulario: 'tutor',
				obligatoria: 'si-salud',
				ca: { idTexto: 'salud-menor-v2-ca', plantilla: 'Autoritze les dades de salut.', borrador: false, nota: null },
				es: { idTexto: 'salud-menor-v2', plantilla: 'Autorizo los datos de salud.', borrador: true, nota: null },
			},
			'proteccion-datos-menor-v2': {
				codigo: 'A3',
				formulario: 'tutor',
				obligatoria: true,
				ca: {
					idTexto: 'proteccion-datos-menor-v2-ca',
					plantilla: 'He llegit la política de privacitat de Montca Actiu.',
					borrador: false,
					nota: null,
					enlace: { texto: 'política de privacitat', href: '/privacitat' },
				},
				es: {
					idTexto: 'proteccion-datos-menor-v2',
					plantilla: 'He leído la política de privacidad de Montca Actiu.',
					borrador: false,
					nota: null,
					enlace: { texto: 'política de privacidad', href: '/es/privacitat' },
				},
			},
		},
		capas: {
			'capa-crear-equipo-juvenil-senior': {
				ca: { plantilla: 'Responsable: Montca.', borrador: false },
				es: { plantilla: 'Responsable: Montca.', borrador: false },
			},
			'capa-crear-equipo-infantil-cadet': {
				ca: { plantilla: 'Responsable: Montca.', borrador: false },
				es: { plantilla: 'Responsable: Montca.', borrador: false },
				casilla: {
					ca: 'He llegit la [política de privacitat](/privacitat).',
					es: 'He leído la [política de privacidad](/es/privacitat).',
				},
				notaCasilla: {
					ca: "Obligatòria. Sense marcar-la no es pot crear l'equip.",
					es: 'Obligatoria. Sin marcarla no se puede crear el equipo.',
				},
			},
		},
	};
}

describe('renderizarTexto', () => {
	it('rellena {evento}, {fechas} y {lugar} en castellano', () => {
		const texto = renderizarTexto('Acepto las normas del {evento}. Se celebra {fechas} en {lugar}.', DATOS, 'es');
		assert.equal(
			texto,
			'Acepto las normas del Torneo de Navidad de Montca Sports. Se celebra los días 27 de diciembre de 2026 y 3 de enero de 2027 en el Poliesportiu Municipal de Cocentaina.',
		);
	});

	it('rellena los mismos huecos con los valores del valenciano', () => {
		const texto = renderizarTexto('Conec les normes del {evento}. El torneig se celebra {fechas} en {lugar}.', DATOS, 'ca');
		assert.equal(
			texto,
			'Conec les normes del Torneig de Nadal de Montca Sports. El torneig se celebra els dies 27 de desembre de 2026 i 3 de gener de 2027 en el Poliesportiu Municipal de Cocentaina.',
		);
	});

	it('sustituye un hueco repetido las veces que aparezca', () => {
		assert.equal(
			renderizarTexto('{evento} y otra vez {evento}', DATOS, 'es'),
			'Torneo de Navidad de Montca Sports y otra vez Torneo de Navidad de Montca Sports',
		);
	});

	it('un texto sin huecos se devuelve igual, con sus enlaces', () => {
		const plantilla = 'He leído la [política de privacidad](/privacidad) de Montca Actiu.';
		assert.equal(renderizarTexto(plantilla, DATOS, 'es'), plantilla);
	});

	it('falla si queda un hueco que no es de los tres, y dice cuál', () => {
		assert.throws(() => renderizarTexto('Premio: {premio}', DATOS, 'es'), /\{premio\}/);
	});

	it('falla si un dato del evento está vacío: no se guarda un texto con un hueco en blanco', () => {
		const vacios: DatosEventoPorIdioma = { ...DATOS, es: { ...DATOS.es, lugar: '  ' } };
		assert.throws(() => renderizarTexto('Se celebra en {lugar}.', vacios, 'es'), /lugar/);
	});

	it('un valor con llaves no se vuelve a interpretar como hueco', () => {
		const raros: DatosEventoPorIdioma = { ...DATOS, es: { ...DATOS.es, evento: 'Torneo {lugar}' } };
		assert.equal(renderizarTexto('{evento} en {lugar}', raros, 'es'), 'Torneo {lugar} en el Poliesportiu Municipal de Cocentaina');
	});

	it('no hace falta que la plantilla use los tres huecos', () => {
		assert.equal(renderizarTexto('Solo {evento}', DATOS, 'ca'), 'Solo Torneig de Nadal de Montca Sports');
	});
});

describe('conEnlace', () => {
	it('convierte la primera aparición literal del texto en un enlace', () => {
		assert.equal(
			conEnlace('He leído la política de privacidad de Montca Actiu.', { texto: 'política de privacidad', href: '/es/privacitat' }),
			'He leído la [política de privacidad](/es/privacitat) de Montca Actiu.',
		);
	});

	it('falla si el texto del enlace no está en el texto de la casilla', () => {
		assert.throws(() => conEnlace('Acepto las normas.', { texto: 'política de privacidad', href: '/es/privacitat' }), /política de privacidad/);
	});
});

describe('renderizarCasilla', () => {
	it('devuelve el identificador del idioma y el texto exacto que verá y guardará la persona', () => {
		const casilla = jsonValido().casillas['aptitud-adulto-v1'];
		assert.deepEqual(renderizarCasilla(casilla, DATOS, 'ca'), {
			idTexto: 'aptitud-adulto-v1-ca',
			texto: 'Declare que puc participar en el Torneig de Nadal de Montca Sports.',
			textoMostrado: 'Declare que puc participar en el Torneig de Nadal de Montca Sports.',
		});
		assert.deepEqual(renderizarCasilla(casilla, DATOS, 'es'), {
			idTexto: 'aptitud-adulto-v1',
			texto: 'Declaro que puedo participar en el Torneo de Navidad de Montca Sports.',
			textoMostrado: 'Declaro que puedo participar en el Torneo de Navidad de Montca Sports.',
		});
	});

	it('lo que se guarda es el texto literal; lo que se pinta lleva además el enlace (A3)', () => {
		const a3 = jsonValido().casillas['proteccion-datos-menor-v2'];
		assert.deepEqual(renderizarCasilla(a3, DATOS, 'es'), {
			idTexto: 'proteccion-datos-menor-v2',
			texto: 'He leído la política de privacidad de Montca Actiu.',
			textoMostrado: 'He leído la [política de privacidad](/es/privacitat) de Montca Actiu.',
		});
		assert.equal(
			renderizarCasilla(a3, DATOS, 'ca').textoMostrado,
			'He llegit la [política de privacitat](/privacitat) de Montca Actiu.',
		);
	});
});

describe('leerTextosLegales', () => {
	it('acepta el JSON con la forma del contrato', () => {
		const leido = leerTextosLegales(jsonValido());
		assert.equal(leido.versionPrivacidad, 'privacidad-v1');
		assert.equal(leido.casillas['salud-menor-v2'].obligatoria, 'si-salud');
		assert.equal(leido.casillas['salud-menor-v2'].es.borrador, true);
	});

	it('conserva la nota visible, el enlace de A3, la casilla del recuadro y los datos del evento', () => {
		const leido = leerTextosLegales(jsonValido());
		assert.equal(leido.casillas['aptitud-adulto-v1'].es.nota, 'Obligatoria. Sin marcarla no puede inscribirse.');
		assert.equal(leido.casillas['salud-menor-v2'].es.nota, null);
		assert.deepEqual(leido.casillas['proteccion-datos-menor-v2'].ca.enlace, { texto: 'política de privacitat', href: '/privacitat' });
		assert.equal(leido.capas['capa-crear-equipo-infantil-cadet'].casilla?.es, 'He leído la [política de privacidad](/es/privacitat).');
		assert.equal(leido.capas['capa-crear-equipo-juvenil-senior'].casilla, undefined);
		assert.deepEqual(leido.datosEvento['torneig-nadal-2026'], DATOS);
	});

	it('acepta el JSON en texto, como llega de un archivo', () => {
		const leido = leerTextosLegales(JSON.stringify(jsonValido()));
		assert.equal(Object.keys(leido.casillas).length, 3);
	});

	it('falla con un mensaje que dice cómo regenerarlo si el texto no es JSON', () => {
		assert.throws(() => leerTextosLegales('{ roto'), /generar:legal/);
	});

	const casos: [string, (json: any) => void, RegExp][] = [
		['sin versión de la política', (j) => delete j.versionPrivacidad, /versionPrivacidad/],
		['versión con otra forma', (j) => (j.versionPrivacidad = 'v1'), /versionPrivacidad/],
		['casilla sin el texto en valenciano', (j) => delete j.casillas['aptitud-adulto-v1'].ca, /aptitud-adulto-v1.*ca/],
		['casilla sin el texto en castellano', (j) => delete j.casillas['aptitud-adulto-v1'].es, /aptitud-adulto-v1.*es/],
		['plantilla vacía', (j) => (j.casillas['aptitud-adulto-v1'].es.plantilla = ' '), /plantilla/],
		['borrador que no es booleano', (j) => (j.casillas['aptitud-adulto-v1'].es.borrador = 'no'), /borrador/],
		['obligatoria con un valor raro', (j) => (j.casillas['aptitud-adulto-v1'].obligatoria = 'a veces'), /obligatoria/],
		['formulario desconocido', (j) => (j.casillas['aptitud-adulto-v1'].formulario = 'otro'), /formulario/],
		['identificador del castellano distinto de la clave', (j) => (j.casillas['aptitud-adulto-v1'].es.idTexto = 'otro'), /idTexto/],
		['identificador del valenciano sin el sufijo -ca', (j) => (j.casillas['aptitud-adulto-v1'].ca.idTexto = 'aptitud-adulto-v1'), /idTexto/],
		['capa sin un idioma', (j) => delete j.capas['capa-crear-equipo-juvenil-senior'].ca, /capa-crear-equipo-juvenil-senior/],
		['sin casillas', (j) => (j.casillas = {}), /casillas/],
		['sin la clave nota', (j) => delete j.casillas['aptitud-adulto-v1'].es.nota, /nota/],
		['nota que no es texto ni null', (j) => (j.casillas['aptitud-adulto-v1'].es.nota = 5), /nota/],
		['nota vacía', (j) => (j.casillas['aptitud-adulto-v1'].es.nota = ' '), /nota/],
		['enlace sin texto', (j) => (j.casillas['proteccion-datos-menor-v2'].es.enlace.texto = ''), /enlace/],
		['enlace con una ruta que no es de la web', (j) => (j.casillas['proteccion-datos-menor-v2'].es.enlace.href = 'https://otra.web'), /enlace/],
		['enlace cuyo texto no está en la casilla', (j) => (j.casillas['proteccion-datos-menor-v2'].es.enlace.texto = 'cookies'), /enlace/],
		['casilla del recuadro sin un idioma', (j) => delete j.capas['capa-crear-equipo-infantil-cadet'].casilla.ca, /casilla/],
		['sin datos del evento', (j) => delete j.datosEvento, /datosEvento/],
		['datos del evento con un hueco sin valor', (j) => (j.datosEvento['torneig-nadal-2026'].es.lugar = ''), /datosEvento/],
	];

	for (const [titulo, estropear, mensaje] of casos) {
		it(`falla: ${titulo}`, () => {
			const json = structuredClone(jsonValido());
			estropear(json);
			assert.throws(() => leerTextosLegales(json), mensaje);
		});
	}

	it('falla si lo que llega no es un objeto', () => {
		assert.throws(() => leerTextosLegales(null), /generar:legal/);
		assert.throws(() => leerTextosLegales(42), /generar:legal/);
	});
});
