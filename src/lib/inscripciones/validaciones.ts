/**
 * Validaciones de los datos de una inscripción (FR-017, FR-036): DNI/NIE, correo, teléfono y fechas.
 *
 * Son reglas puras, sin red ni reloj: la hora «de hoy» se pasa siempre como parámetro (`AAAA-MM-DD`,
 * en Madrid) para que el resultado no dependa de cuándo se ejecute. Las usan la Function (que valida
 * todo otra vez, FR-030) y el formulario del navegador, que es la misma regla en un solo sitio.
 */

/** Edad a partir de la cual se puede ser tutor legal (FR-036). */
export const EDAD_MAYORIA = 18;

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
const LONGITUD_MAXIMA_CORREO = 254;
const LONGITUD_MAXIMA_PARTE_LOCAL = 64;
const DIGITOS_TELEFONO_ESPANOL = 9;
const DIGITOS_MINIMOS_INTERNACIONAL = 8;
const DIGITOS_MAXIMOS_INTERNACIONAL = 15;

const PARTE_LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMINIO = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

export interface FechaIso {
	anio: number;
	mes: number;
	dia: number;
}

export type ResultadoDniNie =
	| { ok: true; valor: string }
	| { ok: false; motivo: 'vacio' | 'formato' | 'letra' };

/**
 * Descompone una fecha `AAAA-MM-DD`. Devuelve `null` si el formato es otro o si el día no existe
 * en el calendario (30 de febrero, 29 de febrero de un año no bisiesto…).
 */
export function parsearFecha(fecha: string): FechaIso | null {
	const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
	if (partes === null) {
		return null;
	}
	const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
	// En UTC para que la zona horaria de quien ejecuta no cambie el día. `setUTCFullYear` evita que
	// los años 0 a 99 se interpreten como 1900 a 1999.
	const comprobacion = new Date(0);
	comprobacion.setUTCFullYear(anio, mes - 1, dia);
	const existe =
		comprobacion.getUTCFullYear() === anio && comprobacion.getUTCMonth() === mes - 1 && comprobacion.getUTCDate() === dia;
	return existe ? { anio, mes, dia } : null;
}

export function esFechaValida(fecha: string): boolean {
	return parsearFecha(fecha) !== null;
}

/** `true` si `fecha` es posterior a `hoy`. Una fecha inválida no es futura: la rechaza `esFechaValida`. */
export function esFechaFutura(fecha: string, hoy: string): boolean {
	if (!esFechaValida(fecha) || !esFechaValida(hoy)) {
		return false;
	}
	// Con el formato `AAAA-MM-DD` el orden alfabético es el cronológico.
	return fecha > hoy;
}

function esBisiesto(anio: number): boolean {
	return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

/** Fecha en que alguien nacido en `nacimiento` cumple `edad` años. El 29 de febrero se cumple el 1 de marzo. */
function fechaDeCumpleanos(nacimiento: FechaIso, edad: number): string {
	const anio = nacimiento.anio + edad;
	let { mes, dia } = nacimiento;
	if (mes === 2 && dia === 29 && !esBisiesto(anio)) {
		mes = 3;
		dia = 1;
	}
	return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** `true` si ya ha cumplido 18 años en `hoy`. Una fecha futura o inválida no es de mayor de edad. */
export function esMayorDeEdad(fechaNacimiento: string, hoy: string): boolean {
	const nacimiento = parsearFecha(fechaNacimiento);
	if (nacimiento === null || !esFechaValida(hoy) || esFechaFutura(fechaNacimiento, hoy)) {
		return false;
	}
	return fechaDeCumpleanos(nacimiento, EDAD_MAYORIA) <= hoy;
}

/**
 * Valida un DNI o NIE: formato y letra de control (FR-036). Acepta minúsculas, espacios y guiones.
 * Devuelve el valor limpio y en mayúsculas, que es el que se guarda.
 */
export function validarDniNie(texto: string): ResultadoDniNie {
	const limpio = texto.replace(/[\s-]/g, '').toUpperCase();
	if (limpio === '') {
		return { ok: false, motivo: 'vacio' };
	}
	const esDni = /^\d{8}[A-Z]$/.test(limpio);
	const esNie = /^[XYZ]\d{7}[A-Z]$/.test(limpio);
	if (!esDni && !esNie) {
		return { ok: false, motivo: 'formato' };
	}
	// En el NIE, X, Y y Z valen 0, 1 y 2 delante de las siete cifras.
	const cifras = esNie ? `${'XYZ'.indexOf(limpio[0])}${limpio.slice(1, 8)}` : limpio.slice(0, 8);
	const letraEsperada = LETRAS_DNI[Number(cifras) % LETRAS_DNI.length];
	if (limpio[8] !== letraEsperada) {
		return { ok: false, motivo: 'letra' };
	}
	return { ok: true, valor: limpio };
}

/** Comprobación de formato, no de que el buzón exista (eso solo lo dice el correo de verificación). */
export function esCorreoValido(texto: string): boolean {
	const correo = texto.trim();
	if (correo.length === 0 || correo.length > LONGITUD_MAXIMA_CORREO) {
		return false;
	}
	const partes = correo.split('@');
	if (partes.length !== 2) {
		return false;
	}
	const [local, dominio] = partes;
	return local.length <= LONGITUD_MAXIMA_PARTE_LOCAL && PARTE_LOCAL.test(local) && DOMINIO.test(dominio);
}

/**
 * Teléfono español de 9 cifras (empieza por 6, 7, 8 o 9), con o sin prefijo +34 / 0034, o uno
 * internacional con prefijo + (o 00) de 8 a 15 cifras. Acepta espacios, puntos, guiones y paréntesis.
 */
export function esTelefonoValido(texto: string): boolean {
	const limpio = texto.replace(/[\s.\-()]/g, '');
	if (limpio === '') {
		return false;
	}
	const conPrefijo = limpio.startsWith('00') ? `+${limpio.slice(2)}` : limpio;
	if (!conPrefijo.startsWith('+')) {
		return new RegExp(`^[6-9]\\d{${DIGITOS_TELEFONO_ESPANOL - 1}}$`).test(conPrefijo);
	}
	const cifras = conPrefijo.slice(1);
	if (!/^[1-9]\d*$/.test(cifras)) {
		return false;
	}
	if (cifras.startsWith('34')) {
		return new RegExp(`^34[6-9]\\d{${DIGITOS_TELEFONO_ESPANOL - 1}}$`).test(cifras);
	}
	return cifras.length >= DIGITOS_MINIMOS_INTERNACIONAL && cifras.length <= DIGITOS_MAXIMOS_INTERNACIONAL;
}
