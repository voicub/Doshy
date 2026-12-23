// The generated dashboard in a real browser, on the preview page (scripts/lovelace-fake/dashboard.html: the real Doshy bundle, a fake hass of synthetic values, sections view layout,
// built-in cards as placeholders): every view at 390, 800, 1024, 1366 and 1920 px (dark and light at 390 and 1366). Nothing logs an error, every visible card draws, nothing
// overflows the page. It takes a few minutes, so it runs on request (the dashboard is DOSHY_DASHBOARD or docs/lovelace-dashboard/home.yaml):
//   DOSHY_BROWSER_TESTS=1 node --test scripts/lovelace-dashboard-browser.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findChrome } from './lovelace-fake/cdp.mjs';
import { startPreview } from './lovelace-fake/dashboard-run.mjs';

const skip = !process.env.DOSHY_BROWSER_TESTS
  ? 'set DOSHY_BROWSER_TESTS=1 to run the dashboard browser sweep'
  : findChrome()
    ? false
    : 'no Chrome found (set CHROME_BIN)';

const WIDTHS = [390, 800, 1024, 1366, 1920];
const BOTH_THEMES = new Set([390, 1366]);
const HEIGHT = 900;

// what one loaded page must satisfy, collected in the page: [] when it is all right
const CHECK = `(() => {
  const d = window.__dash;
  const bad = [];
  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page overflows horizontally: ' + document.documentElement.scrollWidth + ' > ' + innerWidth);
  for (const c of d.cards) {
    const name = c.tagName.toLowerCase();
    if (!c.shadowRoot?.querySelector('.dc-body')?.children.length) bad.push(name + ' drew nothing');
    const r = c.getBoundingClientRect();
    if (r.height < 20) bad.push(name + ' is ' + Math.round(r.height) + 'px high');
    const section = c.closest('.section');
    if (section && r.width > section.getBoundingClientRect().width + 1) bad.push(name + ' is wider than its section');
    if (r.right > width + 1) bad.push(name + ' sticks out of the page');
  }
  for (const n of d.notReady) bad.push(n + ' did not finish rendering');
  return { bad, errors: d.errors, cards: d.cards.length, columns: d.columns };
})()`;

test(
  'every view of the dashboard renders at every width without problems',
  { skip, timeout: 1_800_000 },
  async () => {
    const preview = await startPreview();
    try {
      await preview.open('0', 1366, HEIGHT, true);
      const views = await preview.page.eval('window.__dash.views.map((v) => v.path)');
      assert.ok(views.length > 0, 'the dashboard has no views');
      const failures = [];
      for (const view of views)
        for (const width of WIDTHS)
          for (const dark of BOTH_THEMES.has(width) ? [true, false] : [true]) {
            const problems = await preview.open(view, width, HEIGHT, dark);
            const report = await preview.page.eval(CHECK);
            const found = [...report.bad, ...report.errors.map((e) => `error: ${e}`), ...problems];
            if (found.length)
              failures.push({ where: `${view} at ${width}px ${dark ? 'dark' : 'light'}`, found });
          }
      assert.deepEqual(failures, []);
    } finally {
      await preview.close();
    }
  },
);
