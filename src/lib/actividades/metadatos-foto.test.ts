import assert from 'node:assert/strict';
import { it } from 'node:test';
import { llevaMetadatos } from './metadatos-foto.ts';

const foto = (contenido: string) => Buffer.from(`\xff\xd8${contenido}\xff\xd9`, 'latin1');

it('detecta los metadatos de JPEG, WebP, PNG y XMP', () => {
	for (const marca of ['\xff\xe1Exif\0\0GPS', 'RIFFWEBPVP8XEXIF', 'PNG eXIf', '\xff\xe1http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>']) {
		assert.equal(llevaMetadatos(foto(marca)), true, marca);
	}
});

it('da por buena una foto sin metadatos o vacía', () => {
	assert.equal(llevaMetadatos(foto('JFIF')), false);
	assert.equal(llevaMetadatos(new Uint8Array()), false);
});
