import { kiAbgleichen } from './services/kiKonto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Beer, Draft, Tasting } from './types';
import { claudeDbRepo, indexedDbRepo, memoryRepo, type Repo } from './services/storage';
import { isArtifact } from './services/platform';
import type { Session } from '@supabase/supabase-js';
import { cloudConfigured, currentSession, onAuth, syncRepo, type SyncState } from './services/cloud';
import { buildSample } from './lib/sample';
import { cityToPlace, loadCities, resolvePlaceText } from './lib/geo';

export interface Toast { id: number; text: string; action?: { label: string; run: () => void } }

interface Store {
  ready: boolean;
  loadError?: string;
  repo: Repo | null;
  /** Wo die eigenen Daten liegen: 'claude' (Claude-Konto), 'indexeddb' (dieser Browser) oder 'memory'. */
  ownKind?: string;
  /** Angemeldetes Malzatlas-Konto (nur Webapp mit Supabase). */
  session: Session | null;
  sync?: SyncState;
  syncNow(): void;
  sampleMode: boolean;
  setSampleMode(v: boolean): void;
  beers: Beer[];
  tastings: Tasting[];
  drafts: Draft[];
  saveBeer(b: Beer): Promise<void>;
  saveTasting(t: Tasting): Promise<void>;
  saveDraft(d: Draft): Promise<void>;
  removeDraft(id: string, keepPhotos?: boolean): Promise<void>;
  removeTasting(id: string): Promise<void>;
  removeBeer(id: string): Promise<void>;
  toggleFavorite(id: string): Promise<void>;
  photoUrl(id: string | undefined): string | undefined;
  requestPhoto(id: string): void;
  putPhoto(id: string, blob: Blob): Promise<void>;
  getPhoto(id: string): Promise<Blob | undefined>;
  toasts: Toast[];
  toast(text: string, action?: Toast['action']): void;
  dismiss(id: number): void;
  reload(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('Store fehlt'); return s; };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ownRepo, setOwnRepo] = useState<Repo | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [sampleMode, setSampleModeState] = useState(() => { try { return localStorage.getItem('malzatlas.beispiel') === '1'; } catch { return false; } });
  const sample = useMemo(() => { const s = buildSample(); return { repo: memoryRepo(s, s.photos), data: s }; }, []);
  const repo = sampleMode ? sample.repo : ownRepo;
  const [data, setData] = useState<{ beers: Beer[]; tastings: Tasting[]; drafts: Draft[] }>({ beers: [], tastings: [], drafts: [] });
  const [ready, setReady] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const pending = useRef(new Set<string>());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(1);

  // Konto (Webapp mit Supabase): Sitzung beobachten; ein Wechsel lädt den passenden Speicher.
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!cloudConfigured());
  const [sync, setSync] = useState<SyncState>();
  const reloadRef = useRef<() => void>(() => undefined);
  const syncRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (!cloudConfigured()) return;
    let off = () => undefined as void;
    currentSession().then((s) => { setSession(s); setAuthReady(true); }).catch(() => setAuthReady(true));
    onAuth((s) => setSession((cur) => (cur?.user.id === s?.user.id ? cur : s))).then((f) => { off = f; });
    return () => off();
  }, []);
  const uid = session?.user.id ?? null;
  // Gemini-Schlüssel mit dem Konto abgleichen (einmal je Anmeldung)
  useEffect(() => {
    if (!uid) return;
    void kiAbgleichen(uid).then((neu) => { if (neu) window.dispatchEvent(new Event('malzatlas-ki')); });
  }, [uid]);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    (async () => {
      try {
        let r: Repo | null = null;
        if (isArtifact) r = await claudeDbRepo();
        if (!r && session) {
          try { const sr = await syncRepo(session, () => reloadRef.current(), setSync); stop = sr.stop; syncRef.current = sr.syncNow; r = sr; }
          catch (e) { setLoadError(`Dein Konto konnte nicht geladen werden: ${(e as Error).message}`); }
        }
        if (!session) { setSync(undefined); syncRef.current = null; }
        if (!r) {
          try { r = await indexedDbRepo(); } catch { r = memoryRepo(); setLoadError('Der Browser erlaubt hier keinen dauerhaften Speicher. Einträge gehen beim Schließen verloren – sichere sie über Profil › Sicherung.'); }
        }
        // Erster Start ohne eigene Einträge: Beispielansicht zeigen (wie in der Vorlage), bis du ein eigenes Bier speicherst.
        let auto: boolean | null = null;
        try { if (localStorage.getItem('malzatlas.beispiel') === null) auto = (await r.load()).tastings.length === 0; } catch { /* */ }
        if (!cancelled) { if (auto !== null) setSampleModeState(auto); setOwnRepo(r); } else stop?.();
      } catch (e) { if (!cancelled) setLoadError(String((e as Error).message)); }
    })();
    return () => { cancelled = true; stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid]);

  const reload = useCallback(async () => {
    if (!repo) return;
    try {
      const d = await repo.load();
      setData(d);
      setReady(true);
    } catch (e) {
      setLoadError(`Deine Daten konnten nicht geladen werden: ${(e as Error).message}`);
      setReady(true);
    }
  }, [repo]);
  useEffect(() => { setReady(false); setUrls({}); pending.current.clear(); reload(); }, [reload]);
  // Einmalige Nachbesserung: Orte, die nur als Text gespeichert sind (kein Vorschlag angetippt), bekommen einen Kartenpunkt.
  const ortVersucht = useRef(new Set<string>());
  useEffect(() => {
    if (sampleMode || !repo || !ready) return;
    const offen = data.tastings.filter((t) => t.place?.name && t.place.lat === undefined && !ortVersucht.current.has(t.id));
    if (!offen.length) return;
    offen.forEach((t) => ortVersucht.current.add(t.id));
    (async () => {
      try {
        const list = await loadCities();
        const neu: Tasting[] = [];
        for (const t of offen) {
          const c = resolvePlaceText(list, t.place!.name);
          if (c) neu.push({ ...t, place: { ...cityToPlace(c, 'text'), name: c.name }, updatedAt: new Date().toISOString() });
        }
        for (const t of neu) await repo.putTasting(t);
        if (neu.length) setData((d) => ({ ...d, tastings: d.tastings.map((x) => neu.find((n) => n.id === x.id) ?? x) }));
      } catch { /* Ortsliste nicht erreichbar – beim nächsten Start erneut */ }
    })();
  }, [data.tastings, sampleMode, repo, ready]);
  // Änderungen von anderen Geräten: nur die eigene Sammlung neu laden, nicht die Beispielansicht.
  reloadRef.current = () => { if (!sampleMode) void reload(); };

  const setSampleMode = (v: boolean) => { setSampleModeState(v); try { localStorage.setItem('malzatlas.beispiel', v ? '1' : '0'); } catch { /* */ } };

  const toast = useCallback((text: string, action?: Toast['action']) => {
    const id = toastId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 7000 : 3500);
  }, []);
  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  const need = () => { if (!repo) throw new Error('Speicher nicht bereit'); return repo; };
  const saveBeer = async (b: Beer) => { await need().putBeer(b); setData((d) => ({ ...d, beers: [...d.beers.filter((x) => x.id !== b.id), b] })); };
  const saveTasting = async (t: Tasting) => { await need().putTasting(t); setData((d) => ({ ...d, tastings: [...d.tastings.filter((x) => x.id !== t.id), t] })); };
  const saveDraft = async (dr: Draft) => { await need().putDraft(dr); setData((d) => ({ ...d, drafts: [...d.drafts.filter((x) => x.id !== dr.id), dr] })); };
  const dropPhotos = async (ids: (string | undefined)[]) => { for (const id of ids) if (id) { await need().deletePhoto(id).catch(() => undefined); await need().deletePhoto(id + ':t').catch(() => undefined); } };
  const removeDraft = async (id: string, keepPhotos = false) => {
    const dr = data.drafts.find((x) => x.id === id);
    await need().deleteDraft(id);
    if (dr && !keepPhotos) await dropPhotos([dr.photos.front?.id, dr.photos.back?.id]);
    setData((d) => ({ ...d, drafts: d.drafts.filter((x) => x.id !== id) }));
  };
  const removeTasting = async (id: string) => {
    const t = data.tastings.find((x) => x.id === id);
    await need().deleteTasting(id);
    if (t) await dropPhotos([t.photos.front?.id, t.photos.back?.id]);
    const rest = data.tastings.filter((x) => x.id !== id);
    // Ein Bier ohne Verkostung bleibt nicht als leere Hülle zurück.
    if (t && !rest.some((x) => x.beerId === t.beerId)) { await need().deleteBeer(t.beerId); setData((d) => ({ ...d, tastings: rest, beers: d.beers.filter((b) => b.id !== t.beerId) })); }
    else setData((d) => ({ ...d, tastings: rest }));
  };
  const removeBeer = async (id: string) => {
    for (const t of data.tastings.filter((x) => x.beerId === id)) { await need().deleteTasting(t.id); await dropPhotos([t.photos.front?.id, t.photos.back?.id]); }
    await need().deleteBeer(id);
    setData((d) => ({ ...d, beers: d.beers.filter((b) => b.id !== id), tastings: d.tastings.filter((t) => t.beerId !== id) }));
  };
  const toggleFavorite = async (id: string) => {
    const b = data.beers.find((x) => x.id === id);
    if (!b) return;
    const nb = { ...b, favorite: !b.favorite, updatedAt: new Date().toISOString() };
    await saveBeer(nb);
    toast(nb.favorite ? `„${b.name}“ ist jetzt Favorit.` : `„${b.name}“ aus Favoriten entfernt.`, { label: 'Rückgängig', run: () => { saveBeer({ ...nb, favorite: b.favorite }); } });
  };

  const requestPhoto = useCallback((id: string) => {
    if (!repo || pending.current.has(id)) return;
    pending.current.add(id);
    repo.getPhoto(id).then((b) => { if (b) setUrls((u) => ({ ...u, [id]: URL.createObjectURL(b) })); }).catch(() => undefined);
  }, [repo]);
  const photoUrl = (id?: string) => (id ? urls[id] : undefined);
  const putPhoto = async (id: string, blob: Blob) => { await need().putPhoto(id, blob); setUrls((u) => ({ ...u, [id]: URL.createObjectURL(blob) })); pending.current.add(id); };
  const getPhoto = async (id: string) => need().getPhoto(id);

  const value: Store = {
    ready, loadError, repo, ownKind: ownRepo?.kind, session, sync, syncNow: () => { void syncRef.current?.(); }, sampleMode, setSampleMode, beers: data.beers, tastings: data.tastings, drafts: data.drafts,
    saveBeer, saveTasting, saveDraft, removeDraft, removeTasting, removeBeer, toggleFavorite, photoUrl, requestPhoto, putPhoto, getPhoto,
    toasts, toast, dismiss, reload,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Lädt ein Foto bei Bedarf und liefert seine URL. */
export function usePhoto(id?: string): string | undefined {
  const s = useStore();
  useEffect(() => { if (id) s.requestPhoto(id); }, [id, s.requestPhoto]); // eslint-disable-line react-hooks/exhaustive-deps
  return s.photoUrl(id);
}
