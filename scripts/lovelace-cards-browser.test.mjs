// The native cards in a real browser, on the fake Lovelace page (scripts/lovelace-fake, stand-ins for Home Assistant's own elements, no Home Assistant): every scenario of every
// card loads at a phone width in dark and at a wide width in light, every card renders, nothing logs an error or throws, and the quick phone audit finds nothing high. About ten minutes, so it runs on request:
//   DOSHY_BROWSER_TESTS=1 node --test scripts/lovelace-cards-browser.test.mjs      (npm run test:cards-browser)
// It needs a Chrome (CHROME_BIN, or the Chrome for Testing the harness installs, or a usual install) and is skipped without one.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { findChrome, launchChrome, openPage } from './lovelace-fake/cdp.mjs';
import { aggregate, auditRun, quickPlan, table } from './lovelace-fake/phone-audit.mjs';
import { startServer } from './lovelace-fake/server.mjs';

const chrome = findChrome();
const skip = !process.env.DOSHY_BROWSER_TESTS
  ? 'set DOSHY_BROWSER_TESTS=1 to run the browser sweep'
  : chrome
    ? false
    : 'no Chrome found (set CHROME_BIN)';
const ready =
  'new Promise(r => { const t = setInterval(() => document.body.dataset.ready && (clearInterval(t), r()), 50); })';

const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

test(
  'every scenario renders without errors, in dark on a phone and in light on a wide screen',
  { skip, timeout: 900_000 },
  async () => {
    const { server, port } = await startServer(0);
    const browser = await launchChrome(chrome, await freePort());
    const page = await openPage(browser.port);
    try {
      await page.goto(`http://127.0.0.1:${port}/?s=button`);
      await page.eval(ready);
      const names = await page.eval('Object.keys(window.__fake.scenarios)');
      assert.ok(names.length > 0);
      const failures = [];
      for (const [width, dark] of [
        [390, 1],
        [1440, 0],
      ]) {
        await page.emulate({ width: width + 40, height: 8000 }); // tall: a card below the fold is not painted until it scrolls in, and here every card must be seen
        for (const name of names) {
          page.problems.length = 0;
          await page.goto(
            `http://127.0.0.1:${port}/?s=${encodeURIComponent(name)}&w=${width}&dark=${dark}`,
          );
          await page.eval(ready);
          await new Promise((r) => setTimeout(r, 600));
          const report = await page.eval(`(() => {
          const cards = window.__fake.cards;
          return { errors: window.__fake.errors, empty: cards.filter((c) => !c.shadowRoot.querySelector('.dc-body')?.children.length).map((c) => c.tagName), tiny: cards.filter((c) => c.getBoundingClientRect().height < 20).map((c) => c.tagName) };
        })()`);
          // a scenario may point a picture at an address named `missing` on purpose, to see the fallback: that 404 is expected
          const problems = page.problems.filter(
            (p) => !/Failed to load resource.*\/missing\./.test(p),
          );
          if (report.errors.length || report.empty.length || report.tiny.length || problems.length)
            failures.push({
              where: `${name} at ${width}px ${dark ? 'dark' : 'light'}`,
              errors: report.errors,
              drewNothing: report.empty,
              noHeight: report.tiny,
              problems,
            });
        }
      }
      assert.deepEqual(failures, []);
    } finally {
      await page.close();
      browser.close();
      server.close();
    }
  },
);

// The phone audit (scripts/lovelace-fake/phone-audit.mjs, docs/lovelace-cards.md "Phone audit"), its quick plan: every scenario at 360 and 320 px wide in dark and light, default look, with touch
// emulation. No high finding may be left: content cut off or covered, a drag handle that scrolls, a class member Home Assistant overwrites, a card that draws nothing. The full plan
// (five widths, Atelier, Classic, half width, 2x) is run by hand.
test(
  'the phone audit finds nothing high at 360 and 320 px',
  { skip, timeout: 900_000 },
  async () => {
    const { server, port } = await startServer(0);
    const browser = await launchChrome(chrome, await freePort());
    const page = await openPage(browser.port);
    try {
      const found = [];
      for (const run of quickPlan()) found.push(...(await auditRun(page, port, run)));
      const high = aggregate(found).filter((r) => r.sev === 'high');
      assert.equal(high.length, 0, `\n${table(high, false)}`);
    } finally {
      await page.close();
      browser.close();
      server.close();
    }
  },
);
