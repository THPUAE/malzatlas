import { describe, it, expect } from 'vitest';
import { buildLexicon, correctValue, correctWords, findBeerInText, distance, fold } from '../src/lib/lexicon';
import { refineForm } from '../src/lib/refine';
import { emptyForm, applySuggestions } from '../src/lib/fields';
import { nameFromLines, suggestionsFromText } from '../src/services/ocr';
import type { Beer } from '../src/types';

const lex = buildLexicon([]);
describe('Schreibweisen-Abgleich', () => {
  it('Distanz mit Vertauschung', () => { expect(distance('duvel', 'duvle')).toBe(1); expect(distance('abc', 'abc')).toBe(0); });
  it('fold vereinheitlicht ß und Akzente', () => { expect(fold('Weißbier')).toBe('weissbier'); expect(fold('Bières de Chimay')).toBe('bieres de chimay'); });
  it('korrigiert typische Lesefehler bei Bier, Brauerei und Stil', () => {
    expect(correctValue(lex, 'Duvei', ['bier'])?.value).toBe('Duvel');
    expect(correctValue(lex, 'Weihenstepnaner Hefeweissbier', ['bier'])?.value).toBe('Weihenstephaner Hefeweissbier');
    expect(correctValue(lex, 'Duvel Moortgaat', ['brauerei'])?.value).toBe('Duvel Moortgat');
    expect(correctValue(lex, 'Hefeweizn', ['stil'])?.value).toBe('Hefeweizen');
    expect(correctValue(lex, 'P1lsner Urque11', ['bier'])?.value).toBe('Pilsner Urquell');
  });
  it('lässt unbekannte Namen unverändert', () => {
    expect(correctValue(lex, 'Hausbräu Kleinstadt', ['bier'])).toBeNull();
    expect(correctValue(lex, 'Duvel', ['bier'])).toBeNull();
  });
  it('korrigiert einzelne Etikettenwörter', () => {
    expect(correctWords(lex, 'Kleinbrauerei Hefewelzen Naturtrub')).toBe('Kleinbrauerei Hefeweizen Naturtrüb');
  });
  it('findet ein Bier im gelesenen Text trotz Fehlern', () => {
    const m = findBeerInText(lex, 'BELGIAN BEER\nDUVEI\nBrouwerij Duvel Moortgat\n8,5% vol 33cl');
    expect(m?.name).toBe('Duvel');
    expect(findBeerInText(lex, 'BROOKLYN\nEAST IPA\nIndia Pale Ale')?.name).toBe('Brooklyn East IPA');
  });
});

describe('Scan-Vervollständigung', () => {
  it('füllt ein Katalogbier aus und behält gelesene Etikettenwerte', () => {
    let f = applySuggestions(emptyForm(), [
      { field: 'name', value: 'DUVEI', source: 'texterkennung', uncertain: true },
      { field: 'abvText', value: '8,5 % vol.', source: 'texterkennung', uncertain: true },
      { field: 'brewery', value: 'Brouwerij Duvel Moortgat NV', source: 'texterkennung', uncertain: true },
    ]);
    const r = refineForm(f, lex, 'DUVEI 8,5% vol');
    f = r.form;
    expect(f.name).toBe('Duvel');
    expect(f.brewery).toBe('Duvel Moortgat');
    expect(f.style).toBe('Belgian Golden Strong Ale');
    expect(f.originCountry).toBe('BE');
    expect(f.abvText).toBe('8,5 % vol.');
    expect(f.image).toBe('beer/duvel2.webp');
    expect(f.conflicts?.length ?? 0).toBe(0);
  });
  it('überschreibt nie deine Eingaben', () => {
    let f = emptyForm();
    f = { ...f, name: 'Duvei', meta: { name: { status: 'bestätigt', source: 'manuell', touched: true } } };
    expect(refineForm(f, lex).form.name).toBe('Duvei');
  });
  it('bevorzugt die Schreibweise aus deiner Sammlung', () => {
    const own: Beer = { id: 'b1', name: 'Kuchlbauer Turmweisse', brewery: 'Brauerei Kuchlbauer', style: 'Hefeweizen', originCountry: 'DE', barcodes: [], details: {}, favorite: false, fields: {}, createdAt: '', updatedAt: '' };
    const l2 = buildLexicon([own]);
    const f = applySuggestions(emptyForm(), [{ field: 'name', value: 'Kuchlbauer Turmweise', source: 'claude' }]);
    const r = refineForm(f, l2);
    expect(r.form.name).toBe('Kuchlbauer Turmweisse');
    expect(r.form.brewery).toBe('Brauerei Kuchlbauer');
  });
  it('wählt die größte gut lesbare Zeile als Namen', () => {
    expect(nameFromLines([{ text: '0,33 l 5,2 % vol.', conf: 90, height: 20 }, { text: 'Kleinstadt Hell', conf: 85, height: 60 }, { text: 'Brauerei Muster', conf: 90, height: 30 }])).toBe('Kleinstadt Hell');
    expect(suggestionsFromText('Brauerei Muster GmbH\nIBU 32', 'Rückseite').map((s) => s.field)).toEqual(['ibu', 'brewery']);
  });
});
