#!/usr/bin/env python3
"""Ergänzt public/data/biere.json um Biere aus Wikidata (CC0).

Abruf (SPARQL, ~10 s):
  curl -s -H "Accept: text/csv" -H "User-Agent: MalzatlasBuild/1.0" \
       --data-urlencode query@scripts/wikidata-biere.rq https://query.wikidata.org/sparql -o wikidata.csv
  python3 scripts/add-wikidata.py wikidata.csv

Gleichnamige Einträge (Name + Marke) aus Open Food Facts werden nur ergänzt (Alkohol, Stil, Land), nicht verdoppelt.
Wikidata-Einträge ohne Barcode bekommen den Code „wd:Q…“ (nur für die Namenssuche).
"""
import csv, json, re, sys, unicodedata

BRAND = {'biermarke', 'beer brand', 'marke', 'brand'}
GENERIC = {'bier', 'biermarke', 'beer', 'beer brand', 'marke', 'dünnbier', 'getränk', 'alkoholisches getränk', 'produkt', 'brand'}
STYLE_MAP = {'Pilsner Bier': 'Pils', 'Weizenbier': 'Weizenbier', 'Bockbier': 'Bock', 'Lagerbier': 'Lager', 'Helles Lager': 'Helles Lager', 'belgisches Witbier': 'Witbier',
             'Sauerbier': 'Sour Ale', 'blond': 'Blonde Ale', 'tripel': 'Tripel', 'quadrupel': 'Quadrupel', 'saison': 'Saison', 'barrel-aged beer': 'Barrel Aged',
             'American pale ale': 'American Pale Ale', 'coffee stout': 'Coffee Stout', 'non-alcoholic IPA': 'IPA (alkoholfrei)', 'Fruchtbier': 'Fruchtbier'}

def fold(s):
    s = unicodedata.normalize('NFKD', s.lower())
    s = ''.join(c for c in s if not unicodedata.combining(c)).replace('ß', 'ss')
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def clean_label(s):
    s = re.sub(r'\s*\((?:[^)]*\b(?:bier|beer|brau\w*|brewery|biere|bière|cerveza|birra|pivo|øl|öl)\b[^)]*)\)\s*$', '', s, flags=re.I)
    return s.strip()

def main(path):
    data = json.load(open('public/data/biere.json', encoding='utf-8'))
    stile = data['stile']; sidx = {s: i for i, s in enumerate(stile)}
    def style_id(label):
        if not label or label.lower() in GENERIC or re.fullmatch(r'Q\d+', label): return -1
        s = STYLE_MAP.get(label, label[:1].upper() + label[1:])
        if s not in sidx: sidx[s] = len(stile); stile.append(s)
        return sidx[s]
    items = {}
    for r in csv.DictReader(open(path, encoding='utf-8')):
        q = r['item'].rsplit('/', 1)[-1]
        name = clean_label(r['itemLabel'])
        if not name or re.fullmatch(r'Q\d+', name): continue
        e = items.setdefault(q, {'name': name, 'brand': '', 'abv': None, 'style': -1, 'cc': '', 'gtin': '', 'marke': False})
        if r['clsLabel'].lower() in BRAND: e['marke'] = True  # Biermarken (z. B. „Augustiner“) sind keine einzelnen Biere
        if not e['brand'] and r['brewLabel'] and not re.fullmatch(r'Q\d+', r['brewLabel']): e['brand'] = r['brewLabel']
        if e['abv'] is None and r['abv']:
            try:
                v = float(r['abv'])
                if 0 <= v <= 20: e['abv'] = round(v, 1)
            except ValueError: pass
        if e['style'] < 0: e['style'] = style_id(r['clsLabel'])
        if not e['cc']: e['cc'] = r['cc'] or r['bcc'] or ''
        g = re.sub(r'\D', '', r['gtin'] or '')
        if not e['gtin'] and len(g) in (12, 13): e['gtin'] = g
    byKey = {}
    for row in data['biere']:
        byKey.setdefault((fold(row[1]), fold(row[2]).split(' ')[0] if row[2] else ''), row)
    codes = {row[0] for row in data['biere']}
    added = enriched = 0
    for q, e in items.items():
        if e['marke']: continue
        key = (fold(e['name']), fold(e['brand']).split(' ')[0] if e['brand'] else '')
        ex = byKey.get(key)
        if ex:
            if ex[3] is None and e['abv'] is not None: ex[3] = e['abv']; enriched += 1
            if ex[5] < 0 and e['style'] >= 0: ex[5] = e['style']
            if not ex[6] and e['cc']: ex[6] = e['cc']
            continue
        code = e['gtin'] if e['gtin'] and e['gtin'] not in codes else 'wd:' + q
        row = [code, e['name'], e['brand'], e['abv'], 0, e['style'], e['cc']]
        data['biere'].append(row); byKey[key] = row; codes.add(code); added += 1
    data['quelle'] = 'Open Food Facts (openfoodfacts.org), Open Database License 1.0 – © Open-Food-Facts-Mitwirkende; ergänzt um Wikidata (wikidata.org, CC0)'
    with open('public/data/biere.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(items)} Wikidata-Biere gelesen, {added} neu, {enriched} OFF-Einträge um Alkohol ergänzt, jetzt {len(data["biere"])} Biere, {len(stile)} Stile')

if __name__ == '__main__':
    main(sys.argv[1])
