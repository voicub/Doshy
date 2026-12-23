// Shared by the dashboard browser test and the screenshot script: a private fake server on a free port, a private headless Chrome on a free port, and a page that loads one view at
// one viewport size. It stops only what it started.
import { createServer } from 'node:net';
import { findChrome, launchChrome, openPage } from './cdp.mjs';
import { startServer } from './server.mjs';

/** A free port on 127.0.0.1: the first free one in [from, to], or any free one when no range is given. */
export function freePort(from = 0, to = 0) {
  const tryPort = (p) =>
    new Promise((ok) => {
      const s = createServer();
      s.once('error', () => ok(0));
      s.listen(p, '127.0.0.1', () => {
        const { port } = s.address();
        s.close(() => ok(port));
      });
    });
  return (async () => {
    if (!from) return tryPort(0);
    for (let p = from; p <= to; p++) {
      const got = await tryPort(p);
      if (got) return got;
    }
    throw new Error(`no free port in ${from}-${to}`);
  })();
}

const READY =
  'new Promise(r => { const t = setInterval(() => document.body.dataset.ready && (clearInterval(t), r()), 50); })';

/** `{ chrome, page, open(view, width, height, dark), close() }`; `open` returns the page problems seen while loading. */
export async function startPreview() {
  const bin = findChrome();
  if (!bin) throw new Error('no Chrome found (set CHROME_BIN)');
  const { server, port } = await startServer(await freePort(3200, 3299));
  const chrome = await launchChrome(bin, await freePort());
  const page = await openPage(chrome.port);
  return {
    page,
    port,
    async open(view, width, height, dark) {
      page.problems.length = 0;
      await page.eval('document.body && delete document.body.dataset.ready'); // the old page must not look ready
      await page.emulate({ width, height });
      await page.goto(
        `http://127.0.0.1:${port}/dashboard.html?view=${encodeURIComponent(view)}&w=${width}&h=${height}&dark=${dark ? 1 : 0}`,
      );
      await page.eval(READY);
      await new Promise((r) => setTimeout(r, 400)); // images and transitions settle
      return page.problems;
    },
    async close() {
      await page.close();
      chrome.close();
      server.close();
    },
  };
}
