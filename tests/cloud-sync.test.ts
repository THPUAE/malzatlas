// @vitest-environment jsdom
// Prüft den Geräte-Abgleich mit einem nachgebauten Supabase-Server (Tabelle + Foto-Speicher im Arbeitsspeicher).
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { Blob as NodeBlob } from 'node:buffer';
// jsdom-Blobs lassen sich nicht in IndexedDB ablegen; Node-Blobs schon.
globalThis.Blob = NodeBlob as unknown as typeof Blob;
import { describe, expect, it, vi } from 'vitest';
import type { Beer, Tasting } from '../src/types';

const server = { rows: new Map<string, { user_id: string; id: string; kind: string; data: unknown; deleted: boolean; updated_at: string }>(), files: new Map<string, Blob>(), clock: 0 };
const ts = () => new Date(Date.UTC(2026, 11, 16, 12, 0, 0, ++server.clock)).toISOString();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {},
    from: () => ({
      upsert: async (row: { user_id: string; id: string; kind: string; data: unknown; deleted: boolean }) => { server.rows.set(row.user_id + '/' + row.id, { ...row, updated_at: ts() }); return { error: null }; },
      select: () => {
        let since = ''; let from = 0; let to = 1e9;
        const q = {
          gt: (_c: string, v: string) => { since = v; return q; },
          order: () => q,
          range: async (a: number, b: number) => { from = a; to = b; const all = [...server.rows.values()].filter((r) => r.updated_at > since).sort((x, y) => x.updated_at.localeCompare(y.updated_at)); return { data: all.slice(from, to + 1), error: null }; },
        };
        return q;
      },
    }),
    storage: { from: () => ({
      upload: async (p: string, b: Blob) => { server.files.set(p, b); return { error: null }; },
      download: async (p: string) => ({ data: server.files.get(p) ?? null }),
      remove: async (ps: string[]) => { ps.forEach((p) => server.files.delete(p)); return { error: null }; },
    }) },
  }),
}));

const { syncRepo } = await import('../src/services/cloud');
const session = { user: { id: 'u1', email: 'tim@example.org' } } as never;
const beer = (id: string, name: string, at: string): Beer => ({ id, name, barcodes: [], favorite: false, createdAt: at, updatedAt: at } as unknown as Beer);
const tasting = (id: string, beerId: string, at: string): Tasting => ({ id, beerId, date: '2026-12-16', photos: {}, createdAt: at, updatedAt: at } as unknown as Tasting);

// Zwei Geräte = zwei getrennte Browser-Speicher. Für das zweite Gerät localStorage und IndexedDB leeren.
async function device() { return syncRepo(session, () => undefined, () => undefined); }
async function freshBrowser() {
  localStorage.clear();
  globalThis.indexedDB = new IDBFactory(); // leerer Browserspeicher wie auf einem neuen Gerät
}

describe('Geräte-Abgleich', () => {
  it('überträgt Biere, Verkostungen, Fotos und Löschungen zwischen zwei Geräten', async () => {
    const a = await device();
    await a.putBeer(beer('b1', 'Duvel', '2026-12-16T10:00:00Z'));
    await a.putTasting(tasting('t1', 'b1', '2026-12-16T10:00:00Z'));
    await a.putPhoto('p1', new Blob(['jpeg'], { type: 'image/jpeg' }));
    await a.syncNow(); a.stop();
    expect(server.rows.size).toBe(2);
    expect(server.files.has('u1/p1')).toBe(true);

    await freshBrowser();
    const b = await device();
    await b.syncNow();
    const d = await b.load();
    expect(d.beers.map((x) => x.name)).toEqual(['Duvel']);
    expect(d.tastings).toHaveLength(1);
    expect(await (await b.getPhoto('p1'))?.text()).toBe('jpeg');

    // Gerät B ändert, Gerät B löscht die Verkostung
    await b.putBeer(beer('b1', 'Duvel Tripel Hop', '2026-12-16T11:00:00Z'));
    await b.deleteTasting('t1');
    await b.syncNow(); b.stop();
    expect(server.rows.get('u1/t1')?.deleted).toBe(true);

    await freshBrowser();
    const c = await device();
    await c.syncNow();
    const e = await c.load();
    expect(e.beers[0].name).toBe('Duvel Tripel Hop');
    expect(e.tastings).toHaveLength(0);
    c.stop();
  });

  it('überschreibt keine neuere eigene Änderung mit einem älteren Serverstand', async () => {
    await freshBrowser();
    const a = await device();
    await a.syncNow();
    // Server hat einen älteren Stand von b1 als das Gerät
    await a.putBeer(beer('b1', 'Lokal neuer', '2026-12-16T12:00:00Z'));
    server.rows.set('u1/b1', { user_id: 'u1', id: 'b1', kind: 'beer', data: beer('b1', 'Server älter', '2026-12-16T09:00:00Z'), deleted: false, updated_at: ts() });
    await a.syncNow();
    expect((await a.load()).beers[0].name).toBe('Lokal neuer');
    a.stop();
  });
});
