// Wer gerade angemeldet ist: im Claude-Artifact das Claude-Konto des Betrachters, sonst nur dieser Browser.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { capability, isArtifact } from './platform';

export interface Account { name: string; initials: string }

let cached: Promise<Account | null> | null = null;
export function loadAccount(): Promise<Account | null> {
  if (!isArtifact) return Promise.resolve(null);
  cached ??= (async () => {
    const user = await capability<any>('user');
    if (!user) return null;
    try {
      const me = await user.me();
      const name = String(me?.name || '').trim();
      if (!name) return { name: '', initials: '' };
      const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
      return { name, initials };
    } catch { return null; }
  })();
  return cached;
}

export function useAccount(): Account | null {
  const [a, setA] = useState<Account | null>(null);
  useEffect(() => { let on = true; loadAccount().then((x) => { if (on) setA(x); }); return () => { on = false; }; }, []);
  return a;
}
