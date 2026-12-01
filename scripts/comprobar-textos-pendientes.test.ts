import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { ARCHIVOS_DE_TEXTOS, comprobarTextosPendientes, listarArchivosDeTextos } from './comprobar-textos-pendientes.ts';

const RAIZ_REAL = fileURLToPath(new URL('../', import.meta.url));
let temporal = '';

before(() => {
	temporal = mkdtempSync(join(tmpdir(), 'pendientes-'));
	mkdirSync(join(temporal, 'src/components/inscripciones'), { recursive: true });
	mkdirSync(join(temporal, 'src/lib/inscripciones/correo'), { recursive: true });
	writeFileSync(join(temporal, 'src/components/inscripciones/textos-inscripciones.ts'), "export const a = 'Texto listo';\n");
	writeFileSync(join(temporal, 'src/components/inscripciones/textos-nuevo.ts'), "export const b = {\n  ca: '[PENDIENTE] Falta este',\n};\n");
	writeFileSync(join(temporal, 'src/lib/inscripciones/correo/textos-correos.ts'), "export const c = 'Hola [PENDIENTE]';\n");
	writeFileSync(join(temporal, 'src/lib/inscripciones/correo/plantillas.ts'), "// no es un diccionario: '[PENDIENTE]' aquí no cuenta\n");
});

after(() => rmSync(temporal, { recursive: true, force: true }));

describe('comprobarTextosPendientes (puerta de build)', () => {
	it('conProduccion_fallaYDiceArchivoYLinea', () => {
		const resultado = comprobarTextosPendientes({ raiz: temporal, contexto: 'production' });
		assert.equal(resultado.ok, false);
		assert.deepEqual(
			resultado.pendientes.map((p) => `${p.archivo}:${p.linea}`).sort(),
			['src/components/inscripciones/textos-nuevo.ts:2', 'src/lib/inscripciones/correo/textos-correos.ts:1'],
		);
	});

	it('fueraDeProduccion_noFallaPeroLosCuenta', () => {
		for (const contexto of [undefined, 'dev', 'deploy-preview', 'branch-deploy']) {
			const resultado = comprobarTextosPendientes({ raiz: temporal, contexto });
			assert.equal(resultado.ok, true, String(contexto));
			assert.equal(resultado.pendientes.length, 2);
		}
	});

	it('soloMiraLosArchivosDeTextos_noLasPlantillas', () => {
		const archivos = listarArchivosDeTextos(temporal);
		assert.ok(archivos.every((archivo) => /\/textos-[^/]+\.ts$/.test(archivo)), archivos.join());
		assert.ok(!archivos.some((archivo) => archivo.endsWith('plantillas.ts')));
	});

	it('elMensajeDeErrorNombraLaMarcaYLosArchivos', () => {
		const resultado = comprobarTextosPendientes({ raiz: temporal, contexto: 'production' });
		assert.match(resultado.mensaje, /\[PENDIENTE\]/);
		assert.match(resultado.mensaje, /textos-nuevo\.ts/);
	});
});

describe('los diccionarios reales de inscripciones', () => {
	// Las frases que nadie ha redactado viven SOLO en estos archivos (`textos-pendientes-*.ts`): así las marcas no se
	// cuelan en los diccionarios que `diccionarios.test.ts` exige completos. Mientras haya alguna, el build de producción
	// falla a propósito (es la puerta que existe para eso). Cuando se aprueban y pasan al diccionario, el archivo se
	// borra y esta lista queda vacía.
	const ARCHIVOS_CON_PENDIENTES = ['src/components/inscripciones/textos-pendientes-unirse.ts'];

	it('lasMarcasPendientesSoloEstanEnLosArchivosDeTextosPendientes_yLaPuertaFallaEnProduccionMientrasHaya', () => {
		const resultado = comprobarTextosPendientes({ raiz: RAIZ_REAL, contexto: 'production' });
		const archivos = [...new Set(resultado.pendientes.map((pendiente) => pendiente.archivo))].sort();
		assert.deepEqual(archivos, ARCHIVOS_CON_PENDIENTES);
		assert.equal(resultado.ok, false);
		assert.equal(comprobarTextosPendientes({ raiz: RAIZ_REAL, contexto: undefined }).ok, true, 'fuera de producción solo avisa');
	});

	it('laBusquedaVeLosDiccionariosConocidos_asiLaPuertaNoSeQuedaSinNadaQueMirar', () => {
		const archivos = listarArchivosDeTextos(RAIZ_REAL).map((archivo) => archivo.split('/').pop());
		for (const esperado of ['textos-inscripciones.ts', 'textos-correos.ts', 'textos-crear-equipo.ts', 'textos-provisionales.ts']) {
			assert.ok(archivos.includes(esperado), esperado);
		}
		assert.ok(ARCHIVOS_DE_TEXTOS.length > 0);
	});
});
