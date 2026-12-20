#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS = path.join(DIST, 'assets');

const MAX_ENTRY_GZIP_BYTES = 350 * 1024; // 350 KB gzip budget

if (!fs.existsSync(DIST) || !fs.existsSync(ASSETS)) {
  console.error('FAIL: dist/assets not found. Run npm run build first.');
  process.exit(1);
}

const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');
const entryMatch = indexHtml.match(/<script[^>]+type="module"[^>]+src="\/assets\/([^"]+\.js)"/);
if (!entryMatch) {
  console.error('FAIL: Could not identify initial module script in dist/index.html.');
  process.exit(1);
}

const entryFile = entryMatch[1];
const jsFiles = fs
  .readdirSync(ASSETS)
  .filter((f) => f.endsWith('.js'))
  .sort();

console.log('Bundle Size Report (dist/assets/*.js):');
let entryGzipBytes = 0;
let initialPreloadGzipBytes = 0;
const preloadMatches = [...indexHtml.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/assets\/([^"]+\.js)"/g)].map(
  (m) => m[1]
);

for (const file of jsFiles) {
  const buf = fs.readFileSync(path.join(ASSETS, file));
  const gzBytes = zlib.gzipSync(buf, { level: 9 }).length;
  const tag =
    file === entryFile
      ? ' [ENTRY]'
      : preloadMatches.includes(file)
      ? ' [PRELOAD]'
      : '';
  if (file === entryFile) entryGzipBytes = gzBytes;
  if (file === entryFile || preloadMatches.includes(file)) initialPreloadGzipBytes += gzBytes;
  console.log(
    `  ${file.padEnd(42)} ${(buf.length / 1024).toFixed(1).padStart(7)} kB raw | ${(gzBytes / 1024).toFixed(1).padStart(6)} kB gzip${tag}`
  );
}

console.log(
  `\nInitial Entry JS (${entryFile}): ${(entryGzipBytes / 1024).toFixed(2)} kB gzip (budget <= 350.00 kB)`
);
console.log(
  `Entry + modulepreload total: ${(initialPreloadGzipBytes / 1024).toFixed(2)} kB gzip`
);

if (entryGzipBytes > MAX_ENTRY_GZIP_BYTES) {
  console.error(
    `FAIL: Initial entry JS ${(entryGzipBytes / 1024).toFixed(2)} kB gzip exceeds 350 KB limit.`
  );
  process.exit(1);
}
if (initialPreloadGzipBytes > MAX_ENTRY_GZIP_BYTES) {
  console.warn(
    `WARN: Entry + modulepreload (${(initialPreloadGzipBytes / 1024).toFixed(2)} kB gzip) exceeds 350 KB; inspect vendor splits.`
  );
} else {
  console.log('PASS: Both entry and preloaded initial JS stay within the 350 KB gzip budget.');
}
