// Kopiert Tesseract-Programm und Sprachdaten (Deutsch, Englisch) in public/ocr, damit die Texterkennung
// ohne externen Dienst direkt aus der App geladen wird. Lizenzen: tesseract.js (Apache-2.0), tessdata (Apache-2.0).
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const out = 'public/ocr'; mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz', 'deu.traineddata.gz.wasm'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz.wasm'],
];
for (const [from, to] of files) if (existsSync(from)) copyFileSync(from, `${out}/${to}`);
// Fehler in tesseract.js 6.0.1: Werden Sprachdaten als { code, data } übergeben, initialisiert der Worker mit den
// Bytes statt mit dem Sprachcode. Wir korrigieren genau diese Stelle in unserer Kopie des Workers.
const wp = `${out}/worker.min.js`;
const src = readFileSync(wp, 'utf8');
const bad = 'return"string"==typeof t?t:t.data}';
if (src.split(bad).length === 2) writeFileSync(wp, src.replace(bad, 'return"string"==typeof t?t:t.code}'));
else if (!src.includes('return"string"==typeof t?t:t.code}')) throw new Error('worker.min.js: erwartete Stelle für die Sprachcode-Korrektur nicht gefunden');
console.log('OCR-Dateien bereit in', out);
