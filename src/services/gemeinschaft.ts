// Gemeinsame Bierdatenbank: Wer mit Malzatlas-Konto ein Bier speichert, teilt dessen Bierangaben
// (Name, Brauerei, Stil, Alkohol, Land, Barcode) mit allen. Keine Bewertungen, Orte, Daten, Fotos oder Notizen.
import type { Beer } from '../types';
import { cloudConfigured, client } from './cloud';
import { fold } from '../lib/lexicon';

const TEILEN_KEY = 'malzatlas.teilen';
const CACHE_KEY = 'malzatlas.gemeinschaft';
export const teilenAn = () => { try { return localStorage.getItem(TEILEN_KEY) !== '0'; } catch { return true; } };
export const setTeilen = (v: boolean) => { try { localStorage.setItem(TEILEN_KEY, v ? '1' : '0'); } catch { /* */ } };

export interface GemeinschaftsBier { schluessel: string; name: string; brauerei: string | null; stil: string | null; alkohol: number | null; land: string | null; barcode: string | null; anzahl: number }

export const schluesselVon = (name: string, brauerei?: string) => `${fold(name)}|${fold(brauerei ?? '').split(' ')[0] ?? ''}`;

/** Teilt die Bierangaben eines gespeicherten Biers (nur mit Konto und eingeschaltetem Teilen). */
export async function teileBier(b: Beer): Promise<void> {
  if (!cloudConfigured() || !teilenAn()) return;
  const name = b.name.trim(); if (name.length < 2) return;
  try {
    const c = await client();
    const { data } = await c.auth.getSession();
    if (!data.session) return;
    const abv = b.abv?.kind === 'prozent' ? b.abv.value : b.abv?.kind === 'alkoholfrei' ? 0 : null;
    const barcode = b.barcodes.find((x) => /^\d{8,14}$/.test(x)) ?? null;
    await c.from('malzatlas_bierwissen').upsert({
      schluessel: schluesselVon(name, b.brewery).slice(0, 260), name: name.slice(0, 120), brauerei: b.brewery?.trim().slice(0, 120) || null,
      stil: b.style?.trim().slice(0, 80) || null, alkohol: abv !== null && abv >= 0 && abv <= 20 ? Math.round(abv * 10) / 10 : null,
      land: b.originCountry && /^[A-Z]{2}$/.test(b.originCountry) ? b.originCountry : null, barcode, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,schluessel' });
  } catch { /* offline oder Tabelle fehlt – Teilen ist optional */ }
}

/** Lädt die gemeinsame Bierdatenbank (zwischengespeichert, höchstens alle 6 Stunden neu). */
export async function ladeGemeinschaft(): Promise<GemeinschaftsBier[]> {
  if (!cloudConfigured()) return [];
  let cache: { t: number; rows: GemeinschaftsBier[] } | null = null;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null'); } catch { /* */ }
  if (cache && Date.now() - cache.t < 6 * 3600_000) return cache.rows;
  try {
    const c = await client();
    const rows: GemeinschaftsBier[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await Promise.race([
        c.from('malzatlas_bierwissen_alle').select('schluessel,name,brauerei,stil,alkohol,land,barcode,anzahl').order('anzahl', { ascending: false }).range(from, from + 999),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Zeitüberschreitung')), 4000)),
      ]);
      if (error) throw error;
      rows.push(...((data ?? []) as GemeinschaftsBier[]));
      if (!data || data.length < 1000) break;
    }
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), rows })); } catch { /* voll */ }
    return rows;
  } catch { return cache?.rows ?? []; }
}
