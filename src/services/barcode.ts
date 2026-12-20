// Lokale Barcode-Erkennung (EAN/UPC) – nichts verlässt das Gerät.
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library';
import { isValidGtin, normalizeGtin } from '../lib/gtin';

const hints = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
  [DecodeHintType.TRY_HARDER, true],
]);

function luminance(img: CanvasImageSource, w: number, h: number, rotate: boolean): { data: Uint8ClampedArray; w: number; h: number } {
  const c = document.createElement('canvas');
  c.width = rotate ? h : w; c.height = rotate ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  if (rotate) { ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); }
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const lum = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) lum[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  return { data: lum, w: c.width, h: c.height };
}

/** Sucht einen Barcode im Bild. Gibt nur Codes mit gültiger Prüfziffer zurück. */
export async function detectBarcode(blob: Blob): Promise<string | null> {
  // 1) Native BarcodeDetector (z. B. Chrome auf Android)
  try {
    const BD = (window as unknown as { BarcodeDetector?: new (o: unknown) => { detect(i: ImageBitmapSource): Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (BD) {
      const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      const bmp = await createImageBitmap(blob);
      const found = await det.detect(bmp);
      for (const f of found) { const c = normalizeGtin(f.rawValue); if (isValidGtin(c)) return c; }
    }
  } catch { /* weiter mit ZXing */ }
  // 2) ZXing (läuft überall, auch auf iOS)
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(blob); } catch { return null; }
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  for (const rot of [false, true]) {
    try {
      const l = luminance(bmp, w, h, rot);
      const src = new RGBLuminanceSource(l.data, l.w, l.h);
      const res = reader.decode(new BinaryBitmap(new HybridBinarizer(src)));
      const c = normalizeGtin(res.getText());
      if (isValidGtin(c)) return c;
    } catch { /* nichts gefunden */ }
  }
  return null;
}

/** Für den Live-Scanner: ein Kamerabild (Ausschnitt) prüfen. Schnell, ohne TRY_HARDER-Drehung. */
const liveReader = (() => { const r = new MultiFormatReader(); r.setHints(hints); return r; })();
type BDType = new (o: unknown) => { detect(i: ImageBitmapSource): Promise<{ rawValue: string }[]> };
let liveBD: InstanceType<BDType> | null | undefined;
export async function detectBarcodeFrame(src: HTMLCanvasElement): Promise<string | null> {
  if (liveBD === undefined) {
    try { const BD = (window as unknown as { BarcodeDetector?: BDType }).BarcodeDetector; liveBD = BD ? new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }) : null; } catch { liveBD = null; }
  }
  if (liveBD) {
    try { for (const f of await liveBD.detect(src)) { const c = normalizeGtin(f.rawValue); if (isValidGtin(c)) return c; } return null; } catch { liveBD = null; }
  }
  for (const rot of [false, true]) {
    try {
      const l = luminance(src, src.width, src.height, rot);
      const res = liveReader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(l.data, l.w, l.h))));
      const c = normalizeGtin(res.getText());
      if (isValidGtin(c)) return c;
    } catch { /* kein Code in diesem Bild */ } finally { liveReader.reset(); }
  }
  return null;
}
