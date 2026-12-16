// Nach Texterkennung und Bildanalyse: Schreibweisen abgleichen und bekannte Biere automatisch vervollständigen.
// Was du selbst eingegeben oder bestätigt hast, bleibt unverändert.
import type { Beer, FieldMeta, ReviewForm, Suggestion } from '../types';
import { applySuggestions } from './fields';
import { correctValue, correctWords, findBeerInText, fold, type BeerMatch, type Lexicon } from './lexicon';
import type { CatalogBeer } from '../data/catalog';
import { abvToText } from './parse';
import { countryFromBarcode, findInDb, type BeerDb, type DbBeer } from '../services/beerdb';

const LOCKED = (m?: FieldMeta) => !!m && (m.touched || m.status === 'bestätigt');
const READ_SOURCES = new Set(['texterkennung', 'claude', 'openfoodfacts', undefined]);

export interface RefineResult { form: ReviewForm; match: BeerMatch | null; corrections: { field: string; from: string; to: string }[] }

const isOwn = (r: CatalogBeer | Beer): r is Beer => 'barcodes' in r;

export function refineForm(form: ReviewForm, lex: Lexicon, text = '', db?: BeerDb | null): RefineResult {
  let f: ReviewForm = { ...form, meta: { ...form.meta } };
  const corrections: RefineResult['corrections'] = [];
  const fix = (field: 'name' | 'brewery' | 'style', kinds: Parameters<typeof correctValue>[2]) => {
    const meta = f.meta[field]; const cur = f[field].trim();
    if (!cur || LOCKED(meta) || !READ_SOURCES.has(meta?.source)) return;
    const c = correctValue(lex, cur, kinds);
    let next = c?.value;
    if (!next && field !== 'style') { const w = correctWords(lex, cur); if (w !== cur) next = w; }
    if (!next || next === cur) return;
    corrections.push({ field, from: cur, to: next });
    f = { ...f, [field]: next, meta: { ...f.meta, [field]: { ...(meta ?? { status: 'prüfen' }), evidence: [meta?.evidence, `Schreibweise abgeglichen, gelesen: „${cur}“`].filter(Boolean).join(' · ') } } };
  };
  fix('name', ['bier']);
  fix('brewery', ['brauerei']);
  fix('style', ['stil']);

  // Bekanntes Bier? Erst über den (korrigierten) Namen, sonst im gesamten gelesenen Text.
  let match: BeerMatch | null = null;
  const nameKey = fold(f.name);
  if (nameKey) {
    // Mehrere eigene Biere gleichen Namens (z. B. Duvel und Duvel 0,0 %): das mit passendem Alkoholwert bevorzugen.
    const same = lex.beers.filter((x) => x.key === nameKey);
    const abvKey = f.abvText ? fold(f.abvText) : '';
    const b = same.find((x) => isOwn(x.ref) && abvKey && fold(abvToText(x.ref.abv)) === abvKey) ?? same.find((x) => isOwn(x.ref) && !x.ref.variant && !abvKey) ?? same.find((x) => !isOwn(x.ref)) ?? same[0];
    if (b) match = { ref: b.ref, source: b.source, name: b.entry.text, score: 1, seen: f.name };
  }
  if (!match) match = findBeerInText(lex, [f.name, text].filter(Boolean).join('\n'));
  // Sonst in der großen Bierdatenbank (Open Food Facts) suchen.
  if (!match && db) match = findInDb(db, [f.name, text].filter(Boolean).join('\n'));
  if (!match) return { form: f, match: null, corrections };

  const ref = match.ref;
  const label = match.source === 'sammlung' ? 'deiner Sammlung' : match.source === 'bierdatenbank' ? 'der Bierdatenbank (Open Food Facts)' : 'dem Malzatlas-Katalog';
  const ev = `zugeordnet zu „${match.name}“ aus ${label}${match.seen && fold(match.seen) !== fold(match.name) ? ` (gelesen: „${match.seen}“)` : ''}`;
  if (!LOCKED(f.meta.name) && fold(f.name) !== fold(match.name)) {
    if (f.name) corrections.push({ field: 'name', from: f.name, to: match.name });
    f = { ...f, name: match.name, meta: { ...f.meta, name: { status: match.score === 1 && match.source !== 'bierdatenbank' ? 'erkannt' : 'prüfen', source: match.source, evidence: ev } } };
  }
  const src = match.source;
  const sugg: Suggestion[] = [];
  const push = (field: Suggestion['field'], value?: string, uncertain = false) => { if (value) sugg.push({ field, value, source: src, evidence: ev, uncertain }); };
  if (isOwn(ref)) {
    push('brewery', ref.brewery); push('variant', ref.variant); push('style', ref.style); push('originCountry', ref.originCountry);
    push('abvText', abvToText(ref.abv) || undefined, true);
    if (!f.brewedAtText && ref.brewedAt && !LOCKED(f.meta.brewedAtText)) f = { ...f, brewedAt: ref.brewedAt, brewedAtText: ref.brewedAt.name, meta: { ...f.meta, brewedAtText: { status: 'prüfen', source: src, evidence: ev } } };
    if (ref.image) f = { ...f, image: ref.image };
  } else {
    const dbRef = 'db' in ref ? (ref as DbBeer) : undefined;
    push('brewery', ref.brewery, !!dbRef); push('style', ref.style, !!dbRef); push('originCountry', ref.country, !!dbRef);
    if (ref.abv !== undefined) push('abvText', `${String(ref.abv).replace('.', ',')} % vol.`, true);
    if (dbRef?.ml) push('volumeText', `${dbRef.ml} ml`, true);
    if (dbRef && !ref.country && !f.originCountry) { const cc = countryFromBarcode(dbRef.code); if (cc) sugg.push({ field: 'originCountry', value: cc, source: 'bierdatenbank', evidence: `Ländercode im Barcode ${dbRef.code} (GS1) – zeigt das Land des Herstellers, bitte prüfen`, uncertain: true }); }
    if (!f.container && !LOCKED(f.meta.container) && ref.pack) f = { ...f, container: ref.pack, meta: { ...f.meta, container: { status: 'prüfen', source: src, evidence: ev } } };
    if (!f.brewedAtText && ref.city && !LOCKED(f.meta.brewedAtText)) f = { ...f, brewedAt: { name: ref.city.name, country: ref.country, lat: ref.city.lat, lon: ref.city.lon, source: 'katalog' }, brewedAtText: ref.city.name, meta: { ...f.meta, brewedAtText: { status: 'prüfen', source: src, evidence: `Sitz der Brauerei laut ${label}` } } };
    if (ref.image) f = { ...f, image: ref.image };
  }
  // Längere gelesene Angaben, die den bekannten Wert enthalten („Brouwerij Duvel Moortgat NV“), auf die bekannte Form bringen.
  for (const x of sugg) {
    if (x.field !== 'brewery' && x.field !== 'style') continue;
    const cur = f[x.field]; const m = f.meta[x.field];
    if (cur && !LOCKED(m) && fold(cur) !== fold(x.value) && fold(cur).includes(fold(x.value))) f = { ...f, [x.field]: '', meta: { ...f.meta, [x.field]: { status: 'offen' } } };
  }
  f = applySuggestions(f, sugg);
  // Eigener Eintrag unvollständig? Fehlende Angaben aus dem Katalog ergänzen (füllt nur leere Felder).
  if (isOwn(ref)) {
    const cat = lex.beers.find((x) => !isOwn(x.ref) && x.key === fold(match!.name))?.ref as CatalogBeer | undefined;
    if (cat) {
      const ev2 = `ergänzt aus dem Malzatlas-Katalog („${cat.name}“)`;
      const more: Suggestion[] = [];
      const add = (field: Suggestion['field'], value?: string, uncertain = false) => { const cur = (f as unknown as Record<string, string>)[field]; if (value && !cur) more.push({ field, value, source: 'katalog', evidence: ev2, uncertain }); };
      add('brewery', cat.brewery); add('style', cat.style); add('originCountry', cat.country);
      if (cat.abv !== undefined) add('abvText', `${String(cat.abv).replace('.', ',')} % vol.`, true);
      f = applySuggestions(f, more);
      if (!f.image && cat.image) f = { ...f, image: cat.image };
      if (!f.brewedAtText && cat.city && !LOCKED(f.meta.brewedAtText)) f = { ...f, brewedAt: { name: cat.city.name, country: cat.country, lat: cat.city.lat, lon: cat.city.lon, source: 'katalog' }, brewedAtText: cat.city.name, meta: { ...f.meta, brewedAtText: { status: 'prüfen', source: 'katalog', evidence: 'Sitz der Brauerei laut Malzatlas-Katalog' } } };
    }
  }
  return { form: f, match, corrections };
}
