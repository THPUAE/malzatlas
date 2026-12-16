// Bildverarbeitung: Ausrichten, dann verkleinern. Neu kodierte JPEG-Kopien enthalten
// keine EXIF-/GPS-Daten mehr.

export const ACCEPTED = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';

export class ImageFormatError extends Error {}

export function isHeic(file: File | Blob): boolean {
  const n = (file as File).name?.toLowerCase() ?? '';
  return /image\/hei[cf]/.test(file.type) || n.endsWith('.heic') || n.endsWith('.heif');
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Browser wenden die EXIF-Ausrichtung beim Dekodieren an.
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch { /* Fallback unten */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Dekodiert die Datei, bei HEIC mit Konvertierung, falls der Browser HEIC nicht selbst kann. */
export async function decodeAny(file: File | Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await decode(file);
  } catch (e) {
    if (!isHeic(file)) throw new ImageFormatError('Dieses Bild kann der Browser nicht lesen. Bitte als JPEG, PNG oder WebP wählen.');
    try {
      const { default: heic2any } = await import('heic2any');
      const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
      return await decode(Array.isArray(out) ? out[0] : out);
    } catch {
      throw new ImageFormatError('HEIC/HEIF lässt sich hier nicht umwandeln. Alternative: Auf dem iPhone unter Einstellungen › Kamera › Formate „Maximale Kompatibilität“ wählen oder das Foto über „Teilen › Als JPEG sichern“ exportieren.');
    }
  }
}

export interface Rendered { blob: Blob; w: number; h: number }

/** Zeichnet mit Drehung (Vielfache von 90°) und begrenzter Kantenlänge, Ausgabe als JPEG ohne Metadaten. */
export async function render(src: ImageBitmap | HTMLImageElement, maxEdge: number, rotate = 0, quality = 0.85, maxBytes?: number): Promise<Rendered> {
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const sh = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const w0 = Math.round(sw * scale), h0 = Math.round(sh * scale);
  const rot = ((rotate % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? h0 : w0;
  canvas.height = swap ? w0 : h0;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(src as CanvasImageSource, -w0 / 2, -h0 / 2, w0, h0);
  let q = quality;
  let blob = await toBlob(canvas, q);
  while (maxBytes && blob.size > maxBytes && q > 0.4) { q -= 0.1; blob = await toBlob(canvas, q); }
  return { blob, w: canvas.width, h: canvas.height };
}

function toBlob(canvas: HTMLCanvasElement, q: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht erzeugt werden'))), 'image/jpeg', q));
}

export async function sha256(blob: Blob): Promise<string | undefined> {
  try {
    const buf = await blob.arrayBuffer();
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch { return undefined; }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
}
export async function dataUrlToBlob(url: string): Promise<Blob> {
  const m = url.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!m) throw new Error('Ungültige Bilddaten');
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] || 'image/jpeg' });
}
