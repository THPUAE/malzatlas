import type { Conflict, PhotoMeta, Place, ReviewForm } from '../types';
import { formatDateDe } from './dates';

/**
 * Führt die Metadaten von Vorder- und Rückseite zu EINER Verkostung zusammen.
 * Regeln:
 * - Fehlt ein Wert auf einer Seite, gilt die andere Seite.
 * - Ein altes Galeriefoto hat Vorrang vor einer heutigen Kameraaufnahme (bis du es änderst).
 * - Zwei Galeriefotos mit unterschiedlichem Tag oder unterschiedlicher Stadt → gezielte Rückfrage.
 * - Der Fotoort ist nur ein Vorschlag für den Trinkort.
 * - Manuell bearbeitete Felder werden nie überschrieben.
 */
export function mergePhotoMeta(form: ReviewForm, metas: (PhotoMeta | undefined)[]): ReviewForm {
  const list = metas.filter(Boolean) as PhotoMeta[];
  const next: ReviewForm = { ...form, meta: { ...form.meta }, conflicts: (form.conflicts ?? []).filter((c) => c.field !== 'date' && c.field !== 'place') };
  const conflicts: Conflict[] = [];

  // ---- Datum
  if (!next.meta.date?.touched) {
    const gallery = list.filter((m) => m.origin === 'galerie' && m.date);
    const camera = list.filter((m) => m.origin === 'kamera' && m.date);
    const pool = gallery.length ? gallery : camera;
    const days = [...new Set(pool.map((m) => m.date!))];
    if (days.length === 1) {
      const m = pool.find((x) => x.date === days[0])!;
      next.date = days[0];
      next.time = m.time ?? '';
      next.meta.date = { status: 'erkannt', source: m.origin === 'galerie' ? 'exif' : 'gerät', evidence: m.origin === 'galerie' ? `Aufnahmedatum im Foto${m.offset ? ` (Zeitzone ${m.offset})` : ''}` : 'Aufnahmezeitpunkt auf diesem Gerät' };
      if (gallery.length && camera.length && camera[0].date !== days[0]) {
        next.meta.date.evidence += ' · Rückseite heute ergänzt, älteres Foto hat Vorrang';
      }
    } else if (days.length > 1) {
      next.date = '';
      next.meta.date = { status: 'prüfen', source: 'exif', evidence: 'Die Fotos haben unterschiedliche Aufnahmetage' };
      conflicts.push({ field: 'date', options: days.map((d) => ({ label: formatDateDe(d, true), value: d })) });
    } else if (!next.date) {
      next.meta.date = { status: 'offen' };
    }
  }

  // ---- Ort
  if (!next.meta.place?.touched) {
    const galleryPlaces = list.filter((m) => m.place && m.origin === 'galerie');
    const withPlace = galleryPlaces.length ? galleryPlaces : list.filter((m) => m.place);
    const byCity = new Map<string, Place>();
    for (const m of withPlace) byCity.set(String(m.place!.cityId ?? m.place!.name), m.place!);
    if (byCity.size === 1) {
      const p = [...byCity.values()][0];
      next.place = p;
      next.placeText = p.name;
      next.meta.place = { status: 'erkannt', source: p.source === 'gerät' ? 'gerät' : 'exif', evidence: p.source === 'gerät' ? 'Einmalige Standortabfrage, Stadt als Vorschlag' : 'Fotoort als Vorschlag für den Trinkort' };
    } else if (byCity.size > 1) {
      next.place = undefined;
      next.placeText = '';
      next.meta.place = { status: 'prüfen', source: 'exif', evidence: 'Die Fotos wurden in unterschiedlichen Städten aufgenommen' };
      conflicts.push({ field: 'place', options: [...byCity.values()].map((p) => ({ label: `${p.name}${p.region ? `, ${p.region}` : ''}${p.country ? ` (${p.country})` : ''}`, value: String(p.cityId ?? p.name), place: p })) });
    } else if (!next.place && !next.placeText) {
      next.meta.place = { status: 'offen' };
    }
  }
  next.conflicts = [...(next.conflicts ?? []), ...conflicts];
  return next;
}
