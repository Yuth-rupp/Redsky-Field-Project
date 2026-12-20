import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function roundedRectMask(px, py, size, radius) {
  const cx = Math.abs(px - size / 2) - (size / 2 - radius);
  const cy = Math.abs(py - size / 2) - (size / 2 - radius);
  const dist = Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - radius;
  return clamp(0.5 - dist);
}

// Signed distance approximation to stylized tilted chili/leaf drop emblem
function emblemMask(u, v) {
  // u, v in [-1, 1] centered
  // Main lime body: curved teardrop tapered toward bottom-left
  const cx = u - 0.04 + 0.22 * (v * v);
  const cy = v - 0.02;
  const rBase = 0.28 * clamp(1 - Math.max(0, v - 0.02) * 0.92, 0.08, 1);
  const rTop = 0.28 * clamp(1 - Math.max(0, -v - 0.14) * 1.15, 0.06, 1);
  const r = v >= 0 ? rBase : rTop;
  const bodyDist = Math.hypot(cx + 0.14 * v, cy * 0.72) - r;

  // Stem curved arc top-right
  const su = u - 0.18;
  const sv = v + 0.42;
  const stemDist = Math.abs(Math.hypot(su - 0.08, sv - 0.12) - 0.18) - 0.042;
  const inStem = su > -0.1 && sv < 0.06 && su < 0.28;
  const stemAlpha = inStem ? clamp(0.5 - stemDist * 28) : 0;

  return {
    bodyAlpha: clamp(0.5 - bodyDist * 30),
    stemAlpha,
  };
}

function renderIcon(size, { maskable = false, radiusRatio = 0.22 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const contentScale = maskable ? 0.68 : 0.92; // generous safe-zone margin for maskable icons

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const nx = px / size;
      const ny = py / size;

      // Full-bleed gradient for maskable, rounded squircle for standard icons
      const bgAlpha = maskable ? 1 : roundedRectMask(px, py, size, size * radiusRatio);

      // Sky blue (#3B93E3 -> #3085D2 -> #17242B)
      const diag = clamp((nx * 0.6 + ny * 0.75));
      let r = diag < 0.55 ? mix(59, 48, diag / 0.55) : mix(48, 23, (diag - 0.55) / 0.45);
      let g = diag < 0.55 ? mix(147, 133, diag / 0.55) : mix(133, 36, (diag - 0.55) / 0.45);
      let b = diag < 0.55 ? mix(227, 210, diag / 0.55) : mix(210, 43, (diag - 0.55) / 0.45);

      // Soft inner glow top-left
      const glow = Math.exp(-((nx - 0.28) ** 2 + (ny - 0.22) ** 2) * 5.2);
      r = mix(r, 120, glow * 0.22);
      g = mix(g, 198, glow * 0.22);
      b = mix(b, 255, glow * 0.22);

      // Normalized centered coords scaled for safe zone
      const u = ((nx - 0.5) * 2) / contentScale;
      const v = ((ny - 0.5) * 2) / contentScale;

      // Subtle dashed orbital ring
      const ringDist = Math.abs(Math.hypot(u, v) - 0.74);
      const angle = Math.atan2(v, u);
      const dash = Math.sin(angle * 12) > 0 ? 1 : 0;
      const ringAlpha = clamp(0.5 - ringDist * 38) * dash * 0.24;
      r = mix(r, 255, ringAlpha);
      g = mix(g, 255, ringAlpha);
      b = mix(b, 255, ringAlpha);

      // Subtle contour waves underneath emblem
      const wave1 = Math.abs(v - (0.42 - 0.14 * Math.sin((u + 0.6) * 1.4))) - 0.022;
      if (Math.abs(u) < 0.66) {
        const wA = clamp(0.5 - wave1 * 34) * 0.24;
        r = mix(r, 255, wA);
        g = mix(g, 255, wA);
        b = mix(b, 255, wA);
      }

      // Emblem (Hero Lime #D0F24B)
      const { bodyAlpha, stemAlpha } = emblemMask(u, v);
      const fgAlpha = Math.max(bodyAlpha, stemAlpha);
      if (fgAlpha > 0) {
        const shade = clamp((u + v) * 0.4 + 0.5);
        const lr = mix(221, 184, shade);
        const lg = mix(249, 222, shade);
        const lb = mix(110, 45, shade);
        r = mix(r, lr, fgAlpha);
        g = mix(g, lg, fgAlpha);
        b = mix(b, lb, fgAlpha);

        // Specular highlight dot on upper body
        const specDist = Math.hypot(u - 0.16, v + 0.14);
        const specA = clamp(0.5 - (specDist - 0.06) * 28) * bodyAlpha * 0.55;
        r = mix(r, 255, specA);
        g = mix(g, 255, specA);
        b = mix(b, 255, specA);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(clamp(r, 0, 255));
      buf[idx + 1] = Math.round(clamp(g, 0, 255));
      buf[idx + 2] = Math.round(clamp(b, 0, 255));
      buf[idx + 3] = Math.round(clamp(bgAlpha * 255, 0, 255));
    }
  }
  return encodePng(size, size, buf);
}

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const targets = [
  { file: 'pwa-192x192.png', size: 192, maskable: false, radiusRatio: 0.22 },
  { file: 'pwa-512x512.png', size: 512, maskable: false, radiusRatio: 0.22 },
  { file: 'pwa-maskable-512x512.png', size: 512, maskable: true, radiusRatio: 0 },
  { file: 'apple-touch-icon.png', size: 180, maskable: false, radiusRatio: 0 },
];

for (const t of targets) {
  const png = renderIcon(t.size, { maskable: t.maskable, radiusRatio: t.radiusRatio });
  const out = path.join(PUBLIC_DIR, t.file);
  fs.writeFileSync(out, png);
  console.log(`Generated ${t.file} (${png.length} bytes)`);
}
