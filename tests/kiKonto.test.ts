// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

let row: { ki: unknown; geaendert: string } | null = null;
const upserts: unknown[] = [];
vi.mock('../src/services/cloud', () => ({
  client: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
      upsert: async (v: unknown) => { upserts.push(v); return { error: null }; },
    }),
  }),
}));
vi.mock('../src/services/platform', () => ({ isArtifact: false }));

const { kiAbgleichen, kiInsKonto } = await import('../src/services/kiKonto');
const { getKi, setKi } = await import('../src/services/analysis');

beforeEach(() => { localStorage.clear(); row = null; upserts.length = 0; });

describe('Gemini-Schlüssel im Konto', () => {
  it('übernimmt den Schlüssel aus dem Konto auf ein neues Gerät', async () => {
    row = { ki: { anbieter: 'gemini', schluessel: 'AIzaA' }, geaendert: '2026-12-20T10:00:00Z' };
    expect(await kiAbgleichen('u')).toBe(true);
    expect(getKi()?.schluessel).toBe('AIzaA');
    expect(upserts).toHaveLength(0);
  });
  it('lädt einen nur lokal vorhandenen Schlüssel ins Konto hoch', async () => {
    setKi({ anbieter: 'gemini', schluessel: 'AIzaLokal' });
    expect(await kiAbgleichen('u')).toBe(false);
    expect(JSON.stringify(upserts[0])).toContain('AIzaLokal');
  });
  it('Entfernen auf einem anderen Gerät (neuer) entfernt den Schlüssel auch hier', async () => {
    setKi({ anbieter: 'gemini', schluessel: 'AIzaAlt' }); localStorage.setItem('malzatlas.kiZeit', '2026-12-19T00:00:00Z');
    row = { ki: null, geaendert: '2026-12-20T00:00:00Z' };
    expect(await kiAbgleichen('u')).toBe(true);
    expect(getKi()).toBeNull();
  });
  it('neuerer lokaler Stand gewinnt und wird hochgeladen', async () => {
    row = { ki: { anbieter: 'gemini', schluessel: 'AIzaAlt' }, geaendert: '2026-12-19T00:00:00Z' };
    setKi({ anbieter: 'gemini', schluessel: 'AIzaNeu' }); await kiInsKonto(getKi(), null); // setzt nur die lokale Zeit
    expect(await kiAbgleichen('u')).toBe(false);
    expect(getKi()?.schluessel).toBe('AIzaNeu');
    expect(JSON.stringify(upserts.at(-1))).toContain('AIzaNeu');
  });
});
