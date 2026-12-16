// Bierdatenbank aus Open Food Facts (ODbL): rund 12.000 Biere mit Barcode, Name, Marke und – wo bekannt – Alkohol,
// Füllmenge, Stil und Herkunftsland. Liegt als statische Datei in der App (public/data/biere.json, ~0,8 MB) und wird
// erst beim ersten Scan geladen – funktioniert damit auch offline, im Artifact und für Gäste ohne Claude-Zugang.
// Erzeugt mit scripts/build-beerdb.py. Alle Werte gelten nur als Vorschlag („prüfen“).
import type { CatalogBeer } from '../data/catalog';
import { ladeGemeinschaft } from './gemeinschaft';
import { distance, fold, findBeerInText, tolerance, type BeerMatch, type Lexicon } from '../lib/lexicon';

export interface DbBeer extends CatalogBeer { code: string; ml?: number; db: true; /** Anzahl Personen, die das Bier in der gemeinsamen Datenbank eingetragen haben. */ gemeinschaft?: number }
interface Raw { quelle: string; stand: string; stile: string[]; biere: ([string, string, string, number | null, number, number, string] | [string, string, string, number | null, number, number, string, number])[] }
export interface BeerDb { byCode: Map<string, DbBeer>; beers: DbBeer[]; index: Map<string, number[]>; keys: string[][]; stand: string }

const OCR_FOLD: [RegExp, string][] = [[/0/g, 'o'], [/1/g, 'l'], [/5/g, 's'], [/8/g, 'b'], [/rn/g, 'm'], [/vv/g, 'w'], [/ii/g, 'u']];
const ocr = (s: string) => { let r = s; for (const [a, b] of OCR_FOLD) r = r.replace(a, b); return r; };
/** Allgemeine Wörter, die allein kein Bier kennzeichnen. */
const STOP = new Set(['bier', 'biere', 'beer', 'beers', 'cerveza', 'birra', 'lager', 'pils', 'pilsner', 'blonde', 'blond', 'blanche', 'brune', 'ambree', 'weizen', 'weissbier', 'hefeweizen', 'helles', 'hell', 'dunkel', 'pale', 'ale', 'ipa', 'stout', 'porter', 'radler', 'alkoholfrei', 'sans', 'alcool', 'craft', 'premium', 'original', 'export', 'extra', 'special', 'classic', 'gold', 'brewery', 'brauerei', 'brewing', 'brasserie', 'brouwerij', 'naturtrub', 'with', 'avec', 'mit', 'the', 'and', 'und', 'des', 'der', 'die', 'das', 'les', 'beer', 'bottle', 'flasche', 'dose', 'can']);

/** Entfernt Handelskürzel aus Produktnamen („BLE 75CL BIERE 8,5%V DUVEL“ → „Duvel“). */
export function cleanName(name: string): string {
  let s = name.replace(/&quot;|&amp;|&#39;/g, (m) => (m === '&amp;' ? '&' : ''))
    .replace(/\s*(?:zzgl\.?|inkl\.?)\s*pfand.*$/i, '')
    .replace(/\d+(?:[.,]\d+)?\s*€(?:\s*\/\s*l)?/gi, ' ')
    .replace(/\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:cl|ml|l)\b/gi, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:cl|ml|l|°|%\s*v(?:ol)?\.?|%)(?=\s|$|[),.])/gi, ' ')
    .replace(/\b\d+er[- ]?pack\b|\b(?:mehrweg|einweg)?flaschen?\b|\bdosen?\b|\bpack\b/gi, ' ')
    .replace(/\balk\.\s*/gi, ' ')
    .replace(/\b(?:BLE|BTL|BT|PET|x\s*\d+|\d+\s*x)\b/gi, ' ')
    .replace(/^\s*(?:cerveza|bi[eè]re|bier|birra|beer)\s+(?=\S)/i, '')
    .replace(/\s+(?:bi[eè]re|bier)(?=\s)/gi, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s,.:=-]+|[\s,.:=-]+$/g, '');
  if (s.length > 3 && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return s.length >= 3 ? s : name.trim();
}

/** Anzeigename: Marke voranstellen, wenn der Produktname sie nicht enthält („Rothaus“ + „Märzen“ → „Rothaus Märzen“). */
export function displayName(name: string, brand: string): string {
  const b = brand.trim();
  if (!b || b.length > 24 || b.split(' ').length > 2) return name;
  const fb = fold(b).split(' ')[0];
  if (fold(name).split(' ').some((t) => t.startsWith(fb.slice(0, Math.max(4, fb.length - 2))))) return name;
  return `${b} ${name}`;
}
/** Namen mit Händlerangaben oder Preisen eignen sich nicht für die Namenssuche (Barcode-Treffer bleiben möglich). */
const JUNK = /€|pfand|\bedeka\b|\baldi\b|\blidl\b|\brewe\b|\bpivo\b|vratn/i;

/** Herkunftshinweis aus dem GS1-Präfix des Barcodes (Land der Registrierung, nicht immer das Brauland). */
export function countryFromBarcode(code: string): string | undefined {
  if (code.length === 12) return 'US';
  if (code.length !== 13) return undefined;
  const p = Number(code.slice(0, 3));
  const R: [number, number, string][] = [[0, 139, 'US'], [300, 379, 'FR'], [380, 380, 'BG'], [383, 383, 'SI'], [385, 385, 'HR'], [400, 440, 'DE'], [450, 459, 'JP'], [460, 469, 'RU'], [471, 471, 'TW'], [474, 474, 'EE'], [475, 475, 'LV'], [477, 477, 'LT'], [480, 480, 'PH'], [481, 481, 'BY'], [482, 482, 'UA'], [486, 486, 'GE'], [487, 487, 'KZ'], [489, 489, 'HK'], [490, 499, 'JP'], [500, 509, 'GB'], [520, 521, 'GR'], [528, 528, 'LB'], [529, 529, 'CY'], [531, 531, 'MK'], [535, 535, 'MT'], [539, 539, 'IE'], [540, 549, 'BE'], [560, 560, 'PT'], [570, 579, 'DK'], [590, 590, 'PL'], [594, 594, 'RO'], [599, 599, 'HU'], [600, 601, 'ZA'], [611, 611, 'MA'], [616, 616, 'KE'], [622, 622, 'EG'], [628, 628, 'SA'], [629, 629, 'AE'], [640, 649, 'FI'], [690, 699, 'CN'], [700, 709, 'NO'], [729, 729, 'IL'], [730, 739, 'SE'], [750, 750, 'MX'], [754, 755, 'CA'], [760, 769, 'CH'], [770, 771, 'CO'], [773, 773, 'UY'], [775, 775, 'PE'], [779, 779, 'AR'], [780, 780, 'CL'], [786, 786, 'EC'], [789, 790, 'BR'], [800, 839, 'IT'], [840, 849, 'ES'], [858, 858, 'SK'], [850, 850, 'CU'], [859, 859, 'CZ'], [860, 860, 'RS'], [865, 865, 'MN'], [868, 869, 'TR'], [870, 879, 'NL'], [880, 880, 'KR'], [883, 883, 'MM'], [884, 884, 'KH'], [885, 885, 'TH'], [888, 888, 'SG'], [890, 890, 'IN'], [893, 893, 'VN'], [896, 896, 'PK'], [899, 899, 'ID'], [900, 919, 'AT'], [930, 939, 'AU'], [940, 949, 'NZ'], [955, 955, 'MY'], [958, 958, 'MO']];
  return R.find(([a, b]) => p >= a && p <= b)?.[2];
}

function dels(t: string): string[] { const out = [t]; for (let i = 0; i < t.length; i++) out.push(t.slice(0, i) + t.slice(i + 1)); return out; }

export function buildDb(raw: Raw): BeerDb {
  const beers: DbBeer[] = []; const byCode = new Map<string, DbBeer>(); const index = new Map<string, number[]>(); const keys: string[][] = [];
  for (const [code, name, brand, abv, ml, si, cc, anzahl] of raw.biere) {
    const clean = anzahl ? name : displayName(cleanName(name), brand);
    const b: DbBeer = { code, name: clean, brewery: brand, style: si >= 0 ? raw.stile[si] : '', abv: abv ?? undefined, country: cc, ml: ml || undefined, db: true, ...(anzahl ? { gemeinschaft: anzahl } : {}) };
    byCode.set(code, b);
    // Für die Namenssuche nur sinnvolle Namen: mindestens ein unterscheidendes Wort.
    const k = fold(clean); const toks = k.split(' ').filter((t) => t.length >= 3 && !STOP.has(t));
    if (!toks.length || JUNK.test(name)) continue;
    const i = beers.push(b) - 1;
    const ks = [k]; const bk = fold(brand);
    if (bk && !k.includes(bk)) ks.push(`${bk} ${k}`);
    keys.push(ks);
    for (const t of new Set([...toks, ...bk.split(' ').filter((x) => x.length >= 4 && !STOP.has(x))])) {
      for (const v of dels(ocr(t))) { const l = index.get(v); if (l) { if (l[l.length - 1] !== i) l.push(i); } else index.set(v, [i]); }
    }
  }
  return { byCode, beers, index, keys, stand: raw.stand };
}

let dbP: Promise<BeerDb | null> | null = null;
export function loadBeerDb(): Promise<BeerDb | null> {
  dbP ??= (async () => {
    try {
      const [r, gem] = await Promise.all([fetch(new URL('./data/biere.json', document.baseURI).href), ladeGemeinschaft().catch(() => [])]);
      if (!r.ok) return null;
      const raw = (await r.json()) as Raw;
      // Gemeinsame Bierdatenbank (Einträge aller Konten) ergänzen
      for (const g of gem) {
        let si = g.stil ? raw.stile.indexOf(g.stil) : -1;
        if (g.stil && si < 0) si = raw.stile.push(g.stil) - 1;
        raw.biere.push([g.barcode || 'cm:' + g.schluessel, g.name, g.brauerei ?? '', g.alkohol ?? null, 0, si, g.land ?? '', Math.max(1, g.anzahl)]);
      }
      return buildDb(raw);
    } catch { return null; }
  })();
  dbP.then((x) => { if (!x) dbP = null; });
  return dbP;
}

/** Sucht ein Bier der Datenbank im gelesenen Text (unscharf, tolerant gegenüber Lesefehlern). */
export function findInDb(db: BeerDb, text: string): BeerMatch | null {
  const toks = fold(text).split(' ').filter((t) => t.length >= 3);
  const hits = new Map<number, number>();
  for (const t of new Set(toks)) {
    if (STOP.has(t)) continue;
    const seen = new Set<number>();
    for (const v of dels(ocr(t))) for (const i of db.index.get(v) ?? []) seen.add(i);
    for (const i of seen) hits.set(i, (hits.get(i) ?? 0) + 1);
  }
  if (!hits.size) return null;
  // Nur die vielversprechendsten Kandidaten genau prüfen.
  const cand = [...hits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 400).map(([i]) => i);
  const lex: Lexicon = { entries: [], beers: [] };
  for (const i of cand) for (const k of db.keys[i]) lex.beers.push({ key: k, tokens: k.split(' '), entry: { text: db.beers[i].name, kind: 'bier', source: 'katalog' }, ref: db.beers[i], source: 'katalog' });
  let m = findBeerInText(lex, text);
  // Name und Marke stehen auf Etiketten oft in getrennten Zeilen („AUGUSTINER BRÄU“ … „Edelstoff“):
  // dann zählt, ob alle unterscheidenden Wörter des Namens irgendwo im Text vorkommen.
  if (!m) {
    const tset = [...new Set(toks.map(ocr))];
    let best: { i: number; n: number; d: number } | null = null;
    for (const i of cand) {
      const need = [...new Set(db.keys[i][0].split(' ').filter((t) => t.length >= 3 && !STOP.has(t)))];
      if (!need.length || need.join('').length < 6) continue;
      let dsum = 0; let ok = true;
      for (const t of need) {
        const o = ocr(t); const tol = tolerance(o.length);
        let bd = Infinity; for (const x of tset) { const dd = distance(x, o, tol); if (dd < bd) bd = dd; if (!bd) break; }
        if (bd > tol) { ok = false; break; } dsum += bd;
      }
      if (!ok) continue;
      if (!best || need.length > best.n || (need.length === best.n && dsum < best.d)) best = { i, n: need.length, d: dsum };
    }
    if (best) { const b = db.beers[best.i]; m = { ref: b, source: 'katalog', name: b.name, score: best.d ? 0.9 : 1, seen: '' }; }
  }
  if (!m) return null;
  // Kurze, allgemeine Treffer (ein Wort unter 5 Buchstaben) sind zu unsicher.
  const k = fold(m.name);
  if (k.length < 5 && !k.includes(' ')) return null;
  // Unter gleichnamigen Einträgen den vollständigsten wählen.
  const same = db.beers.filter((b) => fold(b.name) === k && fold(b.brewery) === fold((m.ref as DbBeer).brewery));
  const best = same.sort((a, b) => score(b) - score(a))[0] ?? (m.ref as DbBeer);
  return { ...m, ref: merge(best, same), source: 'bierdatenbank' };
}

const score = (b: DbBeer) => (b.abv !== undefined ? 2 : 0) + (b.style ? 2 : 0) + (b.country ? 2 : 0) + (b.ml ? 1 : 0);
/** Ergänzt fehlende Angaben aus gleichnamigen Einträgen (z. B. Stil aus der 0,33-l-Flasche, Alkohol aus der 0,75-l-Flasche). */
function merge(b: DbBeer, same: DbBeer[]): DbBeer {
  const out = { ...b };
  for (const x of same) { out.abv ??= x.abv; if (!out.style) out.style = x.style; if (!out.country) out.country = x.country; }
  return out;
}

export function lookupDbBarcode(db: BeerDb, code: string): DbBeer | undefined {
  const b = db.byCode.get(code) ?? db.byCode.get(code.replace(/^0+/, '')) ?? db.byCode.get(code.padStart(13, '0'));
  if (!b) return undefined;
  const same = db.beers.filter((x) => fold(x.name) === fold(b.name) && fold(x.brewery) === fold(b.brewery));
  return merge(b, same);
}
