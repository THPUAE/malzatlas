// Browser-Abnahmetests für Malzatlas (Chrome headless, Zeitzone America/Los_Angeles).
// Voraussetzung: `npm run build` und `npx vite preview --port 4173`.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const SHOTS = process.env.SHOTS || 'test-results';
mkdirSync(SHOTS, { recursive: true });
const FX = 'tests/fixtures/';
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' – ' + info : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'America/Los_Angeles', locale: 'de-DE', acceptDownloads: true, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/tile\.openstreetmap|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });

const IDX = { Biere: 0, Herkunfts: 1, Stile: 2, Bewertung: 3 };
const stat = async (label) => (await page.locator('.numbers b').nth(IDX[label]).textContent())?.trim();
async function openScan() { await page.getByRole('button', { name: 'Bier scannen' }).first().click(); await page.getByRole('dialog').waitFor(); }
async function gallery(files) {
  const fc = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Vorderseite: aus Galerie' }).click();
  await (await fc).setFiles(files.map((f) => FX + f));
  await page.locator('.shot img').first().waitFor();
  await page.waitForFunction((n) => document.querySelectorAll('.shot img').length >= n, files.length);
}
async function analyse({ keepPopup = false } = {}) {
  await page.getByRole('button', { name: 'Etiketten lesen' }).click(); await page.locator('form.review').waitFor({ timeout: 90000 });
  const pop = page.getByRole('alertdialog');
  if (!keepPopup && await pop.isVisible().catch(() => false)) { console.log('  (Glas-Hinweis geschlossen)'); await pop.getByRole('button', { name: /Selbst ausfüllen|Trotzdem/ }).click(); }
}
const detail = () => page.getByRole('dialog', { name: 'Verkostung', exact: true });
const detailName = async () => (await detail().locator('.detailname h2').textContent())?.trim();
const field = (label) => page.getByRole('group', { name: label, exact: true });

await page.goto(BASE);
const kontoDlg = page.getByRole('dialog', { name: 'Konto anlegen und Biere sichern?' });
await kontoDlg.waitFor({ timeout: 15000 }).catch(() => {});
ok('Beim Öffnen ohne Konto: Frage nach einem Konto mit Registrier-Formular', await kontoDlg.isVisible() && await kontoDlg.getByRole('tab', { name: 'Konto erstellen', selected: true }).isVisible() && await kontoDlg.getByLabel('E-Mail').isVisible());
await page.screenshot({ path: `${SHOTS}/00a-konto-frage.png` });
await kontoDlg.getByRole('link', { name: 'Datenschutzhinweisen' }).click();
const dsDlg = page.getByRole('dialog', { name: 'Datenschutzhinweise' });
await dsDlg.waitFor();
ok('Datenschutzhinweise beim Registrieren verlinkt, mit Verantwortlichem und Region', await dsDlg.getByText('Tim Holtmann').isVisible() && await dsDlg.getByText(/eu-central-1/).isVisible());
await page.screenshot({ path: `${SHOTS}/00b-datenschutz.png` });
await dsDlg.getByRole('button', { name: 'Schließen' }).click();
ok('Nach dem Schließen ist die Konto-Frage noch offen', await kontoDlg.isVisible());
await kontoDlg.getByRole('button', { name: 'Erstmal ohne Konto weiter' }).click();
await page.reload();
await page.locator('.numbers b').first().waitFor();
await page.waitForTimeout(800);
ok('„Erstmal ohne Konto“: Frage kommt nicht wieder', !(await kontoDlg.isVisible()));
await page.locator('.numbers b').first().waitFor();
await page.locator('li.card').nth(11).waitFor({ timeout: 15000 }).catch(() => {});
await page.waitForFunction(() => [...document.querySelectorAll('.product')].filter((i) => i.complete && i.naturalWidth > 0).length >= 8, null, { timeout: 15000 }).catch(() => {});
ok('Erster Start zeigt die Beispielansicht mit 12 Bieren und Kennzeichnung', (await stat('Biere')) === '12' && (await page.locator('.demo').count()) === 1, `${await stat('Biere')} / ${await page.locator('.demo').count()}`);
ok('Beispielansicht: Produktfotos geladen', await page.evaluate(() => [...document.querySelectorAll('.product')].filter((i) => i.complete && i.naturalWidth > 0).length >= 8));
await page.screenshot({ path: `${SHOTS}/00-beispiel-390.png` });
await page.getByRole('button', { name: 'Beispieldaten ausblenden' }).click();
await page.getByText('Dein Bierpass ist noch leer').waitFor();
ok('Eigene Sammlung startet leer, getrennt von den Beispielen', (await stat('Biere')) === '0');
await page.screenshot({ path: `${SHOTS}/01-leer-390.png` });

// ---- KI-Frage beim ersten Hinzufügen
const scanBtn = () => page.getByRole('button', { name: 'Bier scannen' }).first();
const kiDlg = () => page.getByRole('dialog', { name: 'KI-Unterstützung hinterlegen?' });
await scanBtn().click();
await kiDlg().waitFor({ timeout: 5000 }).catch(() => {});
ok('Erstes Hinzufügen zeigt das KI-Popup mit zwei Knöpfen', (await kiDlg().count()) === 1 && (await kiDlg().getByRole('button', { name: 'Gemini einrichten' }).count()) === 1 && (await kiDlg().getByRole('button', { name: 'Nein danke, nicht mehr fragen' }).count()) === 1);
await page.screenshot({ path: `${SHOTS}/01b-ki-popup.png` });
await kiDlg().getByRole('button', { name: 'Gemini einrichten' }).click();
await page.getByRole('dialog', { name: 'Mein Bierpass' }).waitFor();
await page.waitForTimeout(400);
ok('„Gemini einrichten“ öffnet die KI-Einstellungen mit Fokus im Schlüsselfeld', await page.evaluate(() => document.activeElement?.closest('#ki') != null));
await page.screenshot({ path: `${SHOTS}/01c-ki-einrichten.png` });
await page.getByRole('dialog', { name: 'Mein Bierpass' }).getByRole('button', { name: 'Schließen' }).first().click();
await scanBtn().click();
await kiDlg().waitFor({ timeout: 5000 }).catch(() => {});
ok('Ohne Einrichtung und ohne Ablehnung fragt das Popup erneut', (await kiDlg().count()) === 1);
await kiDlg().getByRole('button', { name: 'Nein danke, nicht mehr fragen' }).click();
await page.getByRole('button', { name: 'Vorderseite: aus Galerie' }).waitFor();
ok('„Nein danke“ führt direkt zum Scan', (await kiDlg().count()) === 0);
await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).first().click();
await page.waitForTimeout(300);
await scanBtn().click();
await page.getByRole('button', { name: 'Vorderseite: aus Galerie' }).waitFor();
ok('Nach „Nein danke“ kommt das Popup nicht wieder', (await kiDlg().count()) === 0 && (await page.evaluate(() => localStorage.getItem('malzatlas.kiFrage'))) === 'nein');
await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).first().click();
await page.waitForTimeout(300);

// ---- Test 1: zwei Fotos, gleiche GPS, gleicher Tag → ein Entwurf
await openScan();
await gallery(['duvel-muenster-front.jpg', 'duvel-muenster-back.jpg']);
ok('Zwei Galeriefotos landen als Vorder- und Rückseite in EINEM Scan', (await page.locator('.shot img').count()) === 2);
await page.screenshot({ path: `${SHOTS}/02-fotos.png` });
await analyse();
const date1 = await field('Datum').locator('input[type=date]').inputValue();
const city1 = await page.locator('#drinkplace').inputValue();
ok('Test 1: Datum aus EXIF übernommen', date1 === '2024-06-14', date1);
ok('Test 1: Stadt aus GPS lokal zugeordnet (Vorschlag)', city1 === 'Münster', city1);
ok('Test 1: keine Rückfrage bei gleichen Daten', (await page.locator('.conflict').count()) === 0);
await page.getByRole('button', { name: /Mehr Angaben/ }).click();
const bc = await field('Barcode (GTIN/EAN)').locator('input').inputValue();
ok('Barcode lokal mit Prüfziffer erkannt', bc === '4000000000013', bc);
await field('Biername').locator('input').fill('Duvel');
await field('Brauerei').locator('input').fill('Duvel Moortgat');
await field('Herkunft der Marke').locator('select').selectOption('BE');
await field('Alkohol').locator('input').fill('8,5 % vol.');
await page.getByRole('radio', { name: '4,5 Sterne' }).click();
await page.getByRole('button', { name: 'fruchtig', exact: true }).click();
await page.screenshot({ path: `${SHOTS}/03-pruefen.png`, fullPage: false });
// Doppeltippen
await page.getByRole('button', { name: 'Speichern', exact: true }).dblclick();
await detail().waitFor();
await page.keyboard.press('Escape');
ok('Doppeltippen erzeugt keinen zweiten Eintrag', (await page.getByText('1 Bier · 1 Verkostungen').count()) === 1);

// ---- Test 2: Urlaubsfoto nahe Mitternacht (+02:00, Browser in Los Angeles)
await openScan();
await gallery(['duvel-brugge-front.jpg']);
await analyse();
const date2 = await field('Datum').locator('input[type=date]').inputValue();
ok('Test 2: lokales Aufnahmedatum bleibt trotz Zeitzonenwechsel (00:30 Ortszeit)', date2 === '2025-04-20', date2);
ok('Test 2: Uhrzeit aus dem Foto', (await field('Datum').locator('input[type=time]').inputValue()) === '00:30');
ok('Stadt Brügge über GPS', (await page.locator('#drinkplace').inputValue()) === 'Brügge');
await field('Biername').locator('input').fill('Duvel');
await page.getByRole('radio', { name: /Weitere Verkostung von Duvel/ }).check();
await page.getByRole('radio', { name: '5 Sterne', exact: true }).click();
await page.getByRole('button', { name: 'Speichern', exact: true }).click();
await detail().waitFor();
ok('Test 6: Detail zeigt zwei Verkostungen in der Historie', (await page.locator('.history li').count()) === 2);
await page.screenshot({ path: `${SHOTS}/04-detail-duvel.png` });
await page.keyboard.press('Escape');
ok('Test 6: Sammlung – 1 Bier, 1 Herkunftsland', (await stat('Biere')) === '1' && (await stat('Herkunfts')) === '1', `${await stat('Biere')}/${await stat('Herkunfts')}`);
ok('Test 6: Ø nur aus bewerteten Verkostungen (4,5 und 5)', (await stat('Bewertung')) === '4,75', await stat('Bewertung'));
ok('Test 6: Kachel zeigt 2×', (await page.locator('.pic .count').first().textContent()) === '2×');

// ---- Test 2b: Screenshot ohne EXIF
await openScan();
await gallery(['screenshot.png']);
await analyse();
ok('Test 2: Screenshot ohne EXIF bekommt kein Datum', (await field('Datum').locator('input[type=date]').inputValue()) === '');
ok('Test 2: Screenshot ohne EXIF bekommt keinen Ort', (await page.locator('#drinkplace').inputValue()) === '');
await page.getByRole('button', { name: 'Verwerfen' }).click();

// ---- Test 3: Widerspruch Ort/Datum
await openScan();
await gallery(['duvel-brugge-front.jpg', 'conflict-koeln-back.jpg']);
await analyse();
ok('Test 3: Rückfrage bei unterschiedlichem Datum und Ort sichtbar', (await page.getByText('Welches Datum gilt?').count()) === 1 && (await page.getByText('Welche Stadt gilt?').count()) === 1);
await page.screenshot({ path: `${SHOTS}/05-widerspruch.png` });
await page.locator('.conflict').filter({ hasText: 'Welche Stadt gilt?' }).getByRole('button').first().click();
await page.waitForFunction(() => document.querySelector('#drinkplace')?.value === 'Brügge', null, { timeout: 3000 }).catch(() => undefined);
const v3 = await page.locator('#drinkplace').inputValue();
ok('Test 3: Auswahl korrigiert den Ort', v3 === 'Brügge', v3);
await page.getByRole('button', { name: 'Als Entwurf behalten' }).click();
ok('Unvollständiger Scan bleibt als Entwurf erhalten', (await page.locator('.draft-chip').count()) === 1);

// ---- Kamera ohne Standortfreigabe
await openScan();
let fc = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Vorderseite: Kamera' }).click();
await (await fc).setFiles(FX + 'front-base.jpg');
await page.locator('.shot img').first().waitFor();
await analyse();
const camDate = await field('Datum').locator('input[type=date]').inputValue();
const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
ok('Direktaufnahme nutzt lokales Gerätedatum', camDate === today, camDate);
await field('Biername').locator('input').fill('Kamera-Testbier');
await page.getByRole('button', { name: 'Speichern', exact: true }).click();
await detail().waitFor();
ok('Test 3: Fehlender Standortzugriff verhindert Speichern nicht', true);
await page.keyboard.press('Escape');

// ---- Test 4: Manuell, nichtlateinisch, Fassbier ohne Barcode
await openScan();
await page.getByRole('button', { name: /^Manuell eintragen/ }).click();
await field('Biername').locator('input').fill('山麓ブルワリー 柚子エール');
await page.getByRole('button', { name: /Mehr Angaben/ }).click();
await field('Gebinde').locator('select').selectOption('fass');
await page.locator('#drinkplace').fill('Münster');
await page.getByRole('option', { name: /Münster.*Tyrol/ }).click();
await page.screenshot({ path: `${SHOTS}/06-manuell.png` });
await page.getByRole('button', { name: 'Speichern', exact: true }).click();
await detail().waitFor();
ok('Test 4: Nichtlateinisch + Fassbier manuell erfasst, gleichnamiger Ort mit Region wählbar', (await detailName()) === '山麓ブルワリー 柚子エール' && (await page.getByText(/Münster, Österreich/).count()) >= 1);
await page.keyboard.press('Escape');

// ---- Test 5: 0,0 % getrennt
await openScan();
await page.getByRole('button', { name: /^Manuell eintragen/ }).click();
await field('Biername').locator('input').fill('Duvel');
await field('Brauerei').locator('input').fill('Duvel Moortgat');
await field('Alkohol').locator('input').fill('0,0 % vol.');
ok('Test 5: 0,0-Variante wird als „ähnlich, aber anders“ erkannt', (await page.getByText(/ähnlich, aber anders/).count()) === 1);
await page.getByRole('button', { name: 'Speichern', exact: true }).click();
await detail().waitFor();
await page.keyboard.press('Escape');
ok('Test 5: 0,0 % ist ein eigenes Bier (4 Biere)', (await stat('Biere')) === '4', await stat('Biere'));
ok('Test 5: unbewertet zählt nicht als 0 (Ø bleibt 4,75)', (await stat('Bewertung')) === '4,75', await stat('Bewertung'));

// ---- Test 7: Suche, Favoriten, Sortierung, Ansicht, Bearbeiten, Löschen, Neustart, Sicherung
await page.locator('input[type=search]').fill('brügge');
ok('Suche nach Stadt', (await page.locator('ul.grid > li').count()) === 1);
await page.locator('input[type=search]').fill('4000000000013');
ok('Suche nach Barcode', (await page.locator('ul.grid > li').count()) === 1);
await page.locator('input[type=search]').fill('');
await page.getByRole('button', { name: 'Kamera-Testbier als Favorit markieren' }).click();
await page.getByRole('button', { name: 'Rückgängig' }).click();
await page.waitForTimeout(200);
ok('Favorit rückgängig machen', (await page.getByRole('button', { name: 'Kamera-Testbier als Favorit markieren' }).count()) === 1);
await page.getByRole('button', { name: 'Duvel als Favorit markieren' }).first().click();
await page.locator('.sort select').selectOption('name');
const first = await page.locator('.nameLine h3').first().textContent();
ok('Sortierung nach Name', /^Duvel/.test(first ?? ''), first);
await page.getByRole('button', { name: 'Listenansicht' }).click();
ok('Wechsel zur Listenansicht', (await page.locator('ul.grid.rows > li').count()) === 4);
await page.getByRole('button', { name: 'Kachelansicht' }).click();
await page.locator('.cardface', { hasText: 'Kamera-Testbier' }).click();
await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
await page.locator('#note').fill('Bearbeitet im Test');
await page.getByRole('button', { name: 'Änderungen speichern' }).click();
await detail().waitFor();
ok('Bearbeiten speichert', (await detail().locator('.memo').textContent()) === 'Bearbeitet im Test');
await page.getByRole('button', { name: 'Bier löschen' }).click();
await page.getByRole('button', { name: 'Löschen', exact: true }).click();
await page.waitForTimeout(300);
ok('Löschen mit Bestätigung', (await stat('Biere')) === '3');
await page.reload();
await page.locator('.numbers b').first().waitFor();
await page.waitForTimeout(500);
ok('Nach Neustart bleiben die Daten (IndexedDB)', (await stat('Biere')) === '3' && (await page.locator('.draft-chip').count()) === 1);
await page.goto(BASE + '#favoriten');
ok('Favoriten-Ansicht', (await page.locator('ul.grid > li').count()) === 1);

// Sicherung und Wiederimport
await page.goto(BASE + '#profil');
const dl = page.waitForEvent('download');
await page.getByRole('button', { name: 'Exportieren' }).click();
const d = await dl;
const path = `${SHOTS}/sicherung.json`;
await d.saveAs(path);
fc = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Importieren' }).click();
await (await fc).setFiles(path);
await page.getByText(/Importiert: 0 Biere, 0 Verkostungen/).waitFor();
await page.goto(BASE + '#sammlung');
ok('Test 7: Nach dem Wiederimport bleibt die Zahl der Einträge gleich', (await stat('Biere')) === '3' && (await page.getByText('3 Biere · 4 Verkostungen').count()) === 1);
const csvDl = page.waitForEvent('download');
await page.goto(BASE + '#profil');
await page.getByRole('button', { name: 'CSV', exact: true }).click();
const csvPath = `${SHOTS}/verkostungen.csv`; await (await csvDl).saveAs(csvPath);
ok('CSV-Export', true);

// ---- Karte
await page.goto(BASE + '#weltkarte');
await page.locator('.leaflet-container').waitFor();
await page.waitForTimeout(1500);
const markers = await page.locator('.mk, .cluster').count();
ok('Karte Trinkorte zeigt Marker/Gruppen', markers >= 1, `${markers}`);
const places = await page.locator('#places .placeBtn').allTextContents();
ok('Trinkorte: Münster und Brügge', places.some((p) => p.startsWith('Münster')) && places.some((p) => p.startsWith('Brügge')), places.join(' | '));
await page.screenshot({ path: `${SHOTS}/07-karte-trinkorte.png` });
const multi = page.locator('.locmarker').first();
const multiN = (await multi.locator('b').count()) ? Number(await multi.locator('b').textContent()) : 1;
await multi.click({ force: true });
const sheet = page.locator('.canvasWrap .fullsel');
await sheet.waitFor({ timeout: 5000 }).catch(() => {});
ok('Tipp auf einen Kartenpunkt zeigt alle Biere dieses Orts direkt auf der Karte', await sheet.isVisible() && (await sheet.locator('.mini').count()) === multiN, `${multiN} / ${await sheet.locator('.mini').count()}`);
await page.screenshot({ path: `${SHOTS}/07c-ort-auf-karte.png` });
await sheet.getByRole('button', { name: 'Ort schließen' }).click();
ok('Ort-Liste lässt sich schließen', !(await sheet.isVisible()));
await page.locator('.erinnerung img').first().waitFor({ timeout: 8000 }).catch(() => {});
await page.waitForTimeout(400);
const er = page.locator('.erinnerung');
const erChips = await er.locator('.chipx').allTextContents();
ok('Biererinnerung zeigt Vorderseitenfoto mit Name, Stil, Ort als Icons', (await er.count()) === 1 && (await er.locator('img.photo').count()) === 1 && erChips.some((c) => /Duvel/.test(c)) && erChips.some((c) => /Belgian|Ale/.test(c)) && erChips.some((c) => /Münster|Brügge/.test(c)) && (await er.locator('.chipx svg').count()) >= 3, erChips.join(' | '));
await page.screenshot({ path: `${SHOTS}/07a-biererinnerung.png` });
await page.getByRole('button', { name: 'Karte im Vollbild' }).click();
await page.waitForTimeout(500);
const fb = await page.locator('.canvasWrap.full').boundingBox();
const vp = page.viewportSize();
ok('Karte lässt sich auf Vollbild stellen', !!fb && Math.abs(fb.width - vp.width) < 2 && Math.abs(fb.height - vp.height) < 2, JSON.stringify(fb));
await page.screenshot({ path: `${SHOTS}/07b-karte-vollbild.png` });
await page.getByRole('button', { name: 'Vollbild beenden' }).click();
await page.waitForTimeout(300);
ok('Vollbild lässt sich wieder beenden', (await page.locator('.canvasWrap.full').count()) === 0);
await page.getByRole('button', { name: 'Bierherkunft' }).click();
await page.waitForTimeout(800);
const orig = await page.locator('#places .placeBtn').allTextContents();
ok('Bierherkunft: Duvel am Sitz der Brauerei Puurs-Sint-Amands (aus dem Katalog)', orig.some((p) => /^Puurs-Sint-Amands/.test(p)), orig.join(' | '));
ok('Ohne Kartenpunkt wird gelistet', (await page.getByText(/Ohne Kartenpunkt/).count()) === 1);
await page.screenshot({ path: `${SHOTS}/08-karte-herkunft.png` });
await page.locator('.mk').first().click({ force: true }).catch(() => undefined);
await page.goto(BASE + '#statistik');
await page.locator('.statsGrid').waitFor();
ok('Statistik mit Rangliste, Stilen, Ländern und Orten', (await page.locator('.statsGrid .paper').count()) === 4 && (await page.getByText(/Stile und Länder zählen jedes Bier einmal/).count()) === 1);

// ---- Test 9: Etikett lesen – Texterkennung auf dem Gerät, Schreibweise und Katalog
await page.goto(BASE + '#sammlung');
await openScan();
await gallery(['ocr-front.jpg', 'ocr-back.jpg']);
await analyse();
const nm = await field('Biername').locator('input').inputValue();
ok('Test 9: Lesefehler „DUVEI“ wird zu „Duvel“ korrigiert', nm === 'Duvel', nm);
ok('Test 9: Brauerei automatisch in richtiger Schreibweise', (await field('Brauerei').locator('input').inputValue()) === 'Duvel Moortgat', await field('Brauerei').locator('input').inputValue());
ok('Test 9: Stil automatisch ergänzt', (await field('Stil').locator('input').inputValue()) === 'Belgian Golden Strong Ale');
ok('Test 9: Alkohol vom Etikett gelesen', (await field('Alkohol').locator('input').inputValue()) === '8,5 % vol.', await field('Alkohol').locator('input').inputValue());
ok('Test 9: Herkunft Belgien ergänzt', (await field('Herkunft der Marke').locator('select').inputValue()) === 'BE');
ok('Test 9: Hinweis „Bekanntes Bier erkannt“ und erkannter Text einsehbar', (await page.locator('.found').count()) === 1 && (await page.getByText('Erkannten Text ansehen').count()) === 1);
await page.screenshot({ path: `${SHOTS}/12-ocr-pruefen.png` });
await page.getByRole('button', { name: 'Verwerfen' }).click();
await page.screenshot({ path: `${SHOTS}/09-statistik.png`, fullPage: true });

// ---- Gemini mit eigenem Schlüssel (Antworten von Google im Test nachgestellt, kein echter Aufruf)
const geminiCalls = [];
await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
  const req = route.request(); const body = JSON.parse(req.postData() || '{}');
  const parts = body.contents?.[0]?.parts ?? [];
  geminiCalls.push({ key: req.headers()['x-goog-api-key'], url: req.url(), bilder: parts.filter((p) => p.inline_data).length });
  if (req.headers()['x-goog-api-key'] !== 'TEST-SCHLUESSEL') return route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"code":400,"message":"API key not valid"}}' });
  const text = parts.some((p) => p.inline_data) && parts.filter((p) => p.inline_data).length === 1
    ? JSON.stringify({ felder: { name: { wert: 'Rothaus', beleg: 'Logo auf dem Glas', seite: 'vorne', unsicher: true } }, varianten: [], motiv: 'glas' })
    : parts.some((p) => p.inline_data)
    ? JSON.stringify({ felder: { name: { wert: 'Duvel', beleg: 'DUVEL', seite: 'vorne', unsicher: false }, brewery: { wert: 'Duvel Moortgat', seite: 'hinten' }, plato: { wert: '17', beleg: '17 °P', seite: 'hinten' } }, varianten: [], hinweis: 'Belgisches Starkbier' })
    : 'OK';
  return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }) });
});
await page.goto(BASE + '#profil');
const prof = page.getByRole('dialog', { name: 'Mein Bierpass' });
await prof.waitFor();
const keyInput = prof.getByLabel('Dein Gemini-Schlüssel');
await keyInput.fill('FALSCH');
await prof.getByRole('button', { name: 'Speichern und testen' }).click();
await prof.locator('.kistatus.err').waitFor({ timeout: 10000 });
ok('Gemini: falscher Schlüssel wird abgelehnt und nicht gespeichert', (await page.evaluate(() => localStorage.getItem('malzatlas.ki'))) === null, await prof.locator('.kistatus.err').textContent());
await keyInput.fill('TEST-SCHLUESSEL');
await prof.getByRole('button', { name: 'Speichern und testen' }).click();
await prof.getByText(/Funktioniert/).waitFor({ timeout: 10000 });
ok('Gemini: Schlüssel getestet und nur auf dem Gerät gespeichert', JSON.parse(await page.evaluate(() => localStorage.getItem('malzatlas.ki')) || '{}').anbieter === 'gemini');
await page.screenshot({ path: `${SHOTS}/13-gemini-eingerichtet.png` });
await prof.getByRole('button', { name: 'Schließen' }).first().click();
await page.goto(BASE + '#sammlung');
await openScan();
await gallery(['ocr-front.jpg', 'ocr-back.jpg']);
await page.getByRole('button', { name: 'Etiketten lesen' }).click();
await page.locator('form.review').waitFor({ timeout: 90000 });
const gcall = geminiCalls.at(-1);
ok('Gemini eingerichtet: keine zusätzliche Freigabe-Abfrage beim Scan', (await page.getByRole('button', { name: 'Diesmal erlauben' }).count()) === 0);
ok('Gemini: Fotos gehen mit dem eigenen Schlüssel direkt an Google', gcall?.key === 'TEST-SCHLUESSEL' && gcall?.bilder === 2 && gcall.url.includes('gemini-3.5-flash-lite:generateContent'), JSON.stringify(gcall));
await page.getByRole('button', { name: /^Mehr Angaben/ }).click();
ok('Gemini: Antwort füllt zusätzliche Felder (Stammwürze)', (await field('Stammwürze (°P)').locator('input').inputValue()) === '17', await field('Stammwürze (°P)').locator('input').inputValue());
await page.getByRole('button', { name: 'Verwerfen' }).click();
await page.goto(BASE + '#sammlung');
await openScan();
await gallery(['glas-ohne-etikett.jpg']);
await page.getByRole('button', { name: 'Etiketten lesen' }).click();
await page.locator('form.review').waitFor({ timeout: 90000 });
const kiPop = page.getByRole('alertdialog', { name: 'Sieht nach einem Glas aus' });
ok('KI erkennt ein Glas: Popup empfiehlt „Im Glas / vom Fass“', await kiPop.isVisible().catch(() => false));
await page.screenshot({ path: `${SHOTS}/15d-ki-glas-popup.png` });
await kiPop.getByRole('button', { name: 'Trotzdem so weitermachen' }).click();
ok('„Trotzdem so weitermachen“ schließt das Popup', !(await kiPop.isVisible().catch(() => false)));
await page.getByRole('button', { name: 'Verwerfen' }).click();
await page.unroute('https://generativelanguage.googleapis.com/**');
await page.evaluate(() => localStorage.removeItem('malzatlas.ki'));

// ---- Vom Fass: Bier per Suche wählen
await page.goto(BASE + '#sammlung');
await openScan();
ok('Im Glas / vom Fass ist oben im Scan-Fenster deutlich sichtbar', await page.getByRole('button', { name: /Im Glas oder vom Fass/ }).isVisible());
await page.screenshot({ path: `${SHOTS}/15a-scan-start.png` });
await page.getByRole('button', { name: /Im Glas oder vom Fass/ }).click();
const fassIn = page.getByLabel('Biername oder Brauerei');
await fassIn.fill('duv');
await page.locator('.fasshits button').first().waitFor({ timeout: 10000 });
const fassFirst = await page.locator('.fasshits button').first().textContent();
ok('Vom Fass: eigene Sammlung wird zuerst vorgeschlagen', /Duvel/.test(fassFirst) && /Sammlung/.test(fassFirst), fassFirst);
await fassIn.fill('rothaus mär');
await page.waitForFunction(() => [...document.querySelectorAll('.fasshits button')].some((b) => /Rothaus/.test(b.textContent)), null, { timeout: 15000 });
const rot = page.locator('.fasshits button', { hasText: 'Rothaus' }).first();
ok('Vom Fass: Bierdatenbank liefert Vorschläge beim Tippen', /Bierdatenbank|Katalog/.test(await rot.textContent()), await rot.textContent());
await page.screenshot({ path: `${SHOTS}/15-vom-fass-suche.png` });
await rot.click();
await page.getByRole('button', { name: 'Dein Glas: aus Galerie' }).waitFor();
ok('Vom Fass: nach der Auswahl Foto vom Glas per Kamera oder Mediathek möglich', (await page.getByRole('button', { name: 'Dein Glas: Kamera' }).count()) === 1);
await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation({ latitude: 52.52, longitude: 13.40 }); // Gerät steht in Berlin
const fcg = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Dein Glas: aus Galerie' }).click();
await (await fcg).setFiles(FX + 'duvel-brugge-front.jpg');
await page.locator('.slots.one .shot img').waitFor();
await page.screenshot({ path: `${SHOTS}/15b-vom-fass-glas.png` });
await page.getByRole('button', { name: 'Weiter', exact: true }).click();
await page.locator('form.review').waitFor();
ok('Vom Fass: Glasfoto ist im Eintrag', (await page.locator('form.review img, .review img').count()) >= 1);
await page.waitForTimeout(1500);
const fassOrt = await page.locator('#drinkplace').inputValue();
ok('Vom Fass mit Galeriefoto: Ort aus dem Foto (Brügge), nicht der Gerätestandort (Berlin)', fassOrt === 'Brügge', fassOrt);
const fassName = await field('Biername').locator('input').inputValue();
await page.getByRole('button', { name: /^Mehr Angaben/ }).click();
const geb = await field('Gebinde').locator('select').inputValue().catch(() => '?');
ok('Vom Fass: Auswahl füllt Name und Brauerei, Gebinde = Fass', /Rothaus/.test(fassName) && (await field('Brauerei').locator('input').inputValue()).length > 0 && geb === 'fass', `${fassName} / ${geb}`);
await page.screenshot({ path: `${SHOTS}/16-vom-fass-pruefen.png` });
await page.getByRole('button', { name: 'Verwerfen' }).click();
await ctx.clearPermissions();

// ---- Glasfoto ohne Etikett: Hinweis führt zur Suche, Foto bleibt
await page.goto(BASE + '#sammlung');
await openScan();
await gallery(['glas-ohne-etikett.jpg']);
await analyse({ keepPopup: true });
const glasPop = page.getByRole('alertdialog', { name: 'Kein Etikett erkannt' });
ok('Nicht erkanntes Foto: Popup empfiehlt „Im Glas / vom Fass“', await glasPop.isVisible().catch(() => false));
await page.screenshot({ path: `${SHOTS}/15b-glas-popup.png` });
await page.keyboard.press('Escape');
ok('Escape schließt nur das Popup, der Scan bleibt offen', !(await glasPop.isVisible().catch(() => false)) && (await page.locator('form.review').isVisible()));
await page.getByRole('button', { name: 'Vorderseite groß ansehen' }).click();
const fg = page.getByRole('dialog', { name: 'Vorderseite' });
await fg.locator('img').waitFor({ timeout: 5000 }).catch(() => {});
ok('Foto im Entwurf/Prüfen lässt sich groß ansehen', await fg.locator('img').isVisible());
await page.screenshot({ path: `${SHOTS}/15f-foto-gross.png` });
await page.keyboard.press('Escape');
ok('Escape schließt nur das große Foto', !(await fg.isVisible()) && await page.locator('form.review').isVisible());
const hinweis = page.getByRole('button', { name: /Bier nicht erkannt\? Im Glas oder vom Fass/ });
ok('Nicht erkanntes Glasfoto: Hinweis auf die Suche erscheint', await hinweis.isVisible().catch(() => false));
await page.screenshot({ path: `${SHOTS}/15c-nicht-erkannt.png` });
if (await hinweis.count()) {
  await hinweis.click();
  await page.locator('.fassfotoansicht img').waitFor({ timeout: 5000 }).catch(() => {});
  ok('Namenssuche zeigt das eigene Foto zum Nachschauen', await page.locator('.fassfotoansicht img').isVisible());
  await page.getByRole('button', { name: 'Dein Foto vergrößern' }).click();
  ok('Foto lässt sich vergrößern', await page.locator('.fassfotoansicht.gross').isVisible());
  await page.screenshot({ path: `${SHOTS}/15e-suche-mit-foto.png` });
  await page.getByLabel('Biername oder Brauerei').fill('tripel karm');
  await page.locator('.fasshits button').first().click({ timeout: 15000 });
  ok('Glasfoto bleibt nach der Suche erhalten', (await page.locator('.slots.one .shot img').count()) === 1);
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await page.locator('form.review').waitFor();
  ok('Suche ersetzt den falsch gelesenen Namen', /Tripel Karmeliet/.test(await field('Biername').locator('input').inputValue()), await field('Biername').locator('input').inputValue());
  await page.getByRole('button', { name: 'Verwerfen' }).click();
}
await page.goto(BASE + '#sammlung');
await openScan();
await gallery(['glas-ohne-etikett.jpg']);
await analyse({ keepPopup: true });
await page.getByRole('alertdialog').getByRole('button', { name: /per Namen suchen/ }).click();
ok('Popup-Knopf öffnet die Namenssuche', await page.getByLabel('Biername oder Brauerei').isVisible().catch(() => false));
await page.getByRole('button', { name: 'Schließen' }).first().click();
await page.getByRole('button', { name: /Verwerfen|Entwurf verwerfen/ }).first().click({ timeout: 3000 }).catch(() => undefined);

// ---- Profilbild
await page.goto(BASE + '#profil');
const prof2 = page.getByRole('dialog', { name: 'Mein Bierpass' });
await prof2.waitFor();
const fcp = page.waitForEvent('filechooser');
await prof2.getByRole('button', { name: 'Profilbild hinzufügen' }).first().click();
await (await fcp).setFiles(FX + 'duvel-brugge-front.jpg');
await prof2.getByText('Profilbild gespeichert').waitFor({ timeout: 10000 });
await page.screenshot({ path: `${SHOTS}/14-profilbild.png` });
await prof2.getByRole('button', { name: 'Schließen' }).first().click();
ok('Profilbild erscheint oben im Kopf', (await page.locator('header .avatar img.avatarimg').count()) === 1);
const pbSize = await page.evaluate(() => (localStorage.getItem('malzatlas.profilbild.lokal') || '').length);
ok('Profilbild wird klein gespeichert (< 60 kB)', pbSize > 1000 && pbSize < 60000, String(pbSize));

// ---- Test 8: Breiten, Querformat, lange Namen
await page.goto(BASE + '#sammlung');
await openScan();
await page.getByRole('button', { name: /^Manuell eintragen/ }).click();
await field('Biername').locator('input').fill('Sehr Langer Biername Spezial Doppelbock Barrel Aged Sonderedition Jahrgang 2024 Mit Noch Mehr Worten');
await page.getByRole('button', { name: 'Speichern', exact: true }).click();
await detail().waitFor();
await page.screenshot({ path: `${SHOTS}/10a-langer-name-detail.png` });
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
for (const [w, h] of [[360, 740], [390, 844], [430, 932], [1280, 860], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(`Kein horizontales Überlaufen bei ${w}×${h}`, over <= 0, `${over}px`);
  // Trefferfläche inklusive unsichtbarer Vergrößerung (::before mit negativem Abstand)
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, select')].filter((e) => {
    const r = e.getBoundingClientRect(); const st = getComputedStyle(e); if (!(r.width > 0) || st.visibility === 'hidden' || e.classList.contains('skip') || e.closest('.leaflet-container') || e.classList.contains('half') || e.type === 'checkbox') return false;
    const b = getComputedStyle(e, '::before'); const ext = (v) => Math.max(0, -parseFloat(v) || 0);
    const w = r.width + (b.content !== 'none' && b.position === 'absolute' ? ext(b.left) + ext(b.right) : 0);
    const h = r.height + (b.content !== 'none' && b.position === 'absolute' ? ext(b.top) + ext(b.bottom) : 0);
    return w < 43.5 || h < 43.5;
  }).map((e) => e.getAttribute('aria-label') || e.textContent?.trim().slice(0, 20) || e.tagName));
  ok(`Touchflächen ≥ 44 px bei ${w}`, small.length === 0, small.slice(0, 5).join(', '));
  await page.screenshot({ path: `${SHOTS}/10-breite-${w}x${h}.png` });
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + '#sammlung');
await page.locator('.cardface').first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/11-detail-390.png` });

ok('Keine JavaScript-Fehler', errors.length === 0, errors.slice(0, 3).join(' | '));
writeFileSync(`${SHOTS}/ergebnis.json`, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Prüfungen bestanden`);
await browser.close();
process.exit(failed.length ? 1 : 0);
