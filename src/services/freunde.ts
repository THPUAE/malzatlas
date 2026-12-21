// Freunde: Benutzernamen, Anfragen und die Verkostungen angenommener Freunde (Supabase, siehe supabase/freunde.sql).
// Freunde sehen nur ausgewählte Felder (Bier, Stil, Land, Datum, Stadt, Gebinde, Menge, Bewertung) – keine Fotos oder Notizen.
import { client } from './cloud';

export interface Nutzer { user_id: string; benutzername: string }
export interface Freundschaft { other: string; name: string; status: 'freund' | 'eingehend' | 'ausgehend' }
export interface FreundBier {
  freund: string; benutzername: string | null; verkostung: string; datum: string | null;
  ort: { name?: string; country?: string; lat?: number; lon?: number } | null;
  gebinde: string | null; menge_ml: number | null; bewertung: number | null;
  bier: string | null; brauerei: string | null; stil: string | null; land: string | null;
  /** Pfad zum Vorschaubild im Speicher – nur wenn der Freund Fotos mit dir teilt. */
  foto?: string | null;
}

export class FreundeFehler extends Error { constructor(msg: string, public fehlt = false) { super(msg); } }

const NAME_RE = /^[a-z0-9_.]{3,20}$/;
export const normName = (s: string) => s.trim().toLowerCase().replace(/^@/, '');
export const nameGueltig = (s: string) => NAME_RE.test(normName(s));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pruefe(error: any): void {
  if (!error) return;
  const code = String(error.code ?? '');
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST202' || code === '42883' || /does not exist|schema cache/i.test(error.message ?? ''))
    throw new FreundeFehler('Die Freunde-Funktion ist auf dem Server noch nicht eingerichtet (supabase/freunde.sql fehlt).', true);
  if (code === '23505') throw new FreundeFehler('Dieser Benutzername ist schon vergeben.');
  if (code === '23514') throw new FreundeFehler('Benutzername: 3–20 Zeichen, nur a–z, 0–9, Punkt und Unterstrich.');
  throw new FreundeFehler(error.message || 'Unbekannter Fehler beim Server.');
}

async function uid(): Promise<string> {
  const c = await client();
  const { data } = await c.auth.getSession();
  if (!data.session) throw new FreundeFehler('Bitte melde dich an.');
  return data.session.user.id;
}

export async function meinBenutzername(): Promise<string | null> {
  const c = await client(); const me = await uid();
  const { data, error } = await c.from('malzatlas_profile').select('benutzername').eq('user_id', me).maybeSingle();
  pruefe(error);
  return (data as { benutzername?: string } | null)?.benutzername ?? null;
}

export async function setzeBenutzername(name: string): Promise<string> {
  const n = normName(name);
  if (!NAME_RE.test(n)) throw new FreundeFehler('Benutzername: 3–20 Zeichen, nur a–z, 0–9, Punkt und Unterstrich.');
  const c = await client(); const me = await uid();
  const { error } = await c.from('malzatlas_profile').upsert({ user_id: me, benutzername: n, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  pruefe(error);
  return n;
}

export async function sucheNutzer(q: string): Promise<Nutzer[]> {
  const n = normName(q).replace(/[%_\\]/g, (m) => '\\' + m);
  if (n.length < 2) return [];
  const c = await client(); const me = await uid();
  const { data, error } = await c.from('malzatlas_profile').select('user_id,benutzername').ilike('benutzername', `${n}%`).neq('user_id', me).order('benutzername').limit(10);
  pruefe(error);
  return (data ?? []) as Nutzer[];
}

export async function freundschaften(): Promise<Freundschaft[]> {
  const c = await client(); const me = await uid();
  const { data, error } = await c.from('malzatlas_freunde').select('von,an,angenommen');
  pruefe(error);
  const rows = (data ?? []) as { von: string; an: string; angenommen: boolean }[];
  const ids = [...new Set(rows.map((r) => (r.von === me ? r.an : r.von)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: p, error: e2 } = await c.from('malzatlas_profile').select('user_id,benutzername').in('user_id', ids);
    pruefe(e2);
    for (const x of (p ?? []) as Nutzer[]) names.set(x.user_id, x.benutzername);
  }
  const out = new Map<string, Freundschaft>();
  for (const r of rows) {
    const other = r.von === me ? r.an : r.von;
    const status: Freundschaft['status'] = r.angenommen ? 'freund' : r.von === me ? 'ausgehend' : 'eingehend';
    const prev = out.get(other);
    if (!prev || status === 'freund') out.set(other, { other, name: names.get(other) ?? 'unbekannt', status });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Anfrage senden. Liegt schon eine Anfrage der anderen Person vor, wird diese angenommen. */
export async function anfragen(other: string): Promise<void> {
  const c = await client(); const me = await uid();
  const { data } = await c.from('malzatlas_freunde').select('von').eq('von', other).eq('an', me).maybeSingle();
  if (data) return annehmen(other);
  const { error } = await c.from('malzatlas_freunde').insert({ von: me, an: other });
  if (error && String(error.code) !== '23505') pruefe(error);
}
export async function annehmen(von: string): Promise<void> {
  const c = await client(); const me = await uid();
  const { error } = await c.from('malzatlas_freunde').update({ angenommen: true }).eq('von', von).eq('an', me);
  pruefe(error);
}
/** Anfrage ablehnen/zurückziehen oder Freundschaft beenden (beide Richtungen). */
export async function entfernen(other: string): Promise<void> {
  const c = await client(); const me = await uid();
  const { error } = await c.from('malzatlas_freunde').delete().or(`and(von.eq.${me},an.eq.${other}),and(von.eq.${other},an.eq.${me})`);
  pruefe(error);
}

export async function freundeBiere(): Promise<FreundBier[]> {
  const c = await client(); await uid();
  const { data, error } = await c.rpc('malzatlas_freunde_biere');
  pruefe(error);
  return ((data ?? []) as FreundBier[]).map((r) => ({ ...r, menge_ml: r.menge_ml == null ? null : Number(r.menge_ml), bewertung: r.bewertung == null ? null : Number(r.bewertung) }));
}

// ---- Freigaben je Freund (supabase/freigaben.sql). Ohne Eintrag ist alles freigegeben.
export interface Freigabe { biere: boolean; ort: boolean; menge: boolean; fotos: boolean }
/** Standard ohne eigene Einstellung: Biere, Orte und Mengen sichtbar, Fotos erst nach Freigabe. */
export const ALLES: Freigabe = { biere: true, ort: true, menge: true, fotos: false };

/** Eigene Freigaben (was meine Freunde sehen) und die Freigaben meiner Freunde an mich. */
export async function freigaben(): Promise<{ meine: Map<string, Freigabe>; anMich: Map<string, Freigabe>; fehlt: boolean; fotosFehlt?: boolean }> {
  const c = await client(); const me = await uid();
  let { data, error } = await c.from('malzatlas_freigaben').select('owner,freund,biere,ort,menge,fotos');
  let fotosFehlt = false;
  if (error && (String(error.code) === '42703' || String(error.code) === 'PGRST204' || /fotos/.test(error.message ?? ''))) { fotosFehlt = true; ({ data, error } = await c.from('malzatlas_freigaben').select('owner,freund,biere,ort,menge')); }
  if (error) {
    const code = String(error.code ?? '');
    if (code === '42P01' || code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')) return { meine: new Map(), anMich: new Map(), fehlt: true };
    pruefe(error);
  }
  const meine = new Map<string, Freigabe>(), anMich = new Map<string, Freigabe>();
  for (const r of (data ?? []) as ({ owner: string; freund: string } & Freigabe)[]) {
    const f = { biere: r.biere, ort: r.ort, menge: r.menge, fotos: !!r.fotos };
    if (r.owner === me) meine.set(r.freund, f); else if (r.freund === me) anMich.set(r.owner, f);
  }
  return { meine, anMich, fehlt: false, fotosFehlt };
}

export async function setzeFreigabe(freund: string, f: Freigabe): Promise<void> {
  const c = await client(); const me = await uid();
  const { fotos, ...rest } = f;
  let { error } = await c.from('malzatlas_freigaben').upsert({ owner: me, freund, ...rest, fotos, updated_at: new Date().toISOString() }, { onConflict: 'owner,freund' });
  if (error && (String(error.code) === '42703' || String(error.code) === 'PGRST204')) ({ error } = await c.from('malzatlas_freigaben').upsert({ owner: me, freund, ...rest, updated_at: new Date().toISOString() }, { onConflict: 'owner,freund' }));
  if (error && (String(error.code) === '42P01' || String(error.code) === 'PGRST205')) throw new FreundeFehler('Die Freigaben sind auf dem Server noch nicht eingerichtet (supabase/freigaben.sql fehlt).');
  pruefe(error);
}

const fotoCache = new Map<string, Promise<string | undefined>>();
/** Lädt ein Vorschaubild eines Freundes (nur mit dessen Foto-Freigabe erlaubt). */
/** Profilbild eines bestätigten Freundes (fotos/<uid>/profilbild); ohne Bild oder ohne Recht: undefined. */
export function freundProfilbild(uid: string): Promise<string | undefined> {
  return freundFoto(`${uid}/profilbild`);
}

export function freundFoto(pfad: string): Promise<string | undefined> {
  let p = fotoCache.get(pfad);
  if (!p) {
    p = client().then((c) => c.storage.from('fotos').download(pfad)).then(({ data }) => (data && data.size ? URL.createObjectURL(data) : undefined)).catch(() => undefined);
    fotoCache.set(pfad, p);
  }
  return p;
}
