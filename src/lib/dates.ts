// Lokale Kalenderdaten ohne Zeitzonen-Umrechnung.
const pad = (n: number) => String(n).padStart(2, '0');

/** Heutiges lokales Datum des Geräts (nicht UTC). */
export function todayLocal(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function timeLocal(d = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * EXIF-Datum „2023:08:14 23:58:12“ → { date: '2023-08-14', time: '23:58' }.
 * Das gespeicherte Kalenderdatum ist die lokale Uhrzeit am Aufnahmeort und wird
 * bewusst NICHT in die aktuelle Zeitzone umgerechnet.
 */
export function parseExifDateTime(raw: unknown): { date: string; time?: string } | null {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  if (y === '0000' || mo === '00' || d === '00') return null;
  const mon = +mo, day = +d;
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
  return { date: `${y}-${mo}-${d}`, time: h ? `${h}:${mi}` : undefined };
}

export function formatDateDe(iso: string | null | undefined, long: boolean | 'monat' = false): string {
  if (!iso) return 'Datum offen';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('de-DE', long === 'monat' ? { day: '2-digit', month: 'short', year: 'numeric' } : long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
