// Browser-Test für den Live-Barcode-Scanner. Die Kamera wird durch ein Canvas-Video mit einem Barcode-Bild ersetzt.
// Aufruf: node scripts/e2e-barcode.mjs <bild-mit-bekanntem-code.png> <bild-mit-unbekanntem-code.png>
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const SHOTS = process.env.SHOTS || 'test-results'; mkdirSync(SHOTS, { recursive: true });
const [bild1, bild2] = process.argv.slice(2);
const res = []; const ok = (n, c, i = '') => { res.push(!!c); console.log(`${c ? '✓' : '✗'} ${n}${i ? ' – ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', isMobile: true, hasTouch: true, geolocation: { latitude: 51.9607, longitude: 7.6261, accuracy: 30 }, permissions: ['geolocation'] });
await ctx.addInitScript(() => {
  localStorage.setItem('malzatlas.kontoFrage', 'spaeter');
  window.__kamera = { bild: null, verweigert: false };
  navigator.mediaDevices.getUserMedia = async () => {
    if (window.__kamera.verweigert) throw new DOMException('nein', 'NotAllowedError');
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d');
    const im = new Image(); im.src = window.__kamera.bild; await im.decode();
    const draw = () => { g.drawImage(im, 0, 0, 1280, 720); requestAnimationFrame(draw); }; draw();
    return c.captureStream(15);
  };
});
const adrUrls = [];
await ctx.route('https://nominatim.openstreetmap.org/**', (r) => { adrUrls.push(r.request().url()); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ name: 'Pinkus Müller', type: 'pub', address: { road: 'Kreuzstraße', house_number: '4', city: 'Münster' } }) }); });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
await page.goto(BASE);
const konto = page.getByRole('button', { name: 'Erstmal ohne Konto weiter' });
await konto.click({ timeout: 8000 }).catch(() => {});
await page.getByRole('button', { name: 'Bier scannen' }).first().click();
await page.getByRole('button', { name: 'Nein danke, nicht mehr fragen' }).click({ timeout: 4000 }).catch(() => {});
await page.evaluate((u) => { window.__kamera.bild = u; }, dataUrl(bild1));
await page.getByRole('dialog').first().waitFor({ timeout: 8000 }).catch(() => {}); await page.screenshot({ path: `${SHOTS}/bc-00.png` });
await page.getByRole('button', { name: /Barcode scannen/ }).first().click();
await page.getByRole('dialog', { name: 'Barcode scannen' }).waitFor({ timeout: 3000 }).catch(() => {}); // kann schon wieder zu sein
await page.screenshot({ path: `${SHOTS}/bc-01-scanner.png` });
await page.locator('form.review').waitFor({ timeout: 20000 }).catch(() => {});
await page.getByText(/aus der Bierdatenbank/).waitFor({ timeout: 15000 }).catch(() => {});
const name = await page.getByRole('group', { name: 'Biername', exact: true }).locator('input').inputValue().catch(() => '');
ok('Startbildschirm: Barcode live gescannt, Bier aus der Bierdatenbank übernommen', /Augustiner Edelstoff/.test(name), name);
ok('Hinweis nennt Quelle', await page.getByText('„Augustiner Edelstoff“ aus der Bierdatenbank (Open Food Facts) übernommen – bitte kurz prüfen.').isVisible().catch(() => false));
ok('Scanner nach dem Treffer geschlossen (Kamera aus)', (await page.getByRole('dialog', { name: 'Barcode scannen' }).count()) === 0);
await page.waitForFunction(() => document.querySelector('#drinkplace')?.value === 'Münster', null, { timeout: 8000 }).catch(() => {});
ok('Ohne Foto: Ort per Standort (nur Stadt) übernommen', (await page.locator('#drinkplace').inputValue()) === 'Münster', await page.locator('#drinkplace').inputValue());
await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Kreuzstraße 4'), null, { timeout: 8000 }).catch(() => {});
const adr = await page.getByRole('group', { name: 'Straße und Hausnummer (optional)', exact: true }).locator('input').inputValue().catch(() => '');
ok('Straße und Hausnummer automatisch (OpenStreetMap), nur Koordinaten gesendet', adr === 'Kreuzstraße 4' && adrUrls.length === 1 && /lat=51\.96\d*&lon=7\.62\d*&zoom=18/.test(adrUrls[0]) && !/4105250024335|Augustiner/.test(adrUrls[0]), adr + ' ' + adrUrls.join(','));
ok('Quellenangabe OpenStreetMap sichtbar', await page.getByText('Adressdaten © OpenStreetMap-Mitwirkende – bitte prüfen.').isVisible().catch(() => false));
const heute = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
ok('Ohne Foto: Datum des Scans eingetragen', (await page.getByLabel('Datum wählen').inputValue().catch(() => '')) === heute);
const fc = page.waitForEvent('filechooser');
await page.getByRole('group', { name: 'Foto hinzufügen' }).getByRole('button', { name: 'Galerie' }).click();
await (await fc).setFiles('tests/fixtures/front-base.jpg');
await page.locator('.review-photos img').first().waitFor({ timeout: 10000 }).catch(() => {});
ok('Nach dem Barcode-Scan lässt sich ein Foto hinzufügen', (await page.locator('.review-photos img').count()) >= 1 && /Augustiner Edelstoff/.test(await page.getByRole('group', { name: 'Biername', exact: true }).locator('input').inputValue()));
await page.screenshot({ path: `${SHOTS}/bc-02-uebernommen.png` });
// Unbekannter Code beim Prüfen
await page.evaluate((u) => { window.__kamera.bild = u; }, dataUrl(bild2));
await page.getByRole('button', { name: 'Barcode erneut scannen' }).click();
await page.getByText(/in keiner Datenbank gefunden/).waitFor({ timeout: 20000 }).catch(() => {});
ok('Unbekannter Code: ehrlicher Hinweis', await page.getByText('Barcode 4000000000013 gelesen, aber in keiner Datenbank gefunden.', { exact: false }).isVisible().catch(() => false));
// Kamera verweigert
await page.evaluate(() => { window.__kamera.verweigert = true; });
await page.getByRole('button', { name: 'Barcode erneut scannen' }).click();
await page.getByRole('alert').filter({ hasText: 'Kein Kamerazugriff' }).waitFor({ timeout: 5000 }).catch(() => {});
ok('Kamera verweigert: Erklärung statt leerem Bild', await page.getByRole('alert').filter({ hasText: 'Kein Kamerazugriff' }).isVisible().catch(() => false));
await page.getByRole('button', { name: 'Abbrechen' }).click();
ok('Abbrechen schließt nur den Scanner', (await page.getByRole('dialog', { name: 'Barcode scannen' }).count()) === 0 && await page.locator('form.review').isVisible());
ok('Keine JavaScript-Fehler', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${res.filter(Boolean).length}/${res.length} Prüfungen bestanden`);
process.exit(res.every(Boolean) ? 0 : 1);
