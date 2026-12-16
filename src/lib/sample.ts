// Beispielansicht: zwölf Verkostungen, strikt getrennt von deinen Daten (nur im Arbeitsspeicher).
// Produktangaben stammen von den bekannten Etiketten; Orte, Daten, Bewertungen und Notizen sind erfunden.
// „Sanroku Brewery“ ist eine fiktive Kleinbrauerei für den Testfall „nichtlateinische Schrift, Fassbier“.
import type { Beer, Tasting, Place, Abv, Container } from '../types';

const CITY: Record<string, Place> = {
  muenster: { cityId: 2867543, name: 'Münster', region: 'North Rhine-Westphalia', country: 'DE', lat: 51.9624, lon: 7.6257, source: 'beispiel' },
  brugge: { cityId: 2800931, name: 'Brügge', region: 'Flanders', country: 'BE', lat: 51.2089, lon: 3.2242, source: 'beispiel' },
  plzen: { cityId: 3068160, name: 'Pilsen', region: 'Plzeň Region', country: 'CZ', lat: 49.7475, lon: 13.3776, source: 'beispiel' },
  muenchen: { cityId: 2867714, name: 'München', region: 'Bavaria', country: 'DE', lat: 48.1374, lon: 11.5755, source: 'beispiel' },
  freising: { cityId: 2925034, name: 'Freising', region: 'Bavaria', country: 'DE', lat: 48.4035, lon: 11.7488, source: 'beispiel' },
  dublin: { cityId: 2964574, name: 'Dublin', region: 'Leinster', country: 'IE', lat: 53.3331, lon: -6.2489, source: 'beispiel' },
  antwerpen: { cityId: 2803138, name: 'Antwerpen', region: 'Flanders', country: 'BE', lat: 51.2205, lon: 4.4003, source: 'beispiel' },
  tokyo: { cityId: 1850147, name: 'Tokio', region: 'Tokyo', country: 'JP', lat: 35.6895, lon: 139.6917, source: 'beispiel' },
  kyoto: { cityId: 1857910, name: 'Kyoto', region: 'Kyoto', country: 'JP', lat: 35.0211, lon: 135.7538, source: 'beispiel' },
  sf: { cityId: 5391959, name: 'San Francisco', region: 'California', country: 'US', lat: 37.7749, lon: -122.4194, source: 'beispiel' },
  madrid: { cityId: 3117735, name: 'Madrid', region: 'Madrid', country: 'ES', lat: 40.4165, lon: -3.7026, source: 'beispiel' },
  bangkok: { cityId: 1609350, name: 'Bangkok', region: 'Bangkok', country: 'TH', lat: 13.7540, lon: 100.5014, source: 'beispiel' },
};

import { CATALOG } from '../data/catalog';

const P = (name: string, country: string, lat: number, lon: number, cityId?: number, region?: string): Place => ({ cityId, name, region, country, lat, lon, source: 'beispiel' });
const AT: Record<string, Place> = {
  'München': CITY.muenchen, 'Tokio': CITY.tokyo, 'Brügge': CITY.brugge, 'Münster': CITY.muenster,
  'New York': P('New York', 'US', 40.7143, -74.006, 5128581, 'New York'), 'Barcelona': P('Barcelona', 'ES', 41.3888, 2.159, 3128760, 'Catalonia'),
  'Playa del Carmen': P('Playa del Carmen', 'MX', 20.6274, -87.0799, 3521342, 'Quintana Roo'), 'Vancouver': P('Vancouver', 'CA', 49.2497, -123.1193, 6173331, 'British Columbia'),
  'Gent': P('Gent', 'BE', 51.05, 3.7167, 2797656, 'Flanders'), 'London': P('London', 'GB', 51.5085, -0.1257, 2643743, 'England'), 'Amsterdam': P('Amsterdam', 'NL', 52.374, 4.8897, 2759794, 'North Holland'),
};

// Zwölf Beispielbiere (wie in Tims Vorlage) plus eine zweite Duvel-Verkostung in Münster für den Duvel-Testfall.
interface T { beer: string; date: string; at: string; rating?: number; note?: string; tags: string[]; fav?: boolean; container: Container; ml?: number }
const TASTINGS: T[] = [
  { beer: 'Paulaner Münchner Hell', date: '2026-10-12', at: 'München', rating: 4.5, fav: true, note: 'Malzig, mild und rund. Im Biergarten hat mir besonders der weiche Abgang gefallen.', tags: ['malzig', 'Getreide'], container: 'flasche', ml: 500 },
  { beer: 'Asahi Super Dry', date: '2026-09-28', at: 'Tokio', rating: 4, note: 'Sehr trocken und erfrischend. Passte gut zum Sushi.', tags: ['trocken', 'frisch'], container: 'dose', ml: 350 },
  { beer: 'Duvel', date: '2026-09-15', at: 'Brügge', rating: 4.8, fav: true, note: 'Feine Perlage und eine erstaunlich stabile Schaumkrone. Leicht pfeffrig im Abgang.', tags: ['würzig', 'fruchtig'], container: 'flasche', ml: 330 },
  { beer: 'Brooklyn Lager', date: '2026-09-02', at: 'New York', rating: 4.2, note: 'Der erste Schluck erinnert an geröstetes Brot, im Abgang kommt der Hopfen durch.', tags: ['Karamell', 'hopfig'], container: 'flasche', ml: 355 },
  { beer: 'Estrella Damm', date: '2026-08-18', at: 'Barcelona', rating: 3.9, note: 'Leicht und frisch mit einem Hauch Getreide.', tags: ['Getreide', 'mild'], container: 'flasche', ml: 330 },
  { beer: 'Corona Extra', date: '2026-07-26', at: 'Playa del Carmen', rating: 3.7, note: 'Am Strand probiert. Zur Limette passte der zurückhaltende Geschmack.', tags: ['leicht', 'frisch'], container: 'flasche', ml: 355 },
  { beer: 'Sapporo Black', date: '2026-06-07', at: 'Vancouver', rating: 4.4, note: 'Röstige Noten, die mich ein wenig an Kaffee erinnern.', tags: ['röstig', 'Kaffee'], container: 'dose', ml: 500 },
  { beer: 'Paulaner Hefe-Weißbier', date: '2026-05-21', at: 'Münster', rating: 4.6, fav: true, note: 'Deutliche Banane und Gewürznelke, schön cremig im Glas.', tags: ['Banane', 'Nelke'], container: 'flasche', ml: 500 },
  { beer: 'Delirium Tremens', date: '2026-04-04', at: 'Gent', rating: 4.3, note: 'Fruchtig und würzig, mit feiner Bitterkeit zum Schluss.', tags: ['fruchtig', 'würzig'], container: 'flasche', ml: 330 },
  { beer: 'Brooklyn East IPA', date: '2026-03-19', at: 'London', rating: 4.1, note: 'Mich erinnert der erste Duft an Grapefruit.', tags: ['hopfig', 'Zitrus'], container: 'flasche', ml: 355 },
  { beer: 'Chimay Bleue', date: '2026-02-14', at: 'Brügge', rating: 4.7, fav: true, note: 'Duftet nach dunklen Früchten. Hat mir zu kräftigem Käse gefallen.', tags: ['malzig', 'Trockenobst'], container: 'flasche', ml: 330 },
  { beer: 'Brooklyn Bel Air Sour', date: '2026-01-21', at: 'Amsterdam', rating: 3.8, note: 'Fruchtig und leicht säuerlich.', tags: ['säuerlich', 'tropisch'], container: 'flasche', ml: 355 },
  { beer: 'Duvel', date: '2024-06-14', at: 'Münster', rating: 4.5, note: 'Kräftig, aber erstaunlich leicht zu trinken.', tags: ['fruchtig', 'trocken'], container: 'flasche', ml: 330 },
];

export function buildSample(): { beers: Beer[]; tastings: Tasting[]; photos: Map<string, Blob> } {
  const now = '2026-10-12T10:00:00.000Z';
  const ids = new Map<string, string>();
  const beers: Beer[] = CATALOG.slice(0, 12).map((c, i) => {
    const id = 'ex-' + c.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    ids.set(c.name, id);
    const abv: Abv | undefined = c.abv !== undefined ? { kind: 'prozent', value: c.abv } : undefined;
    return {
      id, name: c.name, brewery: c.brewery, style: c.style, originCountry: c.country, abv,
      brewedAt: c.city ? { name: c.city.name, country: c.country, lat: c.city.lat, lon: c.city.lon, source: 'beispiel' } : undefined,
      barcodes: [], details: {}, favorite: TASTINGS.some((t) => t.beer === c.name && t.fav), image: c.image, tone: c.tone ?? i,
      fields: { name: { status: 'bestätigt', source: 'beispiel' } }, createdAt: now, updatedAt: now,
    };
  });
  const tastings: Tasting[] = TASTINGS.map((t, i) => ({
    id: `ex-t${i + 1}`, beerId: ids.get(t.beer)!, date: t.date, dateSource: 'beispiel', place: AT[t.at],
    photos: {}, container: t.container, volumeMl: t.ml, rating: t.rating, note: t.note, tags: t.tags,
    fields: {}, createdAt: now, updatedAt: now,
  }));
  return { beers, tastings, photos: new Map() };
}
