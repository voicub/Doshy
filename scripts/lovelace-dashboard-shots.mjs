#!/usr/bin/env node
// Screenshots of the generated dashboard on the preview page (scripts/lovelace-fake/dashboard.html: the real Doshy bundle, synthetic values, built-in cards as placeholders), as WebP.
//   node scripts/lovelace-dashboard-shots.mjs --out docs/lovelace-dashboard/shots [--views home,office] [--sizes 390x844,800x480,1366x768] [--dark both|dark|light] [--quality 70]
// The dashboard is DOSHY_DASHBOARD or docs/lovelace-dashboard/home.yaml. One file per view, size and theme: <view>-<w>x<h>-<dark|light>.webp, the page's full height capped at 2400 px.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startPreview } from './lovelace-fake/dashboard-run.mjs';

const MAX_HEIGHT = 2400;
const BUDGET = 1.5 * 1024 * 1024;

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

/** The pixel width and height of a WebP file (VP8, VP8L or VP8X). */
export function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP')
    throw new Error('not a WebP file');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ')
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X')
    return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  throw new Error(`unknown WebP chunk ${kind}`);
}

async function main() {
  const out = arg('out', '/tmp/doshy-dashboard-shots');
  const sizes = arg('sizes', '390x844,800x480,1366x768')
    .split(',')
    .map((s) => s.split('x').map(Number));
  const themes = { both: [true, false], dark: [true], light: [false] }[arg('dark', 'both')];
  if (!themes) throw new Error('--dark takes both, dark or light');
  let quality = Number(arg('quality', 70));
  mkdirSync(out, { recursive: true });
  const preview = await startPreview();
  try {
    await preview.open('0', 390, 844, true);
    const known = await preview.page.eval('window.__dash.views.map((v) => v.path)');
    const views = arg('views', '') ? arg('views', '').split(',') : known;
    const missing = views.filter((v) => !known.includes(v));
    if (missing.length)
      throw new Error(`no such view: ${missing.join(', ')} (known: ${known.join(', ')})`);
    for (let attempt = 0; ; attempt++) {
      let total = 0;
      for (const view of views)
        for (const [width, height] of sizes)
          for (const dark of themes) {
            const problems = await preview.open(view, width, height, dark);
            const full = Math.min(
              MAX_HEIGHT,
              await preview.page.eval('document.documentElement.scrollHeight'),
            );
            await preview.page.emulate({ width, height: Math.max(height, full) }); // a tall viewport paints everything; a width query is unaffected
            await new Promise((r) => setTimeout(r, 500));
            const shot = await preview.page.send('Page.captureScreenshot', {
              format: 'webp',
              quality,
              clip: { x: 0, y: 0, width, height: Math.max(height, full), scale: 1 },
            });
            const buf = Buffer.from(shot.data, 'base64');
            const size = webpSize(buf);
            if (size.width !== width)
              throw new Error(`${view} ${width}x${height}: the screenshot is ${size.width}px wide`);
            const name = `${view}-${width}x${height}-${dark ? 'dark' : 'light'}.webp`;
            writeFileSync(join(out, name), buf);
            total += buf.length;
            console.log(
              `${name}  ${size.width}x${size.height}  ${(buf.length / 1024).toFixed(0)} KB${problems.length ? `  PROBLEMS: ${problems.join('; ')}` : ''}`,
            );
          }
      if (total <= BUDGET || quality <= 30) {
        console.log(`total ${(total / 1024).toFixed(0)} KB at quality ${quality}`);
        if (total > BUDGET) throw new Error('over 1.5 MB even at quality 30: take fewer shots');
        break;
      }
      quality -= 15;
      console.log(`over 1.5 MB: again at quality ${quality}`);
    }
  } finally {
    await preview.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    await main();
  } catch (e) {
    console.error(`lovelace-dashboard-shots: ${e.message}`);
    process.exit(1);
  }
}
