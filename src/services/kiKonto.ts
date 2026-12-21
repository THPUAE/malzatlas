// Gemini-Schlüssel zusätzlich privat im eigenen Konto (Tabelle malzatlas_einstellungen, nur für die eigene Person lesbar).
// Abgleich nach Zeitstempel: Die zuletzt geänderte Seite gewinnt – auch beim Entfernen (ki = null).
import { client } from './cloud';
import { getKi, setKi, type KiConfig } from './analysis';

const ZEIT = 'malzatlas.kiZeit';
const lokaleZeit = () => { try { return localStorage.getItem(ZEIT) ?? ''; } catch { return ''; } };
const merkeZeit = (t: string) => { try { localStorage.setItem(ZEIT, t); } catch { /* */ } };
let fehlt = false; // Tabelle noch nicht angelegt: still weiter nur auf dem Gerät

/** Beim Speichern oder Entfernen im Profil aufrufen. */
export async function kiInsKonto(v: KiConfig | null, uid: string | null): Promise<void> {
  const t = new Date().toISOString(); merkeZeit(t);
  if (!uid || fehlt) return;
  try {
    const c = await client();
    const { error } = await c.from('malzatlas_einstellungen').upsert({ user_id: uid, ki: v ? { anbieter: v.anbieter, schluessel: v.schluessel.trim(), modell: v.modell || undefined } : null, geaendert: t });
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) fehlt = true;
  } catch { /* offline – beim nächsten Anmelden erneut */ }
}

/** Nach dem Anmelden: Konto und Gerät abgleichen. Gibt true zurück, wenn sich der Schlüssel auf dem Gerät geändert hat. */
export async function kiAbgleichen(uid: string): Promise<boolean> {
  if (fehlt) return false;
  try {
    const c = await client();
    const { data, error } = await c.from('malzatlas_einstellungen').select('ki, geaendert').eq('user_id', uid).maybeSingle();
    if (error) { if (error.code === '42P01' || error.code === 'PGRST205') fehlt = true; return false; }
    const lokal = getKi(); const lz = lokaleZeit();
    const serverKi = (data?.ki ?? null) as KiConfig | null;
    const serverNeuer = !!data && (!lz || data.geaendert > lz);
    if (data && (serverNeuer || !lokal)) {
      const gleich = (serverKi?.schluessel ?? '') === (lokal?.schluessel ?? '') && (serverKi?.modell ?? '') === (lokal?.modell ?? '');
      if (!serverKi && lokal && !serverNeuer) { await kiInsKonto(lokal, uid); return false; }
      if (gleich) return false;
      setKi(serverKi && serverKi.anbieter === 'gemini' && typeof serverKi.schluessel === 'string' ? serverKi : null);
      merkeZeit(data.geaendert);
      return true;
    }
    if (lokal && (!data || !serverNeuer)) await kiInsKonto(lokal, uid); // Gerät hat den neueren Stand
    return false;
  } catch { return false; }
}
