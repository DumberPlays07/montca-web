/**
 * Props de `PantallaVerificacion` (S6, T133), armadas desde el diccionario (`textos-inscripciones.ts`), como
 * `textos-unirse.ts`. `completoFrase` y `exitoFrase` conservan sus huecos: los rellena el script con la respuesta de
 * la API, para que el nombre del equipo no esté nunca en el HTML publicado (FR-088).
 */
import type { Idioma } from '../textos-navegacion';
import { rellenar, t } from './textos-inscripciones.ts';
import type { TextosPantallaVerificacion } from './tipos-inscripciones.ts';

/** Plazos y límites que nombran las frases (FR-046, FR-050): los aplica la base; aquí solo se dicen. */
export const HORAS_PARA_VERIFICAR = 48;
export const MINUTOS_DE_UN_CODIGO = 30;
export const FALLOS_DE_UN_CODIGO = 5;

/** `importe` es el precio ya escrito («10 €»), de los datos del evento. */
export function textosPantallaVerificacion(lang: Idioma, datos: { importe: string }): TextosPantallaVerificacion {
	return {
		cargando: t(lang, 'verif_cargando'),
		titulo: t(lang, 'verif_titulo'),
		codigo: t(lang, 'verif_codigo'),
		verificar: t(lang, 'verif_boton'),
		verificando: t(lang, 'verif_verificando'),
		noLlegaTitulo: t(lang, 'verif_no_llega_titulo'),
		noLlegaTexto: t(lang, 'verif_no_llega_texto'),
		reenviar: t(lang, 'verif_reenviar'),
		reenviarEspera: t(lang, 'verif_reenviar_espera'),
		correoEquivocadoTitulo: t(lang, 'verif_correo_equivocado_titulo'),
		correoEquivocadoTexto: t(lang, 'verif_correo_equivocado_texto'),
		volverFormulario: t(lang, 'verif_volver_formulario'),
		avisoTitulo: t(lang, 'verif_aviso_titulo'),
		avisoTexto: t(lang, 'verif_aviso_texto'),
		caducadaTitulo: t(lang, 'verif_caducada_titulo'),
		caducadaFrase: rellenar(t(lang, 'verif_caducada_frase'), { horas: HORAS_PARA_VERIFICAR }),
		completoTitulo: t(lang, 'verif_completo_titulo'),
		completoFrase: t(lang, 'verif_completo_frase'),
		bloqueadaTitulo: t(lang, 'verif_bloqueada_titulo'),
		bloqueadaFrase: t(lang, 'error_inscripcion_bloqueada'),
		enlaceTitulo: t(lang, 'verif_enlace_titulo'),
		enlaceFrase: t(lang, 'verif_enlace_frase'),
		tengoCodigo: t(lang, 'crear_tengo_codigo'),
		exitoTitulo: t(lang, 'verif_exito_titulo'),
		exitoFrase: t(lang, 'verif_exito_frase'),
		exitoEtiqueta: t(lang, 'adulto_exito_etiqueta'),
		exitoPago: rellenar(t(lang, 'adulto_exito_pago'), { importe: datos.importe }),
		exitoSinCorreo: t(lang, 'adulto_exito_sin_correo'),
	};
}
