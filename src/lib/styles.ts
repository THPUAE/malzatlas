// Stilvorschläge nach BJCP Style Guidelines 2021 (Kategoriecodes und englische Namen) mit
// deutschem Anzeigenamen und einem allgemeinen, nicht produktspezifischen Stilhinweis.
// Frei eingegebene lokale Stilnamen sind ausdrücklich erlaubt.
export interface StyleInfo { code?: string; name: string; de?: string; hint: string }

export const STYLES: StyleInfo[] = [
  { code: '1A', name: 'American Light Lager', hint: 'Sehr hell, schlank und spritzig, kaum Hopfenaroma.' },
  { code: '2A', name: 'International Pale Lager', hint: 'Helles, klares Lager, mild und trocken; weltweit verbreiteter Massenstil.' },
  { code: '3A', name: 'Czech Pale Lager', hint: 'Leichtes tschechisches Helles mit weicher Malzbasis und Saazer Hopfenwürze.' },
  { code: '3B', name: 'Czech Premium Pale Lager', de: 'Böhmisches Pils', hint: 'Goldfarben, vollmundiger als deutsches Pils, deutliche, weiche Bittere.' },
  { code: '3D', name: 'Czech Dark Lager', hint: 'Dunkles tschechisches Lager mit Röst- und Karamellnoten.' },
  { code: '4A', name: 'Munich Helles', de: 'Münchner Hell', hint: 'Hellgolden, malzbetont, weich und zurückhaltend gehopft.' },
  { code: '4B', name: 'Festbier', hint: 'Kräftiges, helles Lager, wie es heute auf Volksfesten ausgeschenkt wird.' },
  { code: '4C', name: 'Helles Bock', de: 'Maibock / Heller Bock', hint: 'Stark, hell, malzig mit spürbarem Hopfen.' },
  { code: '5B', name: 'Kölsch', hint: 'Obergärig, kalt gelagert, hell, schlank und fein fruchtig.' },
  { code: '5C', name: 'German Helles Exportbier', de: 'Export', hint: 'Ausgewogen zwischen Malz und Hopfen, etwas kräftiger als ein Helles.' },
  { code: '5D', name: 'German Pils', de: 'Pils', hint: 'Hell, trocken und klar hopfenbitter mit blumigem Aroma.' },
  { code: '6A', name: 'Märzen', hint: 'Bernsteinfarben, brotig-malzig, trockener Abgang.' },
  { code: '6B', name: 'Rauchbier', hint: 'Märzenähnlich mit Raucharoma aus über Buchenholz gedarrtem Malz.' },
  { code: '6C', name: 'Dunkles Bock', de: 'Dunkler Bock', hint: 'Stark, dunkel, reich an Malz- und Brotkrustenaromen.' },
  { code: '7A', name: 'Vienna Lager', de: 'Wiener Lager', hint: 'Rötlich-bernstein, leicht toastig, eher trocken.' },
  { code: '7B', name: 'Altbier', hint: 'Obergärig, kupferfarben, malzig mit deutlicher Bittere.' },
  { code: '8A', name: 'Munich Dunkel', de: 'Dunkel', hint: 'Dunkles Lager mit Brotkruste und leichter Schokolade, wenig Röstbittere.' },
  { code: '8B', name: 'Schwarzbier', hint: 'Sehr dunkel, aber schlank, mit milder Röstnote.' },
  { code: '9A', name: 'Doppelbock', hint: 'Sehr kräftig, malzsüß, oft mit dunklen Fruchtnoten.' },
  { code: '9C', name: 'Baltic Porter', hint: 'Starker, untergäriger Porter mit Röst- und Trockenfruchtnoten.' },
  { code: '10A', name: 'Weissbier', de: 'Hefeweizen', hint: 'Weizenbier mit Banane- und Nelkenaromen aus der Hefe.' },
  { code: '10B', name: 'Dunkles Weissbier', de: 'Dunkles Hefeweizen', hint: 'Weizenbier mit zusätzlichem Brot- und Karamellmalz.' },
  { code: '10C', name: 'Weizenbock', hint: 'Starkes Weizenbier, hell oder dunkel, fruchtig und malzig.' },
  { code: '11B', name: 'Best Bitter', hint: 'Britisches Bitter: malzig, erdig gehopft, wenig Kohlensäure.' },
  { code: '12C', name: 'English IPA', hint: 'Britische IPA mit erdig-floralen Hopfen und deutlicher Malzbasis.' },
  { code: '13C', name: 'English Porter', hint: 'Mittelkräftig, schokoladig-karamellig, mäßige Röstung.' },
  { code: '15B', name: 'Irish Stout', hint: 'Schwarz, trocken, deutliche Röstgerste, oft mit Stickstoff gezapft.' },
  { code: '16B', name: 'Oatmeal Stout', hint: 'Stout mit Hafer für einen weichen, cremigen Körper.' },
  { code: '18B', name: 'American Pale Ale', hint: 'Hell, ausgewogen, mit zitrusartigen US-Hopfen.' },
  { code: '20A', name: 'American Porter', hint: 'Kräftig geröstet, schokoladig, oft spürbar gehopft.' },
  { code: '20C', name: 'Imperial Stout', hint: 'Sehr stark, intensiv geröstet, oft Noten von Kaffee und Trockenfrüchten.' },
  { code: '21A', name: 'American IPA', hint: 'Deutlich hopfig und bitter, Zitrus-, Kiefer- oder Tropenfruchtaromen.' },
  { code: '21C', name: 'Hazy IPA', de: 'NEIPA', hint: 'Trüb, saftig-fruchtig, eher weiche Bittere.' },
  { code: '22A', name: 'Double IPA', hint: 'Stärker und noch hopfenintensiver als eine IPA.' },
  { code: '23A', name: 'Berliner Weisse', hint: 'Leicht, sehr spritzig und milchsauer.' },
  { code: '23B', name: 'Flanders Red Ale', hint: 'Rotbraun, säuerlich-fruchtig, im Holz gereift.' },
  { code: '23D', name: 'Lambic', hint: 'Spontan vergoren, säuerlich, wenig Kohlensäure.' },
  { code: '23E', name: 'Gueuze', hint: 'Verschnitt aus jungem und altem Lambic, sauer und sehr spritzig.' },
  { code: '23F', name: 'Fruit Lambic', de: 'Frucht-Lambic (z. B. Kriek)', hint: 'Lambic mit Früchten vergoren, sauer und fruchtig.' },
  { code: '23G', name: 'Gose', hint: 'Säuerliches Weizenbier mit Salz und Koriander.' },
  { code: '24A', name: 'Witbier', hint: 'Belgisches Weißbier mit Koriander und Orangenschale, trüb und erfrischend.' },
  { code: '24B', name: 'Belgian Pale Ale', hint: 'Bernsteinfarben, malzig-würzig, moderate Hefearomen.' },
  { code: '25A', name: 'Belgian Blond Ale', hint: 'Golden, leicht süßlich, würzige Hefenoten, mittelstark.' },
  { code: '25B', name: 'Saison', hint: 'Trocken, spritzig, pfeffrig-fruchtige Hefe.' },
  { code: '25C', name: 'Belgian Golden Strong Ale', hint: 'Sehr hell, stark und trotzdem trocken, fruchtig-würzig, hohe Kohlensäure.' },
  { code: '26B', name: 'Belgian Dubbel', hint: 'Dunkel, malzig, Noten von Karamell und Trockenfrüchten.' },
  { code: '26C', name: 'Belgian Tripel', hint: 'Hell, stark, würzig, trocken mit deutlicher Hefe.' },
  { code: '26D', name: 'Belgian Dark Strong Ale', hint: 'Sehr stark, dunkel, komplex mit Trockenfrucht und Gewürz.' },
  { name: 'Kellerbier', hint: 'Unfiltriert, naturtrüb, oft mild und süffig (regionaler fränkischer Stil).' },
  { name: 'Radler / Biermischgetränk', hint: 'Bier gemischt mit Limonade oder Saft; kein BJCP-Stil.' },
  { name: 'Alkoholfreies Bier', hint: 'Entalkoholisiert oder gestoppt vergoren; sagt nichts über den Grundstil.' },
];

export function styleLabel(s: StyleInfo): string { return s.de ? `${s.de} (${s.name})` : s.name; }

export function findStyle(text?: string): StyleInfo | undefined {
  if (!text) return undefined;
  const t = text.toLowerCase().trim();
  return STYLES.find((s) => s.name.toLowerCase() === t || s.de?.toLowerCase() === t || styleLabel(s).toLowerCase() === t)
    ?? STYLES.find((s) => t.includes(s.name.toLowerCase()) || (s.de && t.includes(s.de.toLowerCase())));
}
