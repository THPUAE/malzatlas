// Erkennt die Laufzeit: Claude-Artifact (Sandbox) oder eigenständige Webapp.
/* eslint-disable @typescript-eslint/no-explicit-any */
export const isArtifact: boolean = typeof window !== 'undefined' && !!(window as any).claude && typeof (window as any).claude.use === 'function';

const memo = new Map<string, Promise<any>>();
/** Lädt eine Artifact-Fähigkeit; null, wenn sie hier nicht verfügbar ist. */
export function capability<T = any>(name: string, timeoutMs = 15000): Promise<T | null> {
  if (!isArtifact) return Promise.resolve(null);
  if (!memo.has(name)) {
    memo.set(name, Promise.race([
      (window as any).claude.use(name).catch(() => null),
      new Promise((r) => setTimeout(() => r(null), timeoutMs)),
    ]));
  }
  return memo.get(name)!;
}

export const canGeolocate = (): boolean => !isArtifact && typeof navigator !== 'undefined' && 'geolocation' in navigator && window.isSecureContext;

/** Einmalige Standortabfrage, keine dauerhafte Ortung. */
export function locateOnce(timeoutMs = 12000): Promise<{ lat: number; lon: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!canGeolocate()) { reject(new Error(isArtifact ? 'Standort ist in der Claude-Vorschau gesperrt.' : 'Standortzugriff ist hier nicht verfügbar (HTTPS nötig).')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === 1 ? 'Standortzugriff wurde nicht erlaubt.' : e.code === 3 ? 'Die Standortabfrage hat zu lange gedauert.' : 'Standort ist gerade nicht verfügbar.')),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

/** Datei anbieten: Webapp per Download-Link, im Artifact über die downloads-Fähigkeit. */
export async function saveFile(filename: string, data: Blob | string, mime: string): Promise<'ok' | 'abgelehnt' | 'nicht-verfügbar'> {
  if (isArtifact) {
    const dl = await capability<any>('downloads', 5000);
    if (!dl) return 'nicht-verfügbar';
    try { await dl.save({ filename, data: typeof data === 'string' ? data : await data.text() }); return 'ok'; } catch { return 'abgelehnt'; }
  }
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'ok';
}
