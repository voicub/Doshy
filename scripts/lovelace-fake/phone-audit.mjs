#!/usr/bin/env node
// The phone audit: every scenario of every native card on the fake Lovelace page (scripts/lovelace-fake) at phone widths, touch emulation on, and a probe (phone-probe.js) that
// measures what goes wrong on a phone: content wider than the card or the screen, clipped or overlapping text, text under 11 px, touch targets under 44 px (24 px is the hard floor),
// text drawn over a graph line, cards that draw nothing, rows that do not fit the sections grid, touch-action traps, `:hover` styles that would stick after a tap, class members that
// Home Assistant overwrites. It is geometry, so it is as true in Chrome as in Safari; it cannot judge taste, look at the screenshots too (docs/lovelace-cards.md, "Phone audit").
//   node scripts/lovelace-fake/phone-audit.mjs                      the full plan (widths 320 360 390 430 768 dark and light in the default Follow Home Assistant look, then Atelier, Classic, half width, 2x), about 20 minutes
//   node scripts/lovelace-fake/phone-audit.mjs --quick              360 and 320 wide, dark and light, default look, about 6 minutes
//   node scripts/lovelace-fake/phone-audit.mjs --dashboard --widths 360,390,430    the generated dashboard (docs/lovelace-dashboard/home.yaml) on its preview page instead of the scenarios
//   node scripts/lovelace-fake/phone-audit.mjs --widths 390 --themes dark,light --looks ha,atelier,classic --cols 6 --scale 2 --only lights,room --out /tmp/audit.json --all
// Writes the JSON (every defect, which scenarios and widths) to --out and prints a short table; exits 1 when a high severity defect is left (`--no-fail` to only report).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launchChrome, openPage } from './cdp.mjs';
import { freePort } from './dashboard-run.mjs';
import { startServer } from './server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PROBE = ['phone-probe-kit.js', 'phone-probe.js']
  .map((f) => readFileSync(join(here, f), 'utf8'))
  .join('\n');
const READY =
  'new Promise(r => { const t = setInterval(() => document.body.dataset.ready && (clearInterval(t), r()), 50); })';
const PAD = 24; // the fake page's body padding on both sides: the grid is the viewport minus this, like a Home Assistant view
const TALL = 9000; // a card below the fold is not painted until it scrolls in, so the page is made as tall as the longest scenario
const SETTLE_MS = 380;
/** page side: `__settled(ms)` waits until the cards stop changing (their height and drawn markup the same twice in a row, at most 4 s): a card draws again once its real width is known, and a slow machine must not be measured half way */
const SETTLE = `window.__settled = async (ms) => {
  const sig = () => (window.__fake?.cards ?? window.__dash.cards).map((c) => c.getBoundingClientRect().height + ':' + (c.shadowRoot?.innerHTML.length ?? 0)).join();
  let last = '';
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, i ? 140 : ms));
    const now = sig();
    if (now === last) return;
    last = now;
  }
};`;
const SEV = ['high', 'medium', 'low', 'info'];
const LOOK_DEFAULTS = {
  ha: undefined,
  atelier: { look: { preset: 'atelier' } },
  classic: { look: { preset: 'classic' } },
};

/** The runs of the full plan: [{ width, dark, look, cols, scale }]. */
export function fullPlan() {
  const base = { dark: true, look: 'ha', cols: 0, scale: 1 };
  return [
    ...[320, 360, 390, 430, 768].map((width) => ({ ...base, width })),
    ...[320, 360, 390, 430, 768].map((width) => ({ ...base, width, dark: false })),
    { ...base, width: 390, look: 'atelier' },
    { ...base, width: 390, look: 'atelier', dark: false },
    { ...base, width: 390, look: 'classic' },
    { ...base, width: 390, look: 'classic', dark: false },
    { ...base, width: 320, look: 'classic', dark: false },
    { ...base, width: 390, cols: 6 },
    { ...base, width: 360, cols: 6 },
    { ...base, width: 390, scale: 2 },
  ];
}

export const quickPlan = () =>
  [360, 320].flatMap((width) =>
    [true, false].map((dark) => ({ width, dark, look: 'ha', cols: 0, scale: 1 })),
  );

/** One run: every scenario (or those whose name contains one of `only`) at one configuration. Returns the defects, each with where it was seen. */
export async function auditRun(page, port, run, only = []) {
  const url = (s) =>
    `http://127.0.0.1:${port}/?s=${encodeURIComponent(s)}&w=${run.width - PAD}&dark=${run.dark ? 1 : 0}${run.cols ? `&cols=${run.cols}` : ''}${LOOK_DEFAULTS[run.look] ? `&defaults=${encodeURIComponent(JSON.stringify(LOOK_DEFAULTS[run.look]))}` : ''}`;
  await page.emulate({ width: run.width, height: TALL, scale: run.scale, touch: true });
  await page.eval('document.body && delete document.body.dataset.ready');
  await page.goto(url('button'));
  await page.eval(READY);
  await page.eval(PROBE);
  await page.eval(SETTLE);
  const all = await page.eval('Object.keys(window.__fake.scenarios)');
  const names = only.length ? all.filter((n) => only.some((o) => n.includes(o))) : all;
  const found = [];
  for (const name of names) {
    if (process.env.DOSHY_AUDIT_VERBOSE) console.error(`  ${name}`);
    const seen = await page.eval(`(async () => {
      window.__fake.errors.length = 0;
      window.__fake.build(${JSON.stringify(name)});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await window.__settled(${SETTLE_MS});
      const out = window.__phoneProbe();
      out.errors = window.__fake.errors.slice();
      return out;
    })()`);
    for (const d of seen.page) found.push({ scenario: name, card: '(page)', ...d });
    for (const e of seen.errors)
      found.push({
        scenario: name,
        card: '(page)',
        kind: 'page-error',
        sev: 'high',
        sel: '',
        detail: e,
      });
    for (const c of seen.cards)
      for (const d of c.defects) found.push({ scenario: name, card: c.tag, ...d });
  }
  return found.map((d) => ({
    ...d,
    width: run.width,
    dark: run.dark,
    look: run.look,
    cols: run.cols,
    scale: run.scale,
  }));
}

/** The generated dashboard (docs/lovelace-dashboard/home.yaml, or DOSHY_DASHBOARD) on its preview page: every view at one phone width, the same probe on every card of the view. */
export async function auditDashboard(page, port, run) {
  await page.emulate({ width: run.width, height: TALL, scale: run.scale, touch: true });
  const url = (v) =>
    `http://127.0.0.1:${port}/dashboard.html?view=${encodeURIComponent(v)}&dark=${run.dark ? 1 : 0}`;
  await page.eval('document.body && delete document.body.dataset.ready');
  await page.goto(url('0'));
  await page.eval(READY);
  const views = await page.eval('window.__dash.views.map((v) => v.path)');
  const found = [];
  for (const view of views) {
    await page.eval('document.body && delete document.body.dataset.ready');
    await page.goto(url(view));
    await page.eval(READY);
    await page.eval(PROBE);
    await page.eval(SETTLE);
    await page.eval(`window.__settled(${SETTLE_MS})`);
    const seen = await page.eval('window.__phoneProbe()');
    for (const d of seen.page) found.push({ scenario: `view:${view}`, card: '(page)', ...d });
    for (const c of seen.cards)
      for (const d of c.defects) found.push({ scenario: `view:${view}`, card: c.tag, ...d });
  }
  return found.map((d) => ({
    ...d,
    width: run.width,
    dark: run.dark,
    look: 'dashboard',
    cols: 0,
    scale: run.scale,
  }));
}

/** Defects folded by card, kind and element: where they were seen and how often. */
export function aggregate(found) {
  const map = new Map();
  for (const d of found) {
    const key = `${d.card}|${d.kind}|${d.sel}`;
    const cur = map.get(key) ?? {
      card: d.card,
      kind: d.kind,
      sev: d.sev,
      sel: d.sel,
      detail: d.detail,
      count: 0,
      widths: new Set(),
      looks: new Set(),
      scenarios: new Set(),
    };
    cur.count++;
    if (SEV.indexOf(d.sev) < SEV.indexOf(cur.sev)) cur.sev = d.sev;
    cur.widths.add(d.width);
    cur.looks.add(
      `${d.look}${d.dark ? '' : '-light'}${d.cols ? `-c${d.cols}` : ''}${d.scale > 1 ? `-${d.scale}x` : ''}`,
    );
    cur.scenarios.add(d.scenario);
    map.set(key, cur);
  }
  return [...map.values()]
    .map((d) => ({
      ...d,
      widths: [...d.widths].sort((a, b) => a - b),
      looks: [...d.looks],
      scenarios: [...d.scenarios],
    }))
    .sort(
      (a, b) =>
        SEV.indexOf(a.sev) - SEV.indexOf(b.sev) ||
        a.card.localeCompare(b.card) ||
        b.count - a.count,
    );
}

export const counts = (rows) =>
  Object.fromEntries(SEV.map((s) => [s, rows.filter((r) => r.sev === s).length]));

export function table(rows, all) {
  return rows
    .filter((r) => r.sev !== 'info' && (all || r.sev !== 'low'))
    .map(
      (r) =>
        `${r.sev.padEnd(6)} ${r.card.replace('doshy-', '').padEnd(13)} ${r.kind.padEnd(20)} w=${r.widths.join('/')} n=${r.scenarios.length} ${r.sel}  ${r.detail ?? ''}`,
    )
    .join('\n');
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const bin = findChrome();
  if (!bin) throw new Error('no Chrome found (set CHROME_BIN)');
  let plan = process.argv.includes('--quick') ? quickPlan() : fullPlan();
  if (arg('--widths') || arg('--themes') || arg('--looks') || arg('--cols') || arg('--scale')) {
    plan = [];
    for (const width of arg('--widths', '390').split(',').map(Number))
      for (const theme of arg('--themes', 'dark').split(','))
        for (const look of arg('--looks', 'ha').split(','))
          plan.push({
            width,
            dark: theme === 'dark',
            look,
            cols: Number(arg('--cols', 0)),
            scale: Number(arg('--scale', 1)),
          });
  }
  const only = (arg('--only', '') || '').split(',').filter(Boolean);
  const dashboard = process.argv.includes('--dashboard');
  const { server, port } = await startServer(await freePort(3200, 3299));
  const chrome = await launchChrome(bin, await freePort());
  const page = await openPage(chrome.port);
  const found = [];
  try {
    for (const run of plan) {
      const t0 = Date.now();
      const got = dashboard
        ? await auditDashboard(page, port, run)
        : await auditRun(page, port, run, only);
      found.push(...got);
      console.error(
        `${run.width}px ${run.dark ? 'dark' : 'light'} ${run.look}${run.cols ? ` cols ${run.cols}` : ''}${run.scale > 1 ? ` ${run.scale}x` : ''}: ${got.length} findings in ${((Date.now() - t0) / 1000).toFixed(0)} s`,
      );
    }
  } finally {
    await page.close();
    chrome.close();
    server.close();
  }
  const rows = aggregate(found);
  const report = { plan, counts: counts(rows), findings: rows };
  writeFileSync(arg('--out', '/tmp/doshy-phone-audit.json'), JSON.stringify(report, null, 1));
  console.log(table(rows, process.argv.includes('--all')));
  console.log(`\nunique findings: ${JSON.stringify(report.counts)}; raw: ${found.length}`);
  if (report.counts.high && !process.argv.includes('--no-fail')) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
