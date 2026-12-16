// Profilbild pro Konto. Klein (256 px, JPEG) im Browser zwischengespeichert;
// bei Malzatlas-Konten zusätzlich privat im Speicher des Kontos (fotos/<uid>/profilbild), damit es auf allen Geräten erscheint.
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { blobToDataUrl, decodeAny, render } from '../lib/image';
import { client } from './cloud';

const BUCKET = 'fotos';
const NAME = 'profilbild';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const cacheKey = (scope: string) => `malzatlas.profilbild.${scope}`;
const read = (scope: string) => { try { return localStorage.getItem(cacheKey(scope)) || undefined; } catch { return undefined; } };
const write = (scope: string, v?: string) => { try { if (v) localStorage.setItem(cacheKey(scope), v); else localStorage.removeItem(cacheKey(scope)); } catch { /* voll */ } emit(); };
const fetched = new Set<string>();

/** Aktuelles Profilbild des angemeldeten Kontos (bzw. dieses Geräts) und Funktionen zum Ändern. */
export function useProfilbild() {
  const s = useStore();
  const uid = s.ownKind === 'cloud' ? s.session?.user.id : undefined;
  const scope = uid ? `konto-${uid}` : s.ownKind === 'claude' ? 'claude' : 'lokal';
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    if (!uid || fetched.has(uid)) return;
    fetched.add(uid);
    (async () => {
      try {
        const c = await client();
        const { data } = await c.storage.from(BUCKET).download(`${uid}/${NAME}`);
        if (data && data.size) write(scope, await blobToDataUrl(data));
      } catch { /* kein Bild oder offline – Zwischenspeicher bleibt */ }
    })();
  }, [uid, scope]);

  async function setzen(file: File) {
    const img = await decodeAny(file);
    const { blob } = await render(img, 256, 0, 0.82);
    const url = await blobToDataUrl(blob);
    write(scope, url);
    if (uid) {
      const c = await client();
      const { error } = await c.storage.from(BUCKET).upload(`${uid}/${NAME}`, blob, { upsert: true, contentType: 'image/jpeg' });
      if (error) throw new Error('Das Profilbild ist auf diesem Gerät gespeichert, konnte aber nicht ins Konto hochgeladen werden.');
    }
  }
  async function entfernen() {
    write(scope, undefined);
    if (uid) { try { const c = await client(); await c.storage.from(BUCKET).remove([`${uid}/${NAME}`]); } catch { /* offline */ } }
  }
  return { url: read(scope), setzen, entfernen, imKonto: !!uid };
}
