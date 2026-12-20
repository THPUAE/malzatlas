import { describe, expect, it } from 'vitest';
import { parseNominatim } from '../src/services/adresse';

describe('parseNominatim', () => {
  it('liest Straße und Hausnummer', () => {
    expect(parseNominatim({ address: { road: 'Prinzipalmarkt', house_number: '24', city: 'Münster' } })).toEqual({ strasse: 'Prinzipalmarkt 24', lokal: undefined });
  });
  it('übernimmt den Namen nur bei Lokalen', () => {
    expect(parseNominatim({ name: 'Pinkus Müller', type: 'pub', address: { road: 'Kreuzstraße', house_number: '4' } })?.lokal).toBe('Pinkus Müller');
    expect(parseNominatim({ name: 'Rathaus', type: 'townhall', address: { road: 'Prinzipalmarkt' } })?.lokal).toBeUndefined();
  });
  it('ohne Straße kein Ergebnis', () => {
    expect(parseNominatim({ address: { city: 'Münster' } })).toBeNull();
    expect(parseNominatim({ error: 'Unable to geocode' })).toBeNull();
  });
});
