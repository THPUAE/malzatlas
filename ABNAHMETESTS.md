# Abnahmetests Malzatlas v1 (16.12.2026)

Ausgeführt in einer Linux-Testumgebung mit Chrome (headless), Zeitzone America/Los_Angeles, Sprache de-DE. Testfotos mit echten EXIF-Daten (Datum, Zeitzone, GPS) und einem gültigen EAN-13-Testbarcode liegen in `tests/fixtures/` (Etikett „DUVEL Testetikett“ ist ein selbst gezeichnetes Testbild).

- `npm test`: **21/21 Logiktests bestanden** (`tests/logic.test.ts`)
- `npm run e2e`: **52/52 Browserprüfungen bestanden** (`scripts/e2e.mjs`, Screenshots in `test-results/`)

| # | Fall | Ergebnis | Wie geprüft |
| --- | --- | --- | --- |
| 1 | Zwei Fotos, gleiche GPS-Daten, gleicher Tag → ein Entwurf | bestanden | Galerie mit 2 Dateien → 1 Scan, Datum 14.06.2024, Münster, keine Rückfrage; Stadtzentrum statt Fotoposition gespeichert |
| 2 | Urlaubsfoto nahe Mitternacht / Screenshot ohne EXIF | bestanden | 00:30 Uhr (+02:00) bleibt 20.04.2025, obwohl Browser in Los Angeles läuft; PNG ohne EXIF: Datum und Ort bleiben leer |
| 3 | Widersprüche sichtbar und korrigierbar; Speichern ohne Standort | bestanden | Rückfrage „Welches Datum/Welche Stadt gilt?“; Alkohol-Konflikt; Kameraaufnahme mit verweigertem Standort speichert |
| 4 | Nichtlateinische Kleinbrauerei, Fassbier ohne Barcode | bestanden | Manuell erfasst, Originalschrift erhalten; gleichnamiges Münster (Tirol) per Region gewählt |
| 5 | 0,0 % getrennt, unbewertet ≠ 0 Sterne | bestanden | 0,0-Duvel = eigenes Bier; Ø bleibt 4,8 trotz unbewerteter Einträge |
| 6 | Duvel Münster + Brügge | bestanden | 1 Bier, 2 Verkostungen, 1 Herkunftsland; Trinkorte: Münster und Brügge; Bierherkunft: Belgien als Land der Marke (kein erfundener Brauort) |
| 7 | Suche, Favoriten, Sortierung, Ansicht, Bearbeiten, Löschen, Neustart, Sicherung/Import | bestanden | Wiederimport derselben Sicherung: Anzahl bleibt gleich; Favorit rückgängig; Doppeltippen erzeugt keinen zweiten Eintrag |
| 8 | 360/390/430 px, Desktop 1280, Querformat 844×390, lange Namen | bestanden | kein horizontales Überlaufen, alle Bedienelemente ≥ 44 × 44 px |

Außerdem: Barcode lokal aus dem Rückseitenfoto erkannt (Prüfziffer geprüft); Entwurf bleibt nach Abbruch erhalten; Kartenkacheln waren in der Testumgebung gesperrt → die App zeigte wie vorgesehen den Hinweis und die Länderumriss-Karte (simuliert „langsame/keine Verbindung“).

## Erfordert noch ein echtes Gerät

- Echte Kamera (iOS Safari, Android Chrome) inkl. Abbrechen der Kamera; echte HEIC-Fotos vom iPhone
- Echte Standortabfrage (Erlauben, Ablehnen, Zeitüberschreitung, ungenaues GPS)
- Installation auf dem Startbildschirm, Standalone-Ansicht, sichere Ränder (Notch), Bildschirmtastatur
- Offline-Start über den Service Worker auf dem Handy; langsame Mobilverbindung mit OSM-Kacheln
- Zwei-Finger-Zoom der Karte auf Touch-Geräten
- Claude-Bildanalyse mit echten Etiketten (im Artifact über dein Konto bzw. mit eigenem Server); Tesseract und Open Food Facts mit echten Flaschen
- Screenreader-Durchgang (VoiceOver/TalkBack)


## Ergänzung Dezember 2026 (Design nach Vorlage, Scan-Abgleich)

- Neuer Test 9 „Etikett lesen“: Testfotos `tests/fixtures/ocr-front.jpg` (Aufdruck „DUVEI“ als simulierter Lesefehler) und `ocr-back.jpg` (Brauerei, 8,5 % vol, 33 cl). Die Texterkennung läuft im Browser; danach steht im Formular „Duvel“, „Duvel Moortgat“, „Belgian Golden Strong Ale“, „8,5 % vol.“ und Belgien. Der erkannte Text ist einsehbar.
- Erster Start: Beispielansicht mit 12 Bieren und Produktfotos, Kennzeichnung „Beispieldaten ×“; nach dem Ausblenden ist die eigene Sammlung leer.
- Ø-Bewertung wird wie in der Vorlage mit bis zu zwei Nachkommastellen gezeigt (4,75).
- Logiktests: `tests/lexicon.test.ts` (10 Tests: Distanz, Korrekturen, unbekannte Namen bleiben, Sammlung hat Vorrang, Namenszeile).
- Ergebnis: 60/60 Browser-Prüfungen, 31/31 Logiktests.
