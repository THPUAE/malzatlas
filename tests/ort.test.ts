import { describe, expect, it } from 'vitest';
import { parseCities, resolvePlaceText } from '../src/lib/geo';

const list = parseCities([
  '2512989\tPalma\tES\tBalearic Islands\t39.5694\t2.6502\t401270',
  '3474574\tPalmas\tBR\tTocantins\t-10.1675\t-48.3277\t196272',
  '2867543\tMünster\tDE\tNorth Rhine-Westphalia\t51.9624\t7.6257\t270184',
  '2756252\tEgmond aan Zee\tNL\tNorth Holland\t52.6200\t4.6278\t5000',
].join('\n'));

describe('Eingetippten Ort einer Stadt zuordnen', () => {
  it('exakter Name', () => { expect(resolvePlaceText(list, 'Palma')?.country).toBe('ES'); });
  it('Groß-/Kleinschreibung und Zusatz nach Komma', () => { expect(resolvePlaceText(list, 'münster, Altstadt')?.name).toBe('Münster'); });
  it('Namensanfang ab 4 Zeichen', () => { expect(resolvePlaceText(list, 'Egmond')?.country).toBe('NL'); });
  it('nichts Passendes', () => { expect(resolvePlaceText(list, 'Kneipe am Eck')).toBeNull(); expect(resolvePlaceText(list, 'Pa')).toBeNull(); });
});
