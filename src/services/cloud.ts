// Konten und Synchronisierung über Supabase (nur Webapp, nur wenn src/config.ts ausgefüllt ist).
// Grundsatz: Das Gerät bleibt die erste Speicherquelle (IndexedDB, offline nutzbar). Jede Änderung landet
// zusätzlich in einer Warteschlange und wird hochgeladen, sobald Internet da ist. Beim Start, beim Zurückkehren
// in die App und jede Minute werden Änderungen anderer Geräte geholt. Bei gleichzeitigen Änderungen gewinnt
// der neuere Stand (updatedAt). Fotos liegen im privaten Speicher-Bucket „fotos“ unter <Benutzer-ID>/.
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { openDB, type IDBPDatabase } from 'idb';
import type { Beer, Draft, Tasting } from '../types';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { isArtifact } from './platform';
import { indexedDbRepo, type Repo } from './storage';

export const cloudConfigured = () => !isArtifact && !!SUPABASE_URL && !!SUPABASE_ANON_KEY;

let clientP: Promise<SupabaseClient> | null = null;
export function client(): Promise<SupabaseClient> {
  clientP ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'malzatlas.auth' },
  }));
  return clientP;
}

export async function currentSession(): Promise<Session | null> {
  if (!cloudConfigured()) return null;
  const c = await client();
  const { data } = await c.auth.getSession();
  // Anmelde-Angaben aus dem Bestätigungslink nicht in der Adresse stehen lassen
  if (/access_token=|error_description=/.test(location.hash)) history.replaceState(null, '', location.pathname);
  return data.session;
}
export async function onAuth(cb: (s: Session | null) => void): Promise<() => void> {
  if (!cloudConfigured()) return () => undefined;
  const c = await client();
  const { data } = c.auth.onAuthStateChange((ev, s) => {
    // Link aus „Passwort vergessen“: angemeldet, Profil öffnen, damit ein neues Passwort gesetzt werden kann.
    if (ev === 'PASSWORD_RECOVERY') setTimeout(() => { location.hash = '#profil'; }, 0);
    if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED' || ev === 'PASSWORD_RECOVERY') cb(s);
  });
  return () => data.subscription.unsubscribe();
}

const msg = (e: { message?: string } | null): string => {
  const m = e?.message ?? '';
  if (/invalid login/i.test(m)) return 'E-Mail oder Passwort stimmt nicht.';
  if (/email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link, den wir dir geschickt haben.';
  if (/already registered/i.test(m)) return 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich an.';
  if (/password should be at least/i.test(m)) return 'Das Passwort muss mindestens 6 Zeichen haben.';
  if (/rate limit|too many/i.test(m)) return 'Zu viele Versuche. Warte ein paar Minuten.';
  if (/fetch|network/i.test(m)) return 'Keine Verbindung zum Server. Prüfe das Internet.';
  return m || 'Das hat nicht geklappt.';
};
const appUrl = () => location.origin + location.pathname;

export async function signUp(email: string, password: string): Promise<{ ok: boolean; text: string }> {
  const c = await client();
  const { data, error } = await c.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
  if (error) return { ok: false, text: msg(error) };
  return { ok: true, text: data.session ? 'Konto angelegt – du bist angemeldet.' : 'Fast geschafft: Bestätige deine E-Mail-Adresse über den Link in der E-Mail und melde dich dann hier an.' };
}
export async function signIn(email: string, password: string): Promise<{ ok: boolean; text: string }> {
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  return error ? { ok: false, text: msg(error) } : { ok: true, text: 'Angemeldet.' };
}
export async function resetPassword(email: string): Promise<{ ok: boolean; text: string }> {
  const c = await client();
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  return error ? { ok: false, text: msg(error) } : { ok: true, text: 'Wir haben dir einen Link zum Zurücksetzen geschickt.' };
}
export async function updatePassword(password: string): Promise<{ ok: boolean; text: string }> {
  const c = await client();
  const { error } = await c.auth.updateUser({ password });
  return error ? { ok: false, text: msg(error) } : { ok: true, text: 'Neues Passwort gespeichert.' };
}
export async function signOut() { const c = await client(); await c.auth.signOut(); }

// ---------------- Synchronisierender Speicher
type Kind = 'beer' | 'tasting' | 'draft';
interface Op { key: string; kind: Kind | 'photo'; id: string; del?: boolean }
export interface SyncState { pending: number; lastSync?: string; error?: string; busy: boolean }

const TABLE = 'malzatlas_items';
const BUCKET = 'fotos';
const safe = (id: string) => id.replace(/[^A-Za-z0-9_\-.]/g, '_');

export async function syncRepo(session: Session, onRemote: () => void, onState: (s: SyncState) => void): Promise<Repo & { syncNow(): Promise<void>; stop(): void }> {
  const uid = session.user.id;
  const c = await client();
  const name = `malzatlas-konto-${uid}`;
  const local = await indexedDbRepo(name);
  const meta: IDBPDatabase = await openDB(`${name}-sync`, 1, { upgrade(d) { d.createObjectStore('outbox', { keyPath: 'key' }); } });
  const lastKey = `malzatlas.sync.${uid}`;
  const state: SyncState = { pending: 0, busy: false, lastSync: localStorage.getItem(lastKey + '.zeit') ?? undefined };
  const emit = async () => { state.pending = await meta.count('outbox'); onState({ ...state }); };

  // Erste Anmeldung auf diesem Gerät: bisherige Einträge ohne Konto übernehmen.
  const first = (await local.load()).tastings.length === 0 && !localStorage.getItem(lastKey);
  if (first) {
    try {
      const anon = await indexedDbRepo();
      const d = await anon.load();
      for (const b of d.beers) { await local.putBeer(b); await meta.put('outbox', { key: 'beer:' + b.id, kind: 'beer', id: b.id }); }
      for (const t of d.tastings) {
        await local.putTasting(t); await meta.put('outbox', { key: 'tasting:' + t.id, kind: 'tasting', id: t.id });
        for (const p of [t.photos.front, t.photos.back]) for (const pid of p ? [p.id, p.id + ':t'] : []) {
          const blob = await anon.getPhoto(pid); if (blob) { await local.putPhoto(pid, blob); await meta.put('outbox', { key: 'photo:' + pid, kind: 'photo', id: pid }); }
        }
      }
    } catch { /* keine alten Daten */ }
  }

  const queue = async (op: Op) => { await meta.put('outbox', op); await emit(); void flush(); };

  let flushP: Promise<void> | null = null;
  function flush(): Promise<void> {
    if (!navigator.onLine) return Promise.resolve();
    // Läuft schon ein Upload, danach noch einmal hochladen, damit nichts liegen bleibt.
    const next = (flushP ?? Promise.resolve()).then(flushOnce);
    flushP = next.finally(() => { if (flushP === next) flushP = null; });
    return next;
  }
  async function flushOnce() {
    try {
      const ops: Op[] = await meta.getAll('outbox');
      for (const op of ops) {
        if (op.kind === 'photo') {
          if (op.del) { await c.storage.from(BUCKET).remove([`${uid}/${safe(op.id)}`]); }
          else {
            const blob = await local.getPhoto(op.id);
            if (blob) { const { error } = await c.storage.from(BUCKET).upload(`${uid}/${safe(op.id)}`, blob, { upsert: true, contentType: blob.type || 'image/jpeg' }); if (error) throw error; }
          }
        } else {
          let row: Record<string, unknown>;
          if (op.del) row = { id: op.id, kind: op.kind, data: null, deleted: true };
          else {
            const d = await local.load();
            const v = op.kind === 'beer' ? d.beers.find((x) => x.id === op.id) : op.kind === 'tasting' ? d.tastings.find((x) => x.id === op.id) : d.drafts.find((x) => x.id === op.id);
            if (!v) { await meta.delete('outbox', op.key); continue; }
            row = { id: op.id, kind: op.kind, data: v, deleted: false };
          }
          const { error } = await c.from(TABLE).upsert({ ...row, user_id: uid }, { onConflict: 'user_id,id' });
          if (error) throw error;
        }
        await meta.delete('outbox', op.key);
      }
      state.error = undefined;
    } catch (e) { state.error = 'Hochladen fehlgeschlagen – wird wiederholt.'; console.warn(e); }
    finally { await emit(); }
  }

  async function pull() {
    if (!navigator.onLine) return;
    const since = localStorage.getItem(lastKey) ?? '1970-01-01T00:00:00Z';
    let changed = false; let max = since;
    for (let from = 0; ; from += 500) {
      const { data, error } = await c.from(TABLE).select('id,kind,data,deleted,updated_at').gt('updated_at', since).order('updated_at').range(from, from + 499);
      if (error) throw error;
      const pend = new Set((await meta.getAllKeys('outbox')) as string[]);
      const cur = await local.load();
      for (const r of data ?? []) {
        if (r.updated_at > max) max = r.updated_at;
        const k = r.kind as Kind; if (pend.has(`${k}:${r.id}`)) continue; // eigene, noch nicht hochgeladene Änderung hat Vorrang
        const list: { id: string; updatedAt?: string }[] = k === 'beer' ? cur.beers : k === 'tasting' ? cur.tastings : cur.drafts;
        const mine = list.find((x) => x.id === r.id);
        if (r.deleted) { if (mine) { changed = true; if (k === 'beer') await local.deleteBeer(r.id); else if (k === 'tasting') await local.deleteTasting(r.id); else await local.deleteDraft(r.id); } continue; }
        const theirs = r.data as { updatedAt?: string };
        if (mine && (mine.updatedAt ?? '') > (theirs.updatedAt ?? '')) continue;
        changed = true;
        if (k === 'beer') await local.putBeer(r.data as Beer); else if (k === 'tasting') await local.putTasting(r.data as Tasting); else await local.putDraft(r.data as Draft);
      }
      if (!data || data.length < 500) break;
    }
    localStorage.setItem(lastKey, max);
    if (changed) onRemote();
  }

  let running: Promise<void> | null = null;
  async function syncNow(): Promise<void> {
    // Ein laufender Abgleich wird abgewartet und dann mit dem neuesten Stand wiederholt.
    if (running) { await running; }
    running = syncOnce();
    try { await running; } finally { running = null; }
  }
  async function syncOnce() {
    state.busy = true; await emit();
    try { await flush(); await pull(); state.lastSync = new Date().toISOString(); localStorage.setItem(lastKey + '.zeit', state.lastSync); if (!state.pending) state.error = undefined; }
    catch (e) { state.error = navigator.onLine ? 'Abgleich fehlgeschlagen – wird wiederholt.' : 'Offline – Änderungen werden später hochgeladen.'; console.warn(e); }
    finally { state.busy = false; await emit(); }
  }

  const onVis = () => { if (document.visibilityState === 'visible') void syncNow(); };
  const onOnline = () => void syncNow();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('online', onOnline);
  const timer = setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, 60000);
  void emit(); void syncNow();

  return {
    kind: 'cloud' as Repo['kind'],
    where: `Auf diesem Gerät und in deinem Malzatlas-Konto (${session.user.email ?? 'angemeldet'}) – auf allen Geräten gleich.`,
    load: () => local.load(),
    async putBeer(b) { await local.putBeer(b); await queue({ key: 'beer:' + b.id, kind: 'beer', id: b.id }); },
    async putTasting(t) { await local.putTasting(t); await queue({ key: 'tasting:' + t.id, kind: 'tasting', id: t.id }); },
    async putDraft(d) { await local.putDraft(d); await queue({ key: 'draft:' + d.id, kind: 'draft', id: d.id }); },
    async deleteBeer(id) { await local.deleteBeer(id); await queue({ key: 'beer:' + id, kind: 'beer', id, del: true }); },
    async deleteTasting(id) { await local.deleteTasting(id); await queue({ key: 'tasting:' + id, kind: 'tasting', id, del: true }); },
    async deleteDraft(id) { await local.deleteDraft(id); await queue({ key: 'draft:' + id, kind: 'draft', id, del: true }); },
    async putPhoto(id, blob) { await local.putPhoto(id, blob); await queue({ key: 'photo:' + id, kind: 'photo', id }); },
    async getPhoto(id) {
      const b = await local.getPhoto(id);
      if (b || !navigator.onLine) return b;
      const { data } = await c.storage.from(BUCKET).download(`${uid}/${safe(id)}`);
      if (data) await local.putPhoto(id, data);
      return data ?? undefined;
    },
    async deletePhoto(id) { await local.deletePhoto(id); await queue({ key: 'photo:' + id, kind: 'photo', id, del: true }); },
    syncNow,
    stop() { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOnline); },
  };
}
