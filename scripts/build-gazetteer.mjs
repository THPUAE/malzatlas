// Erzeugt die lokalen Geodaten für Malzatlas (läuft offline nach `npm install`).
// Quellen: GeoNames (CC BY 4.0) über die npm-Pakete all-the-cities und cities.json,
// Natural Earth (Public Domain) über world-atlas.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { feature } from 'topojson-client';
const require = createRequire(import.meta.url);
const cities = require('all-the-cities');
const admin1 = require('cities.json/admin1.json');
const countries = require('i18n-iso-countries');
const MIN_POP = 3000;

const adminNames = new Map(admin1.map((a) => [a.code, a.name]));
const rows = cities
  .filter((c) => c.featureCode !== 'PPLX' && c.featureCode !== 'PPLH' && (c.population >= MIN_POP || /^PPLC|^PPLA$/.test(c.featureCode)))
  .sort((a, b) => b.population - a.population)
  .map((c) => {
    const [lon, lat] = c.loc.coordinates;
    const region = adminNames.get(`${c.country}.${c.adminCode}`) || '';
    return [c.cityId, c.name.replace(/[\t\n]/g, ' '), c.country, region.replace(/[\t\n]/g, ' '), lat.toFixed(4), lon.toFixed(4), c.population].join('\t');
  });
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/cities.tsv', rows.join('\n'));
console.log(`cities.tsv: ${rows.length} Orte (ab ${MIN_POP} Einwohnern sowie Haupt- und Regionshauptstädte, ohne Stadtteile)`);

const topo = require('world-atlas/countries-50m.json');
copyFileSync(require.resolve('world-atlas/countries-50m.json'), 'public/data/countries-50m.json');
const geo = feature(topo, topo.objects.countries);
function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return a / 2; }
function ringCentroid(r) { let x = 0, y = 0, a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; x += (r[j][0] + r[i][0]) * f; y += (r[j][1] + r[i][1]) * f; a += f; } a /= 2; return [x / (6 * a), y / (6 * a)]; }
const centroids = {};
for (const f of geo.features) {
  const a2 = countries.numericToAlpha2(f.id);
  if (!a2 || !f.geometry) continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, bestA = 0;
  for (const p of polys) { const ar = Math.abs(ringArea(p[0])); if (ar > bestA) { bestA = ar; best = p[0]; } }
  const [lon, lat] = ringCentroid(best);
  centroids[a2] = [+lat.toFixed(3), +lon.toFixed(3)];
}
mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/countryCentroids.json', JSON.stringify(centroids));
console.log(`countryCentroids.json: ${Object.keys(centroids).length} Länder`);
