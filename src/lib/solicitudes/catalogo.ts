/**
 * Catálogo del formulario de solicitudes (spec 003, data-model §1 y §2).
 *
 * Una sola lista de tipos y actividades para el formulario, el script del navegador y la Function. Los
 * nombres de las actividades son nombres propios de Montca (G2): salen del catálogo 2026-27 de
 * `docs/info-montca.md`. Montca Camp y la intermediación no están: van en «Pròximament» y tendrán su
 * «Avisa'm» (D5). No se menciona el pasaporte del Repte (decisión de Saúl, 22/12/2026).
 *
 * Lógica pura: lo puede importar el navegador.
 */
import type { Idioma } from '../../components/textos-navegacion.ts';

export type IdTipo = 'particular' | 'grup' | 'escola' | 'empresa' | 'entitat';
export type CampoExtra = 'entidad' | 'personas' | 'edades' | 'fecha';
export type IdActividad = 'scape-room-castell' | 'ultim-refugi' | 'dia-de-campament' | 'rutes' | 'sports' | 'repte-5-cims' | 'no-ho-se';

export interface Tipo {
	id: IdTipo;
	nombre: Record<Idioma, string>;
	campos: readonly CampoExtra[];
}

export interface Actividad {
	id: IdActividad;
	nombre: Record<Idioma, string>;
}

const CAMPOS_GRUPO: readonly CampoExtra[] = ['personas', 'edades', 'fecha'];
const CAMPOS_ENTIDAD: readonly CampoExtra[] = ['entidad', 'personas', 'edades', 'fecha'];

/** Los cinco tipos de D2, en el orden en que salen en el formulario. */
export const TIPOS: readonly Tipo[] = [
	{ id: 'particular', nombre: { ca: 'Particular', es: 'Particular' }, campos: [] },
	{ id: 'grup', nombre: { ca: "Grup d'amics o família", es: 'Grupo de amigos o familia' }, campos: CAMPOS_GRUPO },
	{ id: 'escola', nombre: { ca: 'Escola o AMPA', es: 'Escuela o AMPA' }, campos: CAMPOS_ENTIDAD },
	{ id: 'empresa', nombre: { ca: 'Empresa', es: 'Empresa' }, campos: CAMPOS_ENTIDAD },
	{ id: 'entitat', nombre: { ca: 'Ajuntament o entitat', es: 'Ayuntamiento o entidad' }, campos: CAMPOS_ENTIDAD },
];

/** Las actividades de G2. «No ho sé / altra» va la última. */
export const ACTIVIDADES: readonly Actividad[] = [
	{ id: 'scape-room-castell', nombre: { ca: 'Scape Room Castell', es: 'Scape Room Castell' } },
	{ id: 'ultim-refugi', nombre: { ca: 'Últim Refugi', es: 'Últim Refugi' } },
	{ id: 'dia-de-campament', nombre: { ca: 'Dia de Campament', es: 'Dia de Campament' } },
	{ id: 'rutes', nombre: { ca: 'Montca Rutes', es: 'Montca Rutes' } },
	{ id: 'sports', nombre: { ca: 'Montca Sports', es: 'Montca Sports' } },
	{ id: 'repte-5-cims', nombre: { ca: 'Repte 5 Cims', es: 'Repte 5 Cims' } },
	{ id: 'no-ho-se', nombre: { ca: 'No ho sé / altra', es: 'No lo sé / otra' } },
];

/** La actividad que se guarda si no se elige ninguna. */
export const ACTIVIDAD_POR_DEFECTO: IdActividad = 'no-ho-se';

/** Límites de los campos (data-model §3) y el tiempo mínimo del antispam (D8). */
export const LIMITES = {
	nombre: 200,
	entidad: 200,
	edades: 200,
	fecha: 100,
	mensaje: 3000,
	correo: 254,
	personasMinimo: 1,
	personasMaximo: 1000,
	telefonoMinimoCifras: 9,
	telefonoMaximoCifras: 15,
	tiempoMinimoMs: 3000,
} as const;

export function esTipo(valor: unknown): valor is IdTipo {
	return typeof valor === 'string' && TIPOS.some((tipo) => tipo.id === valor);
}

export function esActividad(valor: unknown): valor is IdActividad {
	return typeof valor === 'string' && ACTIVIDADES.some((actividad) => actividad.id === valor);
}

/** Los campos extra que pide el tipo, en el orden del formulario. */
export function camposDelTipo(tipo: IdTipo): CampoExtra[] {
	return [...(TIPOS.find((t) => t.id === tipo)?.campos ?? [])];
}

export function nombreTipo(tipo: IdTipo, idioma: Idioma): string {
	return TIPOS.find((t) => t.id === tipo)?.nombre[idioma] ?? tipo;
}

export function nombreActividad(actividad: IdActividad, idioma: Idioma): string {
	return ACTIVIDADES.find((a) => a.id === actividad)?.nombre[idioma] ?? actividad;
}
