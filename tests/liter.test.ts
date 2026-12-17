import { describe, expect, it } from 'vitest';
import { literSumme, literText } from '../src/lib/liter';

describe('Liter-Zähler', () => {
  const heute = new Date(2026, 11, 17);
  const e = [
    { date: '2026-12-01', ml: 500 }, { date: '2026-12-10', ml: 330 }, { date: '2026-03-01', ml: 1000 },
    { date: '2025-05-01', ml: 500 }, { date: '2026-12-11', ml: null }, { date: null, ml: 400 }, { date: '2026-12-12', ml: 50000 },
  ];
  it('rechnet alles zusammen und zählt Einträge ohne Menge', () => {
    expect(literSumme(e, 'gesamt', heute)).toEqual({ liter: 2.73, mitMenge: 5, ohneMenge: 2 });
  });
  it('filtert nach Jahr und Monat', () => {
    expect(literSumme(e, 'jahr', heute).liter).toBe(1.83);
    expect(literSumme(e, 'monat', heute)).toEqual({ liter: 0.83, mitMenge: 2, ohneMenge: 2 });
  });
  it('formatiert deutsch', () => { expect(literText(2.73)).toBe('2,73 l'); expect(literText(12.5)).toBe('12,5 l'); });
});
