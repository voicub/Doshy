#!/usr/bin/env node
// CSS ratchet: counts the things the design tokens replace and fails when a count goes UP against scripts/arch/css-ratchet.json. Part of `npm test`.
//   node scripts/arch/check-css.mjs [--update] [--json] [--files <metric>]
//   fontSizePx      `font-size` declarations with a number (px, rem, em); use var(--fs-xs ... --fs-2xl)
//   fontShorthandPx `font:` shorthands with a numeric size; write font-weight / font-size / font-family apart, or use the --fs-* tokens
//   radiusValues    distinct numeric border-radius values (px, rem, em); use var(--r-sm|md|lg|pill|0)
//   radiusPx        border-radius declarations with a number
//   zIndexNumeric   `z-index` with a number; use the ladder in src/app/layers.css
//   hexLiterals     hex colours outside the theme files; use the colour tokens in src/app/theme-tokens.css
//   monoToken       any use or definition of the retired `--mono` custom property; use var(--font-label) for labels, var(--font-data) for identifiers, var(--font-ui) for text. The baseline is 0 for good.
// The counts may only go down. When they do the check passes and says so; `--update` writes the lower numbers (it never raises one: raising a baseline is a decision, edit the JSON and say why in the commit).
// New CSS uses the variables of src/app/design-tokens.css; old CSS migrates feature by feature. docs/design-system.md (Governance).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCss, listFiles } from './lib/repo.mjs';

const BASELINE_FILE = join(fileURLToPath(new URL('.', import.meta.url)), 'css-ratchet.json');
const METRICS = [
  'fontSizePx',
  'fontShorthandPx',
  'radiusValues',
  'radiusPx',
  'zIndexNumeric',
  'hexLiterals',
  'monoToken',
];
/** Files whose job is to hold literal colours (the themes) or the tokens themselves. */
const COLOUR_FILE = /(^|\/)(theme-[\w-]+|design-tokens)\.css$/;
const SIZE = /\d*\.?\d+(?:px|rem|em)(?![\w%])/;
const RADIUS_PROP = /^border(?:-(?:top|bottom)-(?:left|right))?-radius$/;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;

/** The declarations of one stylesheet as [property, value] pairs (comments and url(...) removed, innermost blocks only). */
function declarations(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, 'url()');
  const out = [];
  for (const block of clean.matchAll(/\{([^{}]*)\}/g))
    for (const d of block[1].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out.push([d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()]);
    }
  return out;
}

/**
 * The six counts over `files` ([{ path, text }]), plus where each one is (`byFile[metric][path]`).
 * Pure: no file system, so check-css.test.mjs feeds it strings.
 */
export function measureCss(files) {
  const total = Object.fromEntries(METRICS.map((m) => [m, 0]));
  const byFile = Object.fromEntries(METRICS.map((m) => [m, {}]));
  const radii = new Set();
  const add = (metric, path, n = 1) => {
    total[metric] += n;
    byFile[metric][path] = (byFile[metric][path] ?? 0) + n;
  };
  for (const { path, text } of files) {
    const colourFile = COLOUR_FILE.test(path);
    for (const [prop, value] of declarations(text)) {
      if (prop === 'font-size' && SIZE.test(value)) add('fontSizePx', path);
      else if (prop === 'font' && SIZE.test(value)) add('fontShorthandPx', path);
      else if (RADIUS_PROP.test(prop)) {
        const sizes = value.match(new RegExp(SIZE, 'g'));
        if (sizes) {
          add('radiusPx', path);
          for (const s of sizes) radii.add(s);
        }
      } else if (prop === 'z-index' && /^\d/.test(value)) add('zIndexNumeric', path);
      if (prop === '--mono' || value.includes('var(--mono')) add('monoToken', path);
      if (!colourFile) {
        const hex = value.match(HEX);
        if (hex) add('hexLiterals', path, hex.length);
      }
    }
  }
  total.radiusValues = radii.size;
  return { total, byFile, radii: [...radii].sort((a, b) => parseFloat(a) - parseFloat(b)) };
}

/** One row per metric: `up` fails the check, `down` asks for a lower baseline, `same` is quiet. */
export function compare(measured, baseline) {
  return METRICS.map((metric) => {
    const value = measured[metric];
    const limit = baseline[metric];
    return { metric, value, limit, status: value > limit ? 'up' : value < limit ? 'down' : 'same' };
  });
}

/** The baseline after `--update`: every metric the lower of the two, never higher. */
export const lowered = (measured, baseline) =>
  Object.fromEntries(METRICS.map((m) => [m, Math.min(measured[m], baseline[m] ?? measured[m])]));

function main() {
  const argv = process.argv.slice(2);
  const files = listFiles()
    .filter(isCss)
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  const { total, byFile, radii } = measureCss(files);
  let baseline = {};
  try {
    baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  } catch {
    // no baseline yet: --update writes the first one
  }
  if (argv.includes('--json')) console.log(JSON.stringify({ total, radii, byFile }, null, 2));
  if (argv.includes('--update')) {
    writeFileSync(BASELINE_FILE, `${JSON.stringify(lowered(total, baseline), null, 2)}\n`);
    console.log(`CSS ratchet written to ${BASELINE_FILE}`);
    return;
  }
  const at = argv.indexOf('--files');
  if (at >= 0) {
    const worst = Object.entries(byFile[argv[at + 1]] ?? {}).sort((a, b) => b[1] - a[1]);
    for (const [f, n] of worst.slice(0, 20)) console.log(`${String(n).padStart(4)}  ${f}`);
    return;
  }
  const rows = compare(total, baseline);
  for (const r of rows)
    console.log(
      `${r.status === 'up' ? 'UP  ' : r.status === 'down' ? 'down' : 'ok  '} ${r.metric}: ${r.value} (baseline ${r.limit})`,
    );
  if (rows.some((r) => r.status === 'up')) {
    console.log(
      'a CSS count went up: use the tokens of src/app/design-tokens.css (var(--fs-md), var(--r-md), the z-index ladder, the colour tokens). `node scripts/arch/check-css.mjs --files <metric>` lists the files.',
    );
    process.exit(1);
  }
  if (rows.some((r) => r.status === 'down'))
    console.log(
      'counts went down: lock it in with `node scripts/arch/check-css.mjs --update` and commit scripts/arch/css-ratchet.json',
    );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
