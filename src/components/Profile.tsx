import { useRef, useState } from 'react';
import { useStore } from '../store';
import { makeBackup, planImport, tastingsCsv } from '../lib/backup';
import { blobToDataUrl, dataUrlToBlob } from '../lib/image';
import { isArtifact, saveFile } from '../services/platform';
import { offAvailable, offEnabled, setOffEnabled } from '../services/catalog';
import { adresseAn, adresseVerfuegbar, setAdresseAn } from '../services/adresse';
import { ocrAvailable, ocrEnabled, setOcrEnabled } from '../services/ocr';
import { todayLocal } from '../lib/dates';
import { Icon } from './ui';
import { CATALOG } from '../data/catalog';
import { useAccount } from '../services/account';
import { cloudConfigured } from '../services/cloud';
import { CloudAccount } from './CloudAccount';
import { KiSetup } from './KiSetup';
import { useProfilbild } from '../services/avatar';
import { setTeilen, teilenAn } from '../services/gemeinschaft';

export function Profile({ onDone, focusKi = false }: { onDone?(): void; focusKi?: boolean }) {
  const s = useStore();
  const account = useAccount();
  const inClaude = s.ownKind === 'claude';
  const [msg, setMsg] = useState('');
  const [copyText, setCopyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(offEnabled());
  const [ocr, setOcr] = useState(ocrEnabled());
  const [adr, setAdr] = useState(adresseAn());
  const [consent, setConsent] = useState(() => { try { return localStorage.getItem('malzatlas.aiConsent') ?? ''; } catch { return ''; } });
  const importRef = useRef<HTMLInputElement>(null);

  async function exportJson() {
    setBusy(true); setMsg('Sicherung wird erstellt …');
    try {
      const photos: Record<string, string> = {};
      for (const t of s.tastings) for (const p of [t.photos.front, t.photos.back]) {
        if (!p) continue;
        for (const id of [p.id, p.id + ':t']) { const b = await s.getPhoto(id); if (b) photos[id] = await blobToDataUrl(b); }
      }
      const json = JSON.stringify(makeBackup(s.beers, s.tastings, photos));
      const r = await saveFile(`malzatlas-sicherung-${todayLocal()}.json`, json, 'application/json');
      if (r === 'ok') setMsg(`Sicherung mit ${s.beers.length} Bieren, ${s.tastings.length} Verkostungen und ${Object.keys(photos).length / 2} Fotos erstellt.`);
      else { setCopyText(json); setMsg(r === 'abgelehnt' ? 'Download abgelehnt. Du kannst die Sicherung unten kopieren.' : 'Download ist hier nicht verfügbar. Kopiere die Sicherung unten und speichere sie als .json-Datei.'); }
    } catch (e) { setMsg(`Sicherung fehlgeschlagen: ${(e as Error).message}`); }
    setBusy(false);
  }
  async function exportCsv() {
    const csv = tastingsCsv(s.beers, s.tastings);
    const r = await saveFile(`malzatlas-verkostungen-${todayLocal()}.csv`, csv, 'text/csv;charset=utf-8');
    if (r !== 'ok') { setCopyText(csv); setMsg('Download nicht möglich – CSV unten kopieren.'); } else setMsg('CSV exportiert.');
  }
  async function importFile(file?: File) {
    if (!file) return;
    setBusy(true); setMsg('Sicherung wird geprüft …');
    try {
      const raw = JSON.parse(await file.text());
      const plan = planImport(raw, { beerIds: new Set(s.beers.map((b) => b.id)), tastingIds: new Set(s.tastings.map((t) => t.id)) });
      if (plan.errors.length && !plan.beers.length && !plan.tastings.length) { setMsg(plan.errors.join(' ')); setBusy(false); return; }
      for (const [id, url] of Object.entries(plan.photos)) await s.putPhoto(id, await dataUrlToBlob(url));
      for (const b of plan.beers) await s.saveBeer(b);
      for (const t of plan.tastings) await s.saveTasting(t);
      setMsg(`Importiert: ${plan.beers.length} Biere, ${plan.tastings.length} Verkostungen. Bereits vorhanden und unverändert: ${plan.skipped}. ${plan.errors.join(' ')}`);
    } catch (e) { setMsg(`Import fehlgeschlagen: ${(e as Error).message}. Es wurde nichts verändert.`); }
    setBusy(false);
  }

  return (
    <div className="profile">
      <div className="choice">
        {s.sampleMode ? (
          <>
            <h3>Beispieldaten aktiv</h3>
            <p>Du siehst zwölf Beispielverkostungen. Sie werden nie mit deinen Daten vermischt. Sobald du ein eigenes Bier scannst, wechselt die Ansicht zu deiner Sammlung.</p>
            <button type="button" className="primary" onClick={() => { s.setSampleMode(false); onDone?.(); }}>Eigene Sammlung öffnen</button>
          </>
        ) : (
          <>
            <h3>Deine Sammlung</h3>
            <p>{s.tastings.length ? `${s.beers.length} ${s.beers.length === 1 ? 'Bier' : 'Biere'} und ${s.tastings.length} ${s.tastings.length === 1 ? 'Verkostung' : 'Verkostungen'}.` : 'Noch leer.'} Die Beispielansicht zeigt zwölf erfundene Verkostungen, getrennt von deinen Daten.</p>
            <button type="button" className="soft" onClick={() => { s.setSampleMode(true); onDone?.(); }}>Beispieldaten ansehen</button>
          </>
        )}
      </div>

      <section className="section account">
        <h3>Konto</h3>
        <ProfilbildWahl />
        {inClaude ? (
          <p>{account?.name ? <>Angemeldet als <b>{account.name}</b>. </> : 'Mit deinem Claude-Konto angemeldet. '}Dein Bierpass gehört nur diesem Konto: Wer den Link öffnet, sieht mit seinem eigenen Claude-Konto seinen eigenen, leeren Bierpass – nie deinen. Auf jedem Gerät, auf dem du mit diesem Konto angemeldet bist, siehst du dieselbe Sammlung.</p>
        ) : isArtifact ? (
          <p>Dein Claude-Konto wird hier nicht für die Speicherung freigegeben. Dein Bierpass liegt deshalb nur in diesem Browser auf diesem Gerät, getrennt von allen anderen. Mit Exportieren und Importieren nimmst du ihn auf ein anderes Gerät mit.</p>
        ) : cloudConfigured() ? (
          <>
            <CloudAccount />
            <TeilenSchalter />
          </>
        ) : (
          <p>Dein Bierpass liegt in diesem Browser auf diesem Gerät. Jede Person, die die App auf ihrem eigenen Gerät öffnet, hat ihren eigenen Bierpass.</p>
        )}
      </section>

      <section className="section">
        <h3>{inClaude ? 'Daten in deinem Claude-Konto' : s.ownKind === 'cloud' ? 'Sicherung' : 'Lokale Daten'}</h3>
        <p>{s.sampleMode ? 'Beispielansicht aktiv – deine eigenen Daten sind ausgeblendet, aber unverändert.' : inClaude ? 'Deine Einträge und Fotos liegen privat in deinem Claude-Konto. Sichere sie regelmäßig als Datei.' : s.ownKind === 'cloud' ? 'Deine Einträge liegen in deinem Konto und auf diesem Gerät. Eine zusätzliche Sicherung als Datei schadet trotzdem nicht.' : 'Deine Einträge und Fotos bleiben in diesem Browser auf diesem Gerät. Sie gehen beim Löschen der Websitedaten verloren. Sichere sie regelmäßig als Datei.'}</p>
        <div className="actions">
          <button type="button" className="soft" disabled={busy || s.sampleMode} onClick={exportJson}><Icon name="download" size={18} /> Exportieren</button>
          <button type="button" className="soft" disabled={busy || s.sampleMode} onClick={() => importRef.current?.click()}><Icon name="upload" size={18} /> Importieren</button>
          <button type="button" className="soft" disabled={busy || s.sampleMode} onClick={exportCsv}>CSV</button>
        </div>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
        <p className="note">Exportieren erstellt eine JSON-Sicherung mit Fotos. Der Import fügt nur neue Einträge hinzu und überschreibt nichts.</p>
        {msg && <p role="status" className="readinfo">{msg}</p>}
        {copyText && (
          <div className="copybox">
            <textarea readOnly value={copyText.length > 200000 ? copyText.slice(0, 200000) + '\n… (gekürzt angezeigt, „Kopieren“ kopiert alles)' : copyText} rows={4} />
            <button type="button" className="soft" onClick={() => navigator.clipboard?.writeText(copyText).then(() => setMsg('In die Zwischenablage kopiert.'), () => setMsg('Kopieren wurde blockiert. Markiere den Text und kopiere ihn manuell.'))}>Kopieren</button>
          </div>
        )}
      </section>

      <section className="section">
        <h3>Etiketten lesen</h3>
        <p>{isArtifact ? 'In Claude liest die Claude-Bildanalyse deine Etiketten (nach Freigabe, ohne GPS- und EXIF-Daten).' : 'Die Texterkennung läuft direkt auf diesem Gerät. Danach gleicht Malzatlas Namen, Brauerei und Stil mit deiner Sammlung und dem eingebauten Katalog ab, korrigiert Lesefehler und ergänzt bekannte Angaben.'}</p>
        {ocrAvailable() && <label className="switch"><input type="checkbox" checked={ocr} onChange={(e) => { setOcr(e.target.checked); setOcrEnabled(e.target.checked); }} /> Texterkennung auf dem Gerät</label>}
        {offAvailable() && <label className="switch"><input type="checkbox" checked={off} onChange={(e) => { setOff(e.target.checked); setOffEnabled(e.target.checked); }} /> Barcode bei Open Food Facts nachschlagen (sendet nur die Nummer, standardmäßig an)</label>}
        {adresseVerfuegbar() && <label className="switch"><input type="checkbox" checked={adr} onChange={(e) => { setAdr(e.target.checked); setAdresseAn(e.target.checked); }} /> Straße und Hausnummer bei OpenStreetMap ermitteln (sendet nur die Koordinaten, standardmäßig an)</label>}
        <p className="note">{isArtifact ? "Claude-Freigabe" : "KI-Freigabe"}: <strong>{consent === 'always' ? 'immer erlaubt' : 'jedes Mal fragen'}</strong> {consent === 'always' && <button type="button" className="linkbtn" onClick={() => { try { localStorage.removeItem('malzatlas.aiConsent'); } catch { /* */ } setConsent(''); }}>Zurücksetzen</button>}</p>
        {!isArtifact && (
          <KiSetup focus={focusKi} />
        )}
      </section>

      <section className="section">
        <h3>Auf dem Smartphone</h3>
        {isArtifact ? (
          <ol className="steps">
            <li>Öffne den Link zum Malzatlas im Handy-Browser (Safari oder Chrome) und melde dich einmal bei Claude an.</li>
            <li>iPhone: Teilen-Symbol › „Zum Home-Bildschirm“. Android (Chrome): Menü ⋮ › „Zum Startbildschirm hinzufügen“.</li>
            <li>Ab dann öffnet ein Tipp auf das Symbol deinen Bierpass direkt – du bleibst im Browser angemeldet.</li>
          </ol>
        ) : (
          <p>Öffne die Webapp im Browser. Wähle auf dem iPhone im Teilen-Menü „Zum Home-Bildschirm“ oder in Chrome auf Android „Zum Startbildschirm hinzufügen“. Sie startet dann wie eine App, im Vollbild und auch offline.</p>
        )}
      </section>

      <p className="note center"><a href="#datenschutz">Datenschutzhinweise</a></p>
      <details>
        <summary>Daten und Bildnachweise</summary>
        <p>Ortsdaten: GeoNames (CC BY 4.0). Länderumrisse: Natural Earth (gemeinfrei). Stilnamen: BJCP 2021. Flaggen: flag-icons (MIT). Schriften: Fraunces und DM Sans (SIL OFL). Texterkennung: Tesseract (Apache 2.0). Bierdatenbank: © Open-Food-Facts-Mitwirkende, Open Database License (ODbL), ergänzt um Wikidata (CC0) – rund 27.000 Biere, dazu die gemeinsame Bierdatenbank der Malzatlas-Konten. Die Angaben pflegen Freiwillige und gelten deshalb nur als Vorschlag.</p>
        <p>Die Produktbilder der Beispielbiere stammen von den jeweiligen Marken. Katalogangaben können je nach Land und Abfüllung variieren; die Herkunft meint den Markenursprung. Bei den Beispielen sind Reiseorte, Bewertungen und Notizen erfunden.</p>
        <div className="links">{CATALOG.filter((c) => c.src).map((c) => <a key={c.name} href={c.src} target="_blank" rel="noreferrer">{c.name}</a>)}</div>
      </details>
    </div>
  );
}

function ProfilbildWahl() {
  const pb = useProfilbild();
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function waehlen(f?: File) {
    if (!f) return;
    setBusy(true); setMsg('');
    try { await pb.setzen(f); setMsg(pb.imKonto ? 'Profilbild gespeichert – es erscheint auf allen Geräten mit diesem Konto.' : 'Profilbild gespeichert.'); }
    catch (e) { setMsg((e as Error).message || 'Das Bild konnte nicht gelesen werden.'); }
    finally { setBusy(false); }
  }
  return (
    <div className="profilbild">
      <button type="button" className="pbild" onClick={() => ref.current?.click()} aria-label={pb.url ? 'Profilbild ändern' : 'Profilbild hinzufügen'} disabled={busy}>
        {pb.url ? <img src={pb.url} alt="" /> : <Icon name="user" size={30} />}
        <span className="pbadge" aria-hidden="true"><Icon name="camera" size={14} /></span>
      </button>
      <div>
        <button type="button" className="linkbtn" onClick={() => ref.current?.click()} disabled={busy}>{busy ? 'Wird gespeichert …' : pb.url ? 'Profilbild ändern' : 'Profilbild hinzufügen'}</button>
        {pb.url && !busy && <button type="button" className="linkbtn" onClick={() => { void pb.entfernen(); setMsg('Profilbild entfernt.'); }}>Entfernen</button>}
        {msg && <p className="note" role="status">{msg}</p>}
      </div>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { void waehlen(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

function TeilenSchalter() {
  const [an, setAn] = useState(teilenAn());
  return (
    <div className="teilen">
      <label className="switch"><input type="checkbox" checked={an} onChange={(e) => { setAn(e.target.checked); setTeilen(e.target.checked); }} /> Bierangaben mit allen teilen (gemeinsame Bierdatenbank)</label>
      <p className="note">Wenn du mit Konto ein Bier speicherst, gehen nur Name, Brauerei, Stil, Alkohol, Land und Barcode in die gemeinsame Bierdatenbank. Bewertungen, Orte, Daten, Fotos und Notizen bleiben privat, und niemand sieht, wer ein Bier eingetragen hat. So werden die Vorschläge für alle mit der Zeit vollständiger.</p>
    </div>
  );
}
