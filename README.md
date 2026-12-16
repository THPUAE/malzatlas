# Malzatlas – Mein Bierpass

Private, deutschsprachige Webapp (PWA) für deinen persönlichen Bierpass: Biere per Foto von Vorder- und Rückseite erfassen, prüfen, bewerten, auf einer Weltkarte sehen und auswerten.

Technik: React 19 + TypeScript, Vite 7, IndexedDB (`idb`), Leaflet + MarkerCluster, `exifr` (EXIF), ZXing (Barcode), Tesseract.js (lokale Texterkennung, in der App mitgeliefert), eigener Service Worker.

Gestaltung nach Tims Vorlage „Malzatlas · Mein Bierpass“: grüne Kopfzeile, Landschaftsbild im Kopfbereich, Bierkacheln mit Produktfotos, Dialoge, Weltkarte mit Ortsliste und Statistik-Karten. Beim ersten Start ohne eigene Einträge zeigt die App die Beispielansicht (gekennzeichnet mit „Beispieldaten ×“).

## Konten und Synchronisierung (Webapp)

Optional über ein kostenloses Supabase-Projekt: eigenes Konto pro Person, gleicher Bierpass auf allen Geräten, offline weiter nutzbar. Einrichtung: siehe [SUPABASE.md](SUPABASE.md). Ohne Einrichtung speichert die Webapp nur lokal im Browser.

## Schnellstart

```bash
npm install          # Node 20 oder neuer
npm run dev          # Entwicklung: http://localhost:5173
npm run build        # Produktionsbuild nach dist/ (inkl. sw.js)
npm run preview      # Build lokal ansehen: http://localhost:4173
npm test             # Logiktests (Vitest)
npm run e2e          # Browser-Abnahmetests (Chrome; vorher build + preview starten, CHROME_PATH setzen)
npm run build:artifact  # Variante für das Claude-Artifact (ohne Manifest/Service Worker)
```

`dist/` ist bereits gebaut im Paket enthalten und kann direkt hochgeladen werden.

## Privat per HTTPS bereitstellen

Kamera-Freigabe, Standort, Service Worker und „Zum Home-Bildschirm“ brauchen HTTPS. Der Ordner `dist/` ist rein statisch; es gibt keinen Server und keine Datenbank. Kostenlose Möglichkeiten (keine Einrichtung durch mich erfolgt):

- **Cloudflare Pages** oder **Netlify**: `dist/` per Drag-and-drop hochladen. Wer die Adresse nicht kennt, findet die App nicht; zusätzlicher Schutz z. B. über Cloudflare Access (kostenlos für kleine Teams).
- **Eigener Rechner im Heimnetz**: `npx vite preview --host` reicht nicht für HTTPS; nutze z. B. Caddy (`caddy file-server --root dist`) mit Zertifikat.

Deine Daten liegen nie auf diesem Hosting, sondern im Browser deines Handys (IndexedDB).

**iPhone:** Adresse in Safari öffnen › Teilen › „Zum Home-Bildschirm“. **Android:** in Chrome Menü ⋮ › „App installieren“.

## Daten und Datenschutz

- Alles bleibt lokal im Browser (IndexedDB). Fotos werden ausgerichtet, verkleinert und neu kodiert; die gespeicherten Kopien enthalten **keine EXIF-/GPS-Daten**.
- GPS wird nur im Arbeitsspeicher genutzt, um lokal eine Stadt zuzuordnen (GeoNames-Daten in `public/data/cities.tsv`). Gespeichert werden Stadtname, Region, Ländercode, GeoNames-ID und Stadtmittelpunkt.
- **Sicherung:** Profil › „Sicherung (JSON mit Fotos)“, versioniertes Format `malzatlas-sicherung` v1. Import prüft das Format und fügt nur neue Einträge hinzu (nichts wird überschrieben). CSV-Export der Verkostungen (Semikolon, Excel-tauglich).
- **Lokal vs. Synchronisierung:** Lokal heißt: nur dieses Gerät, dieser Browser. Löschst du Browserdaten, ist alles weg – mach regelmäßig eine Sicherung. Geräteübergreifende Synchronisierung bräuchte einen Server/Cloud-Speicher mit Anmeldung; sie ist bewusst nicht eingebaut. Die Schnittstelle `Repo` in `src/services/storage.ts` ist dafür vorbereitet.

## Erkennung

| Baustein | Wo | Standard |
| --- | --- | --- |
| EXIF-Datum (`DateTimeOriginal`, `OffsetTimeOriginal`) und GPS | lokal, aus der Originaldatei vor dem Verkleinern | an |
| Barcode EAN/UPC mit Prüfziffer (BarcodeDetector oder ZXing) | lokal | an |
| Abgleich mit deinen bestätigten Einträgen | lokal | an |
| Texterkennung Tesseract.js (`deu+eng`) | lokal auf dem Gerät, in Webapp **und** Artifact (auch für Gäste ohne Claude-Zugang); Programm und Sprachdaten liegen in der App (`public/ocr`, ~12 MB, wird beim ersten Scan geladen). Sprachdaten heißen `*.traineddata.gz.wasm`, weil Artifacts keine `.gz`-Dateien ausliefern; `scripts/copy-ocr.mjs` korrigiert dabei einen Fehler in tesseract.js 6.0.1 (Sprachcode bei übergebenen Sprachdaten) | an (Profil) |
| Bierdatenbank (Open Food Facts, ODbL + Wikidata, CC0) | lokal: `public/data/biere.json` (~27.000 Biere, 1,9 MB / 0,5 MB gzip, beim ersten Scan geladen), erzeugt mit `scripts/build-beerdb.py` aus dem offiziellen Open-Food-Facts-Export und ergänzt mit `scripts/add-wikidata.py` (Abfrage `scripts/wikidata-biere.rq`). Suche per Barcode und unscharf per Name/Marke; Werte immer „prüfen“; fehlt das Land, Hinweis aus dem GS1-Präfix des Barcodes | an |
| Schreibweisen-Abgleich und automatisches Ausfüllen | lokal: gelesener Name, Brauerei und Stil werden unscharf mit deiner Sammlung, dem Katalog (`src/data/catalog.ts`, 60 bekannte Biere), der Stilliste und typischen Etikettenwörtern abgeglichen; Lesefehler wie „DUVEI“ → „Duvel“ werden korrigiert, bekannte Biere ergänzen Brauerei, Stil, Herkunft, Gebinde und Produktbild | an |
| Open Food Facts per Barcode | sendet nur die Nummer; ODbL; Limit 15 Abfragen/Minute | aus (Profil) |
| Claude-Bildanalyse | nur mit eigenem Server (`server/`) bzw. im Claude-Artifact | fragt vor Nutzung |

Alle Vorschläge tragen Wert, Quelle, Beleg und Status (`erkannt`, `prüfen`, `offen`, `bestätigt`). Von dir geänderte Felder werden nie überschrieben. Korrigiert wird nur bei eindeutiger, kleiner Abweichung (je nach Wortlänge 1–3 Zeichen); unbekannte Namen bleiben so, wie sie gelesen wurden, und stehen auf „prüfen“. Katalog-Alkoholwerte sind typische Herstellerangaben und werden immer als „prüfen“ übernommen – der Wert vom Etikett hat Vorrang, bei Abweichung fragt die App nach. Es gibt keine erfundenen Sicherheits-Prozentwerte.

### KI-Unterstützung mit Google Gemini (eigener Schlüssel je Person)

Jede Person kann unter Profil › „KI-Unterstützung mit Google Gemini“ ihren eigenen, kostenlosen Gemini-API-Schlüssel aus Google AI Studio hinterlegen. Der Schlüssel wird nur im Browser dieses Geräts gespeichert (localStorage `malzatlas.ki`), nie im Konto und nicht über Supabase synchronisiert. Die Fotos (verkleinert, ohne EXIF/GPS) gehen nach Freigabe direkt an `generativelanguage.googleapis.com`. Standardmodell `gemini-3.5-flash-lite` (Ausweichmodell `gemini-flash-lite-latest` bei Überlastung), unter „Erweitert“ änderbar. Beim ersten Hinzufügen eines Biers fragt die Webapp einmal danach; nach „Nein danke, nicht mehr fragen“ oder nach erfolgreicher Einrichtung erscheint die Frage nicht mehr (pro Gerät). In den Tests wird Google nur nachgestellt; mit einem echten Schlüssel ist es noch nicht getestet.

### Optionaler Analyse-Server (Claude API, in der Oberfläche ausgeblendet)

`server/analyze-server.mjs` hält den API-Schlüssel serverseitig. **Kostenpflichtig** über dein Anthropic-Konto – nur einrichten, wenn du das willst.

```bash
cd server && npm install
ANTHROPIC_API_KEY=... ALLOWED_ORIGIN=https://deine-app.example node analyze-server.mjs
```

Dann in der App unter Profil › „KI-Unterstützung (Claude)“ `https://dein-server.example/api/analyse` eintragen. Für die GitHub-Pages-Version gilt `ALLOWED_ORIGIN=https://thpuae.github.io`. Beim ersten Hinzufügen eines Biers fragt die Webapp einmal, ob die KI-Unterstützung eingerichtet werden soll; nach „Nein danke, nicht mehr fragen“ oder nach dem Eintragen einer Server-Adresse erscheint die Frage nicht mehr (gespeichert pro Gerät/Browser). Gesendet werden nur verkleinerte JPEG-Kopien ohne EXIF/GPS. (Nicht mit einem echten Schlüssel getestet.)

## Architektur

- `src/services/storage.ts` – austauschbare Speicherung: IndexedDB, Claude-Artifact-Speicher, Arbeitsspeicher (Beispielansicht)
- `src/services/analysis.ts`, `barcode.ts`, `ocr.ts`, `catalog.ts` – austauschbare Erkennung
- `src/components/MapView.tsx` + `src/lib/mapgroups.ts` – Kartendarstellung getrennt von der Gruppierungslogik
- `src/lib/merge.ts` – Zusammenführung von Vorder-/Rückseite (Datum, Ort, Rückfragen)
- `src/lib/collection.ts` – Statistik, Suche/Filter, Zuordnung bekannter Biere, Duplikathinweise
- `src/lib/lexicon.ts`, `src/lib/refine.ts`, `src/data/catalog.ts` – Schreibweisen-Abgleich und automatisches Ausfüllen nach dem Scan
- `src/sw-template.js` – Service Worker: App-Oberfläche und Ortsdaten offline

## Quellen und Lizenzen

- Ortsdaten: GeoNames (CC BY 4.0) über `all-the-cities` / `cities.json`; neu erzeugen mit `npm run gazetteer`
- Länderumrisse: Natural Earth (Public Domain) über `world-atlas`
- Karte: eigene Grundkarte aus Natural Earth (keine externen Kartenkacheln)
- Schriften: Fraunces und DM Sans (SIL Open Font License), Schriftdateien aus Tims Vorlage
- Flaggen: flag-icons (MIT)
- Landschaftsbild, Hopfen-Signet und Produktbilder der Beispielbiere: aus Tims Vorlage übernommen; die Produktbilder stammen laut Vorlage von den jeweiligen Marken. Nur privat verwenden – vor einer Veröffentlichung Bildrechte klären.
- Texterkennung: tesseract.js und tessdata (Apache 2.0)
- Bierdatenbank: © Open-Food-Facts-Mitwirkende, Open Database License 1.0 (die abgeleitete Datei `public/data/biere.json` steht ebenfalls unter ODbL); ergänzt um Wikidata (CC0)
- Gemeinsame Bierdatenbank: Supabase-Tabelle `malzatlas_bierwissen` und Ansicht `malzatlas_bierwissen_alle` (Einrichtung: `supabase/gemeinschaft.sql`). Geteilt werden nur Name, Brauerei, Stil, Alkohol, Land und Barcode; im Profil abschaltbar.
- Stilnamen und Codes: BJCP Style Guidelines 2021; die Stilhinweise sind allgemein und eigene Formulierungen
- Symbole: Lucide (ISC)
