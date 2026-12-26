/**
 * Comprueba `src/content/actividades/` y genera `src/lib/solicitudes/actividades.generated.json`, la lista de
 * actividades del formulario (spec 004, R2). Lo leen el navegador, la Function de Netlify y las pruebas, que no pueden
 * usar las colecciones de Astro.
 *
 * Uso: `npm run generar:actividades` (lo ejecutan `npm test` y `npm run build`). Si algo no cumple, no escribe nada.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { type Actividad, type ArchivoActividad, comprobarActividades, opcionesFormulario } from '../../src/lib/actividades/catalogo.ts';
import { llevaMetadatos } from '../../src/lib/actividades/metadatos-foto.ts';

const CARPETA = new URL('../../src/content/actividades/', import.meta.url);
const SALIDA = new URL('../../src/lib/solicitudes/actividades.generated.json', import.meta.url);

export function leerArchivosDeActividades(carpeta: URL = CARPETA): ArchivoActividad[] {
	return readdirSync(carpeta)
		.filter((nombre) => /\.ya?ml$/.test(nombre))
		.sort()
		.map((archivo) => {
			try {
				return { archivo, contenido: parse(readFileSync(new URL(archivo, carpeta), 'utf8')) };
			} catch (error) {
				throw new Error(`${archivo}: no es un YAML válido. ${error instanceof Error ? error.message : String(error)}`);
			}
		});
}

/** @throws Error si una foto no existe o lleva metadatos, que pueden decir dónde se hizo (FR-025). */
export function comprobarFotos(actividades: readonly Actividad[], carpeta: URL = CARPETA): void {
	for (const { id, data } of actividades) {
		(data.fotos ?? []).forEach(({ archivo }, i) => {
			const foto = new URL(archivo, carpeta);
			if (!existsSync(foto)) {
				throw new Error(`${id} · fotos.${i}.archivo: no existe ${archivo}`);
			}
			if (llevaMetadatos(readFileSync(foto))) {
				throw new Error(`${id} · fotos.${i}.archivo: ${archivo} lleva metadatos, que pueden decir dónde se hizo. Guárdala sin ellos.`);
			}
		});
	}
}

if (import.meta.main) {
	try {
		const actividades = comprobarActividades(leerArchivosDeActividades());
		comprobarFotos(actividades);
		const opciones = opcionesFormulario(actividades);
		writeFileSync(SALIDA, `${JSON.stringify(opciones, null, 2)}\n`, 'utf8');
		console.log(`Actividades del formulario generadas: ${opciones.length}.`);
	} catch (error) {
		console.error(`No se han podido generar las actividades:\n${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
