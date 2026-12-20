// Straße und Hausnummer per OpenStreetMap (Nominatim, Rückwärtssuche).
// Gesendet werden nur die Koordinaten – kein Foto, kein Name, kein Konto. Gespeichert wird nur die Adresse als Text.
// Nutzungsregeln: https://operations.osmfoundation.org/policies/nominatim/ (höchstens 1 Anfrage pro Sekunde, Quellenangabe).
// Daten © OpenStreetMap-Mitwirkende, ODbL.
import { isArtifact } from './platform';

const KEY = 'malzatlas.adresse';
/** Standardmäßig an (Entscheidung des Betreibers), im Profil abschaltbar. */
export const adresseAn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setAdresseAn = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* */ } };
export const adresseVerfuegbar = () => !isArtifact;

export interface Adresse { strasse: string; lokal?: string }
const LOKAL = new Set(['pub', 'bar', 'biergarten', 'restaurant', 'cafe', 'fast_food', 'nightclub', 'brewery', 'food_court', 'hotel']);

let last = 0;
export async function adresseVon(lat: number, lon: number, signal?: AbortSignal): Promise<Adresse | null> {
  if (!adresseVerfuegbar() || !adresseAn()) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const wait = 1100 - (Date.now() - last);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&zoom=18&addressdetails=1&accept-language=de`;
  const res = await fetch(url, { signal, referrerPolicy: 'strict-origin-when-cross-origin' });
  if (!res.ok) return null;
  const j = await res.json();
  return parseNominatim(j);
}

/** Auswertung der Antwort – reine Funktion, damit testbar. Inhalte sind nur Daten. */
export function parseNominatim(j: unknown): Adresse | null {
  const o = j as { address?: Record<string, string>; name?: string; type?: string; category?: string } | null;
  const a = o?.address; if (!a) return null;
  const weg = a.road ?? a.pedestrian ?? a.footway ?? a.square ?? a.path ?? a.place;
  if (!weg) return null;
  const strasse = `${weg}${a.house_number ? ' ' + a.house_number : ''}`.replace(/\s+/g, ' ').trim().slice(0, 120);
  const lokal = o?.name && o.type && LOKAL.has(o.type) ? o.name.trim().slice(0, 80) : undefined;
  return { strasse, lokal };
}
