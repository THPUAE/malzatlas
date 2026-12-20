import type { Place } from '../types';

export interface City { id: number; name: string; country: string; region: string; lat: number; lon: number; pop: number; alt?: string }

/** Deutsche Anzeigenamen für bekannte Städte (GeoNames liefert oft englische oder landessprachliche Namen). */
const DE_NAMES: Record<string, string> = {
  Munich: 'München', Cologne: 'Köln', Nuremberg: 'Nürnberg', Vienna: 'Wien', Brugge: 'Brügge', Brussels: 'Brüssel', Prague: 'Prag', Rome: 'Rom', Milan: 'Mailand',
  Venice: 'Venedig', Naples: 'Neapel', Florence: 'Florenz', Turin: 'Turin', Warsaw: 'Warschau', Kraków: 'Krakau', Copenhagen: 'Kopenhagen', Lisbon: 'Lissabon', Moscow: 'Moskau',
  Athens: 'Athen', Geneva: 'Genf', Genève: 'Genf', Belgrade: 'Belgrad', Bucharest: 'Bukarest', 'The Hague': 'Den Haag', Nice: 'Nizza', Beijing: 'Peking', Tokyo: 'Tokio',
  'Cape Town': 'Kapstadt', 'Mexico City': 'Mexiko-Stadt', Liège: 'Lüttich', Leuven: 'Löwen', Gdańsk: 'Danzig', Wrocław: 'Breslau', Brno: 'Brünn', 'České Budějovice': 'Budweis',
  Hanover: 'Hannover', Brunswick: 'Braunschweig', Strasbourg: 'Straßburg', Zurich: 'Zürich', Luxembourg: 'Luxemburg', Antwerp: 'Antwerpen', Ghent: 'Gent', Bruges: 'Brügge',
};

/** Deutsche Exonyme für häufig gesuchte Orte (GeoNames-Namen sind meist landessprachlich). */
const ALIASES: Record<string, string[]> = {
  'brügge': ['Brugge'], 'brüssel': ['Brussels'], 'antwerpen': ['Antwerpen'], 'gent': ['Gent'], 'lüttich': ['Liège'], 'löwen': ['Leuven'],
  'mailand': ['Milan'], 'rom': ['Rome'], 'venedig': ['Venice'], 'neapel': ['Naples'], 'florenz': ['Florence'], 'turin': ['Turin'],
  'prag': ['Prague'], 'pilsen': ['Pilsen'], 'budweis': ['České Budějovice'], 'brünn': ['Brno'], 'warschau': ['Warsaw'], 'krakau': ['Kraków'], 'danzig': ['Gdańsk'], 'breslau': ['Wrocław'],
  'kopenhagen': ['Copenhagen'], 'lissabon': ['Lisbon'], 'moskau': ['Moscow'], 'athen': ['Athens'], 'genf': ['Genève', 'Geneva'], 'belgrad': ['Belgrade'], 'bukarest': ['Bucharest'],
  'den haag': ['The Hague'], 'nizza': ['Nice'], 'straßburg': ['Strasbourg'], 'peking': ['Beijing'], 'tokio': ['Tokyo'], 'kapstadt': ['Cape Town'], 'mexiko-stadt': ['Mexico City'],
};

let cache: Promise<City[]> | null = null;
let base = '';
/** Basis-URL der Geodaten (für Artifact und Webapp unterschiedlich). */
export function setDataBase(url: string) { base = url; }

export function parseCities(tsv: string): City[] {
  const out: City[] = [];
  for (const line of tsv.split('\n')) {
    if (!line) continue;
    const [id, name, country, region, lat, lon, pop] = line.split('\t');
    const de = DE_NAMES[name];
    out.push({ id: +id, name: de ?? name, alt: de ? name : undefined, country, region, lat: +lat, lon: +lon, pop: +pop });
  }
  return out;
}
export function loadCities(): Promise<City[]> {
  if (!cache) {
    cache = fetch(base + 'data/cities.tsv').then((r) => { if (!r.ok) throw new Error('Ortsdaten nicht erreichbar'); return r.text(); }).then(parseCities);
    cache.catch(() => { cache = null; });
  }
  return cache;
}
export function setCities(list: City[]) { cache = Promise.resolve(list); }

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

export function searchCities(list: City[], query: string, country?: string, limit = 8): City[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const alias = ALIASES[query.trim().toLowerCase()]?.map(fold) ?? [];
  const res: { c: City; score: number }[] = [];
  for (const c of list) {
    if (country && c.country !== country) continue;
    const n = fold(c.name), a = c.alt ? fold(c.alt) : '';
    let score = -1;
    if (n === q || a === q || alias.includes(n) || (a && alias.includes(a))) score = 3;
    else if (n.startsWith(q) || (a && a.startsWith(q))) score = 2;
    else if (q.length >= 4 && (n.includes(q) || a.includes(q))) score = 1;
    if (score >= 0) res.push({ c, score });
  }
  res.sort((a, b) => b.score - a.score || b.c.pop - a.c.pop);
  return res.slice(0, limit).map((r) => r.c);
}

export function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (bLat - aLat) * toR, dLon = (bLon - aLon) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Ordnet Koordinaten lokal der nächsten Stadt zu. Bevorzugt größere Orte in der Nähe,
 * damit ein Biergarten am Stadtrand der Stadt und nicht einem Vorort zugeordnet wird.
 * Liegt kein Ort innerhalb von maxKm, gibt es kein Ergebnis (kein falscher Kartenpunkt).
 */
export function reverseGeocode(list: City[], lat: number, lon: number, maxKm = 25): City | null {
  let best: City | null = null, bestScore = Infinity;
  for (const c of list) {
    if (Math.abs(c.lat - lat) > 0.5 || Math.abs(c.lon - lon) > 0.8) continue;
    const d = haversineKm(lat, lon, c.lat, c.lon);
    if (d > maxKm) continue;
    // Distanz gewichtet mit Einwohnerzahl: große Städte „ziehen“ im Umkreis weniger Kilometer.
    const score = d / Math.log10(Math.max(c.pop, 1000));
    if (score < bestScore) { bestScore = score; best = c; }
  }
  if (best && haversineKm(lat, lon, best.lat, best.lon) > 8 && best.pop < 20000) {
    // weit entfernt und klein: lieber nächster Ort überhaupt
    let nearest: City | null = null, nd = Infinity;
    for (const c of list) { if (Math.abs(c.lat - lat) > 0.5 || Math.abs(c.lon - lon) > 0.8) continue; const d = haversineKm(lat, lon, c.lat, c.lon); if (d < nd) { nd = d; nearest = c; } }
    return nearest;
  }
  return best;
}

export function cityToPlace(c: City, source: Place['source']): Place {
  return { cityId: c.id, name: c.name, region: c.region || undefined, country: c.country, lat: c.lat, lon: c.lon, source };
}
export function placeLabel(p?: Place, withCountry = false): string {
  if (!p) return '';
  return withCountry && p.country ? `${p.name}, ${p.country}` : p.name;
}

/** Ordnet einen eingetippten Ortsnamen einer Stadt zu (für Einträge, bei denen kein Vorschlag angetippt wurde).
 *  Nur bei eindeutigem Treffer: exakter Name/Alias oder – ab 4 Zeichen – Namensanfang; bei mehreren die größte Stadt. */
export function resolvePlaceText(list: City[], text: string): City | null {
  const t = text.split(',')[0].trim();
  if (t.length < 2) return null;
  const q = fold(t);
  const hits = searchCities(list, t, undefined, 5);
  const exact = hits.find((c) => fold(c.name) === q || (c.alt && fold(c.alt).split(/[;|]/).some((a) => a.trim() === q)) || (ALIASES[t.toLowerCase()]?.map(fold) ?? []).includes(fold(c.name)));
  if (exact) return exact;
  if (q.length >= 4 && hits[0] && fold(hits[0].name).startsWith(q)) return hits[0];
  return null;
}
