// Suche nach Bieren per Namenseingabe („Vom Fass“): eigene Sammlung, Malzatlas-Katalog und Bierdatenbank.
import type { Beer } from '../types';
import { CATALOG } from '../data/catalog';
import type { BeerDb } from '../services/beerdb';
import { distance, fold } from './lexicon';

export interface SearchHit {
  name: string; brewery: string; style: string; abv?: number; country: string;
  source: 'sammlung' | 'katalog' | 'bierdatenbank' | 'gemeinschaft'; anzahl?: number;
  beerId?: string; image?: string; code?: string;
}

/** Passt jedes Suchwort zum Anfang eines Worts im Namen/Brauerei? (kleine Tippfehler ab 5 Buchstaben erlaubt) */
function rank(query: string[], hay: string): number {
  if (!query.length) return -1;
  const toks = hay.split(' ');
  let s = 0;
  for (const q of query) {
    let best = -1;
    for (const t of toks) {
      if (t.startsWith(q)) { best = Math.max(best, t === q ? 3 : 2); continue; }
      if (q.length >= 5 && distance(t.slice(0, q.length), q, 1) <= 1) best = Math.max(best, 1);
    }
    if (best < 0) return -1;
    s += best;
  }
  if (hay.startsWith(query.join(' '))) s += 2;
  return s;
}

const abvOf = (b: Beer) => (b.abv?.kind === 'prozent' ? b.abv.value : undefined);

export function searchBeers(text: string, own: Beer[], db: BeerDb | null, limit = 8): SearchHit[] {
  const q = fold(text).split(' ').filter(Boolean);
  if (!q.length || q.join('').length < 2) return [];
  const scored: { h: SearchHit; r: number }[] = [];
  for (const b of own) {
    const r = rank(q, fold(`${b.name} ${b.variant ?? ''} ${b.brewery ?? ''}`));
    if (r >= 0) scored.push({ r: r + 10, h: { name: [b.name, b.variant].filter(Boolean).join(' '), brewery: b.brewery ?? '', style: b.style ?? '', abv: abvOf(b), country: b.originCountry ?? '', source: 'sammlung', beerId: b.id, image: b.image } });
  }
  for (const c of CATALOG) {
    const r = rank(q, fold(`${c.name} ${c.brewery} ${(c.aka ?? []).join(' ')}`));
    if (r >= 0) scored.push({ r: r + 5, h: { name: c.name, brewery: c.brewery, style: c.style, abv: c.abv, country: c.country, source: 'katalog', image: c.image } });
  }
  if (db) {
    for (let i = 0; i < db.beers.length; i++) {
      const r = rank(q, db.keys[i][db.keys[i].length - 1]);
      if (r >= 0) { const b = db.beers[i]; const g = b.gemeinschaft; scored.push({ r: g ? r + 3 + Math.min(g, 5) : r, h: { name: b.name, brewery: b.brewery, style: b.style, abv: b.abv, country: b.country, source: g ? 'gemeinschaft' : 'bierdatenbank', anzahl: g, code: b.code } }); }
    }
  }
  scored.sort((a, b) => b.r - a.r || a.h.name.length - b.h.name.length);
  // Doppelte (gleicher Name + Brauerei) zusammenfassen, fehlende Angaben ergänzen.
  const out: SearchHit[] = []; const seen = new Map<string, SearchHit>();
  for (const { h } of scored) {
    const k = fold(h.name) + '|' + fold(h.brewery).split(' ')[0];
    const ex = seen.get(k);
    if (ex) { ex.abv ??= h.abv; if (!ex.style) ex.style = h.style; if (!ex.country) ex.country = h.country; continue; }
    if (out.length >= limit) continue;
    const copy = { ...h }; seen.set(k, copy); out.push(copy);
  }
  return out;
}
