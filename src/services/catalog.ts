// Optionale Katalogabfrage bei Open Food Facts per Barcode (nur Webapp, nur nach Freigabe).
// Daten: Open Food Facts, Open Database License (ODbL). Limit laut Doku: 15 Produktabfragen/Minute.
// Katalogdaten werden nur als „prüfen“-Vorschläge angeboten und nie mit Verkostungen vermischt.
import type { Suggestion } from '../types';
import { isArtifact } from './platform';
import { isValidGtin } from '../lib/gtin';

const KEY = 'malzatlas.off';
// Standardmäßig an: Gesendet wird nur die Barcode-Nummer (keine Fotos, keine Orte). Abschaltbar im Profil.
export const offEnabled = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setOffEnabled = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* */ } };
export const offAvailable = () => !isArtifact;

let last = 0;
export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Suggestion[]> {
  if (!offAvailable() || !offEnabled() || !isValidGtin(code)) return [];
  const wait = 4100 - (Date.now() - last);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,brands,quantity,manufacturing_places,ingredients_text,nutriments&app_name=Malzatlas`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const j = await res.json();
  const p = j?.product;
  if (!p) return [];
  const ev = `Open Food Facts zu Barcode ${code}`;
  const out: Suggestion[] = [];
  const s = (field: Suggestion['field'], v: unknown) => { if (typeof v === 'string' && v.trim()) out.push({ field, value: v.trim().slice(0, 200), source: 'openfoodfacts', evidence: ev, uncertain: true }); };
  s('name', p.product_name);
  s('brewery', typeof p.brands === 'string' ? p.brands.split(',')[0] : undefined);
  s('volumeText', p.quantity);
  s('ingredients', p.ingredients_text);
  const alc = p.nutriments?.alcohol ?? p.nutriments?.alcohol_100g;
  if (typeof alc === 'number' && alc > 0 && alc < 70) out.push({ field: 'abvText', value: `${String(alc).replace('.', ',')} % vol.`, source: 'openfoodfacts', evidence: ev, uncertain: true });
  return out;
}
