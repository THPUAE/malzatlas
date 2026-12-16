#!/usr/bin/env python3
"""Baut die Malzatlas-Bierdatenbank (public/data/biere.json) aus Open Food Facts.

Quelle: Open-Food-Facts-Export (CSV, ODbL 1.0), offizieller Spiegel:
  https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz
Aufruf (lädt ~1,5 GB und filtert Biere im Datenstrom):
  curl -s <URL> | gunzip | python3 scripts/build-beerdb.py
oder mit einer vorgefilterten JSONL-Datei: python3 scripts/build-beerdb.py biere.jsonl

Die Datenbank wird nur als Vorschlagsquelle genutzt („prüfen“). Lizenz der Daten: ODbL – die abgeleitete
Datei public/data/biere.json steht ebenfalls unter ODbL; Namensnennung: „© Open-Food-Facts-Mitwirkende“.
"""
import csv, json, re, sys, time

STYLE_TAGS = [  # spezifisch vor allgemein
    ('en:doppelbock-beers', 'Doppelbock'), ('en:weizenbock-beers', 'Weizenbock'), ('en:maibock-beers', 'Maibock'), ('en:eisbock-beers', 'Eisbock'), ('en:bock-beers', 'Bock'),
    ('en:hefeweizen-beers', 'Hefeweizen'), ('en:munich-helles-beers', 'Helles'), ('en:marzen-beers', 'Märzen'), ('en:festbier-beers', 'Festbier'), ('en:oktoberfest-beers', 'Festbier'),
    ('en:altbier-beers', 'Altbier'), ('en:smoked-beers', 'Rauchbier'), ('en:lambic-beers', 'Lambic'), ('en:cherry-kriek-beers', 'Kriek'), ('en:faro-beers', 'Faro'),
    ('en:triple-ales', 'Tripel'), ('en:trappist-beers', 'Trappistenbier'), ('en:abbey-ales', 'Abteibier'), ('en:stouts', 'Stout'), ('en:porters', 'Porter'),
    ('en:india-pale-ales', 'IPA'), ('en:ipa', 'IPA'), ('en:pale-ales', 'Pale Ale'), ('en:red-ales', 'Red Ale'), ('en:blonde-ales', 'Blonde Ale'), ('en:brown-ales', 'Brown Ale'),
    ('en:dark-ales', 'Dunkles Ale'), ('en:sour-beers', 'Sour Ale'), ('en:wheat-beers', 'Weizenbier'), ('en:radler-beers', 'Radler'), ('en:pilsners', 'Pils'),
    ('en:dark-lagers', 'Dunkles Lager'), ('en:pale-lagers', 'Helles Lager'), ('en:amber-beers', 'Amber'), ('en:black-beers', 'Schwarzbier'), ('en:lagers', 'Lager'), ('en:ales', 'Ale'),
]
COUNTRY_TAGS = {
    'en:beers-from-germany': 'DE', 'en:bavarian-beers': 'DE', 'en:french-beers': 'FR', 'en:brittany-beers': 'FR', 'en:corsican-beers': 'FR', 'en:belgian-beers': 'BE',
    'en:lithuanian-beers': 'LT', 'en:danish-beers': 'DK', 'en:beers-from-czech-republic': 'CZ', 'en:american-beers': 'US', 'en:beers-from-united-kingdom': 'GB',
    'en:british-beers': 'GB', 'en:scottish-beers': 'GB', 'en:italian-beers': 'IT', 'en:irish-beers': 'IE', 'en:bulgarian-beers': 'BG', 'en:ukrainian-beers': 'UA',
    'en:dutch-beers': 'NL', 'en:bolivian-beers': 'BO', 'en:beers-from-poland': 'PL', 'en:latvian-beers': 'LV', 'en:swedish-beers': 'SE', 'en:spanish-beers': 'ES',
    'en:estonian-beers': 'EE', 'en:finnish-beers': 'FI', 'en:norwegian-beers': 'NO', 'nb:beers-from-norway': 'NO', 'en:hungarian-beers': 'HU', 'en:beers-from-australia': 'AU',
    'en:argentine-beers': 'AR', 'en:greek-beers': 'GR', 'en:beers-from-canada': 'CA', 'en:chinese-beers': 'CN', 'en:beers-from-japan': 'JP',
}
GENERIC = re.compile(r'^(bi[eè]re?s?|beers?|cervezas?|birra|lager|pils(ner)?|blonde?|blanche|ambr[ée]e|brune|weizen|weissbier|wei[sß]bier|helles|ipa|pale ale|stout|radler|alkoholfrei|sans alcool|bi[eè]re (blonde|blanche|ambr[ée]e|brune)|cerveza (rubia|tostada|negra)|craft beer)$', re.I)

def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()

def ml(q):
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(ml|cl|l)\b', q or '', re.I)
    if not m: return 0
    v = float(m.group(1).replace(',', '.')); u = m.group(2).lower()
    v = v * (1000 if u == 'l' else 10 if u == 'cl' else 1)
    return int(round(v)) if 100 <= v <= 5000 else 0

def rows_from_csv(stream):
    csv.field_size_limit(10**9)
    r = csv.reader(stream, delimiter='\t', quoting=csv.QUOTE_NONE)
    head = next(r); ix = {h: i for i, h in enumerate(head)}
    for row in r:
        if len(row) < len(head): continue
        cat = row[ix['categories_tags']]
        nm = (row[ix['product_name']] + ' ' + cat).lower()
        if 'en:beers' not in cat and not ('en:alcoholic-beverages' in cat and any(w in nm for w in ('bier', 'beer', 'cerveza', 'birra', 'bière', 'biere', 'pils', 'lager', ' ale'))): continue
        yield {k: row[ix[k]] for k in ('code', 'product_name', 'brands', 'categories_tags', 'quantity', 'alcohol_100g', 'unique_scans_n')}

def main():
    src = rows_from_csv(sys.stdin) if len(sys.argv) < 2 else (json.loads(l) for l in open(sys.argv[1], encoding='utf-8'))
    styles, out, seen = [], [], set()
    sidx = {}
    for p in src:
        code = re.sub(r'\D', '', p['code'])
        name = clean(p['product_name'])[:80]
        if not code or len(code) < 8 or code in seen or len(name) < 3 or GENERIC.match(name): continue
        seen.add(code)
        brand = clean((p['brands'] or '').split(',')[0])[:50]
        cats = set((p['categories_tags'] or '').split(','))
        style = next((s for t, s in STYLE_TAGS if t in cats), '')
        if 'en:non-alcoholic-beers' in cats and style: style = style + ' (alkoholfrei)'
        cc = next((c for t, c in COUNTRY_TAGS.items() if t in cats), '')
        try: abv = round(float(p['alcohol_100g']), 1)
        except ValueError: abv = None
        if abv is not None and not (0 <= abv <= 20): abv = None
        if 'en:non-alcoholic-beers' in cats and abv is None: abv = 0.0
        si = sidx.setdefault(style, len(styles)) if style else -1
        if style and si == len(styles): styles.append(style)
        out.append([code, name, brand, abv, ml(p['quantity']), si, cc])
    out.sort(key=lambda r: r[1].lower())
    data = {
        'quelle': 'Open Food Facts (openfoodfacts.org), Open Database License 1.0 – © Open-Food-Facts-Mitwirkende',
        'stand': time.strftime('%Y-%m-%d'),
        'felder': ['barcode', 'name', 'marke', 'alkohol', 'ml', 'stil', 'land'],
        'stile': styles,
        'biere': out,
    }
    with open('public/data/biere.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} Biere geschrieben nach public/data/biere.json', file=sys.stderr)

if __name__ == '__main__':
    main()
