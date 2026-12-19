#!/usr/bin/env node
// The app icons, drawn from one list of shapes and written as the SVG and the four PNGs the manifest names (public/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png,
// apple-touch-icon.png) and the Home Assistant brand images (doshy/, custom_components/doshy/brand/). Deterministic and dependency-free (node:zlib only): run `node scripts/make-icons.mjs` after changing the mark and commit the files.
// The mark: a quiet brass house on warm ink inside a fine dial ring with twelve ticks (the Atelier palette of src/app/theme-tokens.css: ink #15130f, brass #d6b87c).
//   node scripts/make-icons.mjs [--check]   --check compares with the files on disk and exits 1 when they differ (npm test).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const INK = [0x15, 0x13, 0x0f];
const INK_LIFT = [0x1f, 0x1b, 0x15]; // the lamp over the middle of the plate
const BRASS = [0xd6, 0xb8, 0x7c];
const HEX = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** The mark on a 512 canvas, centred at 256, scaled by `k` around the centre. Strokes are { pts, w, a, close } polylines with round caps and joins; `diamond` is a filled rhombus. */
export function shapes(k = 1) {
  const p = (x, y) => [256 + (x - 256) * k, 256 + (y - 256) * k];
  const out = [{ ring: { r: 198 * k, w: 3.2 * k }, a: 0.6 }];
  for (let i = 0; i < 12; i++) {
    const major = i % 3 === 0;
    const t = (i * Math.PI) / 6;
    const r0 = (major ? 172 : 182) * k;
    const r1 = 190 * k;
    out.push({
      pts: [
        [256 + Math.sin(t) * r0, 256 - Math.cos(t) * r0],
        [256 + Math.sin(t) * r1, 256 - Math.cos(t) * r1],
      ],
      w: (major ? 4.4 : 3) * k,
      a: major ? 0.9 : 0.55,
    });
  }
  out.push({ pts: [p(172, 262), p(256, 186), p(340, 262)], w: 11 * k, a: 1 }); // the roof
  out.push({ pts: [p(192, 246), p(192, 334), p(320, 334), p(320, 246)], w: 11 * k, a: 1 }); // the walls
  out.push({ diamond: { c: p(256, 296), r: 17 * k }, a: 1 }); // the door, as a diamond
  return out;
}

const dist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

/** Coverage (0 to 1) of one shape at a point, with a one pixel soft edge. */
function cover(s, x, y, soft) {
  let d;
  if (s.ring) d = Math.abs(Math.hypot(x - 256, y - 256) - s.ring.r) - s.ring.w / 2;
  else if (s.diamond) {
    const { c, r } = s.diamond;
    d = Math.abs(x - c[0]) + Math.abs(y - c[1]) - r;
    d /= Math.SQRT2;
  } else {
    d = Infinity;
    for (let i = 0; i + 1 < s.pts.length; i++) {
      const [a, b] = [s.pts[i], s.pts[i + 1]];
      d = Math.min(d, dist(x, y, a[0], a[1], b[0], b[1]));
    }
    d -= s.w / 2;
  }
  return Math.max(0, Math.min(1, 0.5 - d / soft));
}

const SUPER = 3;
/** The icon as RGB bytes, w x h: warm ink with a soft lamp, then the shapes, supersampled 3 x 3. */
export function render(w, h, k) {
  const list = shapes(k);
  const scale = 512 / Math.min(w, h);
  const [ox, oy] = [(w * scale - 512) / 2, (h * scale - 512) / 2]; // the mark stays centred on a wide canvas
  const px = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SUPER; sy++)
        for (let sx = 0; sx < SUPER; sx++) {
          const x = (i + (sx + 0.5) / SUPER) * scale - ox;
          const y = (j + (sy + 0.5) / SUPER) * scale - oy;
          const lamp = Math.max(0, 1 - Math.hypot(x - 256, y - 230) / 330);
          const c = INK.map((v, n) => v + (INK_LIFT[n] - v) * lamp * lamp);
          for (const s of list) {
            const a = cover(s, x, y, scale) * s.a;
            if (a > 0) for (let n = 0; n < 3; n++) c[n] += (BRASS[n] - c[n]) * a;
          }
          for (let n = 0; n < 3; n++) acc[n] += c[n];
        }
      for (let n = 0; n < 3; n++) px[(j * w + i) * 3 + n] = Math.round(acc[n] / (SUPER * SUPER));
    }
  return px;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let b = 0; b < 8; b++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};

/** An 8-bit RGB PNG. */
export function png(w, h, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) rgb.copy(rows, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The same shapes as an SVG (the favicon and the any-size icon). */
export function svg() {
  const f = (n) => Number(n.toFixed(2));
  const parts = shapes(1).map((s) => {
    const o = f(s.a);
    if (s.ring)
      return `<circle cx="256" cy="256" r="${f(s.ring.r)}" fill="none" stroke="${HEX(BRASS)}" stroke-opacity="${o}" stroke-width="${f(s.ring.w)}"/>`;
    if (s.diamond) {
      const { c, r } = s.diamond;
      return `<path d="M${f(c[0])} ${f(c[1] - r)}L${f(c[0] + r)} ${f(c[1])}L${f(c[0])} ${f(c[1] + r)}L${f(c[0] - r)} ${f(c[1])}Z" fill="${HEX(BRASS)}"/>`;
    }
    const d = s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
    return `<path d="${d}" fill="none" stroke="${HEX(BRASS)}" stroke-opacity="${o}" stroke-width="${f(s.w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Doshy">
  <defs>
    <radialGradient id="lamp" cx="50%" cy="45%" r="65%">
      <stop offset="0" stop-color="${HEX(INK_LIFT)}"/>
      <stop offset="1" stop-color="${HEX(INK)}"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#lamp)"/>
  ${parts.join('\n  ')}
</svg>
`;
}

// The maskable icon is cropped by the launcher to a circle or a rounded square: everything stays inside the centre 80 % (the safe zone), so the mark is drawn at 0.78.
const FILES = [
  ['public/icon-512.png', () => png(512, 512, render(512, 512, 1))],
  ['public/icon-192.png', () => png(192, 192, render(192, 192, 1))],
  ['public/apple-touch-icon.png', () => png(180, 180, render(180, 180, 1))],
  ['public/icon-maskable-512.png', () => png(512, 512, render(512, 512, 0.78))],
  ['public/icon.svg', () => Buffer.from(svg())],
  // the Home Assistant add-on and integration brand images
  ['doshy/icon.png', () => png(128, 128, render(128, 128, 1))],
  ['doshy/logo.png', () => png(250, 100, render(250, 100, 1.15))],
  ['custom_components/doshy/brand/icon.png', () => png(256, 256, render(256, 256, 1))],
  ['custom_components/doshy/brand/icon@2x.png', () => png(512, 512, render(512, 512, 1))],
];

function main() {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [name, make] of FILES) {
    const data = make();
    const path = join(ROOT, name);
    if (check) {
      let disk = null;
      try {
        disk = readFileSync(path);
      } catch {
        // missing counts as stale
      }
      if (!disk || !disk.equals(data)) {
        stale++;
        console.log(`stale: ${name}`);
      }
    } else {
      writeFileSync(path, data);
      console.log(`wrote ${name} (${data.length} bytes)`);
    }
  }
  if (stale) {
    console.log('run `node scripts/make-icons.mjs` and commit the icons');
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
