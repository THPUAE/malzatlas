// Schreibweisen-Abgleich für den Scan.
// Texterkennung und Bildanalyse lesen Etiketten nicht immer buchstabengenau („Duvei“, „Weihenstephaner“ → „Weihenstepnaner“).
// Hier werden gelesene Werte mit bekannten Schreibweisen abgeglichen: deiner Sammlung, dem Malzatlas-Katalog,
// der Bierstil-Liste und typischen Etikettenwörtern. Korrigiert wird nur bei eindeutiger, kleiner Abweichung;
// alles andere bleibt so, wie es gelesen wurde, und wird zum Prüfen markiert.
import { CATALOG, LABEL_WORDS, type CatalogBeer } from '../data/catalog';
import { STYLES } from './styles';
import type { Beer } from '../types';

/** Vergleichsform: klein, ohne Akzente, ß→ss, nur Buchstaben/Ziffern mit einfachen Leerzeichen. */
export function fold(s: string): string {
  return s.replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’'`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Optimal-String-Alignment-Distanz (Damerau-Levenshtein mit Vertauschungen), mit Abbruch über max. */
export function distance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length, n = b.length;
  let prev2 = new Array(n + 1).fill(0), prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    cur[0] = i; let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v; if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[n];
}

/** Erlaubte Abweichung je nach Länge: kurze Wörter müssen exakt passen. */
export function tolerance(len: number): number { return len <= 3 ? 0 : len <= 5 ? 1 : len <= 11 ? 2 : 3; }

// Typische OCR-Verwechslungen vor dem Vergleich angleichen (nur für den Vergleich, nie für die Anzeige).
const OCR_FOLD: [RegExp, string][] = [[/0/g, 'o'], [/1/g, 'l'], [/5/g, 's'], [/8/g, 'b'], [/rn/g, 'm'], [/vv/g, 'w'], [/ii/g, 'u']];
function ocrFold(s: string): string { let r = s; for (const [a, b] of OCR_FOLD) r = r.replace(a, b); return r; }

export interface LexEntry { text: string; kind: 'bier' | 'brauerei' | 'stil' | 'wort'; source: 'sammlung' | 'katalog'; beer?: CatalogBeer | Beer }

export interface Lexicon { entries: LexEntry[]; beers: { key: string; tokens: string[]; entry: LexEntry; ref: CatalogBeer | Beer; source: 'sammlung' | 'katalog' }[] }

export function buildLexicon(own: Beer[] = []): Lexicon {
  const entries: LexEntry[] = [];
  const beers: Lexicon['beers'] = [];
  const add = (e: LexEntry) => { if (e.text.trim()) entries.push(e); };
  // Eigene, gespeicherte Biere zuerst: deine bestätigte Schreibweise hat Vorrang.
  for (const b of own) {
    const full = [b.name, b.variant].filter(Boolean).join(' ');
    const e: LexEntry = { text: b.name, kind: 'bier', source: 'sammlung', beer: b };
    add(e); if (b.brewery) add({ text: b.brewery, kind: 'brauerei', source: 'sammlung' });
    beers.push({ key: fold(full), tokens: fold(full).split(' '), entry: e, ref: b, source: 'sammlung' });
  }
  for (const b of CATALOG) {
    for (const n of [b.name, ...(b.aka ?? [])]) {
      const e: LexEntry = { text: b.name, kind: 'bier', source: 'katalog', beer: b };
      add(e); beers.push({ key: fold(n), tokens: fold(n).split(' '), entry: e, ref: b, source: 'katalog' });
    }
    add({ text: b.brewery, kind: 'brauerei', source: 'katalog' });
  }
  for (const s of STYLES) { add({ text: s.name, kind: 'stil', source: 'katalog' }); if (s.de) for (const d of s.de.split(' / ')) add({ text: d, kind: 'stil', source: 'katalog' }); }
  for (const s of GERMAN_STYLES) add({ text: s, kind: 'stil', source: 'katalog' });
  for (const w of LABEL_WORDS) add({ text: w, kind: 'wort', source: 'katalog' });
  return { entries, beers };
}

export const GERMAN_STYLES = ['Helles', 'Pils', 'Lager', 'Amber Lager', 'Dunkles Lager', 'Kellerbier', 'Hefeweizen', 'Witbier', 'Kölsch', 'Altbier', 'Märzen', 'Bock', 'Doppelbock', 'Dunkel', 'Schwarzbier', 'Rauchbier', 'Export', 'Pale Ale', 'IPA', 'New England IPA', 'Double IPA', 'Red Ale', 'Brown Ale', 'Porter', 'Stout', 'Imperial Stout', 'Saison', 'Lambic', 'Geuze', 'Gose', 'Berliner Weisse', 'Sour Ale', 'Belgian Blond', 'Belgian Strong Blond', 'Belgian Golden Strong Ale', 'Belgian Dark Strong Ale', 'Dubbel', 'Tripel', 'Quadrupel', 'Trappistenbier', 'Barley Wine', 'Fruchtbier', 'Malzbier', 'Radler'];

export interface Correction { value: string; from: string; source: 'sammlung' | 'katalog'; exact: boolean }

/**
 * Gleicht einen gelesenen Wert mit bekannten Schreibweisen einer Art ab.
 * Liefert die bekannte Schreibweise, wenn sie eindeutig am nächsten liegt und innerhalb der Toleranz bleibt.
 */
export function correctValue(lex: Lexicon, value: string, kinds: LexEntry['kind'][]): Correction | null {
  const v = fold(value); if (v.length < 2) return null;
  const vo = ocrFold(v);
  let best: { e: LexEntry; d: number } | null = null; let tie = false;
  const seen = new Set<string>();
  for (const e of lex.entries) {
    if (!kinds.includes(e.kind)) continue;
    const t = fold(e.text); const dedupe = e.kind + '|' + t; if (seen.has(dedupe)) continue; seen.add(dedupe);
    const tol = tolerance(Math.max(t.length, v.length));
    const d = Math.min(distance(v, t, tol), distance(vo, ocrFold(t), tol));
    if (d > tol) continue;
    if (!best || d < best.d) { best = { e, d }; tie = false; }
    else if (d === best.d && fold(best.e.text) !== t) tie = true;
  }
  if (!best || tie) return null;
  if (best.e.text === value.trim()) return null; // schon richtig geschrieben
  return { value: best.e.text, from: value, source: best.e.source, exact: best.d === 0 };
}

/** Korrigiert einzelne Wörter (z. B. „Hefewelzen“ → „Hefeweizen“), lässt unbekannte Eigennamen in Ruhe. */
export function correctWords(lex: Lexicon, text: string): string {
  const words = lex.entries.filter((e) => e.kind === 'wort' || e.kind === 'stil').flatMap((e) => e.text.split(' '));
  const dict = new Map<string, string>(); for (const w of words) if (w.length >= 5) dict.set(fold(w), w);
  return text.replace(/[\p{L}][\p{L}'’-]{4,}/gu, (w) => {
    const f = fold(w);
    const known = dict.get(f);
    if (known) { // bekanntes Wort: nur fehlende Umlaute/ß ergänzen, Großschreibung des Etiketts behalten
      if (w.toLowerCase() === known.toLowerCase() || !/[äöüßéèàç]/i.test(known)) return w;
      return w === w.toUpperCase() ? known.toUpperCase() : known;
    }
    let best: string | null = null; let bd = 99; let tie = false;
    for (const [k, canon] of dict) {
      const tol = f.length >= 9 ? 2 : 1;
      const d = distance(ocrFold(f), ocrFold(k), tol);
      if (d > tol) continue;
      if (d < bd) { bd = d; best = canon; tie = false; } else if (d === bd && best !== canon) tie = true;
    }
    if (!best || tie) return w;
    return w === w.toUpperCase() ? best.toUpperCase() : best;
  });
}

export interface BeerMatch { ref: CatalogBeer | Beer; source: 'sammlung' | 'katalog' | 'bierdatenbank'; name: string; score: number; seen: string }

/**
 * Sucht im gelesenen Etikettentext nach einem bekannten Bier (unscharf, wortweise).
 * Bei mehreren Treffern gewinnt der längere, genauere Name (z. B. „Brooklyn East IPA“ vor „Brooklyn Lager“ nur, wenn „East IPA“ da steht).
 */
export function findBeerInText(lex: Lexicon, text: string): BeerMatch | null {
  const toks = fold(text).split(' ').filter(Boolean);
  if (!toks.length) return null;
  const tOcr = toks.map(ocrFold);
  let best: BeerMatch | null = null; let bestLen = 0;
  for (const b of lex.beers) {
    const n = b.tokens.length; if (!n || n > toks.length) continue;
    const key = b.tokens.join(' '); if (key.length < 4) continue;
    const kOcr = ocrFold(key);
    for (let i = 0; i + n <= toks.length; i++) {
      const win = tOcr.slice(i, i + n).join(' ');
      const tol = tolerance(key.length);
      let d = distance(win, kOcr, tol);
      // zusammengeschriebene Wörter („BrooklynLager“) zulassen
      if (d > tol && n > 1) d = distance(tOcr.slice(i, i + n).join(''), kOcr.replace(/ /g, ''), tol);
      if (d > tol) continue;
      const score = 1 - d / key.length;
      if (score < 0.8) continue;
      if (!best || key.length > bestLen || (key.length === bestLen && score > best.score) || (key.length === bestLen && score === best.score && b.source === 'sammlung' && best.source !== 'sammlung')) {
        best = { ref: b.ref, source: b.source, name: b.entry.text, score, seen: toks.slice(i, i + n).join(' ') };
        bestLen = key.length;
      }
    }
  }
  return best;
}

let cached: { n: number; lex: Lexicon } | null = null;
export function lexiconFor(own: Beer[]): Lexicon {
  if (cached && cached.n === own.length) return cached.lex;
  cached = { n: own.length, lex: buildLexicon(own) };
  return cached.lex;
}
