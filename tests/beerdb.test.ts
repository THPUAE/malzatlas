import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildDb, cleanName, countryFromBarcode, findInDb, lookupDbBarcode } from '../src/services/beerdb';
import { refineForm } from '../src/lib/refine';
import { buildLexicon } from '../src/lib/lexicon';
import { emptyForm } from '../src/lib/fields';

const db = buildDb(JSON.parse(readFileSync('public/data/biere.json', 'utf8')));

describe('Bierdatenbank', () => {
  it('enthält mehrere tausend Biere', () => { expect(db.byCode.size).toBeGreaterThan(10000); });
  it('räumt Handelsnamen auf', () => {
    expect(cleanName('BLE 75CL BIERE 8,5%V DUVEL')).toBe('Duvel');
    expect(cleanName('6X25 CL LEFFE AMBREE')).toBe('Leffe Ambree');
    expect(cleanName('Cerveza Leffe Brune')).toBe('Leffe Brune');
  });
  it('findet ein Bier per Barcode', () => {
    const b = lookupDbBarcode(db, '4105250023000');
    expect(b?.name).toBe('Augustiner Dunkel');
    expect(b?.abv).toBe(5.6);
  });
  it('findet ein Bier im gelesenen Text, auch mit Lesefehler', () => {
    const m = findInDb(db, 'AUGUSTINER BRÄU MÜNCHEN\nEdelst0ff\nExportbier 5,6 % vol');
    expect(m?.name).toMatch(/Edelstoff/);
    expect(m?.source).toBe('bierdatenbank');
  });
  it('ordnet allgemeine Wörter nicht zu', () => { expect(findInDb(db, 'Bier\nLager\n0,5 l')).toBeNull(); });
  it('leitet ein Land aus dem Barcode ab', () => { expect(countryFromBarcode('4105250023000')).toBe('DE'); expect(countryFromBarcode('5411681014050')).toBe('BE'); });
  it('füllt beim Scan Brauerei und Alkohol aus der Datenbank', () => {
    const f = { ...emptyForm(), name: 'Augustiner Dunkei', meta: { name: { status: 'prüfen' as const, source: 'texterkennung' as const } } };
    const r = refineForm(f, buildLexicon([]), 'Augustiner Dunkei\nAugustiner-Bräu Wagner KG München', db);
    expect(r.match?.source).toBe('bierdatenbank');
    expect(r.form.name).toBe('Augustiner Dunkel');
    expect(r.form.brewery).toBe('Augustiner-Bräu');
    expect(r.form.abvText).toBe('5,6 % vol.');
    expect(r.form.meta.abvText?.status).toBe('prüfen');
  });
});
