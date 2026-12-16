import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildDb } from '../src/services/beerdb';
import { searchBeers } from '../src/lib/beersearch';

const raw = JSON.parse(readFileSync('public/data/biere.json', 'utf8'));

describe('Bier-Suche (Vom Fass)', () => {
  it('findet Biere aus Wikidata mit Stil und Alkohol', () => {
    const db = buildDb(raw);
    const h = searchBeers('tripel karmeliet', [], db);
    expect(h[0]?.name).toMatch(/Tripel Karmeliet/);
    expect(h[0]?.abv).toBe(8.4);
    expect(h[0]?.style).toBeTruthy();
  });
  it('bevorzugt Einträge der gemeinsamen Bierdatenbank', () => {
    const r = JSON.parse(JSON.stringify(raw));
    r.biere.push(['cm:testbrau zwickel|testbrau', 'Testbräu Zwickel', 'Testbräu', 5.3, 0, -1, 'DE', 4]);
    const db = buildDb(r);
    const h = searchBeers('testbr zwi', [], db);
    expect(h[0]).toMatchObject({ name: 'Testbräu Zwickel', source: 'gemeinschaft', anzahl: 4, abv: 5.3 });
  });
});
