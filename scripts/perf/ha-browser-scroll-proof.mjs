// Browser proof for scripts/perf/ha-browser-audit.mjs --proof: an embedded Doshy card (iframe) scrolled out of the PARENT page's viewport stops asking for states, and asks again as soon as it is scrolled back.
// The parent is served from another origin (http://localhost:<parentPort>, the card from http://127.0.0.1:<port>: different sites, so Chrome puts the card in its own process, as a Home Assistant dashboard
// frame would be); the card's requests are read through a flat DevTools session attached to the iframe target.
import http from 'node:http';
import { sleep } from './ha-bench-lib.mjs';

const SPACER_PX = 3000;
const SETTLE_MS = 40_000;
const OUT_WINDOW_MS = 30_000;
const BACK_WINDOW_MS = 1_500;
const KEEP_WINDOW_MS = 10_000;

const parentHtml = (card) =>
  `<!doctype html><meta charset="utf-8"><body style="margin:0"><div style="height:${SPACER_PX}px">spacer</div><iframe id="card" src="${card}" style="width:800px;height:600px;border:0"></iframe><div style="height:1500px"></div>`;

/**
 * Runs the scroll proof against `base` (a running Doshy) and returns `{ checks, facts }`.
 * `browser` is the connection to the browser target (runtime-cdp `connect`), `cardPath` the embed address.
 */
export async function scrollProof({ browser, base, parentPort, cardPath = '/?embed=1&view=3d' }) {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(parentHtml(base + cardPath));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(parentPort, '127.0.0.1', resolve);
  });
  const requests = [];
  const targets = new Map(); // sessionId -> targetInfo
  const attach = async (sessionId) => {
    await browser.send('Network.enable', {}, sessionId).catch(() => undefined);
    await browser
      .send(
        'Target.setAutoAttach',
        { autoAttach: true, waitForDebuggerOnStart: false, flatten: true },
        sessionId,
      )
      .catch(() => undefined);
  };
  browser.on('Target.attachedToTarget', (e) => {
    targets.set(e.sessionId, e.targetInfo);
    void attach(e.sessionId);
  });
  browser.on('Network.requestWillBeSent', (e, sessionId) => {
    if (e.request.url.startsWith(base))
      requests.push({ wall: e.wallTime * 1000, path: new URL(e.request.url).pathname, sessionId });
  });
  await browser.send('Target.setAutoAttach', {
    autoAttach: true,
    waitForDebuggerOnStart: false,
    flatten: true,
  });
  const { browserContextId } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  await sleep(500);
  const pageSession = [...targets].find(([, t]) => t.targetId === targetId)?.[0];
  if (!pageSession) throw new Error('could not attach to the proof page');
  const evaluate = (expression) =>
    browser.send('Runtime.evaluate', { expression, returnByValue: true }, pageSession);
  await browser.send('Page.enable', {}, pageSession);
  await browser.send('Page.navigate', { url: `http://localhost:${parentPort}/` }, pageSession);

  const states = (from, to) =>
    requests.filter((r) => r.path === '/api/ha/states' && r.wall >= from && r.wall < to);
  // returns the scroll position and the PAGE's clock at the scroll: request times (the browser's wallTime) are compared with it, not with when this script got the answer
  const scrollTo = async (y) => {
    const r = await evaluate(`window.scrollTo(0, ${y}); [window.scrollY, Date.now()]`);
    return r.result?.value ?? [null, Date.now()];
  };
  const cardTop = SPACER_PX - 100;
  await sleep(SETTLE_MS);
  const loaded = requests.some((r) => r.path.startsWith('/api/db/')); // the card itself loaded (it may not ask for states while out of view)
  const frame = [...targets.values()].find((t) => t.type === 'iframe');

  const outFrom = Date.now();
  await sleep(OUT_WINDOW_MS);
  const outStates = states(outFrom, Date.now());

  const [scrolledIn, inAt] = await scrollTo(cardTop);
  await sleep(BACK_WINDOW_MS);
  const backFirst = states(inAt, inAt + BACK_WINDOW_MS);
  await sleep(KEEP_WINDOW_MS);
  const keepStates = states(inAt + BACK_WINDOW_MS, Date.now());

  await scrollTo(0);
  await sleep(4000); // a tick that was already under way
  const out2From = Date.now();
  await sleep(OUT_WINDOW_MS);
  const out2States = states(out2From, Date.now());
  const [, in2At] = await scrollTo(cardTop);
  await sleep(BACK_WINDOW_MS);
  const back2First = states(in2At, in2At + BACK_WINDOW_MS);

  const notifications = requests.filter((r) => r.path === '/api/ha/notifications').length;
  await browser.send('Target.closeTarget', { targetId }).catch(() => undefined);
  await browser.send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined);
  await new Promise((resolve) => server.close(resolve));

  const checks = [
    [
      'the cross-site card loaded (its /api/db requests were seen through the iframe session)',
      loaded && Boolean(frame),
      `iframe target ${frame ? frame.url.slice(0, 60) : 'not found'} (OOPIF: ${frame?.type === 'iframe'})`,
    ],
    [
      `no states request in ${OUT_WINDOW_MS / 1000} s while the card is scrolled out of the parent viewport`,
      outStates.length === 0,
      `${outStates.length} requests`,
    ],
    [
      'one refresh within 1.5 s of scrolling the card back into view',
      backFirst.length === 1,
      `${backFirst.length} requests (scrolled to y=${scrolledIn})`,
    ],
    [
      `polling continues while in view (${KEEP_WINDOW_MS / 1000} s)`,
      keepStates.length >= 2,
      `${keepStates.length} requests at ${keepStates.map((r) => `+${Math.round(r.wall - inAt)} ms`).join(', ')} after the scroll`,
    ],
    [
      `no states request in ${OUT_WINDOW_MS / 1000} s after scrolling out again`,
      out2States.length === 0,
      `${out2States.length} requests`,
    ],
    [
      'one refresh within 1.5 s of the second scroll back',
      back2First.length === 1,
      `${back2First.length} requests`,
    ],
    ['no /api/ha/notifications request at all', notifications === 0, `${notifications} requests`],
  ].map(([name, pass, detail]) => ({ name, pass, detail }));
  return {
    checks,
    facts: {
      parent: `http://localhost:${parentPort}`,
      card: base + cardPath,
      totalApiRequests: requests.length,
    },
  };
}
