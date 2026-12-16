import type { FieldMeta, ReviewForm, Suggestion } from '../types';

export const SOURCE_LABEL: Record<string, string> = {
  manuell: 'deine Eingabe', exif: 'Foto-Metadaten', gerät: 'Gerät', barcode: 'Barcode', claude: 'Claude-Bildanalyse',
  texterkennung: 'Texterkennung', openfoodfacts: 'Open Food Facts', bierdatenbank: 'Bierdatenbank', sammlung: 'deine Sammlung', katalog: 'Malzatlas-Katalog', schreibweise: 'Schreibweisen-Abgleich', beispiel: 'Beispieldaten',
};

/**
 * Übernimmt Vorschläge in das Formular, ohne manuelle Korrekturen zu überschreiben.
 * - Felder, die du angefasst hast (touched) oder bestätigt hast, bleiben unverändert.
 * - Widerspricht ein Vorschlag einem bereits erkannten Wert, wird das Feld auf „prüfen“ gesetzt
 *   und der alternative Wert als Konflikt angeboten.
 */
export function applySuggestions(form: ReviewForm, suggestions: Suggestion[]): ReviewForm {
  const next: ReviewForm = { ...form, meta: { ...form.meta }, conflicts: [...(form.conflicts ?? [])] };
  for (const s of suggestions) {
    const key = s.field as string;
    const meta: FieldMeta | undefined = next.meta[key];
    if (meta?.touched || meta?.status === 'bestätigt') continue;
    const cur = (next as unknown as Record<string, unknown>)[key];
    const curStr = typeof cur === 'string' ? cur.trim() : '';
    const val = s.value.trim();
    if (!val) continue;
    if (curStr && norm(curStr) !== norm(val)) {
      if (key === 'abvText') {
        const existing = next.conflicts!.find((c) => c.field === 'abvText');
        if (existing) { if (!existing.options.some((o) => norm(o.value) === norm(val))) existing.options.push({ label: `${val} (${SOURCE_LABEL[s.source]})`, value: val }); }
        else next.conflicts!.push({ field: 'abvText', options: [{ label: `${curStr} (${SOURCE_LABEL[meta?.source ?? 'manuell']})`, value: curStr }, { label: `${val} (${SOURCE_LABEL[s.source]})`, value: val }] });
      }
      next.meta[key] = { ...(meta ?? { status: 'prüfen' }), status: 'prüfen', evidence: [meta?.evidence, `${SOURCE_LABEL[s.source]}: ${val}${s.evidence ? ` („${s.evidence}“)` : ''}`].filter(Boolean).join(' · ') };
      continue;
    }
    (next as unknown as Record<string, unknown>)[key] = val;
    next.meta[key] = { status: s.uncertain ? 'prüfen' : 'erkannt', source: s.source, evidence: s.evidence, unit: s.unit };
  }
  return next;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/,/g, '.').replace(/% ?vol\.?/, '%').trim();

/** Markiert ein Feld als von dir bearbeitet. */
export function touch(form: ReviewForm, field: keyof ReviewForm, value: unknown): ReviewForm {
  const meta = { ...form.meta, [field as string]: { status: 'bestätigt', source: 'manuell', touched: true } as FieldMeta };
  const conflicts = (form.conflicts ?? []).filter((c) => c.field !== field);
  const next = { ...form, [field]: value, meta, conflicts };
  if (field === 'name' && form.image) delete next.image; // Produktbild gehört zum zugeordneten Bier
  return next;
}

export function statusOf(form: ReviewForm, field: string): FieldMeta['status'] {
  const m = form.meta[field];
  const v = (form as unknown as Record<string, unknown>)[field];
  if (m) return m.status;
  return v ? 'erkannt' : 'offen';
}

export function emptyForm(): ReviewForm {
  return { name: '', brewery: '', variant: '', style: '', originCountry: '', brewedAtText: '', abvText: '', barcode: '', volumeText: '', container: '', date: '', time: '', placeText: '', venue: '', tags: [], note: '', ingredients: '', plato: '', ibu: '', meta: {} };
}
