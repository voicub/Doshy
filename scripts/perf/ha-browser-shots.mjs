#!/usr/bin/env node
// Screenshots of Doshy pages in a private headless Chrome against a built Doshy on a COPY of a database and the fake Home Assistant: proof that an embedded card still renders.
//   node scripts/perf/ha-browser-shots.mjs --app /tmp/prodopt-final --db /tmp/prodopt-owner.db --out-dir /tmp/prodopt-results [--room Office] [--port 3250] [--fake-port 3290] [--chrome-port 9391]
// Writes final-embed-room.png, final-embed-3d.png and final-main.png (names from --prefix, default `final`). Each page waits up to 40 s for the scene: no "Waiting for Doshy" text and a canvas.
import { writeFileSync, mkdirSync } from 'node:fs';
import { connect, launchChrome } from './runtime-cdp.mjs';
import { assertFree, findChrome, sleep, startBenchHa, startDoshy } from './ha-bench-lib.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? def : process.argv[i + 1];
};
const app = arg('app');
const db = arg('db');
const outDir = arg('out-dir', '/tmp/prodopt-results');
const prefix = arg('prefix', 'final');
const room = arg('room', 'Office');
const port = Number(arg('port', 3250));
const fakePort = Number(arg('fake-port', 3290));
const chromePort = Number(arg('chrome-port', 9391));
if (!app || !db) {
  console.error(
    'usage: ha-browser-shots.mjs --app <built folder> --db <copy of a database> [--out-dir dir]',
  );
  process.exit(2);
}
const PAGES = [
  [`${prefix}-embed-room.png`, `/?embed=1&view=room:${encodeURIComponent(room)}`],
  [`${prefix}-embed-3d.png`, '/?embed=1&view=3d'],
  [`${prefix}-main.png`, '/'],
];

await assertFree(chromePort);
await assertFree(fakePort);
mkdirSync(outDir, { recursive: true });
const ha = await startBenchHa({ port: fakePort });
const doshy = await startDoshy({ app, db, port, haUrl: ha.url });
const chrome = await launchChrome({
  chrome: findChrome(),
  port: chromePort,
  width: 1280,
  height: 800,
  flags: ['--use-angle=metal'],
});
process.once('exit', () => chrome.stop());
let failed = false;
try {
  const browser = await connect(
    (await (await fetch(`${chrome.cdpUrl}/json/version`)).json()).webSocketDebuggerUrl,
  );
  for (const [file, path] of PAGES) {
    const { browserContextId } = await browser.send('Target.createBrowserContext');
    const { targetId } = await browser.send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
    });
    const page = await connect(`ws://127.0.0.1:${chromePort}/devtools/page/${targetId}`);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Page.navigate', { url: doshy.base + path });
    let ready = false;
    for (let i = 0; i < 80 && !ready; i++) {
      await sleep(500);
      const r = await page.send('Runtime.evaluate', {
        expression: `Boolean(document.querySelector('canvas')) && !/Waiting for Doshy/i.test(document.body.innerText)`,
        returnByValue: true,
      });
      ready = r.result?.value === true;
    }
    await sleep(3000); // a few frames after the gate lifts
    const shot = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${outDir}/${file}`, Buffer.from(shot.data, 'base64'));
    console.log(`${ready ? 'settled' : 'NOT SETTLED in 40 s'}: ${outDir}/${file}`);
    failed ||= !ready;
    page.close();
    await browser.send('Target.closeTarget', { targetId }).catch(() => undefined);
    await browser.send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined);
  }
  browser.close();
} finally {
  chrome.stop();
  await doshy.stop();
  await ha.close();
}
if (failed) process.exitCode = 1;
