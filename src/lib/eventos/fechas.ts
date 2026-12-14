/**
 * Formato de las fechas de un evento para mostrarlas (C-04). Los instantes se muestran
 * con el calendario de Madrid, igual que se calcula el estado.
 */
import { fechaEnMadrid } from './estado.ts';

type Idioma = 'ca' | 'es';

/** "20/12" a partir de un instante ISO. */
export function diaMes(instante: string): string {
	const [, mes, dia] = fechaEnMadrid(new Date(instante)).split('-');
	return `${dia}/${mes}`;
}

/** "25/11/2026" a partir de un instante ISO. */
export function diaMesAnio(instante: string): string {
	const [anio, mes, dia] = fechaEnMadrid(new Date(instante)).split('-');
	return `${dia}/${mes}/${anio}`;
}

/** "2026-11-25T00:00:00+01:00": el mismo instante, con la hora y el desfase de Madrid. */
export function isoEnMadrid(instante: string): string {
	const partes = Object.fromEntries(
		new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/Madrid',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23',
			timeZoneName: 'longOffset',
		})
			.formatToParts(new Date(instante))
			.map((parte) => [parte.type, parte.value]),
	);
	const desfase = partes.timeZoneName.replace('GMT', '');
	return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}:${partes.second}${desfase}`;
}

/** Día y mes con dos cifras ("27" y "12") para los numerales grandes de las jornadas. */
export function numeralJornada(fecha: string): { dia: string; mes: string } {
	const [, mes, dia] = fecha.split('-');
	return { dia, mes };
}

/** "Diumenge" / "Domingo" a partir de una fecha `AAAA-MM-DD`. */
export function diaDeLaSemana(fecha: string, lang: Idioma): string {
	const [anio, mes, dia] = fecha.split('-').map(Number);
	// En UTC para que el día no cambie según la zona horaria de quien construye la web.
	const nombre = new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(
		new Date(Date.UTC(anio, mes - 1, dia)),
	);
	return nombre.charAt(0).toLocaleUpperCase(lang) + nombre.slice(1);
}
