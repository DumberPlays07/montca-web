/**
 * C6 o C7 listo para enviar, a partir de su fila (T158 y T161, FR-061, FR-062). Lo usan el envío al marcar el pago
 * (`casos-de-uso/admin-pago.ts`) y el reintento de la función programada, para que sean el mismo correo.
 *
 * SOLO DE SERVIDOR. C6 va al correo verificado y con los datos de `registro_autorizacion` (`fila.registro`), no con
 * los de hoy: es el justificante de lo que se autorizó. C7 lleva el equipo actual y lo aceptado
 * (`fila.consentimientos`). Las fechas y el lugar del torneo salen del JSON legal.
 */
import type { DatosEventoPorIdioma } from '../textos-legales.ts';
import { esFila, idiomaDe, texto, type Fila } from './fila.ts';
import { construirC6, construirC7, type Autorizacion, type CorreoConstruido } from './plantillas.ts';
import type { CorreoSaliente } from './proveedor.ts';

export interface DependenciasConfirmacion {
	/** URL de producción de la web (`URL` de Netlify). */
	origen: string;
	/** Correo público de contacto de Montca. */
	responderA: string;
	datosEvento: DatosEventoPorIdioma;
}

function autorizaciones(valor: unknown, campo: string): Autorizacion[] {
	if (!Array.isArray(valor)) {
		throw new Error(`La fila no tiene «${campo}».`);
	}
	return valor.map((casilla) => {
		// Sin un sí o un no claros no se escribe «Acceptada» ni «No acceptada».
		if (!esFila(casilla) || typeof casilla.aceptada !== 'boolean') {
			throw new Error(`La fila tiene una casilla sin respuesta en «${campo}».`);
		}
		return { texto: texto(casilla.texto, campo), aceptada: casilla.aceptada };
	});
}

export function correoDeConfirmacion(tipo: 'C6' | 'C7', fila: Fila, dependencias: DependenciasConfirmacion): CorreoSaliente {
	const { equipo, jugador } = fila;
	if (!esFila(equipo) || !esFila(jugador)) {
		throw new Error('Faltan datos para la confirmación.');
	}
	const idioma = idiomaDe(jugador.idioma);
	const comunes = {
		idioma,
		evento: dependencias.datosEvento[idioma].evento,
		urlBase: dependencias.origen,
		responderA: dependencias.responderA,
	};
	const enviar = (para: string, { asunto, texto: cuerpo, html }: CorreoConstruido): CorreoSaliente => ({
		para,
		asunto,
		texto: cuerpo,
		html,
		responderA: dependencias.responderA,
	});

	if (tipo === 'C7') {
		const correo = construirC7({
			...comunes,
			equipo: { nombre: texto(equipo.nombre, 'nombre'), categoria: texto(equipo.categoria, 'categoria') },
			celebracion: dependencias.datosEvento[idioma],
			autorizaciones: autorizaciones(fila.consentimientos, 'consentimientos'),
		});
		return enviar(texto(jugador.correo, 'correo'), correo);
	}

	const { registro } = fila;
	if (!esFila(registro)) {
		throw new Error('La fila no tiene el registro de autorización.');
	}
	const para = texto(registro.tutor_correo, 'tutor_correo');
	const correo = construirC6({
		...comunes,
		equipo: { nombre: texto(registro.equipo, 'equipo'), categoria: texto(registro.categoria, 'categoria') },
		menor: {
			nombre: texto(registro.menor_nombre, 'menor_nombre'),
			fechaNacimiento: texto(registro.menor_fecha_nacimiento, 'menor_fecha_nacimiento'),
		},
		correoVerificado: para,
		autorizadoEn: new Date(texto(registro.autorizado_en, 'autorizado_en')),
		versionPrivacidad: texto(registro.version_privacidad, 'version_privacidad'),
		autorizaciones: autorizaciones(registro.casillas, 'casillas'),
	});
	return enviar(para, correo);
}
