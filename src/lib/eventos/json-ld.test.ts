import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type EventoParaJsonLd, eventoJsonLd, jsonLdComoTexto } from './json-ld.ts';

function torneo(precio: EventoParaJsonLd['precio'] = { confirmado: false }): EventoParaJsonLd {
	return {
		nombre: 'Torneig de Nadal',
		resumen: 'Futbol sala, bàsquet i pàdel.',
		jornadas: [
			{ fecha: '2026-12-27', nombre: '1a jornada' },
			{ fecha: '2027-01-03', nombre: '2a jornada' },
		],
		lugar: { nombre: 'Poliesportiu Municipal de Cocentaina', direccion: '', localidad: 'Cocentaina' },
		precio,
		sitio: 'https://montcactiu.com/',
		imagen: 'https://montcactiu.com/_astro/imagen-compartir.jpg',
		inscripcionUrl: '/esdeveniments/torneig-nadal-2026/inscripcio/',
		apertura: '2026-11-25T00:00:00+01:00',
	};
}

const DE_PAGO = { confirmado: true, importeCentimos: 1000 };

describe('eventoJsonLd', () => {
	it('es un SportsEvent con nombre, fechas, estado y modo presencial', () => {
		const datos = eventoJsonLd(torneo());
		assert.equal(datos['@context'], 'https://schema.org');
		assert.equal(datos['@type'], 'SportsEvent');
		assert.equal(datos.name, 'Torneig de Nadal');
		assert.equal(datos.description, 'Futbol sala, bàsquet i pàdel.');
		assert.equal(datos.startDate, '2026-12-27');
		assert.equal(datos.endDate, '2027-01-03');
		assert.equal(datos.eventStatus, 'https://schema.org/EventScheduled');
		assert.equal(datos.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
	});

	it('el lugar lleva la localidad y no inventa la dirección', () => {
		const { location } = eventoJsonLd(torneo());
		assert.deepEqual(location, {
			'@type': 'Place',
			name: 'Poliesportiu Municipal de Cocentaina',
			address: { '@type': 'PostalAddress', addressLocality: 'Cocentaina', addressCountry: 'ES' },
		});
	});

	it('añade la calle cuando el YAML la trae', () => {
		const evento = torneo();
		evento.lugar.direccion = 'Carrer Major, 1';
		assert.equal(eventoJsonLd(evento).location.address.streetAddress, 'Carrer Major, 1');
	});

	it('el organizador es Montca Actiu, con la dirección de la web', () => {
		assert.deepEqual(eventoJsonLd(torneo()).organizer, {
			'@type': 'SportsOrganization',
			name: 'Montca Actiu',
			url: 'https://montcactiu.com',
		});
	});

	it('lleva la imagen para compartir, con precio o sin él', () => {
		for (const precio of [{ confirmado: false }, DE_PAGO]) {
			assert.equal(eventoJsonLd(torneo(precio)).image, 'https://montcactiu.com/_astro/imagen-compartir.jpg');
		}
	});

	it('la imagen, el enlace y la fecha de oferta no pasan a las jornadas', () => {
		for (const jornada of eventoJsonLd(torneo(DE_PAGO)).subEvent) {
			assert.deepEqual(Object.keys(jornada), ['@type', 'name', 'startDate', 'endDate', 'location']);
		}
	});

	it('no anuncia participantes ni disponibilidad de plazas', () => {
		const datos = eventoJsonLd(torneo(DE_PAGO));
		assert.equal('performer' in datos, false);
		assert.equal('availability' in datos.offers!, false);
	});

	it('una subjornada por día', () => {
		const { subEvent } = eventoJsonLd(torneo());
		assert.equal(subEvent.length, 2);
		assert.equal(subEvent[1].name, 'Torneig de Nadal · 2a jornada');
		assert.equal(subEvent[1].startDate, '2027-01-03');
		assert.equal(subEvent[1].endDate, '2027-01-03');
	});

	it('sin precio confirmado no lleva offers', () => {
		assert.equal('offers' in eventoJsonLd(torneo()), false);
	});

	it('con precio confirmado lleva offers en euros', () => {
		const datos = eventoJsonLd(torneo({ confirmado: true, importeCentimos: 1000 }));
		assert.deepEqual(datos.offers, {
			'@type': 'Offer',
			price: 10,
			priceCurrency: 'EUR',
			url: 'https://montcactiu.com/esdeveniments/torneig-nadal-2026/inscripcio/',
			validFrom: '2026-11-25T00:00:00+01:00',
		});
	});

	it('en castellano la oferta enlaza la inscripción en castellano', () => {
		const evento = { ...torneo(DE_PAGO), inscripcionUrl: '/es/esdeveniments/torneig-nadal-2026/inscripcio/' };
		assert.equal(eventoJsonLd(evento).offers?.url, 'https://montcactiu.com/es/esdeveniments/torneig-nadal-2026/inscripcio/');
	});

	it('sin página de inscripción, la oferta va sin enlace', () => {
		const datos = eventoJsonLd({ ...torneo(DE_PAGO), inscripcionUrl: null });
		assert.equal('url' in datos.offers!, false);
		assert.equal(datos.offers?.validFrom, '2026-11-25T00:00:00+01:00');
	});

	it('la apertura se escribe con la hora de Madrid, también en verano y si viene en UTC', () => {
		const validFrom = (apertura: string) => eventoJsonLd({ ...torneo(DE_PAGO), apertura }).offers?.validFrom;
		assert.equal(validFrom('2026-11-24T23:00:00Z'), '2026-11-25T00:00:00+01:00');
		assert.equal(validFrom('2027-06-30T22:00:00Z'), '2027-07-01T00:00:00+02:00');
	});

	it('el precio sale de los céntimos, con decimales si los hay', () => {
		const datos = eventoJsonLd(torneo({ confirmado: true, importeCentimos: 1050 }));
		assert.equal(datos.offers?.price, 10.5);
	});

	it('un precio confirmado de 0 céntimos es gratis, no «sin precio»', () => {
		const datos = eventoJsonLd(torneo({ confirmado: true, importeCentimos: 0 }));
		assert.equal(datos.offers?.price, 0);
	});

	it('confirmado sin importe en céntimos no lleva offers', () => {
		assert.equal('offers' in eventoJsonLd(torneo({ confirmado: true })), false);
	});
});

describe('jsonLdComoTexto', () => {
	it('no deja cerrar la etiqueta script desde un texto', () => {
		const texto = jsonLdComoTexto({ name: '</script><b>' });
		assert.equal(texto.includes('</script>'), false);
		assert.deepEqual(JSON.parse(texto), { name: '</script><b>' });
	});
});
