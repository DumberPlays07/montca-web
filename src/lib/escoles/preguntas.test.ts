import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { leerPreguntas } from './preguntas.ts';

const PREGUNTA = { pregunta: { ca: 'Pregunta?', es: '¿Pregunta?' }, respuesta: { ca: 'Resposta.', es: 'Respuesta.' } };

describe('preguntas de Escoles i AMPA', () => {
	it('el archivo real se lee sin errores', () => {
		const archivo = JSON.parse(readFileSync(new URL('../../data/preguntas-escoles-ampa.json', import.meta.url), 'utf8'));
		assert.ok(Array.isArray(leerPreguntas(archivo)));
	});

	it('una lista vacía da cero preguntas (la sección no sale)', () => {
		assert.deepEqual(leerPreguntas([]), []);
	});

	it('una pregunta completa se devuelve con los textos sin espacios de más', () => {
		const conEspacios = { ...PREGUNTA, respuesta: { ca: ' Resposta. ', es: 'Respuesta.' } };
		assert.deepEqual(leerPreguntas([conEspacios]), [PREGUNTA]);
	});

	it('falla si no es una lista', () => {
		assert.throws(() => leerPreguntas({}), /tiene que ser una lista/);
	});

	it('falla con la posición si falta un idioma', () => {
		const sinCastellano = { ...PREGUNTA, respuesta: { ca: 'Resposta.' } };
		assert.throws(() => leerPreguntas([PREGUNTA, sinCastellano]), /"es" de «\[1\]\.respuesta»/);
	});

	it('falla si un texto está vacío o falta la pregunta', () => {
		assert.throws(() => leerPreguntas([{ ...PREGUNTA, pregunta: { ca: '  ', es: 'x' } }]), /"ca" de «\[0\]\.pregunta»/);
		assert.throws(() => leerPreguntas([{ respuesta: PREGUNTA.respuesta }]), /falta «\[0\]\.pregunta»/);
	});
});
