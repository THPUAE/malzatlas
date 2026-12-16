// Malzatlas-Katalog: bekannte Biere für Schreibweisen-Abgleich und automatisches Ausfüllen beim Scan.
// Angaben sind typische Herstellerangaben (Stand Ende 2026). Alkoholgehalt und Rezeptur können je nach
// Markt und Abfüllung abweichen – deshalb übernimmt der Scan Katalogwerte nur als „prüfen“ und das
// Etikett hat immer Vorrang. Wo der Wert nicht sicher bekannt ist, fehlt er bewusst.
// Produktbilder (public/beer/*) stammen aus Tims Vorlage; laut dortigem Bildnachweis von den jeweiligen Marken.

export interface CatalogBeer {
  name: string;
  brewery: string;
  style: string;
  abv?: number;
  country: string;
  /** Markenursprung (Stadtzentrum). */
  city?: { name: string; lat: number; lon: number };
  image?: string;
  /** Kachelton aus der Vorlage. */
  tone?: number;
  /** Weitere Schreibweisen auf Etiketten. */
  aka?: string[];
  pack?: 'flasche' | 'dose';
  src?: string;
}

const c = (name: string, lat: number, lon: number) => ({ name, lat, lon });
const MUC = c('München', 48.137, 11.576);
const NYC = c('New York', 40.713, -74.006);

export const TONES = ['#f2dfb6', '#c9dfeb', '#efc9b3', '#c9deca', '#f0cdab', '#cfe6df', '#d4d7e6', '#efe1bc', '#d3e2ec', '#ebc6ba', '#d2ddce', '#c1dfdb'];

export const CATALOG: CatalogBeer[] = [
  { name: 'Paulaner Münchner Hell', brewery: 'Paulaner', style: 'Helles', abv: 4.9, country: 'DE', city: MUC, image: 'beer/paul.webp', tone: 0, aka: ['Münchner Hell'], pack: 'flasche', src: 'https://www.paulaner.de/produkte/hellbiere/muenchner-hell/' },
  { name: 'Asahi Super Dry', brewery: 'Asahi Breweries', style: 'Lager', abv: 5, country: 'JP', city: c('Tokio', 35.682, 139.76), image: 'beer/asahi3.webp', tone: 1, aka: ['Super Dry'], pack: 'dose', src: 'https://www.asahibeer.co.jp/brand/superdry/' },
  { name: 'Duvel', brewery: 'Duvel Moortgat', style: 'Belgian Golden Strong Ale', abv: 8.5, country: 'BE', city: c('Puurs-Sint-Amands', 51.075, 4.29), image: 'beer/duvel2.webp', tone: 2, pack: 'flasche', src: 'https://www.duvel.com/en-us/the-beer/duvel' },
  { name: 'Brooklyn Lager', brewery: 'Brooklyn Brewery', style: 'Amber Lager', abv: 5.2, country: 'US', city: NYC, image: 'beer/brook.webp', tone: 3, pack: 'flasche', src: 'https://brooklynbrewery.com/brooklyn-beers/year-round/brooklyn-lager/' },
  { name: 'Estrella Damm', brewery: 'Damm', style: 'Lager', abv: 5.4, country: 'ES', city: c('Barcelona', 41.389, 2.17), image: 'beer/est.webp', tone: 4, pack: 'flasche', src: 'https://www.estrelladamm.com/en' },
  { name: 'Corona Extra', brewery: 'Grupo Modelo', style: 'Lager', abv: 4.5, country: 'MX', city: c('Mexiko-Stadt', 19.433, -99.133), image: 'beer/corona.webp', tone: 5, pack: 'flasche', src: 'https://www.coronausa.com/pages/corona-extra' },
  { name: 'Sapporo Black', brewery: 'Sapporo Breweries', style: 'Dunkles Lager', abv: 5, country: 'JP', city: c('Sapporo', 43.063, 141.355), image: 'beer/sapp2.webp', tone: 6, aka: ['Sapporo Premium Black'], pack: 'dose', src: 'https://www.sapporobeer.com/our-beers/sapporo-black-beer' },
  { name: 'Paulaner Hefe-Weißbier', brewery: 'Paulaner', style: 'Hefeweizen', abv: 5.5, country: 'DE', city: MUC, image: 'beer/weiss.webp', tone: 7, aka: ['Paulaner Hefe-Weissbier', 'Hefe-Weißbier Naturtrüb'], pack: 'flasche', src: 'https://www.paulaner.de/produkte/weissbiere/hefe-weissbier-naturtrueb/' },
  { name: 'Delirium Tremens', brewery: 'Brouwerij Huyghe', style: 'Belgian Strong Blond', abv: 8.5, country: 'BE', city: c('Melle', 51.003, 3.802), image: 'beer/del.webp', tone: 8, pack: 'flasche', src: 'https://www.delirium.be/en/beers/delirium-tremens' },
  { name: 'Brooklyn East IPA', brewery: 'Brooklyn Brewery', style: 'IPA', abv: 6.9, country: 'US', city: NYC, image: 'beer/east.webp', tone: 9, pack: 'flasche', src: 'https://www.brooklynbrewery.com/beer-menu' },
  { name: 'Chimay Bleue', brewery: 'Bières de Chimay', style: 'Belgian Dark Strong Ale', abv: 9, country: 'BE', city: c('Chimay', 50.048, 4.317), image: 'beer/chimay.webp', tone: 10, aka: ['Chimay Blue', 'Chimay Grande Réserve'], pack: 'flasche', src: 'https://chimay.com/en/beers/chimay-blue/' },
  { name: 'Brooklyn Bel Air Sour', brewery: 'Brooklyn Brewery', style: 'Sour Ale', country: 'US', city: NYC, image: 'beer/sour.webp', tone: 11, aka: ['Bel Air Sour'], pack: 'flasche', src: 'https://brooklynbrewery.com/brooklyn-beers/year-round/bel-air-sour/' },
  // Deutschland
  { name: 'Augustiner Lagerbier Hell', brewery: 'Augustiner-Bräu', style: 'Helles', abv: 5.2, country: 'DE', city: MUC },
  { name: 'Augustiner Edelstoff', brewery: 'Augustiner-Bräu', style: 'Export', abv: 5.6, country: 'DE', city: MUC },
  { name: 'Hofbräu Original', brewery: 'Staatliches Hofbräuhaus München', style: 'Helles', abv: 5.1, country: 'DE', city: MUC },
  { name: 'Spaten Münchner Hell', brewery: 'Spaten-Franziskaner-Bräu', style: 'Helles', abv: 5.2, country: 'DE', city: MUC },
  { name: 'Löwenbräu Original', brewery: 'Löwenbräu', style: 'Helles', abv: 5.2, country: 'DE', city: MUC },
  { name: 'Tegernseer Hell', brewery: 'Herzoglich Bayerisches Brauhaus Tegernsee', style: 'Helles', abv: 4.8, country: 'DE', city: c('Tegernsee', 47.712, 11.758) },
  { name: 'Weihenstephaner Hefeweissbier', brewery: 'Bayerische Staatsbrauerei Weihenstephan', style: 'Hefeweizen', abv: 5.4, country: 'DE', city: c('Freising', 48.403, 11.749), aka: ['Weihenstephaner Hefeweißbier'] },
  { name: 'Erdinger Weißbier', brewery: 'Erdinger Weißbräu', style: 'Hefeweizen', abv: 5.3, country: 'DE', city: c('Erding', 48.306, 11.907), aka: ['Erdinger Weissbier'] },
  { name: 'Franziskaner Hefe-Weissbier Naturtrüb', brewery: 'Spaten-Franziskaner-Bräu', style: 'Hefeweizen', abv: 5, country: 'DE', city: MUC, aka: ['Franziskaner Hefe-Weißbier'] },
  { name: 'Schneider Weisse Tap 7 Unser Original', brewery: 'Schneider Weisse', style: 'Hefeweizen', abv: 5.4, country: 'DE', city: c('Kelheim', 48.917, 11.886), aka: ['Schneider Weisse Unser Original'] },
  { name: 'Krombacher Pils', brewery: 'Krombacher Brauerei', style: 'Pils', abv: 4.8, country: 'DE', city: c('Kreuztal', 50.962, 7.988) },
  { name: 'Bitburger Premium Pils', brewery: 'Bitburger Braugruppe', style: 'Pils', abv: 4.8, country: 'DE', city: c('Bitburg', 49.974, 6.525) },
  { name: 'Warsteiner Premium Pilsener', brewery: 'Warsteiner Brauerei', style: 'Pils', abv: 4.8, country: 'DE', city: c('Warstein', 51.443, 8.349) },
  { name: 'Veltins Pilsener', brewery: 'Brauerei C. & A. Veltins', style: 'Pils', abv: 4.8, country: 'DE', city: c('Meschede', 51.35, 8.284) },
  { name: "Beck's Pils", brewery: 'Brauerei Beck', style: 'Pils', abv: 4.9, country: 'DE', city: c('Bremen', 53.075, 8.808), aka: ["Beck's"] },
  { name: 'Jever Pilsener', brewery: 'Friesisches Brauhaus zu Jever', style: 'Pils', abv: 4.9, country: 'DE', city: c('Jever', 53.574, 7.9) },
  { name: 'Radeberger Pilsner', brewery: 'Radeberger Exportbierbrauerei', style: 'Pils', abv: 4.8, country: 'DE', city: c('Radeberg', 51.117, 13.917) },
  { name: 'Rothaus Pils Tannenzäpfle', brewery: 'Badische Staatsbrauerei Rothaus', style: 'Pils', abv: 5.1, country: 'DE', city: c('Grafenhausen', 47.776, 8.257), aka: ['Tannenzäpfle'] },
  { name: 'Flensburger Pilsener', brewery: 'Flensburger Brauerei', style: 'Pils', abv: 4.8, country: 'DE', city: c('Flensburg', 54.784, 9.437) },
  { name: 'Früh Kölsch', brewery: 'Cölner Hofbräu P. Josef Früh', style: 'Kölsch', abv: 4.8, country: 'DE', city: c('Köln', 50.938, 6.96) },
  { name: 'Reissdorf Kölsch', brewery: 'Privatbrauerei Heinrich Reissdorf', style: 'Kölsch', abv: 4.8, country: 'DE', city: c('Köln', 50.938, 6.96) },
  { name: 'Gaffel Kölsch', brewery: 'Privatbrauerei Gaffel Becker & Co.', style: 'Kölsch', abv: 4.8, country: 'DE', city: c('Köln', 50.938, 6.96) },
  { name: 'Andechser Doppelbock Dunkel', brewery: 'Klosterbrauerei Andechs', style: 'Doppelbock', abv: 7.1, country: 'DE', city: c('Andechs', 47.975, 11.183) },
  { name: 'Ayinger Celebrator', brewery: 'Brauerei Aying', style: 'Doppelbock', abv: 6.7, country: 'DE', city: c('Aying', 47.97, 11.78) },
  { name: 'Aecht Schlenkerla Rauchbier Märzen', brewery: 'Brauerei Heller-Trum', style: 'Rauchbier', abv: 5.1, country: 'DE', city: c('Bamberg', 49.898, 10.902), aka: ['Schlenkerla Rauchbier'] },
  { name: 'Köstritzer Schwarzbier', brewery: 'Köstritzer Schwarzbierbrauerei', style: 'Schwarzbier', abv: 4.8, country: 'DE', city: c('Bad Köstritz', 50.928, 12.012) },
  // Europa
  { name: 'Pilsner Urquell', brewery: 'Plzeňský Prazdroj', style: 'Pils', abv: 4.4, country: 'CZ', city: c('Pilsen', 49.747, 13.377) },
  { name: 'Budweiser Budvar', brewery: 'Budějovický Budvar', style: 'Lager', abv: 5, country: 'CZ', city: c('České Budějovice', 48.975, 14.475) },
  { name: 'Heineken', brewery: 'Heineken', style: 'Lager', abv: 5, country: 'NL', city: c('Amsterdam', 52.37, 4.9) },
  { name: 'Grolsch Premium Pilsner', brewery: 'Grolsch', style: 'Pils', abv: 5, country: 'NL', city: c('Enschede', 52.22, 6.896) },
  { name: 'Guinness Draught', brewery: 'Guinness', style: 'Stout', abv: 4.2, country: 'IE', city: c('Dublin', 53.35, -6.26) },
  { name: 'Hoegaarden', brewery: 'Brouwerij Hoegaarden', style: 'Witbier', abv: 4.9, country: 'BE', city: c('Hoegaarden', 50.776, 4.887), aka: ['Hoegaarden Wit Blanche'] },
  { name: 'Leffe Blonde', brewery: 'Abbaye de Leffe', style: 'Belgian Blond', abv: 6.6, country: 'BE', city: c('Dinant', 50.261, 4.912), aka: ['Leffe Blond'] },
  { name: 'La Chouffe', brewery: "Brasserie d'Achouffe", style: 'Belgian Golden Strong Ale', abv: 8, country: 'BE', city: c('Houffalize', 50.132, 5.79) },
  { name: 'Westmalle Tripel', brewery: 'Brouwerij der Trappisten van Westmalle', style: 'Tripel', abv: 9.5, country: 'BE', city: c('Malle', 51.3, 4.69) },
  { name: 'Orval', brewery: "Brasserie d'Orval", style: 'Trappistenbier', abv: 6.2, country: 'BE', city: c('Florenville', 49.7, 5.31) },
  { name: 'Rochefort 10', brewery: 'Brasserie de Rochefort', style: 'Quadrupel', abv: 11.3, country: 'BE', city: c('Rochefort', 50.163, 5.222) },
  { name: 'Tripel Karmeliet', brewery: 'Brouwerij Bosteels', style: 'Tripel', abv: 8.4, country: 'BE', city: c('Buggenhout', 51.016, 4.2) },
  { name: 'Mahou Cinco Estrellas', brewery: 'Mahou', style: 'Lager', abv: 5.5, country: 'ES', city: c('Madrid', 40.417, -3.704), aka: ['Mahou 5 Estrellas'] },
  { name: 'Carlsberg', brewery: 'Carlsberg', style: 'Lager', abv: 5, country: 'DK', city: c('Kopenhagen', 55.676, 12.569) },
  { name: 'BrewDog Punk IPA', brewery: 'BrewDog', style: 'IPA', abv: 5.4, country: 'GB', city: c('Ellon', 57.366, -2.07), aka: ['Punk IPA'] },
  // Übersee
  { name: 'Sierra Nevada Pale Ale', brewery: 'Sierra Nevada Brewing Co.', style: 'Pale Ale', abv: 5.6, country: 'US', city: c('Chico', 39.729, -121.837) },
  { name: 'Samuel Adams Boston Lager', brewery: 'Boston Beer Company', style: 'Amber Lager', abv: 5, country: 'US', city: c('Boston', 42.358, -71.06) },
  { name: 'Kirin Ichiban', brewery: 'Kirin', style: 'Lager', abv: 5, country: 'JP', city: c('Tokio', 35.682, 139.76) },
  { name: 'Singha', brewery: 'Boon Rawd Brewery', style: 'Lager', abv: 5, country: 'TH', city: c('Bangkok', 13.754, 100.501) },
];

/** Wörter, die auf Bieretiketten häufig vorkommen – für die Korrektur einzelner Lesefehler. */
export const LABEL_WORDS = [
  'Brauerei', 'Brauhaus', 'Bräu', 'Brewery', 'Brewing', 'Company', 'Brouwerij', 'Brasserie', 'Cervecería', 'Birrificio', 'Privatbrauerei', 'Klosterbrauerei', 'Staatsbrauerei',
  'Pils', 'Pilsener', 'Pilsner', 'Helles', 'Hell', 'Dunkel', 'Dunkles', 'Export', 'Lager', 'Lagerbier', 'Märzen', 'Festbier', 'Kellerbier', 'Zwickel', 'Landbier', 'Bock', 'Doppelbock', 'Eisbock',
  'Weißbier', 'Weissbier', 'Hefeweizen', 'Hefeweißbier', 'Hefeweissbier', 'Weizen', 'Kristallweizen', 'Naturtrüb', 'Kölsch', 'Altbier', 'Schwarzbier', 'Rauchbier', 'Radler', 'Alkoholfrei',
  'Original', 'Premium', 'Spezial', 'Edel', 'Urtyp', 'Traditionell', 'Gebraut', 'Bayerisches', 'Münchner',
  'India', 'Pale', 'Ale', 'IPA', 'Stout', 'Porter', 'Imperial', 'Tripel', 'Dubbel', 'Quadrupel', 'Blonde', 'Blond', 'Brune', 'Ambrée', 'Saison', 'Witbier', 'Blanche', 'Trappist', 'Abbaye', 'Abbey', 'Sour', 'Session', 'Craft', 'Golden', 'Strong', 'Amber', 'Dark',
];
