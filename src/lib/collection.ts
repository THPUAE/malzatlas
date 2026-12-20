import type { Beer, ReviewForm, Tasting, FieldMeta, Place } from '../types';
import { abvClass, abvToText, parseVolumeMl, textToAbv } from './parse';
import { normalizeGtin, isValidGtin } from './gtin';
import { newId, nowIso } from './ids';
import { countryName } from './countries';
import { emptyForm } from './fields';

export interface Collection { beers: Beer[]; tastings: Tasting[] }

const fold = (s?: string) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// ---------- Statistik
export function stats(c: Collection) {
  const beerIds = new Set(c.tastings.map((t) => t.beerId));
  const beers = c.beers.filter((b) => beerIds.has(b.id));
  const countries = new Set(beers.map((b) => b.originCountry).filter(Boolean));
  const styles = new Set(beers.map((b) => fold(b.style)).filter(Boolean));
  const rated = c.tastings.filter((t) => typeof t.rating === 'number');
  const avg = rated.length ? rated.reduce((s, t) => s + (t.rating as number), 0) / rated.length : null;
  return { beers: beers.length, tastings: c.tastings.length, countries: countries.size, styles: styles.size, avg, rated: rated.length };
}

export function beerAvg(c: Collection, beerId: string): number | null {
  const r = c.tastings.filter((t) => t.beerId === beerId && typeof t.rating === 'number');
  return r.length ? r.reduce((s, t) => s + (t.rating as number), 0) / r.length : null;
}

export function topBy<T extends string>(items: (T | undefined)[]): { key: T; count: number }[] {
  const m = new Map<T, number>();
  for (const i of items) if (i) m.set(i, (m.get(i) ?? 0) + 1);
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

// ---------- Suche, Filter, Sortierung (Kacheln zeigen je Bier die letzte Verkostung)
export interface Filters { q: string; origin: string; drankIn: string; style: string; year: string; abv: '' | 'frei' | 'bis5' | '5bis8' | 'ueber8'; favorites: boolean; minRating: number }
export const emptyFilters = (): Filters => ({ q: '', origin: '', drankIn: '', style: '', year: '', abv: '', favorites: false, minRating: 0 });
export type SortKey = 'datum' | 'alt' | 'bewertung' | 'name';

export interface Row { beer: Beer; latest: Tasting; count: number; avg: number | null }

export function rows(c: Collection, f: Filters, sort: SortKey): Row[] {
  const byBeer = new Map<string, Tasting[]>();
  for (const t of c.tastings) { const l = byBeer.get(t.beerId) ?? []; l.push(t); byBeer.set(t.beerId, l); }
  const q = fold(f.q);
  const out: Row[] = [];
  for (const b of c.beers) {
    const ts = (byBeer.get(b.id) ?? []).sort((x, y) => (y.date ?? '').localeCompare(x.date ?? '') || y.createdAt.localeCompare(x.createdAt));
    if (!ts.length) continue;
    if (f.favorites && !b.favorite) continue;
    if (f.origin && b.originCountry !== f.origin) continue;
    if (f.style && fold(b.style) !== fold(f.style)) continue;
    if (f.drankIn && !ts.some((t) => t.place?.country === f.drankIn)) continue;
    if (f.year && !ts.some((t) => t.date?.startsWith(f.year))) continue;
    if (f.abv) {
      const a = b.abv; const cls = abvClass(a);
      if (f.abv === 'frei' && cls !== 'frei') continue;
      if (f.abv !== 'frei') {
        if (!a || a.kind !== 'prozent' || cls === 'frei') continue;
        if (f.abv === 'bis5' && a.value > 5) continue;
        if (f.abv === '5bis8' && (a.value <= 5 || a.value > 8)) continue;
        if (f.abv === 'ueber8' && a.value <= 8) continue;
      }
    }
    const avg = (() => { const r = ts.filter((t) => typeof t.rating === 'number'); return r.length ? r.reduce((s, t) => s + t.rating!, 0) / r.length : null; })();
    if (f.minRating && (avg === null || avg < f.minRating)) continue;
    if (q) {
      const hay = fold([b.name, b.brewery, b.variant, b.style, countryName(b.originCountry), b.originCountry, ...b.barcodes,
        ...ts.flatMap((t) => [t.place?.name, t.venue, t.note, countryName(t.place?.country)])].join(' '));
      if (!q.split(' ').every((w) => hay.includes(w))) continue;
    }
    out.push({ beer: b, latest: ts[0], count: ts.length, avg });
  }
  out.sort((a, b) => {
    if (sort === 'name') return a.beer.name.localeCompare(b.beer.name, 'de');
    if (sort === 'bewertung') return (b.avg ?? -1) - (a.avg ?? -1) || a.beer.name.localeCompare(b.beer.name, 'de');
    if (sort === 'alt') return (a.latest.date ?? '9').localeCompare(b.latest.date ?? '9') || a.latest.createdAt.localeCompare(b.latest.createdAt);
    return (b.latest.date ?? '').localeCompare(a.latest.date ?? '') || b.latest.createdAt.localeCompare(a.latest.createdAt);
  });
  return out;
}

// ---------- Zuordnung zu bekannten Bieren
/** Schlüssel einer Produktvariante. 0,0 % und reguläres Produkt sind verschiedene Biere. */
export function productKey(name: string, brewery?: string, variant?: string, abvText?: string): string {
  return [fold(name), fold(brewery), fold(variant), abvClass(textToAbv(abvText ?? ''))].join('|');
}

export interface Match { beer: Beer; reason: 'barcode' | 'name'; note: string }
/** Findet bekannte Biere. Ein Barcode zählt nur bei gültiger Prüfziffer. Namensähnlichkeit allein wird nie automatisch übernommen. */
export function findMatches(c: Collection, form: Pick<ReviewForm, 'name' | 'brewery' | 'variant' | 'abvText' | 'barcode'>): Match[] {
  const res: Match[] = [];
  const code = normalizeGtin(form.barcode);
  if (code && isValidGtin(code)) {
    for (const b of c.beers) if (b.barcodes.includes(code)) res.push({ beer: b, reason: 'barcode', note: `gleicher Barcode ${code}` });
  }
  if (form.name.trim()) {
    const key = productKey(form.name, form.brewery, form.variant, form.abvText);
    for (const b of c.beers) {
      if (res.some((r) => r.beer.id === b.id)) continue;
      const bk = productKey(b.name, b.brewery, b.variant, abvToText(b.abv));
      const sameName = fold(b.name) === fold(form.name);
      if (bk === key) res.push({ beer: b, reason: 'name', note: 'gleicher Name, gleiche Brauerei und Variante' });
      else if (sameName) {
        const diffs: string[] = [];
        if (fold(b.brewery) !== fold(form.brewery)) diffs.push(`Brauerei: ${b.brewery || 'offen'}`);
        if (fold(b.variant) !== fold(form.variant)) diffs.push(`Variante: ${b.variant || 'keine'}`);
        if (abvClass(b.abv) !== abvClass(textToAbv(form.abvText))) diffs.push(`Alkohol: ${abvToText(b.abv) || 'offen'}`);
        res.push({ beer: b, reason: 'name', note: `ähnlich, aber anders – ${diffs.join(', ')}` });
      }
    }
  }
  return res.slice(0, 3);
}

/** Hinweis auf mögliches Duplikat: identisches Foto oder gleiches Bier am selben Ort und Tag. */
export function duplicateHint(c: Collection, beerId: string | undefined, date: string, place: Place | undefined, hashes: string[]): string | null {
  for (const t of c.tastings) {
    const th = [t.photos.front?.hash, t.photos.back?.hash].filter(Boolean);
    if (hashes.some((h) => th.includes(h))) return 'Dieses Foto ist schon in einer Verkostung gespeichert.';
    if (beerId && t.beerId === beerId && date && t.date === date && place && t.place && (t.place.cityId ?? t.place.name) === (place.cityId ?? place.name)) {
      return 'Du hast dieses Bier am selben Tag am selben Ort schon eingetragen.';
    }
  }
  return null;
}

// ---------- Formular → Datensätze
function confirmMeta(meta: Record<string, FieldMeta>, form: ReviewForm): Record<string, FieldMeta> {
  const out: Record<string, FieldMeta> = {};
  for (const [k, v] of Object.entries(form)) {
    if (k === 'meta' || k === 'candidates' || k === 'conflicts') continue;
    const has = typeof v === 'string' ? v.trim() !== '' : v !== undefined && v !== null && !(Array.isArray(v) && !v.length);
    const m = meta[k];
    out[k] = has ? { ...(m ?? { source: 'manuell' }), status: 'bestätigt' } : { status: 'offen' };
  }
  return out;
}

const numOrU = (s: string) => { const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : undefined; };

/** Erzeugt bzw. aktualisiert Bier und Verkostung aus dem Prüfformular. */
export function buildRecords(form: ReviewForm, opts: { tastingId: string; existingBeer?: Beer; existingTasting?: Tasting; photos: Tasting['photos']; updateBeer: boolean }): { beer: Beer; tasting: Tasting } {
  const now = nowIso();
  const meta = confirmMeta(form.meta, form);
  const code = normalizeGtin(form.barcode);
  const base = opts.existingBeer;
  const beer: Beer = base && !opts.updateBeer ? { ...base, barcodes: code && isValidGtin(code) && !base.barcodes.includes(code) ? [...base.barcodes, code] : base.barcodes, updatedAt: now } : {
    id: base?.id ?? newId('b'),
    name: form.name.trim(),
    brewery: form.brewery.trim() || undefined,
    variant: form.variant.trim() || undefined,
    style: form.style.trim() || undefined,
    originCountry: form.originCountry || undefined,
    brewedAt: form.brewedAt ?? (form.brewedAtText.trim() ? { name: form.brewedAtText.trim(), source: 'text' } : undefined),
    abv: textToAbv(form.abvText),
    barcodes: [...new Set([...(base?.barcodes ?? []), ...(code && isValidGtin(code) ? [code] : [])])],
    details: { ...(base?.details ?? {}), ingredients: form.ingredients.trim() || undefined, plato: numOrU(form.plato), ibu: numOrU(form.ibu) },
    favorite: base?.favorite ?? false,
    image: form.image ?? (base && base.name === form.name.trim() ? base.image : undefined),
    tone: base?.tone,
    fact: base?.fact,
    fields: { ...(base?.fields ?? {}), ...pick(meta, ['name', 'brewery', 'variant', 'style', 'originCountry', 'brewedAtText', 'abvText', 'barcode', 'ingredients', 'plato', 'ibu']) },
    createdAt: base?.createdAt ?? now,
    updatedAt: now,
  };
  const vol = form.volumeText.trim() ? (parseVolumeMl(form.volumeText)?.ml ?? numOrU(form.volumeText)) : undefined;
  const prev = opts.existingTasting;
  const tasting: Tasting = {
    id: opts.tastingId,
    beerId: beer.id,
    date: form.date || null,
    time: form.time || undefined,
    dateSource: form.meta.date?.touched ? 'manuell' : form.meta.date?.source === 'exif' ? 'exif' : form.meta.date?.source === 'gerät' ? 'gerät' : form.date ? 'manuell' : undefined,
    place: form.place ?? (form.placeText.trim() ? { name: form.placeText.trim(), source: 'text' } : undefined),
    venue: form.venue.trim() || undefined,
    address: form.address?.trim() || undefined,
    photos: opts.photos,
    container: form.container || undefined,
    volumeMl: vol,
    rating: form.rating,
    note: form.note.trim() || undefined,
    tags: form.tags,
    reorder: form.reorder,
    fields: pick(meta, ['date', 'time', 'place', 'placeText', 'address', 'venue', 'container', 'volumeText', 'rating', 'note', 'tags', 'reorder']),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  return { beer, tasting };
}
function pick<T extends Record<string, unknown>>(o: T, keys: string[]): T { const r = {} as Record<string, unknown>; for (const k of keys) if (k in o) r[k] = o[k]; return r as T; }

/** Formular aus bestehenden Datensätzen (Bearbeiten) bzw. nur Produktdaten („Erneut probiert“). */
export function formFromRecords(beer: Beer, tasting?: Tasting): ReviewForm {
  const f = emptyForm();
  const meta: Record<string, FieldMeta> = {};
  const set = (k: keyof ReviewForm, v: string | undefined) => { if (v) { (f as unknown as Record<string, unknown>)[k] = v; meta[k as string] = { ...(beer.fields[k as string] ?? {}), status: 'bestätigt', source: 'sammlung' }; } };
  set('name', beer.name); set('brewery', beer.brewery); set('variant', beer.variant); set('style', beer.style);
  set('originCountry', beer.originCountry); set('abvText', abvToText(beer.abv)); set('barcode', beer.barcodes[0]);
  set('brewedAtText', beer.brewedAt?.name); f.brewedAt = beer.brewedAt;
  f.image = beer.image;
  set('ingredients', beer.details.ingredients); set('plato', beer.details.plato?.toString()); set('ibu', beer.details.ibu?.toString());
  if (tasting) {
    f.date = tasting.date ?? ''; f.time = tasting.time ?? ''; f.place = tasting.place; f.placeText = tasting.place?.name ?? '';
    f.venue = tasting.venue ?? ''; f.address = tasting.address ?? ''; f.container = tasting.container ?? ''; f.volumeText = tasting.volumeMl ? `${tasting.volumeMl} ml` : '';
    f.rating = tasting.rating; f.tags = [...tasting.tags]; f.note = tasting.note ?? ''; f.reorder = tasting.reorder;
    for (const k of ['date', 'place', 'address', 'venue', 'container', 'volumeText', 'rating', 'note']) meta[k] = { status: 'bestätigt', source: 'manuell', touched: true };
  }
  f.meta = meta;
  return f;
}
