/**
 * Funciones puras del Apps Script de solicitudes (spec 003, contracts/apps-script.md, data-model §4 y §5).
 *
 * `Logica.js` se carga en un contexto `node:vm` (`cargar.ts`): los objetos que devuelve son de otro
 * contexto, así que se comparan pasándolos antes por JSON.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import tabla from './casos-validacion.json' with { type: 'json' };
import { TIPOS } from '../../src/lib/solicitudes/catalogo.ts';
import { cargarScript } from './cargar.ts';

const { Logica } = cargarScript();
const plano = (valor: unknown) => JSON.parse(JSON.stringify(valor));

/** Lo que añade la Function a lo que escribe la persona (contracts/apps-script.md). */
const EXTRA_DE_LA_FUNCTION = { tipoNombre: 'Escola o AMPA', actividadNombre: 'Montca Rutes', versionPrivacidad: 'privacidad-v1' };

function expandir(valor: string): string {
	const largo = /^@@(\d+)$/.exec(valor);
	return largo ? 'a'.repeat(Number(largo[1])) : valor;
}

describe('nombres de los tipos', () => {
	it('son los del catálogo de la web en valenciano (la Function los manda así)', () => {
		assert.deepEqual(plano(Logica.NOMBRES_TIPOS), Object.fromEntries(TIPOS.map((tipo) => [tipo.id, tipo.nombre.ca])));
	});
});

describe('secretoValido', () => {
	it('solo con el mismo secreto, y nunca con uno vacío', () => {
		assert.equal(Logica.secretoValido('abc123', 'abc123'), true);
		assert.equal(Logica.secretoValido('abc124', 'abc123'), false);
		assert.equal(Logica.secretoValido('abc', 'abc123'), false);
		assert.equal(Logica.secretoValido('', ''), false);
		assert.equal(Logica.secretoValido('abc', ''), false);
		assert.equal(Logica.secretoValido(undefined, null), false);
		assert.equal(Logica.secretoValido(123, '123'), false);
	});
});

describe('validarSolicitud · tabla compartida con la Function', () => {
	for (const caso of tabla.casos.filter((c) => !('soloServidor' in c && c.soloServidor))) {
		it(caso.nombre, () => {
			const base = tabla.base[caso.tipo as keyof typeof tabla.base] as Record<string, string>;
			const cambios = Object.fromEntries(Object.entries(caso.cambios as Record<string, string>).map(([campo, valor]) => [campo, expandir(valor)]));
			const resultado = plano(Logica.validarSolicitud({ ...base, ...EXTRA_DE_LA_FUNCTION, ...cambios }));
			assert.deepEqual(resultado.ok ? {} : resultado.campos, caso.errores);
		});
	}
});

describe('validarSolicitud · lo que llega de la Function', () => {
	const solicitud = {
		...(tabla.base.escola as Record<string, string>),
		...EXTRA_DE_LA_FUNCTION,
		personas: 25,
	};

	it('acepta personas como número', () => {
		assert.equal(Logica.validarSolicitud(solicitud).ok, true);
	});

	it('en un particular acepta personas null', () => {
		const resultado = Logica.validarSolicitud({ ...(tabla.base.particular as Record<string, string>), ...EXTRA_DE_LA_FUNCTION, personas: null });
		assert.equal(resultado.ok, true);
	});

	it('exige los nombres y la versión que pone la Function', () => {
		const resultado = plano(Logica.validarSolicitud({ ...solicitud, tipoNombre: '', versionPrivacidad: ' ' }));
		assert.equal(resultado.ok, false);
		assert.equal(resultado.campos.tipoNombre, 'obligatorio');
		assert.equal(resultado.campos.versionPrivacidad, 'obligatorio');
	});

	it('sin objeto no lanza', () => {
		assert.equal(Logica.validarSolicitud(null).ok, false);
		assert.equal(Logica.validarSolicitud('x').ok, false);
	});
});

describe('filaDeSolicitud (data-model §4)', () => {
	const ahora = new Date('2026-12-22T10:30:00Z');
	const datos = {
		tipo: 'escola',
		tipoNombre: 'Escola o AMPA',
		nombre: 'Joan Soler',
		correo: 'joan@example.test',
		telefono: '+34 600 11 22 33',
		entidad: 'CEIP El Castell',
		personas: 25,
		edades: '10 i 11 anys',
		fecha: 'finals de maig',
		actividad: 'dia-de-campament',
		actividadNombre: 'Dia de Campament',
		mensaje: '=SUMA(A1)\nsegona línia',
		idioma: 'es',
		versionPrivacidad: 'privacidad-v1',
	};

	it('sigue el orden A–R, empieza en «nova» y no lleva el hash de la IP', () => {
		const fila = Logica.filaDeSolicitud({ ...datos, ipHash: 'f'.repeat(64) }, ahora);
		assert.equal(fila.length, 18);
		assert.equal(fila.length, Logica.COLUMNAS.length);
		assert.equal(fila[0].getTime(), ahora.getTime());
		assert.deepEqual(plano(fila.slice(1)), [
			'Escola o AMPA',
			'Joan Soler',
			'joan@example.test',
			"'+34 600 11 22 33",
			'CEIP El Castell',
			25,
			'10 i 11 anys',
			'finals de maig',
			'Dia de Campament',
			"'=SUMA(A1)\nsegona línia",
			'es',
			'Sí (privacidad-v1)',
			'nova',
			'',
			'',
			'',
			'',
		]);
		assert.ok(!JSON.stringify(fila).includes('ffff'));
	});

	it('sin personas, la celda queda vacía', () => {
		assert.equal(Logica.filaDeSolicitud({ ...datos, personas: null }, ahora)[6], '');
	});

	it('Estat, Data de tancament y Avís no enviat son la 14, la 17 y la 18 (Codigo.js usa esos números)', () => {
		assert.equal(Logica.COLUMNAS[13], 'Estat');
		assert.equal(Logica.COLUMNAS[16], 'Data de tancament');
		assert.equal(Logica.COLUMNAS[17], 'Avís no enviat');
		assert.equal(Logica.COLUMNA_ESTADO, 13);
		assert.equal(Logica.COLUMNA_CIERRE, 16);
	});

	it('las cabeceras son las del contrato', () => {
		assert.deepEqual(plano(Logica.COLUMNAS), [
			'Data',
			'Tipus',
			'Nom',
			'Correu',
			'Telèfon',
			'Entitat',
			'Persones',
			'Edats',
			'Data aproximada',
			'Activitat',
			'Missatge',
			'Idioma',
			'Privacitat',
			'Estat',
			'Responsable',
			'Notes',
			'Data de tancament',
			'Avís no enviat',
		]);
		assert.deepEqual(plano(Logica.ESTADOS), ['nova', 'contestada', 'en curs', 'tancada']);
	});
});

describe('textoSeguro', () => {
	it('pone un apóstrofo delante de lo que la hoja calcularía', () => {
		for (const peligroso of ['=1+1', '+34 600', '-5', '@suma']) {
			assert.equal(Logica.textoSeguro(peligroso), `'${peligroso}`);
		}
		for (const normal of ['Hola', '', '1 + 1', 'a=b']) {
			assert.equal(Logica.textoSeguro(normal), normal);
		}
		assert.equal(Logica.textoSeguro(undefined), '');
	});
});

describe('enlaceFila y destinatarios', () => {
	it('monta el enlace a la fila', () => {
		assert.equal(Logica.enlaceFila('https://docs.example/d/ID/edit', 123, 7), 'https://docs.example/d/ID/edit#gid=123&range=A7');
	});

	it('separa las direcciones por comas y quita los huecos', () => {
		assert.deepEqual(plano(Logica.destinatarios('a@x.es, ,b@x.es ')), ['a@x.es', 'b@x.es']);
		assert.deepEqual(plano(Logica.destinatarios('')), []);
		assert.deepEqual(plano(Logica.destinatarios(null)), []);
	});

	it('la lista de responsables se lee igual', () => {
		assert.deepEqual(plano(Logica.destinatarios('Iker, Pablo')), ['Iker', 'Pablo']);
	});
});

describe('fechaDeCierre (onEdit)', () => {
	const ahora = new Date('2026-12-22T10:00:00Z');

	it('al entrar en «tancada» pone la fecha; al salir, la borra', () => {
		assert.deepEqual(plano(Logica.fechaDeCierre('en curs', 'tancada', ahora)), { cambiar: true, valor: ahora.toISOString() });
		assert.deepEqual(plano(Logica.fechaDeCierre('tancada', 'en curs', ahora)), { cambiar: true, valor: '' });
	});

	it('otro cambio no toca la fecha', () => {
		assert.deepEqual(plano(Logica.fechaDeCierre('nova', 'contestada', ahora)), { cambiar: false });
		assert.deepEqual(plano(Logica.fechaDeCierre('tancada', 'tancada', ahora)), { cambiar: false });
	});

	it('sin estado anterior conocido (pegar o deshacer): tancada pone la fecha y otro estado la borra', () => {
		assert.equal(Logica.fechaDeCierre(undefined, 'tancada', ahora).cambiar, true);
		assert.deepEqual(plano(Logica.fechaDeCierre(undefined, 'nova', ahora)), { cambiar: true, valor: '' });
	});
});

describe('límite de 5 por hora (US6, data-model §5)', () => {
	// Por hora UTC: Madrid va una o dos horas por delante, así que sus horas empiezan y acaban a la vez.
	it('la clave lleva el hash y la hora', () => {
		const hash = 'a'.repeat(64);
		assert.equal(Logica.claveIntentos(hash, new Date('2026-12-22T10:59:59Z')), `sol:${hash}:2026122210`);
		assert.equal(Logica.claveIntentos(hash, new Date('2026-12-22T11:00:00Z')), `sol:${hash}:2026122211`);
		assert.equal(Logica.claveIntentos(hash, new Date('2026-07-01T09:05:00Z')), `sol:${hash}:2026070109`);
	});

	it('la caducidad acaba con la hora y nunca es menor de 1 s', () => {
		assert.equal(Logica.segundosHastaFinDeHora(new Date('2026-12-22T10:00:00Z')), 3600);
		assert.equal(Logica.segundosHastaFinDeHora(new Date('2026-12-22T10:59:30Z')), 30);
		assert.equal(Logica.segundosHastaFinDeHora(new Date('2026-12-22T10:59:59.900Z')), 1);
	});

	it('deja pasar hasta 5 y rechaza la sexta', () => {
		for (const cuenta of [0, 1, 2, 3, 4]) {
			assert.deepEqual(plano(Logica.decidirIntento(cuenta)), { permitido: true, nuevaCuenta: cuenta + 1 }, String(cuenta));
		}
		assert.equal(Logica.decidirIntento(5).permitido, false);
		assert.equal(Logica.decidirIntento(9).permitido, false);
	});

	it('una cuenta rara de la caché cuenta como 0', () => {
		assert.deepEqual(plano(Logica.decidirIntento(null)), { permitido: true, nuevaCuenta: 1 });
		assert.deepEqual(plano(Logica.decidirIntento('abc')), { permitido: true, nuevaCuenta: 1 });
		assert.deepEqual(plano(Logica.decidirIntento('3')), { permitido: true, nuevaCuenta: 4 });
	});
});

describe('avisoNoEnviado (columna R)', () => {
	it('dice qué correo no ha salido', () => {
		assert.equal(Logica.avisoNoEnviado({ aviso: false, respuesta: false }), '');
		assert.equal(Logica.avisoNoEnviado({ aviso: true, respuesta: false }), 'avís');
		assert.equal(Logica.avisoNoEnviado({ aviso: false, respuesta: true }), 'resposta');
		assert.equal(Logica.avisoNoEnviado({ aviso: true, respuesta: true }), 'avís i resposta');
	});
});

describe('filasCaducadas (US7, D17)', () => {
	const ahora = new Date('2026-12-22T09:00:00Z');
	const fila = (estado: string, cierre: Date | string) => {
		const valores: unknown[] = new Array(18).fill('');
		valores[13] = estado;
		valores[16] = cierre;
		return valores;
	};

	it('cuenta solo las tancades cerradas hace 12 meses o más', () => {
		const filas = [
			fila('tancada', new Date('2026-01-22T09:00:00Z')), // 11 meses: no
			fila('tancada', new Date('2025-12-22T08:00:00Z')), // 12 meses: sí
			fila('tancada', new Date('2025-11-22T09:00:00Z')), // 13 meses: sí
			fila('tancada', ''), // sin fecha: no
			fila('en curs', new Date('2024-01-01T09:00:00Z')), // no está tancada: no
		];
		assert.equal(Logica.filasCaducadas(filas, ahora), 2);
	});

	it('sin filas, cero', () => {
		assert.equal(Logica.filasCaducadas([], ahora), 0);
	});
});
