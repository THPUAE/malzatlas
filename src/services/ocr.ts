// Lokale Texterkennung mit Tesseract.js (Webapp und Claude-Artifact). Programm und Sprachdaten (Deutsch, Englisch) liegen
// in der App selbst unter ./ocr/ – die Fotos verlassen das Gerät nicht, es wird kein externer Dienst gefragt.
// Standardmäßig eingeschaltet; im Profil abschaltbar.
import type { Suggestion } from '../types';
import { parseAbv, parsePlato, parseVolumeMl } from '../lib/parse';

const KEY = 'malzatlas.ocr';
export const ocrEnabled = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setOcrEnabled = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* */ } };
export const ocrAvailable = () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';

/** Wertet erkannten Text aus. Exportiert für Tests. */
export function suggestionsFromText(text: string, sideLabel: string): Suggestion[] {
  const out: Suggestion[] = [];
  const a = parseAbv(text);
  if (a) out.push({ field: 'abvText', value: a.abv.kind === 'prozent' ? `${String(a.abv.value).replace('.', ',')} % vol.` : a.abv.kind === 'unter05' ? '< 0,5 % vol.' : 'alkoholfrei', source: 'texterkennung', evidence: `„${a.evidence}“ auf der ${sideLabel}`, uncertain: true });
  const v = parseVolumeMl(text);
  if (v) out.push({ field: 'volumeText', value: `${v.ml} ml`, source: 'texterkennung', evidence: `„${v.evidence}“ auf der ${sideLabel}`, uncertain: true });
  const p = parsePlato(text);
  if (p) out.push({ field: 'plato', value: String(p.plato).replace('.', ','), source: 'texterkennung', evidence: `„${p.evidence}“ auf der ${sideLabel}`, unit: '°P', uncertain: true });
  const ibu = text.match(/\bIBU\s*[:.]?\s*(\d{1,3})\b|\b(\d{1,3})\s*IBU\b/i);
  if (ibu) out.push({ field: 'ibu', value: ibu[1] ?? ibu[2], source: 'texterkennung', evidence: `„${ibu[0]}“ auf der ${sideLabel}`, uncertain: true });
  const brew = text.split('\n').map((l) => l.trim()).find((l) => /(brauerei|brauhaus|br[äa]u\b|brewery|brewing|brouwerij|brasserie|cervecer[íi]a|birrificio)/i.test(l) && l.length >= 6 && l.length < 70);
  if (brew) out.push({ field: 'brewery', value: brew.replace(/^[^\p{L}]+|[^\p{L}.)]+$/gu, ''), source: 'texterkennung', evidence: `Zeile auf der ${sideLabel}`, uncertain: true });
  return out;
}

export interface OcrLine { text: string; conf: number; height: number }
export interface OcrResult { suggestions: Suggestion[]; text: string; lines: OcrLine[] }

/** Wählt den wahrscheinlichsten Biernamen: die größte, gut lesbare Zeile ohne Mengen- oder Adressangaben. */
export function nameFromLines(lines: OcrLine[]): string | null {
  const ok = lines.filter((l) => {
    const t = l.text.trim();
    const letters = (t.match(/\p{L}/gu) ?? []).length;
    return letters >= 3 && t.length <= 48 && l.conf >= 55 && letters / t.length > 0.6 && !/(%|\bvol\b|\bml\b|\bcl\b|www\.|https?:|zutaten|ingredients|mindestens|haltbar|best before|pfand|brauerei|brewery|brewing|br[äa]u\b)/i.test(t);
  });
  if (!ok.length) return null;
  const maxH = Math.max(...ok.map((l) => l.height));
  const big = ok.filter((l) => l.height >= maxH * 0.8);
  const line = big.sort((a, b) => b.conf - a.conf)[0];
  return line.text.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}!.)]+$/gu, '');
}

let workerP: Promise<import('tesseract.js').Worker> | null = null;

/** Bricht ab, wenn die Texterkennung nicht rechtzeitig antwortet – der Scan läuft dann ohne sie weiter. */
function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${what} dauert zu lange`)), ms))]);
}

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import('tesseract.js');
      const base = new URL('./ocr/', document.baseURI).href;
      // Sprachdaten lädt die Seite selbst (Endung .wasm, weil Claude-Artifacts .gz-Dateien nicht ausliefern)
      // und reicht sie als Bytes an Tesseract weiter.
      const langs = await Promise.all(['deu', 'eng'].map(async (code) => {
        const r = await fetch(base + code + '.traineddata.gz.wasm');
        if (!r.ok) throw new Error(`Sprachdaten ${code} nicht ladbar (${r.status})`);
        return { code, data: new Uint8Array(await r.arrayBuffer()) };
      }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = await createWorker(langs as any, 1, { workerPath: base + 'worker.min.js', corePath: base, gzip: true, workerBlobURL: false, cacheMethod: 'none', errorHandler: () => undefined });
      return w;
    })();
    workerP.catch(() => { workerP = null; });
  }
  return workerP;
}

export async function recognizeText(blob: Blob, sideLabel: string, signal: AbortSignal): Promise<OcrResult> {
  if (!ocrAvailable() || !ocrEnabled()) return { suggestions: [], text: '', lines: [] };
  const worker = await within(getWorker(), 90000, 'Das Laden der Texterkennung');
  if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  const pass = async (img: Blob | HTMLCanvasElement) => {
    const { data } = await within(worker.recognize(img, {}, { text: true, blocks: true }), 90000, 'Die Texterkennung');
    if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    const ls: OcrLine[] = [];
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) ls.push({ text: l.text.trim(), conf: l.confidence, height: l.bbox.y1 - l.bbox.y0 });
    return { text: data.text ?? '', lines: ls };
  };
  const first = await pass(blob);
  let text = first.text; let lines = first.lines;
  // Szenenfotos (Flasche klein im Bild, gewölbtes Etikett, wenig Kontrast): zusätzlich mit verstärktem Kontrast
  // und vergrößertem Bildausschnitt lesen. Saubere Etikettenfotos brauchen das nicht.
  if (textQuality(first.lines) < 3) {
    const variants = await enhancedVariants(blob).catch(() => [] as HTMLCanvasElement[]);
    let best = first; let bestQ = textQuality(first.lines);
    for (const v of variants) {
      const r = await pass(v);
      text += '\n' + r.text;
      const q = textQuality(r.lines);
      if (q > bestQ) { best = r; bestQ = q; }
    }
    lines = best.lines; // Schriftgrößen nur innerhalb eines Durchgangs vergleichbar
  }
  return { suggestions: suggestionsFromText(text, sideLabel), text, lines };
}

/** Anzahl sicher erkannter Wörter (mindestens 3 Buchstaben) – grobes Maß, ob ein Durchgang brauchbar war. */
export function textQuality(lines: OcrLine[]): number {
  let n = 0;
  for (const l of lines) if (l.conf >= 60) for (const w of l.text.split(/\s+/)) if (/^[\p{L}]{3,}$/u.test(w)) n++;
  return n;
}

/** Graustufen mit automatischem Kontrast: ganzes Bild und vergrößerter Mittelteil. */
async function enhancedVariants(blob: Blob): Promise<HTMLCanvasElement[]> {
  const bmp = await createImageBitmap(blob);
  const make = (sx: number, sy: number, sw: number, sh: number, maxEdge: number) => {
    const scale = Math.min(2, maxEdge / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height); const d = img.data;
    const hist = new Uint32Array(256); const g = new Uint8ClampedArray(d.length / 4);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000; g[j] = v; hist[g[j]]++; }
    const cut = g.length * 0.01; let lo = 0, hi = 255, acc = 0;
    for (; lo < 255 && (acc += hist[lo]) < cut; lo++);
    acc = 0; for (; hi > 0 && (acc += hist[hi]) < cut; hi--);
    const span = Math.max(1, hi - lo);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = ((g[j] - lo) * 255) / span; d[i] = d[i + 1] = d[i + 2] = v; }
    ctx.putImageData(img, 0, 0);
    return c;
  };
  const W = bmp.width, H = bmp.height;
  const out = [make(0, 0, W, H, 2000), make(W * 0.1, H * 0.15, W * 0.8, H * 0.8, 2400)];
  bmp.close?.();
  return out;
}
