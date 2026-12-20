import type { Beer, Tasting } from '../types';
import { countryName } from './countries';
import { abvToText } from './parse';

export const BACKUP_FORMAT = 'malzatlas-sicherung';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  beers: Beer[];
  tastings: Tasting[];
  /** Bild-ID → data:-URL (JPEG, ohne GPS). */
  photos: Record<string, string>;
}

export function makeBackup(beers: Beer[], tastings: Tasting[], photos: Record<string, string>): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), beers, tastings, photos };
}

const isStr = (v: unknown) => typeof v === 'string';
function validBeer(b: any): b is Beer { return b && isStr(b.id) && isStr(b.name) && b.name.trim() !== '' && Array.isArray(b.barcodes) && typeof b.favorite === 'boolean'; }
function validTasting(t: any): t is Tasting {
  return t && isStr(t.id) && isStr(t.beerId) && (t.date === null || /^\d{4}-\d{2}-\d{2}$/.test(t.date)) && Array.isArray(t.tags) && typeof t.photos === 'object'
    && (t.rating === undefined || (typeof t.rating === 'number' && t.rating >= 0.5 && t.rating <= 5));
}

export interface ImportPlan { beers: Beer[]; tastings: Tasting[]; photos: Record<string, string>; skipped: number; invalid: number; errors: string[] }

/**
 * Validiert eine Sicherung und plant den Import ohne Überschreiben:
 * Einträge mit bereits vorhandener ID werden übersprungen (deine Daten bleiben unverändert).
 */
export function planImport(raw: unknown, existing: { beerIds: Set<string>; tastingIds: Set<string> }): ImportPlan {
  const errors: string[] = [];
  const d = raw as Partial<Backup>;
  if (!d || d.format !== BACKUP_FORMAT) return { beers: [], tastings: [], photos: {}, skipped: 0, invalid: 0, errors: ['Das ist keine Malzatlas-Sicherung.'] };
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) return { beers: [], tastings: [], photos: {}, skipped: 0, invalid: 0, errors: [`Sicherungsversion ${d.version} wird von dieser App-Version nicht unterstützt.`] };
  const beers: Beer[] = []; const tastings: Tasting[] = []; let skipped = 0, invalid = 0;
  const incomingBeerIds = new Set<string>();
  for (const b of Array.isArray(d.beers) ? d.beers : []) {
    if (!validBeer(b)) { invalid++; continue; }
    incomingBeerIds.add(b.id);
    if (existing.beerIds.has(b.id)) { skipped++; continue; }
    beers.push({ ...b, details: b.details ?? {}, fields: b.fields ?? {} });
  }
  for (const t of Array.isArray(d.tastings) ? d.tastings : []) {
    if (!validTasting(t)) { invalid++; continue; }
    if (!incomingBeerIds.has(t.beerId) && !existing.beerIds.has(t.beerId)) { invalid++; continue; }
    if (existing.tastingIds.has(t.id)) { skipped++; continue; }
    tastings.push({ ...t, fields: t.fields ?? {} });
  }
  const photos: Record<string, string> = {};
  const needed = new Set(tastings.flatMap((t) => [t.photos.front?.id, t.photos.back?.id]).filter(Boolean) as string[]);
  for (const [k, v] of Object.entries(d.photos ?? {})) {
    const baseId = k.replace(/:t$/, '');
    if (needed.has(baseId) && typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v)) photos[k] = v;
  }
  if (invalid) errors.push(`${invalid} ungültige Einträge wurden nicht importiert.`);
  return { beers, tastings, photos, skipped, invalid, errors };
}

const csvCell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** CSV der Verkostungen (Semikolon, UTF-8 mit BOM für Excel). */
export function tastingsCsv(beers: Beer[], tastings: Tasting[]): string {
  const byId = new Map(beers.map((b) => [b.id, b]));
  const head = ['Datum', 'Uhrzeit', 'Bier', 'Brauerei', 'Variante', 'Stil', 'Alkohol', 'Herkunftsland', 'Trinkort', 'Trinkland', 'Adresse', 'Lokalität', 'Gebinde', 'Füllmenge ml', 'Bewertung', 'Geschmack', 'Wieder bestellen', 'Notiz', 'Barcode'];
  const lines = [head.join(';')];
  for (const t of [...tastings].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))) {
    const b = byId.get(t.beerId);
    lines.push([t.date ?? '', t.time ?? '', b?.name, b?.brewery, b?.variant, b?.style, abvToText(b?.abv), countryName(b?.originCountry), t.place?.name, countryName(t.place?.country), t.address, t.venue, t.container, t.volumeMl,
      t.rating === undefined ? 'unbewertet' : String(t.rating).replace('.', ','), t.tags.join(', '), t.reorder ?? '', t.note, b?.barcodes.join(' ')].map(csvCell).join(';'));
  }
  return '﻿' + lines.join('\r\n');
}
