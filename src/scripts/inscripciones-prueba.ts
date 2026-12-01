/**
 * Modo `prueba` del cliente de inscripciones (T041, plan «Reparto entre las dos personas»).
 *
 * Responde a `/api/…` con respuestas de ejemplo que tienen la forma de `contracts/api-publica.md`,
 * sin red ni base de datos, para construir y revisar los formularios mientras no hay servidor.
 * Lo activa `PUBLIC_INSCRIPCIONES_MODO=prueba`; el build de producción lo rechaza
 * (`validarEntornoFuente`, T035). Solo existe en el navegador de quien lo pide: no guarda nada, ni
 * en el navegador ni fuera, más allá de la memoria de la página abierta (el mismo `claveEnvio` que
 * se repite, para enseñar `reutilizado`).
 *
 * ── Cómo provocar cada estado ──
 * Equipos (`POST /api/equipos`), por el nombre del equipo:
 *   «repetido» o «repetit» → nombre_repetido · «ofensivo» u «ofensiu» → nombre_ofensivo ·
 *   «cerradas» o «tancades» → inscripciones_cerradas · «completa» → categoria_completa ·
 *   «limite» → limite_intentos (8 minutos) · «caido» o «caigut» → no_disponible ·
 *   «correo» o «correu» → éxito con avisoCorreo. Cualquier otro nombre: éxito.
 *   La fecha de nacimiento decide la categoría como en el servidor (2010 o antes: juvenil/sénior;
 *   2011 a 2014: infantil/cadete; 2015 o después: sin_categoria) y una categoría que no cuadra da
 *   fuera_de_categoria. Sin las casillas obligatorias: casilla_obligatoria con `campos`.
 * Acceso (`POST /api/acceso`), por el código de equipo: 000000 → codigo_no_valido · 111111 →
 *   limite_intentos · 222222 → equipo completo · 333333 → inscripciones cerradas · 654321 → equipo
 *   infantil/cadete (formulario de tutor) · cualquier otro de seis cifras → equipo juvenil/sénior.
 *   Con token: usa `TOKENS_PRUEBA` (`invalido`, `completo`, `cerradas`, `infantil`, `juvenil`).
 *
 * Los endpoints que todavía no tienen respuesta de ejemplo (verificar, reenviar, estado y gestión)
 * dicen `no_implementado`, como el servidor, en vez de inventarla.
 */
import type { RespuestaApi, SimuladorApi } from './inscripciones-cliente.ts';

/** Tokens de ejemplo, de 22 caracteres como los reales, para abrir `/inscripcio/…/#t=<token>` en local. */
export const TOKENS_PRUEBA = {
	juvenil: 'PruebaJuvenilSenior001',
	infantil: 'PruebaInfantilCadet001',
	completo: 'PruebaEquipoCompleto01',
	cerradas: 'PruebaCerradas00000001',
	invalido: 'PruebaEnlaceInvalido01',
	gestion: 'PruebaGestionPanel0001',
	reanudacion: 'PruebaReanudar00000001',
} as const;

const CODIGO_EQUIPO_EJEMPLO = '048213';
const CODIGO_INFANTIL = '654321';
const ESPERA_LIMITE_SEGUNDOS = 480;
const MINUTOS_CODIGO = 30;
const HORAS_INSCRIPCION = 48;
/** Años de nacimiento que separan las categorías (RN-01). */
const ULTIMO_ANIO_JUVENIL_SENIOR = 2010;
const ULTIMO_ANIO_INFANTIL_CADET = 2014;
const RETARDO_POR_DEFECTO_MS = 400;
const ORIGEN_POR_DEFECTO = 'https://ejemplo.montca.test';

type Categoria = 'juvenil-senior' | 'infantil-cadet';
type Cuerpo = Record<string, unknown>;

export interface OpcionesSimulador {
	/** Espera antes de responder, para que se vea el botón ocupado. 0 en las pruebas. */
	retardoMs?: number;
	/** Origen de los enlaces que devuelve. Por defecto, el de la página. */
	origen?: string;
	/** Solo para las pruebas. */
	ahora?: () => Date;
}

function esObjeto(valor: unknown): valor is Cuerpo {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string {
	return typeof valor === 'string' ? valor : '';
}

function error(codigo: string, extras: Record<string, unknown> = {}): RespuestaApi {
	return { ok: false, error: codigo, ...extras };
}

function categoriaDeAnio(anio: number): Categoria | 'sin-categoria' {
	if (anio <= ULTIMO_ANIO_JUVENIL_SENIOR) {
		return 'juvenil-senior';
	}
	return anio <= ULTIMO_ANIO_INFANTIL_CADET ? 'infantil-cadet' : 'sin-categoria';
}

/** Casillas obligatorias que faltan, con su código, para el `campos` de `casilla_obligatoria`. */
function casillasQueFaltan(marcadas: unknown, obligatorias: readonly string[]): Record<string, string> {
	const casillas = esObjeto(marcadas) ? marcadas : {};
	const campos: Record<string, string> = {};
	for (const nombre of obligatorias) {
		if (casillas[nombre] !== true) {
			campos[nombre] = 'casilla_obligatoria';
		}
	}
	return campos;
}

function faltanCasillas(campos: Record<string, string>): RespuestaApi | null {
	return Object.keys(campos).length > 0 ? error('casilla_obligatoria', { campos }) : null;
}

/** El motivo por el que un token de ejemplo no da acceso al formulario, o `null` si lo da. */
function motivoDeToken(token: string): 'equipo_completo' | 'inscripciones_cerradas' | null {
	if (token === TOKENS_PRUEBA.completo) {
		return 'equipo_completo';
	}
	return token === TOKENS_PRUEBA.cerradas ? 'inscripciones_cerradas' : null;
}

export function crearSimulador(opciones: OpcionesSimulador = {}): SimuladorApi {
	const retardoMs = opciones.retardoMs ?? RETARDO_POR_DEFECTO_MS;
	const ahora = opciones.ahora ?? (() => new Date());
	const origen = (opciones.origen ?? globalThis.location?.origin ?? ORIGEN_POR_DEFECTO).replace(/\/+$/, '');

	/** `claveEnvio` ya vistos y lo que se respondió: el segundo envío es `reutilizado` (FR-018). */
	const equiposCreados = new Map<string, RespuestaApi>();
	const menoresEnviados = new Map<string, string>();
	const identidadesPendientes = new Map<string, string>();

	const prefijo = (idioma: unknown) => (idioma === 'es' ? '/es' : '');

	function crearEquipo(cuerpo: Cuerpo): RespuestaApi {
		const categoria = cuerpo.categoria;
		if (categoria !== 'juvenil-senior' && categoria !== 'infantil-cadet') {
			return error('cuerpo_no_valido');
		}
		const clave = texto(cuerpo.claveEnvio);
		const previa = clave === '' ? undefined : equiposCreados.get(clave);
		if (previa !== undefined) {
			return { ...previa, reutilizado: true };
		}

		const capitan = esObjeto(cuerpo.capitan) ? cuerpo.capitan : {};
		const fecha = texto(categoria === 'juvenil-senior' ? capitan.fechaNacimiento : cuerpo.fechaNacimientoCapitan);
		const anio = Number.parseInt(fecha.slice(0, 4), 10);
		if (Number.isNaN(anio)) {
			return error('cuerpo_no_valido');
		}
		const deLaFecha = categoriaDeAnio(anio);
		if (deLaFecha === 'sin-categoria') {
			return error('sin_categoria');
		}
		if (deLaFecha !== categoria) {
			return error('fuera_de_categoria', { categoriaCorrecta: deLaFecha });
		}

		const obligatorias = categoria === 'juvenil-senior' ? casillasQueFaltan(cuerpo.casillas, ['normas', 'aptitud', 'proteccionDatos']) : casillasQueFaltan({ privacidadLeida: cuerpo.privacidadLeida }, ['privacidadLeida']);
		const sinCasillas = faltanCasillas(obligatorias);
		if (sinCasillas !== null) {
			return sinCasillas;
		}

		const nombre = texto(esObjeto(cuerpo.equipo) ? cuerpo.equipo.nombre : '');
		const marca = nombre.toLowerCase();
		const trucos: Array<[RegExp, RespuestaApi]> = [
			[/repetid|repetit/, error('nombre_repetido')],
			[/ofensiv|ofensiu/, error('nombre_ofensivo')],
			[/cerrada|tancade/, error('inscripciones_cerradas')],
			[/completa/, error('categoria_completa')],
			[/limite/, error('limite_intentos', { reintentarEnSegundos: ESPERA_LIMITE_SEGUNDOS })],
			[/caido|caigut/, error('no_disponible')],
		];
		for (const [patron, respuesta] of trucos) {
			if (patron.test(marca)) {
				return respuesta;
			}
		}

		const base = `${origen}${prefijo(cuerpo.idioma)}`;
		const token = categoria === 'juvenil-senior' ? TOKENS_PRUEBA.juvenil : TOKENS_PRUEBA.infantil;
		const respuesta: RespuestaApi = {
			ok: true,
			equipo: { nombre, categoria },
			enlaceInvitacion: `${base}/inscripcio/equip/#t=${token}`,
			codigo: CODIGO_EQUIPO_EJEMPLO,
			enlaceGestion: `${base}/inscripcio/gestio/#g=${TOKENS_PRUEBA.gestion}`,
			reutilizado: false,
		};
		if (/correo|correu/.test(marca)) {
			respuesta.avisoCorreo = true;
		}
		if (clave !== '') {
			equiposCreados.set(clave, respuesta);
		}
		return respuesta;
	}

	function acceso(cuerpo: Cuerpo): RespuestaApi {
		const entradas = ['codigo', 'token', 'tokenReanudacion'].filter((clave) => clave in cuerpo);
		if (entradas.length !== 1) {
			return error('cuerpo_no_valido');
		}
		const juvenil = { nombre: 'Los Rayos', categoria: 'juvenil-senior' };
		const infantil = { nombre: 'Els Cadets', categoria: 'infantil-cadet' };

		if (entradas[0] === 'codigo') {
			const codigo = texto(cuerpo.codigo).replace(/\s+/g, '');
			if (!/^\d{6}$/.test(codigo) || codigo === '000000') {
				return error('codigo_no_valido');
			}
			if (codigo === '111111') {
				return error('limite_intentos', { reintentarEnSegundos: ESPERA_LIMITE_SEGUNDOS });
			}
			if (codigo === '222222') {
				return { ok: true, equipo: juvenil, admite: false, motivo: 'equipo_completo' };
			}
			if (codigo === '333333') {
				return { ok: true, equipo: juvenil, admite: false, motivo: 'inscripciones_cerradas' };
			}
			const esInfantil = codigo === CODIGO_INFANTIL;
			return {
				ok: true,
				equipo: esInfantil ? infantil : juvenil,
				formulario: esInfantil ? 'tutor' : 'adulto',
				admite: true,
				// Con el código, la respuesta lleva el token de invitación: los formularios no aceptan el código (FR-028).
				token: esInfantil ? TOKENS_PRUEBA.infantil : TOKENS_PRUEBA.juvenil,
			};
		}

		const token = texto(cuerpo[entradas[0]]);
		if (token === '' || token === TOKENS_PRUEBA.invalido) {
			return error('enlace_no_valido');
		}
		if (entradas[0] === 'tokenReanudacion') {
			return { ok: true, equipo: infantil, formulario: 'tutor', admite: true };
		}
		const motivo = motivoDeToken(token);
		if (motivo !== null) {
			return { ok: true, equipo: juvenil, admite: false, motivo };
		}
		const esInfantil = token === TOKENS_PRUEBA.infantil;
		return { ok: true, equipo: esInfantil ? infantil : juvenil, formulario: esInfantil ? 'tutor' : 'adulto', admite: true };
	}

	/** Errores del token de un formulario de unirse, o `null` si deja pasar. Un `codigo` no vale (FR-028). */
	function errorDeEntrada(cuerpo: Cuerpo, aceptaReanudacion: boolean): RespuestaApi | null {
		if ('codigo' in cuerpo) {
			return error('cuerpo_no_valido');
		}
		const token = texto(aceptaReanudacion && 'tokenReanudacion' in cuerpo ? cuerpo.tokenReanudacion : cuerpo.token);
		if (token === '' || token === TOKENS_PRUEBA.invalido) {
			return error('enlace_no_valido');
		}
		const motivo = motivoDeToken(token);
		return motivo === null ? null : error(motivo);
	}

	function unirseAdulto(cuerpo: Cuerpo): RespuestaApi {
		const delToken = errorDeEntrada(cuerpo, false);
		if (delToken !== null) {
			return delToken;
		}
		const sinCasillas = faltanCasillas(casillasQueFaltan(cuerpo.casillas, ['normas', 'aptitud', 'proteccionDatos']));
		if (sinCasillas !== null) {
			return sinCasillas;
		}
		return { ok: true, jugador: { estado: 'inscrito_pendiente_pago' }, equipo: { nombre: 'Los Rayos' } };
	}

	function inscribirMenor(cuerpo: Cuerpo): RespuestaApi {
		const delToken = errorDeEntrada(cuerpo, true);
		if (delToken !== null) {
			return delToken;
		}
		const sinCasillas = faltanCasillas(casillasQueFaltan(cuerpo.casillas, ['a1', 'a2', 'a3', 'a5']));
		if (sinCasillas !== null) {
			return sinCasillas;
		}
		const casillas = esObjeto(cuerpo.casillas) ? cuerpo.casillas : {};
		const salud = esObjeto(cuerpo.salud) ? Object.values(cuerpo.salud) : [];
		if (salud.some((dato) => texto(dato).trim() !== '') && casillas.a4 !== true) {
			return error('salud_sin_consentimiento');
		}

		const clave = texto(cuerpo.claveEnvio);
		const menor = esObjeto(cuerpo.menor) ? cuerpo.menor : {};
		const identidad = `${texto(menor.nombre).trim().toLowerCase()}|${texto(menor.fechaNacimiento)}`;
		const reutilizado = clave !== '' && menoresEnviados.get(clave) === identidad;
		const anterior = identidadesPendientes.get(identidad);
		// Un segundo envío del mismo menor, con otra clave, sustituye al pendiente (FR-103).
		const sustituida = !reutilizado && anterior !== undefined;
		if (clave !== '') {
			menoresEnviados.set(clave, identidad);
		}
		identidadesPendientes.set(identidad, clave);

		const ahoraMs = ahora().getTime();
		return {
			ok: true,
			tokenReanudacion: TOKENS_PRUEBA.reanudacion,
			caduca: {
				codigoEn: new Date(ahoraMs + MINUTOS_CODIGO * 60_000).toISOString(),
				inscripcionEn: new Date(ahoraMs + HORAS_INSCRIPCION * 3_600_000).toISOString(),
			},
			reutilizado,
			sustituida,
		};
	}

	const SIN_RESPUESTA_DE_EJEMPLO = [
		'/api/inscripciones/menor/verificar',
		'/api/inscripciones/menor/reenviar',
		'/api/inscripciones/menor/estado',
		'/api/gestion/panel',
		'/api/gestion/recuperar',
	];

	return async function simular(ruta: string, cuerpo: object): Promise<RespuestaApi> {
		if (retardoMs > 0) {
			await new Promise((resolver) => setTimeout(resolver, retardoMs));
		}
		const datos = esObjeto(cuerpo) ? cuerpo : {};
		switch (ruta) {
			case '/api/equipos':
				return crearEquipo(datos);
			case '/api/acceso':
				return acceso(datos);
			case '/api/jugadores/adulto':
				return unirseAdulto(datos);
			case '/api/inscripciones/menor':
				return inscribirMenor(datos);
			default:
				return SIN_RESPUESTA_DE_EJEMPLO.includes(ruta) ? error('no_implementado') : error('no_encontrado');
		}
	};
}
