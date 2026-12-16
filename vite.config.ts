import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, statSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Erzeugt den Service Worker mit der Liste der App-Dateien (App-Oberfläche offline, keine Kartenkacheln). */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'malzatlas-sw',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(relative(outDir, p).split('\\').join('/')); } };
      walk(outDir);
      const shell = files.filter((f) => f !== 'sw.js' && !f.startsWith('data/cities') && !/tesseract|heic2any|^ocr\//i.test(f));
      const version = Date.now().toString(36);
      const tpl = readFileSync('src/sw-template.js', 'utf8').replace('__VERSION__', version).replace('__SHELL__', JSON.stringify(['./', ...shell.map((f) => './' + f)]));
      writeFileSync(join(outDir, 'sw.js'), tpl);
    },
  };
}

/** Im Claude-Artifact: kein Manifest und kein Service Worker (dort nicht erlaubt). */
function artifactHtml(): Plugin {
  return {
    name: 'malzatlas-artifact-html',
    transformIndexHtml: (html) => html.replace(/\s*<link rel="manifest"[^>]*>/, '').replace(/\s*<link rel="apple-touch-icon"[^>]*>/, ''),
    // Die lokale Texterkennung (./ocr) läuft auch im Artifact – so können auch Gäste ohne Claude-Zugang scannen.
    closeBundle() { rmSync('dist-artifact/manifest.webmanifest', { force: true }); },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'artifact' ? [artifactHtml()] : [serviceWorker()])],
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
  },
}));
