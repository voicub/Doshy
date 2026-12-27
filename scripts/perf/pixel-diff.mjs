#!/usr/bin/env node
// Pixel difference of two PNG screenshots of the same size (what the benchmark's --shots writes), for the before and after of a rendering change. No dependencies.
//   node scripts/perf/pixel-diff.mjs before.png after.png [--out diff.png] [--threshold 8] [--json]
// Prints the share of pixels whose largest channel differs by more than the threshold (default 8 of 255), the mean absolute difference and the biggest one; --out writes an
// image where a differing pixel is red (brighter = bigger difference) over a dimmed copy of `after`, so the places that changed can be looked at.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

/** Decodes an 8 bit, non interlaced RGB or RGBA PNG (what Chrome's Page.captureScreenshot writes) to { width, height, rgba }. */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 4;
  const parts = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString('ascii', at + 4, at + 8);
    const body = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[12] !== 0) throw new Error('only 8 bit non interlaced PNG');
      channels = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
      if (!channels) throw new Error('only RGB or RGBA PNG');
    } else if (type === 'IDAT') parts.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4, 255);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 255;
    }
    for (let x = 0; x < width; x++)
      for (let k = 0; k < channels; k++) out[(y * width + x) * 4 + k] = line[x * channels + k];
    prev = line;
  }
  return { width, height, rgba: out };
}

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function encodePng({ width, height, rgba }) {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++)
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Compares two decoded images: share of pixels over the threshold, mean and biggest channel difference, and the red diff image. */
export function compare(a, b, threshold = 8) {
  if (a.width !== b.width || a.height !== b.height) throw new Error('the pictures differ in size');
  const n = a.width * a.height;
  const diff = Buffer.alloc(n * 4, 255);
  let over = 0;
  let sum = 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(a.rgba[i * 4 + k] - b.rgba[i * 4 + k]));
    sum += d;
    max = Math.max(max, d);
    const dim = (v) => 255 - ((255 - v) >> 2);
    if (d > threshold) {
      over++;
      diff[i * 4] = 255;
      diff[i * 4 + 1] = 255 - Math.min(255, d * 4);
      diff[i * 4 + 2] = 255 - Math.min(255, d * 4);
    } else for (let k = 0; k < 3; k++) diff[i * 4 + k] = dim(b.rgba[i * 4 + k]);
  }
  return {
    pixels: n,
    overThreshold: over,
    overPercent: Number(((over / n) * 100).toFixed(3)),
    meanDiff: Number((sum / n).toFixed(3)),
    maxDiff: max,
    image: { width: a.width, height: a.height, rgba: diff },
  };
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? undefined : args[i + 1];
  };
  const [fa, fb] = args.filter((x, i) => !x.startsWith('--') && !args[i - 1]?.startsWith('--'));
  if (!fa || !fb) {
    console.error('usage: pixel-diff.mjs before.png after.png [--out diff.png] [--threshold 8]');
    process.exit(2);
  }
  const r = compare(
    decodePng(readFileSync(fa)),
    decodePng(readFileSync(fb)),
    Number(flag('threshold') ?? 8),
  );
  if (flag('out')) writeFileSync(flag('out'), encodePng(r.image));
  const { image, ...summary } = r;
  void image;
  console.log(JSON.stringify(summary));
}
