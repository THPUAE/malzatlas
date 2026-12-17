// Konto-Bereich der Webapp: Registrieren, Anmelden, Abmelden und Stand der Synchronisierung.
import { useState } from 'react';
import { useStore } from '../store';
import { resetPassword, signIn, signOut, signUp, updatePassword } from '../services/cloud';
import { Icon } from './ui';

const since = (iso?: string) => {
  if (!iso) return 'noch nicht';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
};

export function CloudAccount({ startMode = 'login', intro = true }: { startMode?: 'login' | 'neu'; intro?: boolean } = {}) {
  const s = useStore();
  const [mode, setMode] = useState<'login' | 'neu'>(startMode);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (f: () => Promise<{ ok: boolean; text: string }>) => { setBusy(true); setNote(null); try { setNote(await f()); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } setBusy(false); };

  if (s.session) {
    const st = s.sync;
    return (
      <div className="cloud">
        <p>Angemeldet als <b>{s.session.user.email}</b>. Deine Biere und Fotos werden mit deinem Konto abgeglichen und erscheinen auf jedem Gerät, auf dem du dich anmeldest. Ohne Internet speichert die App weiter auf dem Gerät und lädt später hoch.</p>
        <p className="syncline" role="status">
          <Icon name="refresh" size={16} />
          {st?.busy ? 'Wird abgeglichen …' : st?.error ? st.error : st?.pending ? `${st.pending} Änderung${st.pending > 1 ? 'en warten' : ' wartet'} auf Upload` : `Abgeglichen ${since(st?.lastSync)}`}
        </p>
        <div className="actions">
          <button type="button" className="soft" disabled={st?.busy} onClick={() => s.syncNow()}>Jetzt abgleichen</button>
          <button type="button" className="soft" onClick={() => { void signOut(); }}>Abmelden</button>
        </div>
        <details className="pwchange">
          <summary>Passwort ändern</summary>
          <form onSubmit={(e) => { e.preventDefault(); void run(() => updatePassword(newPw)); }}>
            <label className="field"><span>Neues Passwort</span><input type="password" autoComplete="new-password" minLength={6} required value={newPw} onChange={(e) => setNewPw(e.target.value)} /></label>
            <button type="submit" className="soft" disabled={busy}>Speichern</button>
          </form>
        </details>
        {note && <p className={note.ok ? 'ok' : 'warn'} role="status">{note.text}</p>}
      </div>
    );
  }
  return (
    <div className="cloud">
      {intro && <p>Mit einem kostenlosen Malzatlas-Konto siehst du deinen Bierpass auf all deinen Geräten. Ohne Konto bleibt er nur in diesem Browser. Beim ersten Anmelden auf diesem Gerät werden deine bisherigen Einträge ins Konto übernommen.</p>}
      <div className="seg" role="tablist" aria-label="Konto">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setNote(null); }}>Anmelden</button>
        <button type="button" role="tab" aria-selected={mode === 'neu'} onClick={() => { setMode('neu'); setNote(null); }}>Konto erstellen</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void run(() => (mode === 'login' ? signIn(email.trim(), pw) : signUp(email.trim(), pw))); }}>
        <label className="field"><span>E-Mail</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span>Passwort{mode === 'neu' ? ' (mind. 6 Zeichen)' : ''}</span><input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Bitte warten …' : mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</button>
          {mode === 'neu' && <p className="note dshinweis">Wie deine Daten verarbeitet werden, steht in den <a href="#datenschutz">Datenschutzhinweisen</a>.</p>}
          {mode === 'login' && <button type="button" className="linkish" disabled={busy || !email.includes('@')} onClick={() => void run(() => resetPassword(email.trim()))}>Passwort vergessen?</button>}
        </div>
      </form>
      {note && <p className={note.ok ? 'ok' : 'warn'} role="status">{note.text}</p>}
    </div>
  );
}
