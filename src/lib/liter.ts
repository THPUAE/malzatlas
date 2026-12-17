// Getrunkene Menge zusammenrechnen (aus der bei der Verkostung eingetragenen Menge).
export type Zeitraum = 'gesamt' | 'jahr' | 'monat';
export interface LiterSumme { liter: number; mitMenge: number; ohneMenge: number }

export function imZeitraum(date: string | null | undefined, z: Zeitraum, heute = new Date()): boolean {
  if (z === 'gesamt') return true;
  if (!date) return false;
  const y = String(heute.getFullYear()); const m = String(heute.getMonth() + 1).padStart(2, '0');
  return z === 'jahr' ? date.startsWith(y) : date.startsWith(`${y}-${m}`);
}

/** Summiert Mengen in ml (plausibel: 10 ml bis 10 l je Eintrag) zu Litern. */
export function literSumme(eintraege: { date?: string | null; ml?: number | null }[], z: Zeitraum = 'gesamt', heute = new Date()): LiterSumme {
  let ml = 0, mit = 0, ohne = 0;
  for (const e of eintraege) {
    if (!imZeitraum(e.date, z, heute)) continue;
    if (typeof e.ml === 'number' && e.ml >= 10 && e.ml <= 10000) { ml += e.ml; mit++; } else ohne++;
  }
  return { liter: Math.round(ml / 10) / 100, mitMenge: mit, ohneMenge: ohne };
}

export const literText = (l: number) => `${l.toLocaleString('de-DE', { minimumFractionDigits: l < 10 ? 2 : 1, maximumFractionDigits: l < 10 ? 2 : 1 })} l`;
