import { openDB, type IDBPDatabase } from 'idb';
import type { Beer, Draft, Tasting } from '../types';
import { capability } from './platform';
import { blobToDataUrl, dataUrlToBlob } from '../lib/image';

/** Austauschbare Speicherschnittstelle. */
export interface Repo {
  kind: 'indexeddb' | 'claude' | 'memory' | 'cloud';
  /** Kurze Erklärung, wo die Daten liegen. */
  where: string;
  load(): Promise<{ beers: Beer[]; tastings: Tasting[]; drafts: Draft[] }>;
  putBeer(b: Beer): Promise<void>;
  putTasting(t: Tasting): Promise<void>;
  putDraft(d: Draft): Promise<void>;
  deleteBeer(id: string): Promise<void>;
  deleteTasting(id: string): Promise<void>;
  deleteDraft(id: string): Promise<void>;
  putPhoto(id: string, blob: Blob): Promise<void>;
  getPhoto(id: string): Promise<Blob | undefined>;
  deletePhoto(id: string): Promise<void>;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

// ---------------- IndexedDB (Standard in der Webapp)
export async function indexedDbRepo(name = 'malzatlas'): Promise<Repo> {
  const db: IDBPDatabase = await openDB(name, 1, {
    upgrade(d) {
      d.createObjectStore('beers', { keyPath: 'id' });
      d.createObjectStore('tastings', { keyPath: 'id' });
      d.createObjectStore('drafts', { keyPath: 'id' });
      d.createObjectStore('photos');
    },
  });
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
  return {
    kind: 'indexeddb',
    where: 'Nur auf diesem Gerät, im Speicher dieses Browsers.',
    async load() { return { beers: await db.getAll('beers'), tastings: await db.getAll('tastings'), drafts: await db.getAll('drafts') }; },
    async putBeer(b) { await db.put('beers', clone(b)); },
    async putTasting(t) { await db.put('tastings', clone(t)); },
    async putDraft(d) { await db.put('drafts', clone(d)); },
    async deleteBeer(id) { await db.delete('beers', id); },
    async deleteTasting(id) { await db.delete('tastings', id); },
    async deleteDraft(id) { await db.delete('drafts', id); },
    // Safari (v. a. iPhone, privates Surfen) kann Blobs teils nicht in IndexedDB ablegen
    // („Error preparing Blob/File data to be stored in object store“). Fotos werden deshalb
    // als ArrayBuffer mit Dateityp gespeichert; ältere Einträge als Blob bleiben lesbar.
    async putPhoto(id, blob) { await db.put('photos', { t: blob.type || 'image/jpeg', b: await bufferOf(blob) } satisfies StoredPhoto, id); },
    async getPhoto(id) { return toBlob(await db.get('photos', id)); },
    async deletePhoto(id) { await db.delete('photos', id); },
  };
}

interface StoredPhoto { t: string; b: ArrayBuffer }
async function bufferOf(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as ArrayBuffer); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob); });
}
function toBlob(v: unknown): Blob | undefined {
  if (!v) return undefined;
  if (v instanceof Blob) return v;
  const o = v as Partial<StoredPhoto>;
  if (o.b && typeof (o.b as ArrayBuffer).byteLength === 'number') return new Blob([o.b], { type: o.t || 'image/jpeg' });
  return undefined;
}

// ---------------- Arbeitsspeicher (Beispielansicht, Tests)
export function memoryRepo(seed?: { beers: Beer[]; tastings: Tasting[] }, photos?: Map<string, Blob>): Repo {
  const beers = new Map((seed?.beers ?? []).map((b) => [b.id, b]));
  const tastings = new Map((seed?.tastings ?? []).map((t) => [t.id, t]));
  const drafts = new Map<string, Draft>();
  const ph = photos ?? new Map<string, Blob>();
  return {
    kind: 'memory', where: 'Nur im Arbeitsspeicher (Beispielansicht).',
    async load() { return { beers: [...beers.values()], tastings: [...tastings.values()], drafts: [...drafts.values()] }; },
    async putBeer(b) { beers.set(b.id, clone(b)); }, async putTasting(t) { tastings.set(t.id, clone(t)); }, async putDraft(d) { drafts.set(d.id, clone(d)); },
    async deleteBeer(id) { beers.delete(id); }, async deleteTasting(id) { tastings.delete(id); }, async deleteDraft(id) { drafts.delete(id); },
    async putPhoto(id, b) { ph.set(id, b); }, async getPhoto(id) { return ph.get(id); }, async deletePhoto(id) { ph.delete(id); },
  };
}

// ---------------- Claude-Artifact: privater Bereich data/users/<id> der db-Fähigkeit
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function claudeDbRepo(): Promise<Repo | null> {
  const [db, user] = await Promise.all([capability<any>('db'), capability<any>('user')]);
  if (!db || !user) return null;
  let uid: string | null = null;
  try { uid = await user.id(); } catch { uid = null; }
  if (!uid) return null;
  const root = db.collection(`data/users/${uid}`);
  const photos = db.doc(`data/users/${uid}/photos`).collection('items');
  const withTimeout = <T,>(p: Promise<T>, ms = 12000) => Promise.race([p, new Promise<T>((_, r) => setTimeout(() => r(new Error('Der Claude-Speicher antwortet nicht.')), ms))]);
  const strip = (o: unknown) => JSON.parse(JSON.stringify(o));
  return {
    kind: 'claude',
    where: 'Privat in deinem Claude-Konto (nur du siehst diese Daten, auch nicht andere Betrachter des Artifacts).',
    async load() {
      const snap = await withTimeout(root.get()) as any;
      const beers: Beer[] = [], tastings: Tasting[] = [], drafts: Draft[] = [];
      for (const d of snap.docs) {
        if (d.id === 'photos') continue;
        const v = d.data();
        if (v?.kind === 'beer') beers.push(v.v); else if (v?.kind === 'tasting') tastings.push(v.v); else if (v?.kind === 'draft') drafts.push(v.v);
      }
      return { beers, tastings, drafts };
    },
    async putBeer(b) { await root.doc('b_' + b.id).set({ kind: 'beer', v: strip(b) }); },
    async putTasting(t) { await root.doc('t_' + t.id).set({ kind: 'tasting', v: strip(t) }); },
    async putDraft(d) { await root.doc('d_' + d.id).set({ kind: 'draft', v: strip(d) }); },
    async deleteBeer(id) { await root.doc('b_' + id).delete(); },
    async deleteTasting(id) { await root.doc('t_' + id).delete(); },
    async deleteDraft(id) { await root.doc('d_' + id).delete(); },
    async putPhoto(id, blob) { await photos.doc(id.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')).set({ data: await blobToDataUrl(blob) }); },
    async getPhoto(id) {
      const s = await photos.doc(id.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')).get();
      const v = s.exists ? s.data() : undefined;
      return v?.data ? dataUrlToBlob(v.data) : undefined;
    },
    async deletePhoto(id) { await photos.doc(id.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')).delete(); },
  };
}
