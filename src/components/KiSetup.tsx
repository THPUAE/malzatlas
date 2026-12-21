import { useEffect, useRef, useState } from 'react';
import { KI_ANBIETER, getKi, setKi, testKi, type KiConfig } from '../services/analysis';
import { kiInsKonto } from '../services/kiKonto';
import { useStore } from '../store';

const SCHRITTE = [
  'Tippe unten auf „Schlüssel bei Google holen“ und melde dich mit deinem Google-Konto an.',
  'Tippe auf „API-Schlüssel erstellen“ („Create API key“). Falls gefragt, wähle ein beliebiges Projekt oder lass Google eins anlegen.',
  'Kopiere den Schlüssel, füge ihn hier ein und tippe auf „Speichern und testen“.',
];

/** Einrichtung der KI-Unterstützung mit eigenem Schlüssel (nur Webapp). */
export function KiSetup({ focus = false }: { focus?: boolean }) {
  const start = getKi();
  const anbieter = 'gemini' as const;
  const [schluessel, setSchluessel] = useState(start?.schluessel ?? '');
  const [modell, setModell] = useState(start?.modell ?? '');
  const [aktiv, setAktiv] = useState(!!start);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const keyRef = useRef<HTMLInputElement>(null);
  const uid = useStore().session?.user.id ?? null;
  const merken = (k: KiConfig | null) => { setKi(k); void kiInsKonto(k, uid); };
  // Schlüssel aus dem Konto übernommen (nach dem Anmelden): Anzeige aktualisieren
  useEffect(() => {
    const f = () => { const k = getKi(); setAktiv(!!k); setSchluessel(k?.schluessel ?? ''); setModell(k?.modell ?? ''); };
    window.addEventListener('malzatlas-ki', f); return () => window.removeEventListener('malzatlas-ki', f);
  }, []);

  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => { document.getElementById('ki')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); keyRef.current?.focus({ preventScroll: true }); }, 60);
    return () => clearTimeout(t);
  }, [focus]);

  const info = KI_ANBIETER[anbieter];
  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    const k = { anbieter, schluessel: schluessel.trim(), modell: modell.trim() || undefined };
    if (!k.schluessel) { setStatus({ ok: false, text: 'Bitte füge zuerst deinen Schlüssel ein.' }); return; }
    setBusy(true); setStatus({ ok: true, text: 'Verbindung zu Gemini wird getestet. Das kann bis zu einer Minute dauern …' });
    try {
      await testKi(k);
      merken(k); setAktiv(true);
      setStatus({ ok: true, text: 'Funktioniert. Gemini hilft ab jetzt beim Ausfüllen.' });
    } catch (err) {
      const e = err as Error;
      if (e.name === 'AbortError' || /nicht erreichbar|nicht verfügbar|Limit/.test(e.message)) {
        // Kein klares Nein von Google (nur langsam, überlastet oder offline): Schlüssel trotzdem speichern.
        merken(k); setAktiv(true);
        setStatus({ ok: true, text: `${e.name === 'AbortError' ? 'Gemini hat für den Test zu lange gebraucht.' : e.message} Der Schlüssel ist trotzdem gespeichert. Beim nächsten Scan siehst du, ob es klappt.` });
      } else setStatus({ ok: false, text: `${e.message} Der Schlüssel wurde nicht gespeichert.` });
    } finally { setBusy(false); }
  }
  function entfernen() { merken(null); setAktiv(false); setSchluessel(''); setModell(''); setStatus({ ok: true, text: uid ? 'Schlüssel entfernt – auch aus deinem Konto.' : 'Schlüssel von diesem Gerät entfernt.' }); }

  return (
    <div className="kisetup" id="ki">
      <h4>KI-Unterstützung mit Google Gemini</h4>
      <p className="note">Mit Gemini liest Malzatlas die Etikettenfotos noch genauer aus und füllt auch seltene Biere vollständig aus. {uid ? 'Dein Schlüssel wird auf diesem Gerät und privat in deinem Konto gespeichert (nur du kannst ihn lesen), damit er nach dem Anmelden überall da ist.' : 'Dein Schlüssel wird auf diesem Gerät gespeichert; mit Konto auch privat dort, damit er auf allen Geräten da ist.'} Die Fotos gehen ohne GPS- und EXIF-Daten direkt an Google.</p>
      {aktiv && <p className="kistatus ok">{uid ? 'Gemini ist eingerichtet – auf allen Geräten, auf denen du angemeldet bist.' : 'Gemini ist auf diesem Gerät eingerichtet.'}</p>}
      <form onSubmit={speichern}>
        <p className="note">Kostenlos mit deinem Google-Konto, ohne Abo und ohne Kreditkarte. Google erlaubt eine begrenzte Zahl an Analysen pro Tag. In der kostenlosen Stufe darf Google die gesendeten Etikettenfotos zur Verbesserung seiner Dienste verwenden.</p>
        <ol className="note">{SCHRITTE.map((x) => <li key={x}>{x}</li>)}</ol>
        <a className="soft btnlink" href={info.keyUrl} target="_blank" rel="noopener noreferrer">Schlüssel bei Google holen</a>
        <label className="block">Dein Gemini-Schlüssel
          <input ref={keyRef} type="password" value={schluessel} onChange={(e) => setSchluessel(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Schlüssel hier einfügen" />
        </label>
        <details className="kiadv">
          <summary>Erweitert</summary>
          <label className="block">Modell (leer lassen für {info.modell})
            <input value={modell} onChange={(e) => setModell(e.target.value)} placeholder={info.modell} autoCapitalize="off" spellCheck={false} />
          </label>
        </details>
        <div className="actions">
          <p className="note einwilligung">Mit „Speichern und testen“ erlaubst du, dass Malzatlas beim Scannen verkleinerte Etikettenfotos (ohne GPS- und EXIF-Daten) an Google sendet. Du wirst dann nicht bei jedem Scan erneut gefragt. Widerruf jederzeit mit „Schlüssel entfernen“.</p>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Wird getestet …' : 'Speichern und testen'}</button>
          {aktiv && <button type="button" className="soft" onClick={entfernen}>Schlüssel entfernen</button>}
        </div>
        {status && <p className={`kistatus ${status.ok ? 'ok' : 'err'}`} role="status">{status.text}</p>}
      </form>
    </div>
  );
}
