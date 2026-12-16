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
  const { data } = await within(worker.recognize(blob, {}, { text: true, blocks: true }), 90000, 'Die Texterkennung');
  if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  const lines: OcrLine[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) lines.push({ text: l.text.trim(), conf: l.confidence, height: l.bbox.y1 - l.bbox.y0 });
  const text = data.text ?? '';
  return { suggestions: suggestionsFromText(text, sideLabel), text, lines };
}
