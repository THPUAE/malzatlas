import type { Abv } from '../types';

const num = (s: string) => parseFloat(s.replace(',', '.'));

/**
 * Liest eine Alkoholangabe aus Etiketttext. Unterscheidet „alkoholfrei“, „< 0,5 %“ und „0,0 %“.
 * Verwechselt keine Füllmengen (ml/cl/l) oder Stammwürze (°P) mit Alkohol.
 * Gibt null zurück, wenn nichts Eindeutiges gefunden wird (niemals 0 als Platzhalter).
 */
export function parseAbv(text: string): { abv: Abv; evidence: string } | null {
  if (!text) return null;
  const t = text.replace(/\s+/g, ' ');
  // Explizite Prozentangabe mit „vol“/„alc“ oder %-Zeichen. Kein °, ml, cl, l direkt danach.
  const re = /(<|unter|weniger als|max\.?|bis)?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*(?:vol\.?|alc\.?|abv)?|(?:alc\.?|alk\.?|abv)\s*:?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%?\s*(?:vol\.?)?/gi;
  let m: RegExpExecArray | null;
  const found: { abv: Abv; evidence: string }[] = [];
  while ((m = re.exec(t))) {
    const evidence = m[0].trim();
    const lt = m[1];
    const v = num(m[2] ?? m[3]);
    if (Number.isNaN(v) || v > 70) continue;
    if (lt && v <= 0.5) found.push({ abv: { kind: 'unter05' }, evidence });
    else if (!lt) found.push({ abv: { kind: 'prozent', value: v }, evidence });
  }
  if (found.length) return found[0];
  if (/alkoholfrei|alcohol[- ]free|sans alcool|analcolica|sin alcohol|non[- ]alcoholic/i.test(t)) {
    const ev = t.match(/alkoholfrei|alcohol[- ]free|sans alcool|analcolica|sin alcohol|non[- ]alcoholic/i)![0];
    return { abv: { kind: 'alkoholfrei' }, evidence: ev };
  }
  return null;
}

/** Füllmenge in ml (500 ml, 0,33 l, 33 cl, 12 fl oz). */
export function parseVolumeMl(text: string): { ml: number; evidence: string } | null {
  const t = text.replace(/\s+/g, ' ');
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(ml|cl|l|fl\.? ?oz)\b/i);
  if (!m) return null;
  const v = num(m[1]);
  const u = m[2].toLowerCase().replace(/[.\s]/g, '');
  const ml = u === 'ml' ? v : u === 'cl' ? v * 10 : u === 'l' ? v * 1000 : v * 29.5735;
  if (!(ml > 0 && ml < 100000)) return null;
  return { ml: Math.round(ml), evidence: m[0] };
}

/** Stammwürze in °P. */
export function parsePlato(text: string): { plato: number; evidence: string } | null {
  const m = text.match(/(\d{1,2}(?:[.,]\d)?)\s*°\s*(?:P|Plato)\b/i) || text.match(/Stammw[üu]rze:?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i);
  if (!m) return null;
  return { plato: num(m[1]), evidence: m[0] };
}

export function abvToText(abv?: Abv): string {
  if (!abv) return '';
  if (abv.kind === 'alkoholfrei') return 'alkoholfrei';
  if (abv.kind === 'unter05') return '< 0,5 % vol.';
  return `${abv.value.toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: 1 })} % vol.`;
}

/** Wandelt die Formularangabe wieder in ein Abv-Objekt um. Leer → undefined. */
export function textToAbv(text: string): Abv | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (/^alkoholfrei$/i.test(t)) return { kind: 'alkoholfrei' };
  if (/^(<|unter)\s*0[.,]5/i.test(t)) return { kind: 'unter05' };
  const m = t.match(/^(\d{1,2}(?:[.,]\d{1,2})?)\s*(%|% ?vol\.?)?$/i);
  if (m) return { kind: 'prozent', value: num(m[1]) };
  const p = parseAbv(t);
  return p?.abv;
}

/** Klasse für die Abgrenzung von Varianten: 0,0 %, alkoholfrei und < 0,5 % sind alkoholfreie Varianten. */
export function abvClass(abv?: Abv): 'frei' | 'normal' | 'unbekannt' {
  if (!abv) return 'unbekannt';
  if (abv.kind !== 'prozent') return 'frei';
  return abv.value < 0.5 ? 'frei' : 'normal';
}
