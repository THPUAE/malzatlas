import { countryName } from './countries';
import centroidsRaw from '../data/countryCentroids.json';
import type { Beer, Tasting } from '../types';
const centroids = centroidsRaw as unknown as Record<string, [number, number]>;

export type Mode = 'trinkorte' | 'herkunft';
export interface Item { beer: Beer; tasting?: Tasting }
export interface Group { key: string; label: string; sub: string; lat: number; lon: number; items: Item[]; exact: boolean }

export function buildGroups(beers: Beer[], tastings: Tasting[], mode: Mode): { groups: Group[]; without: Item[] } {
  const byId = new Map(beers.map((b) => [b.id, b]));
  const groups = new Map<string, Group>();
  const without: Item[] = [];
  if (mode === 'trinkorte') {
    for (const t of tastings) {
      const b = byId.get(t.beerId); if (!b) continue;
      const p = t.place;
      if (!p || p.lat === undefined || p.lon === undefined) { without.push({ beer: b, tasting: t }); continue; }
      const key = String(p.cityId ?? `${p.lat},${p.lon}`);
      const g = groups.get(key) ?? { key, label: p.name, sub: countryName(p.country), lat: p.lat, lon: p.lon, items: [], exact: true };
      g.items.push({ beer: b, tasting: t }); groups.set(key, g);
    }
  } else {
    const used = new Set(tastings.map((t) => t.beerId));
    for (const b of beers) {
      if (!used.has(b.id)) continue;
      const latest = tastings.filter((t) => t.beerId === b.id).sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''))[0];
      const bp = b.brewedAt;
      if (bp && bp.lat !== undefined && bp.lon !== undefined) {
        const key = `brau:${bp.cityId ?? bp.name}`;
        const g = groups.get(key) ?? { key, label: bp.name, sub: countryName(bp.country), lat: bp.lat, lon: bp.lon!, items: [], exact: true };
        g.items.push({ beer: b, tasting: latest }); groups.set(key, g);
      } else if (b.originCountry && centroids[b.originCountry]) {
        const [lat, lon] = centroids[b.originCountry];
        const key = `land:${b.originCountry}`;
        const g = groups.get(key) ?? { key, label: countryName(b.originCountry), sub: 'Land der Marke – kein belegter Brauort', lat, lon, items: [], exact: false };
        g.items.push({ beer: b, tasting: latest }); groups.set(key, g);
      } else without.push({ beer: b, tasting: latest });
    }
  }
  return { groups: [...groups.values()], without };
}

