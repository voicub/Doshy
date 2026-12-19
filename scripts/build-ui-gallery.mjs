#!/usr/bin/env node
// Builds docs/ux-prototypes/primitives.html: the design tokens and the shared UI primitives (src/core/components/ui: Notice, Banner, Skeleton, EmptyState, ErrorState, Plate, Rule, Eyebrow, Numeral) rendered
// from the REAL components with their real CSS (linked from src), in every state, with a theme, Eco and touch switch. Open the file from disk. Static: the markup is the components'
// server render, so the gallery cannot drift from the code; re-run this after changing a primitive.
//   node scripts/build-ui-gallery.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'docs/ux-prototypes/primitives.html');

const ENTRY = `
import { renderToStaticMarkup } from 'react-dom/server';
import Banner from '@/core/components/ui/banner';
import EmptyState from '@/core/components/ui/empty-state';
import ErrorState from '@/core/components/ui/error-state';
import Notice from '@/core/components/ui/notice';
import Skeleton from '@/core/components/ui/skeleton';
import Plate from '@/core/components/ui/plate';
import Rule from '@/core/components/ui/rule';
import Eyebrow from '@/core/components/ui/eyebrow';
import Numeral from '@/core/components/ui/numeral';
import { TrayIcon } from '@phosphor-icons/react';
const noop = () => {};
const section = (title, note, body) => '<section><h2>' + title + '</h2><p class="note">' + note + '</p>' + body + '</section>';
const r = renderToStaticMarkup;
export const body = [
  section('Notice', 'info, success, warning, critical (role=alert, the others role=status); text, inline actions, dismiss. Buttons are --hit tall.', '<div class="stack">' +
    r(<Notice title="Synced with Home Assistant" />) +
    r(<Notice severity="success" title="Scene saved" onDismiss={noop} />) +
    r(<Notice severity="warning" title="Bedroom window open" actions={[{ label: 'Snooze', onClick: noop }]} onDismiss={noop}>Open for 12 minutes while the heating is on.</Notice>) +
    r(<Notice severity="critical" title="Water leak in the utility room" actions={[{ label: 'Acknowledge', onClick: noop }, { label: 'Details', onClick: noop }]}>The leak sensor has been wet since 17:20.</Notice>) +
  '</div>'),
  section('Banner', 'the full-width strip for warning and critical only, with a count of the others.', '<div class="stack">' +
    r(<Banner title="Smoke detected in the kitchen" more={2} actions={[{ label: 'Acknowledge', onClick: noop }]} />) +
    r(<Banner severity="warning" title="Home Assistant is offline" actions={[{ label: 'Retry', onClick: noop }]} onDismiss={noop}>Showing the last known state.</Banner>) +
  '</div>'),
  section('Skeleton', 'lines, block, circle; one status region with a name; opacity pulse, off on Eco and under reduced motion.', '<div class="grid">' +
    '<div class="cell">' + r(<Skeleton label="Loading rooms" lines={3} />) + '</div>' +
    '<div class="cell">' + r(<Skeleton shape="block" height={88} label="Loading card" />) + '</div>' +
    '<div class="cell">' + r(<Skeleton shape="circle" label="Loading avatar" />) + '</div>' +
  '</div>'),
  section('EmptyState', 'icon, one sentence of cause, one primary action.', '<div class="grid">' +
    '<div class="cell">' + r(<EmptyState icon={<TrayIcon size={24} />} title="No scenes yet" text="Scenes you create in Home Assistant show up here." action={<button type="button" className="btn primary">Open Link</button>} />) + '</div>' +
    '<div class="cell">' + r(<EmptyState title="Nothing to show" text="No events in the last 24 hours." />) + '</div>' +
  '</div>'),
  section('ErrorState', 'plain cause, what still works, Retry; the raw message only under a closed Details.', '<div class="grid">' +
    '<div class="cell">' + r(<ErrorState text="The history service did not answer." still="Live values still update." onRetry={noop} details={'TypeError: Failed to fetch\\n  at loadHistory (history.ts:42)'} />) + '</div>' +
    '<div class="cell">' + r(<ErrorState title="Could not load the events" text="Check the connection to Home Assistant and try again." onRetry={noop} />) + '</div>' +
  '</div>'),
  section('Plate', 'a matte panel: hairline, the lit top edge, a soft contact shadow. Raised lifts it one step; ticks add the quiet corner marks of an instrument plate; float is glass and only for a plate over the 3D picture (solid on Eco).', '<div class="grid">' +
    r(<Plate className="demo"><Eyebrow>Matte</Eyebrow><p>The default: a quiet surface for a card or a panel.</p></Plate>) +
    r(<Plate raised className="demo"><Eyebrow>Raised</Eyebrow><p>One step up, for a card on a panel.</p></Plate>) +
    r(<Plate ticks className="demo"><Eyebrow accent>With ticks</Eyebrow><p>Registration marks in the corners.</p></Plate>) +
    '<div class="pic">' + r(<Plate float ticks className="demo"><Eyebrow>Float</Eyebrow><p>Glass over a picture.</p></Plate>) + '</div>' +
  '</div>'),
  section('Rule', 'a divider with character: a diamond or a dot on a hairline, an engraved double line, or the hairline alone. Decorative (hidden from assistive technology).', '<div class="stack">' +
    r(<Rule />) + r(<Rule variant="dot" />) + r(<Rule variant="double" />) + r(<Rule variant="plain" />) + r(<Rule align="left" />) +
  '</div>'),
  section('Eyebrow and Numeral', 'the small-capitals label and the display numerals (tabular, lining; a unit keeps its case, kW is not KW): a clock or a temperature never jitters or sinks. In the older themes the same classes keep the monospace.', '<div class="grid">' +
    '<div class="cell">' + r(<Eyebrow>Living room</Eyebrow>) + '<br/>' + r(<Numeral value="21.5" unit="C" size="lg" />) + '</div>' +
    '<div class="cell">' + r(<Eyebrow accent>Power now</Eyebrow>) + '<br/>' + r(<Numeral value="1.84" unit="kW" />) + '</div>' +
    '<div class="cell">' + r(<Eyebrow>Clock</Eyebrow>) + '<br/>' + r(<Numeral value="23:47" size="sm" />) + ' ' + r(<Numeral value="08:15" size="sm" />) + '</div>' +
  '</div>'),
].join('');
`;

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'ui-gallery-'));
  try {
    const file = join(dir, 'gallery.cjs');
    await build({
      stdin: { contents: ENTRY, resolveDir: root, sourcefile: 'gallery.entry.tsx', loader: 'tsx' },
      outfile: file,
      bundle: true,
      format: 'cjs',
      platform: 'node',
      jsx: 'automatic',
      loader: { '.css': 'empty' },
      tsconfig: resolve(root, 'tsconfig.json'),
      logLevel: 'error',
    });
    const { body } = createRequire(import.meta.url)(file);
    writeFileSync(OUT, page(body));
    console.log(`wrote ${OUT}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const THEMES = [
  'atelier',
  'atelier-light',
  'neon',
  'blueprint',
  'daylight',
  'amber',
  'graphite',
  'contrast',
];
const LIGHT = ['daylight', 'atelier-light'];
const SCALE = (names, render) =>
  names.map((n) => `<div class="tok"><code>--${n}</code>${render(`var(--${n})`)}</div>`).join('');

function tokens() {
  return `<section><h2>Tokens</h2><p class="note">type, space, radius, elevation, hit size and the backing for text on the 3D picture (src/app/design-tokens.css).</p>
<h3>Type</h3><div class="tokrow">${SCALE(['fs-xs', 'fs-sm', 'fs-md', 'fs-lg', 'fs-xl', 'fs-2xl', 'fs-3xl'], (v) => `<span style="font-size:${v}">Living room 22.4</span>`)}</div>
<h3>Fonts</h3><div class="tokrow">${SCALE(['font-display', 'font-ui', 'font-data'], (v) => `<span style="font-family:${v};font-size:var(--fs-xl)">Evening 21.5 \u00b0C 0123456789</span>`)}</div>
<h3>Role fonts (what the theme in force means by each)</h3><div class="tokrow">${SCALE(['font-title', 'font-numeral', 'font-label', 'font-brand'], (v) => `<span style="font-family:${v};font-size:var(--fs-lg)">Living room 21.5</span>`)}</div>
<h3>Space</h3><div class="tokrow">${SCALE(['sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5', 'sp-6', 'sp-7'], (v) => `<i class="bar" style="width:${v}"></i>`)}</div>
<h3>Radius</h3><div class="tokrow">${SCALE(['r-0', 'r-sm', 'r-md', 'r-lg', 'r-pill'], (v) => `<i class="box" style="border-radius:${v}"></i>`)}</div>
<h3>Elevation</h3><div class="tokrow">${SCALE(['elev-1', 'elev-2', 'elev-3'], (v) => `<i class="box" style="box-shadow:${v};background:var(--panel-solid)"></i>`)}</div>
<h3>Line and ornament</h3><div class="tokrow">${SCALE(['hairline', 'hl', 'rule', 'rule-soft', 'tick', 'orn'], () => '')}<div class="tok"><code>--hl, --lift-1</code><i class="box" style="box-shadow:var(--hl),var(--lift-1);background:var(--panel-solid)"></i></div><div class="tok"><code>--tick, --orn</code><i class="box" style="border-color:var(--tick);box-shadow:inset 0 0 0 3px var(--panel-solid),inset 0 0 0 4px var(--orn)"></i></div><div class="tok"><code>--paper</code><i class="box" style="background-color:var(--panel-solid);background-image:var(--paper)"></i></div></div>
<h3>Motion</h3><div class="tokrow">${SCALE(['dur-1', 'dur-2', 'dur-3', 'ease-out', 'ease-soft', 'rise'], () => '')}<div class="tok"><code>.rise-in</code><i class="box rise-in" style="background:var(--panel-solid)"></i></div></div>
<h3>Hit size</h3><div class="tokrow"><div class="tok"><code>--hit</code><i class="box" style="width:var(--hit);height:var(--hit);border:1px dashed var(--accent)"></i></div></div>
<h3>Text on the picture</h3><div class="scene"><div class="half white"><span class="onscene">Living room 22.4</span><span class="onscene dim">Hallway 21.4</span></div><div class="half black"><span class="onscene">Living room 22.4</span><span class="onscene dim">Hallway 21.4</span></div></div>
</section>`;
}

function page(body) {
  return `<!doctype html>
<html lang="en" data-theme="atelier" data-scheme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Doshy UI primitives</title>
<!-- Generated by scripts/build-ui-gallery.mjs from the real components. The stylesheets below are the app's own, linked relative to docs/ux-prototypes/. -->
<link rel="stylesheet" href="../../src/app/theme-tokens.css" />
<link rel="stylesheet" href="../../src/app/design-tokens.css" />
<link rel="stylesheet" href="../../src/app/theme-legacy.css" />
<link rel="stylesheet" href="../../src/app/layers.css" />
<link rel="stylesheet" href="../../src/app/globals.css" />
<link rel="stylesheet" href="../../src/app/refined.css" />
<link rel="stylesheet" href="../../src/core/components/ui/notice.css" />
<link rel="stylesheet" href="../../src/core/components/ui/skeleton.css" />
<link rel="stylesheet" href="../../src/core/components/ui/state.css" />
<style>
  /* The app sets these three from next/font; here the same files are loaded from the repository (open this file from disk after npm install). */
  @font-face { font-family: 'Newsreader'; src: url('../../public/fonts/newsreader-subset.woff2') format('woff2'); font-weight: 400 600; font-display: swap; }
  @font-face { font-family: 'Geist'; src: url('../../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
  @font-face { font-family: 'GeistMono'; src: url('../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
  :root { --font-newsreader: 'Newsreader'; --font-geist-sans: 'Geist'; --font-geist-mono: 'GeistMono'; }
  html[data-touch] { --hit: 44px; }
  html, body { height: auto; overflow: auto; overscroll-behavior: auto; }
  body { padding: var(--sp-5); font-size: var(--fs-md); }
  header { display: flex; flex-wrap: wrap; gap: var(--sp-3); align-items: center; margin-bottom: var(--sp-5); }
  h1 { margin: 0 var(--sp-4) 0 0; font-size: var(--fs-xl); }
  h2 { margin: var(--sp-6) 0 var(--sp-1); font-size: var(--fs-lg); }
  h3 { margin: var(--sp-4) 0 var(--sp-2); font: 500 var(--fs-xs) var(--font-label); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--text-dim); }
  .note { margin: 0 0 var(--sp-3); color: var(--text-2); font-size: var(--fs-sm); }
  .grp { display: flex; gap: var(--sp-1); align-items: center; }
  .grp > span { font: 500 var(--fs-xs) var(--font-label); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--text-dim); margin-right: var(--sp-1); }
  .stack { display: grid; gap: var(--sp-3); max-width: 560px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--sp-3); max-width: 900px; }
  .cell { background: var(--panel-solid); border: 1px solid var(--border); border-radius: var(--r-md); padding: var(--sp-3); }
  .tokrow { display: flex; flex-wrap: wrap; gap: var(--sp-4); align-items: flex-end; }
  .tok { display: grid; gap: var(--sp-1); }
  .tok code { font: 400 var(--fs-xs) var(--font-data); color: var(--text-dim); }
  .bar { display: block; height: var(--sp-2); background: var(--accent); }
  .box { display: block; width: 56px; height: 40px; border: 1px solid var(--border); }
  .scene { display: grid; grid-template-columns: 1fr 1fr; max-width: 560px; }
  .half { display: grid; gap: var(--sp-2); padding: var(--sp-4); justify-items: start; }
  .white { background: #fff; } .black { background: #000; }
  .onscene { padding: var(--sp-1) var(--sp-2); border-radius: var(--r-sm); background: var(--scene-text-bg); color: var(--scene-text); font-size: var(--fs-md); }
  .onscene.dim { color: var(--text-3); }
  .demo { padding: var(--sp-4); } .demo p { margin: var(--sp-2) 0 0; font-size: var(--fs-sm); color: var(--text-2); }
  .pic { background: linear-gradient(135deg, #3d5a40, #1c2a1d 60%, #8a8f94); padding: var(--sp-3); border-radius: var(--r-md); }
</style>
</head>
<body>
<header>
  <h1>Doshy UI primitives</h1>
  <div class="grp" role="group" aria-label="Theme"><span>Theme</span>${THEMES.map((t) => `<button class="btn" data-theme-btn="${t}" aria-pressed="${t === 'atelier'}">${t}</button>`).join('')}</div>
  <div class="grp"><button class="btn" id="eco" aria-pressed="false">Eco</button><button class="btn" id="touch" aria-pressed="false">Touch (44 px)</button></div>
</header>
${tokens()}
${body}
<script>
  const root = document.documentElement;
  const press = (b, on) => b.setAttribute('aria-pressed', String(on));
  document.querySelectorAll('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => {
    root.dataset.theme = b.dataset.themeBtn;
    root.dataset.scheme = ${JSON.stringify(LIGHT)}.includes(b.dataset.themeBtn) ? 'light' : 'dark';
    document.querySelectorAll('[data-theme-btn]').forEach((x) => press(x, x === b));
  }));
  document.getElementById('eco').addEventListener('click', (e) => { const on = !root.hasAttribute('data-lite'); root.toggleAttribute('data-lite', on); press(e.currentTarget, on); });
  document.getElementById('touch').addEventListener('click', (e) => { const on = !root.hasAttribute('data-touch'); root.toggleAttribute('data-touch', on); press(e.currentTarget, on); });
</script>
</body>
</html>
`;
}

await main();
