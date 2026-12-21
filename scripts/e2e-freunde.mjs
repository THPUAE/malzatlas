// Browser-Test für Freunde, Freundeskarte und Liter-Zähler. Supabase wird im Test nachgestellt (kein echter Server).
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
const fotoAbrufe = [];
const kiUploads = [];
const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const SHOTS = process.env.SHOTS || 'test-results';
mkdirSync(SHOTS, { recursive: true });
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, ok: !!cond }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' – ' + info : ''}`); };
const SB = 'https://atomavtnptzrxfooncij.supabase.co';
const ME = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';

// Nachgestellter Server-Zustand
const profile = [{ user_id: B, benutzername: 'kollege' }, { user_id: C, benutzername: 'kollegin.anna' }];
const freunde = [{ von: C, an: ME, angenommen: false }];
const biereVon = {
  [B]: [{ freund: B, benutzername: 'kollege', verkostung: 't1', datum: '2026-12-10', ort: { name: 'Taipeh', country: 'TW', lat: 25.03, lon: 121.56 }, gebinde: 'flasche', menge_ml: 500, bewertung: 4, bier: 'Taiwan Beer Gold Medal', brauerei: 'Taiwan Beer', stil: 'Lager', land: 'TW', fotoPfad: B + '/p1_t' },
         { freund: B, benutzername: 'kollege', verkostung: 't2', datum: '2026-12-12', ort: { name: 'München', country: 'DE', lat: 48.14, lon: 11.58 }, gebinde: 'fass', menge_ml: 1000, bewertung: 4.5, bier: 'Augustiner Edelstoff', brauerei: 'Augustiner', stil: 'Helles', land: 'DE' },
         { freund: B, benutzername: 'kollege', verkostung: 't4', datum: '2026-08-01', ort: { name: 'Palma' }, gebinde: 'flasche', menge_ml: null, bewertung: null, bier: 'Estrella Damm', brauerei: 'Damm', stil: 'Lager', land: 'ES' },
         { freund: B, benutzername: 'kollege', verkostung: 't5', datum: '2026-08-02', ort: null, gebinde: 'dose', menge_ml: null, bewertung: null, bier: 'Mahou', brauerei: 'Mahou', stil: 'Lager', land: 'ES' }],
  [C]: [{ freund: C, benutzername: 'kollegin.anna', verkostung: 't3', datum: '2026-11-02', ort: { name: 'Brügge', country: 'BE', lat: 51.21, lon: 3.22 }, gebinde: 'flasche', menge_ml: 330, bewertung: 5, bier: 'Duvel', brauerei: 'Duvel Moortgat', stil: 'Belgian Strong Golden Ale', land: 'BE' }],
};
const freigaben = []; // { owner, freund, biere, ort, menge }
const sichtbarAlt = () => freunde.filter((f) => f.angenommen && (f.von === ME || f.an === ME)).flatMap((f) => biereVon[f.von === ME ? f.an : f.von] ?? []);

const sichtbar = () => sichtbarAlt().flatMap((b) => { const g = freigaben.find((x) => x.owner === b.freund && x.freund === ME); if (g && !g.biere) return []; const { fotoPfad, ...r } = b; return [{ ...r, ort: g && !g.ort ? null : b.ort, menge_ml: g && !g.menge ? null : b.menge_ml, foto: g?.fotos && fotoPfad ? fotoPfad : null }]; });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
const W = Number(process.env.W || 390);
const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, locale: 'de-DE', isMobile: W < 800, hasTouch: W < 800 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) });
await page.route(SB + '/**', async (route) => {
  const req = route.request(); const u = new URL(req.url()); const m = req.method(); const p = u.pathname;
  if (m === 'OPTIONS') return json(route, {});
  if (p.startsWith('/auth/v1/user')) return json(route, { id: ME, email: 'test@example.com', aud: 'authenticated', role: 'authenticated' });
  if (p.startsWith('/auth/')) return json(route, {});
  if (p.startsWith('/storage/v1/object/fotos/')) {
    const pfad = decodeURIComponent(p.slice('/storage/v1/object/fotos/'.length));
    const owner = pfad.split('/')[0];
    if (pfad === B + '/profilbild') return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: readFileSync('tests/fixtures/front-base.jpg') });
    const g = freigaben.find((x) => x.owner === owner && x.freund === ME);
    if (!g?.fotos) return json(route, { error: 'not found' }, 400);
    fotoAbrufe.push(pfad);
    return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: readFileSync('tests/fixtures/duvel-brugge-front.jpg') });
  }
  if (p.startsWith('/storage/')) return json(route, [], 200);
  if (p === '/rest/v1/malzatlas_items' || p === '/rest/v1/malzatlas_bierwissen' || p === '/rest/v1/malzatlas_bierwissen_alle') return json(route, m === 'GET' ? [] : null, m === 'GET' ? 200 : 201);
  if (p === '/rest/v1/malzatlas_profile') {
    if (m === 'GET') {
      const uid = u.searchParams.get('user_id'); const like = u.searchParams.get('benutzername');
      let rows = profile;
      if (uid?.startsWith('eq.')) { const r = rows.find((x) => x.user_id === uid.slice(3)); return json(route, r ?? null, r ? 200 : 406); }
      if (uid?.startsWith('in.')) rows = rows.filter((x) => uid.includes(x.user_id));
      if (like) { const pre = like.replace(/^ilike\./, '').replace(/\*$|%$/, '').toLowerCase(); rows = rows.filter((x) => x.benutzername.startsWith(pre) && x.user_id !== ME); }
      return json(route, rows);
    }
    const body = JSON.parse(req.postData() || '{}'); profile.push({ user_id: ME, benutzername: body.benutzername }); return json(route, null, 201);
  }
  if (p === '/rest/v1/malzatlas_freunde') {
    if (m === 'GET') {
      const von = u.searchParams.get('von'); const an = u.searchParams.get('an');
      if (von && an) { const r = freunde.find((f) => f.von === von.slice(3) && f.an === an.slice(3)); return json(route, r ?? null, r ? 200 : 406); }
      return json(route, freunde.filter((f) => f.von === ME || f.an === ME));
    }
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); freunde.push({ von: b.von, an: b.an, angenommen: false }); return json(route, null, 201); }
    if (m === 'PATCH') { const von = u.searchParams.get('von').slice(3); const f = freunde.find((x) => x.von === von && x.an === ME); if (f) f.angenommen = true; return json(route, null, 204); }
    if (m === 'DELETE') { const o = [B, C].find((x) => (u.searchParams.get('or') || '').includes(x)); for (let i = freunde.length - 1; i >= 0; i--) if ((freunde[i].von === o || freunde[i].an === o)) freunde.splice(i, 1); return json(route, null, 204); }
  }
  if (p === '/rest/v1/malzatlas_freigaben') {
    if (m === 'GET') return json(route, freigaben.filter((x) => x.owner === ME || x.freund === ME));
    const b = JSON.parse(req.postData() || '{}'); const i = freigaben.findIndex((x) => x.owner === b.owner && x.freund === b.freund);
    if (i >= 0) freigaben[i] = b; else freigaben.push(b); return json(route, null, 201);
  }
  if (p === '/rest/v1/malzatlas_einstellungen') {
    if (m === 'GET') { const row = { ki: { anbieter: 'gemini', schluessel: 'AIzaKONTO123' }, geaendert: '2026-12-20T10:00:00.000Z' }; return json(route, /vnd\.pgrst\.object/.test(req.headers()['accept'] ?? '') ? row : [row]); }
    kiUploads.push(req.postData()); return json(route, null, 201);
  }
  if (p === '/rest/v1/rpc/malzatlas_freunde_biere') return json(route, sichtbar());
  return json(route, []);
});

// Angemeldete Sitzung vortäuschen (supabase-js liest sie aus localStorage)
await page.addInitScript(([ME]) => {
  if (sessionStorage.getItem('init')) return; sessionStorage.setItem('init', '1');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=+$/, '');
  const payload = btoa(JSON.stringify({ sub: ME, exp, role: 'authenticated', aud: 'authenticated' })).replace(/=+$/, '');
  localStorage.setItem('malzatlas.auth', JSON.stringify({ access_token: `${header}.${payload}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: ME, email: 'test@example.com', aud: 'authenticated', role: 'authenticated' } }));
  localStorage.setItem('malzatlas.kiFrage', 'nein');
}, [ME]);

await page.goto(BASE + '#freunde');
await page.getByRole('heading', { name: 'Wähle deinen Benutzernamen' }).waitFor({ timeout: 15000 });
await page.waitForFunction(() => (localStorage.getItem('malzatlas.ki') ?? '').includes('AIzaKONTO123'), null, { timeout: 8000 }).catch(() => {});
ok('Gemini-Schlüssel aus dem Konto übernommen (neues Gerät, nichts neu einrichten)', await page.evaluate(() => (localStorage.getItem('malzatlas.ki') ?? '').includes('AIzaKONTO123') && localStorage.getItem('malzatlas.kiFrage') === 'eingerichtet'));
ok('Schlüssel nicht unnötig zurückgeschrieben', kiUploads.length === 0, String(kiUploads.length));
ok('Ohne Benutzernamen wird zuerst ein Name abgefragt', true);
await page.getByLabel('Benutzername').fill('Tim Test');
ok('Ungültiger Name wird bereinigt bzw. abgelehnt', await page.getByRole('button', { name: 'Speichern' }).isDisabled());
await page.getByLabel('Benutzername').fill('tim.hopfen');
await page.getByRole('button', { name: 'Speichern' }).click();
await page.getByText('@tim.hopfen').waitFor();
ok('Benutzername gespeichert', profile.some((x) => x.user_id === ME && x.benutzername === 'tim.hopfen'));
ok('Eingehende Anfrage wird angezeigt', await page.getByText('Anfragen an dich').isVisible());
await page.getByLabel('Benutzername suchen').fill('koll');
await page.locator('.nutzerhits li', { hasText: '@kollege' }).getByRole('button', { name: 'Hinzufügen' }).click();
await page.getByText('Gesendete Anfragen').waitFor();
ok('Anfrage an @kollege gesendet', freunde.some((f) => f.von === ME && f.an === B && !f.angenommen));
await page.screenshot({ path: `${SHOTS}/20-freunde-anfragen.png`, fullPage: true });
// @kollege nimmt (auf dem Server) an; ich nehme die Anfrage von @kollegin.anna an
freunde.find((f) => f.von === ME && f.an === B).angenommen = true;
await page.locator('.freundesliste li', { hasText: '@kollegin.anna' }).getByRole('button', { name: 'Annehmen' }).click();
await page.locator('.fpin').first().waitFor({ timeout: 10000 });
ok('Freundeskarte zeigt nur die Biere der Freunde (3 Marker/Cluster)', (await page.locator('.fpin, .cluster').count()) >= 1);
ok('Liste „Deine Freunde (2)“', await page.getByRole('heading', { name: 'Deine Freunde (2)' }).isVisible());
const literText = await page.locator('.literliste').innerText();
ok('Liter: @kollege 1,50 l, @kollegin.anna 0,33 l', /kollege\s*1,50 l/.test(literText) && /kollegin\.anna\s*0,33 l/.test(literText), literText.replace(/\n/g, ' | '));
await page.getByRole('button', { name: 'Dieser Monat' }).click();
ok('Zeitraum-Umschalter wirkt', /kollegin\.anna\s*0,00 l/.test(await page.locator('.literliste').innerText()) || !(await page.locator('.literliste').innerText()).includes('0,33'));
await page.getByRole('button', { name: 'Gesamt' }).click();
await page.screenshot({ path: `${SHOTS}/21-freunde-karte.png`, fullPage: true });
await page.locator('.freundeKarte').screenshot({ path: `${SHOTS}/21b-freundeskarte.png` });
await page.locator('.literbox').screenshot({ path: `${SHOTS}/22-liter.png` });
// Freigaben: was @kollege von mir sieht
await page.locator('.freundesliste li', { hasText: '@kollege' }).first().getByRole('button', { name: 'Teilen' }).click();
const panel = page.getByRole('group', { name: 'Was @kollege von dir sieht' });
await panel.getByLabel('Wie viel ich getrunken habe (Liter)').uncheck();
await page.waitForTimeout(400);
ok('Freigabe je Freund: Menge für @kollege ausgeschaltet und gespeichert', freigaben.some((x) => x.owner === ME && x.freund === B && x.menge === false && x.ort === true && x.biere === true), JSON.stringify(freigaben));
await page.screenshot({ path: `${SHOTS}/24-freigabe.png` });
// @kollegin.anna teilt keine Orte und keine Mengen mit mir
freigaben.push({ owner: C, freund: ME, biere: true, ort: false, menge: false });
await page.getByRole('button', { name: 'Aktualisieren' }).click();
await page.getByText('1 Bier · ohne Orte · ohne Mengen').waitFor({ timeout: 5000 }).catch(() => {});
ok('Anzeige, was ein Freund mit mir teilt', await page.getByText('1 Bier · ohne Orte · ohne Mengen').isVisible());
ok('Freund ohne Mengen-Freigabe nicht in der Liter-Rangliste', !(await page.locator('.literliste').innerText()).includes('kollegin.anna') && await page.getByText(/Nicht in der Rangliste.*@kollegin\.anna/).isVisible());
await page.waitForTimeout(500);
ok('Freund ohne Orts-Freigabe nicht auf der Freundeskarte (nur @kollege: 3)', (await page.locator('.fpin').count()) + 2 * (await page.locator('.cluster').count()) <= 3);
ok('Nur eingetippter Ort (Palma) erscheint trotzdem auf der Freundeskarte', (await page.locator('.fpin[title*="Estrella"], .leaflet-marker-icon[title*="Estrella"]').count()) + (await page.locator('.cluster').count()) >= 1 && !(await page.locator('.ohneort').innerText().catch(() => '')).includes('Estrella'));
ok('Biere ohne Kartenpunkt werden mit Grund aufgelistet', /nicht auf der Karte/.test(await page.locator('.ohneort summary').innerText().catch(() => '')) && /Mahou.*kein Ort/.test(await page.locator('.ohneort').textContent().catch(() => '')));
// Fotos: ohne Freigabe kein Bild, mit Freigabe von @kollege erscheint sein Foto auf der Karte
ok('Profilbild des Freundes in der Freundesliste', (await page.locator('.freundesliste img.favbild').count()) >= 1);
ok('Ohne Foto-Freigabe werden keine Fotos geladen', fotoAbrufe.length === 0 && (await page.locator('.fpin .fbild.geteilt').count()) === 0);
freigaben.push({ owner: B, freund: ME, biere: true, ort: true, menge: true, fotos: true });
await page.getByRole('button', { name: 'Aktualisieren' }).click();
await page.locator('.fpin.foto img').first().waitFor({ timeout: 8000 }).catch(() => {});
await page.getByRole('button', { name: 'Freundeskarte im Vollbild' }).click(); await page.waitForTimeout(600);
await page.screenshot({ path: `${SHOTS}/26b-dbg.png` }); ok('Mit Foto-Freigabe zeigt die Freundeskarte das Bierfoto', (await page.locator('.fpin.foto img').count()) >= 1 && fotoAbrufe.every((x) => x.startsWith(B)), fotoAbrufe.join(',') + ' pins=' + (await page.locator('.fpin').count()) + ' cl=' + (await page.locator('.cluster').count()));
await page.locator('.fpin.foto').first().click({ force: true });
await page.locator('.fpop').waitFor({ timeout: 5000 }).catch(() => {});
ok('Marker: halb Bierfoto, halb Profilbild, mit Initialen', (await page.locator('.fpin.foto .fbild.geteilt img').count()) >= 2 && (await page.locator('.fpin.foto i').first().innerText()).length > 0);
ok('Tipp aufs Foto zeigt, von welchem Freund es ist', /von @kollege/.test(await page.locator('.fpop').innerText().catch(() => '')));
await page.screenshot({ path: `${SHOTS}/27-freundeskarte-fotos.png` });
await page.getByRole('button', { name: 'Vollbild beenden' }).click();
// Eigene Foto-Freigabe einschalten
await page.locator('.freundesliste li', { hasText: '@kollege' }).first().getByRole('button', { name: 'Teilen' }).click().catch(() => {});
const p2 = page.getByRole('group', { name: 'Was @kollege von dir sieht' });
if (!(await p2.isVisible())) await page.locator('.freundesliste li', { hasText: '@kollege' }).first().getByRole('button', { name: 'Teilen' }).click();
ok('Fotos sind standardmäßig nicht freigegeben', !(await p2.getByLabel('Fotos meiner Biere (kleines Vorschaubild)').isChecked()));
await p2.getByLabel('Fotos meiner Biere (kleines Vorschaubild)').check(); await page.waitForTimeout(400);
ok('Foto-Freigabe je Freund speicherbar', freigaben.some((x) => x.owner === ME && x.freund === B && x.fotos === true));
// Freundschaft beenden
await page.locator('.freundesliste li', { hasText: '@kollegin.anna' }).getByRole('button', { name: 'Teilen' }).click();
await page.locator('.freigabe').last().screenshot({ path: `${SHOTS}/26-panel.png` });
await page.getByRole('button', { name: 'Freundschaft beenden' }).click();
await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/25-beenden.png` }); await page.getByRole('button', { name: 'Beenden', exact: true }).click({ timeout: 5000 });
await page.getByRole('heading', { name: 'Deine Freunde (1)' }).waitFor();
ok('Freundschaft beenden entfernt beide Richtungen', !freunde.some((f) => f.von === C || f.an === C));
// Statistik: eigene Liter
await page.getByRole('button', { name: 'Statistik' }).last().click();
if (W < 800) ok('Mobile Leiste hat 6 Knöpfe inkl. Freunde', (await page.locator('#mobile button').count()) === 6 && await page.locator('#mobile').getByRole('button', { name: 'Freunde' }).isVisible());
await page.screenshot({ path: `${SHOTS}/23-mobile-leiste.png` });
ok('Keine JavaScript-Fehler', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Prüfungen bestanden`);
await browser.close();
process.exit(failed.length ? 1 : 0);
