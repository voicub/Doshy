#!/usr/bin/env node
// REAL browser audit of what a Doshy page asks of its server and, through it, of Home Assistant. Drives a private headless Chrome (scripts/perf/runtime-cdp.mjs) against a built Doshy
// on a COPY of the owner's database and the fake Home Assistant (scripts/perf/fake-ha.mjs), and counts every request of every page kind through the DevTools protocol.
//
//   node scripts/perf/ha-browser-audit.mjs --app /tmp/prodopt-before --db /tmp/prodopt-owner.db [--label before] [--kinds main,room,3d,rack,rack-panel,wall,mobile,mobile-kiosk]
//        [--seconds 120] [--hidden-seconds 60] [--room Office] [--port 3250] [--fake-port 3290] [--chrome-port 9391] [--out /tmp/prodopt-results/before-browser.json]
//   Proof mode for a finished tree: add `--proof` (kinds default to room,3d,rack): checks that an embed makes no /api/ha/notifications request, makes NO request at all while hidden, and one refresh when visible again.
//
// Each page kind gets its own browser context (empty cache, empty storage), so the first 15 s are a cold load. Per kind: requests of the first 15 s (all of them, with sizes), then `--seconds` of steady state
// counted per route (method + path without query) after the page settles, the same window on the fake Home Assistant side (two /__stats snapshots), the server process (CPU seconds, RSS, log lines by message),
// then the tab hidden for `--hidden-seconds` and shown again (10 s). Hidden is a REAL hidden tab when headless Chrome makes one (a second tab activated), else the page's visibility is overridden: the result says which.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { connect, launchChrome } from './runtime-cdp.mjs';
import { scrollProof } from './ha-browser-scroll-proof.mjs';
import {
  assertFree,
  findChrome,
  machine,
  percentile,
  perMinute,
  processUsage,
  round,
  sleep,
  startBenchHa,
  startDoshy,
  statsDelta,
  summariseLog,
} from './ha-bench-lib.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const opt = {
  app: arg('app'),
  db: arg('db'),
  label: String(arg('label', 'before')),
  port: Number(arg('port', 3250)),
  fakePort: Number(arg('fake-port', 3290)),
  chromePort: Number(arg('chrome-port', 9391)),
  parentPort: Number(arg('parent-port', 3260)),
  seconds: Number(arg('seconds', 120)),
  hiddenSeconds: Number(arg('hidden-seconds', 60)),
  room: String(arg('room', 'Office')),
  proof: arg('proof', false) === true,
  out: arg('out'),
};
opt.kinds = String(
  arg(
    'kinds',
    opt.proof ? 'room,3d,rack' : 'main,room,3d,rack,rack-panel,wall,mobile,mobile-kiosk',
  ),
).split(',');

const WALL_SETTINGS = {
  state: {
    on: true,
    kinds: ['overview', 'rooms', 'clock', 'house'],
    secs: 10,
    startMin: 0,
    dim: false,
    shift: true,
  },
  version: 1,
};
/** Page kinds: the address, how long to wait before counting (a wall display or kiosk starts after a minute of idleness), what to look for to prove the page is in the state meant. */
const KINDS = {
  main: { url: '/', settleS: 20 },
  room: { url: `/?embed=1&view=room:${encodeURIComponent(opt.room)}`, settleS: 20 },
  '3d': { url: '/?embed=1&view=3d', settleS: 20 },
  rack: { url: '/?embed=1&view=rack', settleS: 20 },
  'rack-panel': { url: '/?embed=1&view=rack&panel=1', settleS: 20 },
  wall: { url: '/', settleS: 80, storage: { 'housey-wall': WALL_SETTINGS }, expect: '.wall' },
  mobile: { url: '/m/1', settleS: 20 },
  'mobile-kiosk': { url: '/m/2?kiosk=1&idle=1', settleS: 80, expect: '.mv-kiosk' },
};
const LOAD_WINDOW_MS = 15_000;
const RESUME_WINDOW_MS = 10_000;

const routeOf = (url) => {
  const u = new URL(url);
  return u.pathname;
};

/** Collects every request of a page through the protocol. */
function recordRequests(page, t0) {
  const byId = new Map();
  const wsOpened = [];
  page.on('Network.requestWillBeSent', (e) => {
    byId.set(e.requestId, {
      t: Date.now() - t0(),
      wall: e.wallTime * 1000, // the browser's own clock: comparable with the page's Date.now()
      method: e.request.method,
      url: e.request.url,
      path: routeOf(e.request.url),
      example: routeOf(e.request.url) + new URL(e.request.url).search,
      type: e.type,
      conditional: Boolean(
        e.request.headers['If-None-Match'] ?? e.request.headers['if-none-match'],
      ),
      status: 0,
      bytes: 0,
      fromCache: false,
    });
  });
  page.on('Network.responseReceived', (e) => {
    const r = byId.get(e.requestId);
    if (r)
      Object.assign(r, { status: e.response.status, fromCache: Boolean(e.response.fromDiskCache) });
  });
  page.on('Network.loadingFinished', (e) => {
    const r = byId.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });
  page.on('Network.webSocketCreated', (e) => wsOpened.push({ t: Date.now() - t0(), url: e.url }));
  return { all: () => [...byId.values()].sort((a, b) => a.t - b.t), wsOpened };
}

const isApi = (r) => r.path.startsWith('/api/');
const key = (r) => `${r.method} ${r.path}`;

/** Per route: count, per minute over `seconds`, status mix, conditional share, bytes, median gap between calls. */
function routeTable(requests, seconds) {
  const groups = new Map();
  for (const r of requests) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  const rows = [...groups].map(([route, list]) => {
    const gaps = list.slice(1).map((r, i) => r.t - list[i].t);
    const status = {};
    for (const r of list) status[r.status] = (status[r.status] ?? 0) + 1;
    return {
      route,
      example: list[0].example,
      count: list.length,
      perMinute: round((list.length * 60) / seconds, 2),
      status,
      conditional: list.filter((r) => r.conditional).length,
      kb: round(list.reduce((n, r) => n + r.bytes, 0) / 1024, 1),
      medianGapS: gaps.length ? round(percentile(gaps, 50) / 1000, 1) : null,
    };
  });
  return rows.sort((a, b) => b.count - a.count);
}

async function evaluate(page, expression) {
  const r = await page.send('Runtime.evaluate', { expression, returnByValue: true });
  return r.result?.value;
}

/** Hides the tab: a second tab brought to the front when headless Chrome tells the first it is hidden, else the page's visibility is overridden. */
async function hide(page, browser, ctx, firstTarget) {
  const other = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId: ctx,
  });
  await sleep(500);
  let state = await evaluate(page, 'document.visibilityState');
  let how = 'second tab in front';
  if (state !== 'hidden') {
    await browser.send('Target.closeTarget', { targetId: other.targetId });
    await evaluate(
      page,
      `Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
       Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
       document.dispatchEvent(new Event('visibilitychange'));`,
    );
    state = await evaluate(page, 'document.visibilityState');
    how = 'visibility overridden in the page (headless Chrome keeps every tab visible)';
    return { state, how, show: () => show(page, browser, firstTarget, null) };
  }
  return { state, how, show: () => show(page, browser, firstTarget, other.targetId) };
}

async function show(page, browser, firstTarget, otherTarget) {
  if (otherTarget) {
    await browser.send('Target.activateTarget', { targetId: firstTarget });
    await sleep(500);
    await browser.send('Target.closeTarget', { targetId: otherTarget });
  } else {
    await evaluate(
      page,
      `delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));`,
    );
  }
  return evaluate(page, 'document.visibilityState');
}

async function auditKind(name, { browser, ha, doshy }) {
  const spec = KINDS[name];
  const { browserContextId: ctx } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId: ctx,
  });
  const page = await connect(`ws://127.0.0.1:${opt.chromePort}/devtools/page/${targetId}`);
  let navAt = 0;
  const rec = recordRequests(page, () => navAt);
  await page.send('Network.enable');
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  if (spec.storage) {
    const source = Object.entries(spec.storage)
      .map(
        ([k, v]) =>
          `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`,
      )
      .join('');
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }
  const errors = [];
  page.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.text ?? 'exception'));
  const result = { kind: name, url: spec.url };
  const usage0 = processUsage(doshy.pid);
  const log0 = doshy.logs.length;
  const stats0 = ha.stats();
  navAt = Date.now();
  await page.send('Page.navigate', { url: doshy.base + spec.url });
  const at = (ms) => sleep(Math.max(0, navAt + ms - Date.now()));

  await at(LOAD_WINDOW_MS);
  const load = rec.all();
  result.load = {
    windowS: LOAD_WINDOW_MS / 1000,
    requests: load.map(({ t, method, path, example, type, status, bytes, conditional }) => ({
      t,
      method,
      path,
      example,
      type,
      status,
      bytes,
      conditional,
    })),
    apiRequests: load.filter(isApi).length,
    otherRequests: load.length - load.filter(isApi).length,
    apiKb: round(load.filter(isApi).reduce((n, r) => n + r.bytes, 0) / 1024, 1),
    totalKb: round(load.reduce((n, r) => n + r.bytes, 0) / 1024, 1),
    webSockets: rec.wsOpened.length,
  };

  await at(spec.settleS * 1000);
  const startMs = Date.now() - navAt;
  const statsA = ha.stats();
  const logA = doshy.logs.length;
  const usageA = processUsage(doshy.pid);
  await at(startMs + opt.seconds * 1000);
  const endMs = Date.now() - navAt;
  const statsB = ha.stats();
  const logB = doshy.logs.length;
  const usageB = processUsage(doshy.pid);
  const steady = rec.all().filter((r) => r.t >= startMs && r.t < endMs);
  const seconds = (endMs - startMs) / 1000;
  result.facts = {
    visibility: await evaluate(page, 'document.visibilityState'),
    expectedElement: spec.expect
      ? await evaluate(page, `Boolean(document.querySelector(${JSON.stringify(spec.expect)}))`)
      : null,
    canvases: await evaluate(page, 'document.querySelectorAll("canvas").length'),
    jsErrors: errors.length,
  };
  result.steady = {
    windowS: round(seconds, 1),
    settledAfterS: spec.settleS,
    apiRequestsPerMinute: round((steady.filter(isApi).length * 60) / seconds, 2),
    routes: routeTable(steady.filter(isApi), seconds),
    nonApi: routeTable(
      steady.filter((r) => !isApi(r)),
      seconds,
    ),
    wsOpenedByPage: rec.wsOpened.filter((w) => w.t >= startMs).length,
    fakeHa: {
      ...statsDelta(statsA, statsB),
      restPerMinute: perMinute(statsDelta(statsA, statsB).rest, seconds),
      wsOpenedPerMinute: round((statsDelta(statsA, statsB).wsOpened * 60) / seconds, 2),
      wsCommandsPerMinute: perMinute(statsDelta(statsA, statsB).wsCommands, seconds),
    },
    server: {
      cpuSeconds: round(usageB.cpuSeconds - usageA.cpuSeconds, 2),
      cpuPercentOfOneCore: round(((usageB.cpuSeconds - usageA.cpuSeconds) / seconds) * 100, 1),
      rssMbStart: usageA.rssMb,
      rssMbEnd: usageB.rssMb,
      logLines: summariseLog(doshy.logs.slice(logA, logB)),
    },
  };

  // hidden, then visible again
  // the page's own view of the visibility changes (timestamps from its own clock, not from when this script got round to it)
  await evaluate(
    page,
    "window.__vis = []; document.addEventListener('visibilitychange', () => window.__vis.push([document.visibilityState, Date.now()]));",
  );
  const hidden = await hide(page, browser, ctx, targetId);
  const hiddenAt = Date.now() - navAt;
  const hiddenStatsA = ha.stats();
  await at(hiddenAt + opt.hiddenSeconds * 1000);
  const hiddenEnd = Date.now() - navAt;
  const hiddenStatsB = ha.stats();
  const hiddenReqs = rec.all().filter((r) => r.t >= hiddenAt && r.t < hiddenEnd);
  result.hidden = {
    how: hidden.how,
    visibilityState: hidden.state,
    windowS: round((hiddenEnd - hiddenAt) / 1000, 1),
    apiRequests: hiddenReqs.filter(isApi).length,
    apiRequestsPerMinute: round(
      (hiddenReqs.filter(isApi).length * 60) / ((hiddenEnd - hiddenAt) / 1000),
      2,
    ),
    routes: routeTable(hiddenReqs.filter(isApi), (hiddenEnd - hiddenAt) / 1000),
    anyRequest: hiddenReqs.length,
    fakeHa: statsDelta(hiddenStatsA, hiddenStatsB),
  };
  const visibleState = await hidden.show();
  const visibleAt = Date.now() - navAt;
  await at(visibleAt + RESUME_WINDOW_MS);
  const vis = (await evaluate(page, 'window.__vis')) ?? [];
  const hiddenEvt = vis.find(([state]) => state === 'hidden')?.[1] ?? null;
  const visibleEvt = vis.findLast(([state]) => state === 'visible')?.[1] ?? null;
  const resume = rec.all().filter((r) => visibleEvt !== null && r.wall >= visibleEvt - 3000);
  result.resume = {
    visibilityState: visibleState,
    visibilityEvents: vis,
    windowS: RESUME_WINDOW_MS / 1000,
    // times are relative to the page's own `visibilitychange` to visible (negative: before it); the list starts 3 s before it
    apiRequests: resume.filter(isApi).map(({ wall, method, path, status, bytes }) => ({
      t: Math.round(wall - visibleEvt),
      method,
      path,
      status,
      bytes,
    })),
  };
  // any request that STARTED between the page's hidden and visible events (a 200 ms grace for one that was already on its way)
  result.hidden.startedWhileHidden = rec
    .all()
    .filter(
      (r) =>
        hiddenEvt !== null &&
        visibleEvt !== null &&
        r.wall > hiddenEvt + 200 &&
        r.wall < visibleEvt,
    )
    .map(
      ({ method, path, wall }) =>
        `${method} ${path} at +${Math.round(wall - hiddenEvt)} ms after hidden (${Math.round(visibleEvt - wall)} ms before visible)`,
    );
  result.notificationsRequests = rec.all().filter((r) => r.path === '/api/ha/notifications').length;
  result.serverTotal = {
    cpuSeconds: round(processUsage(doshy.pid).cpuSeconds - usage0.cpuSeconds, 2),
    logLines: summariseLog(doshy.logs.slice(log0)),
    fakeHa: statsDelta(stats0, ha.stats()),
  };
  page.close();
  await browser.send('Target.closeTarget', { targetId }).catch(() => undefined);
  await browser
    .send('Target.disposeBrowserContext', { browserContextId: ctx })
    .catch(() => undefined);
  return result;
}

/** The browser proof of an embedded card: no notifications request at all, nothing while hidden, one refresh straight after it is visible again. */
function proofOf(page) {
  const first = page.resume.apiRequests.filter((r) => r.t >= 0 && r.t < 1500);
  const checks = [
    [
      'no /api/ha/notifications request during the whole run',
      page.notificationsRequests === 0,
      `${page.notificationsRequests} requests`,
    ],
    [
      "no request started between the page's own hidden and visible events",
      page.hidden.startedWhileHidden.length === 0 && page.resume.visibilityEvents.length >= 2,
      `${page.hidden.startedWhileHidden.length} requests ${page.hidden.startedWhileHidden.join(', ')}; page events ${JSON.stringify(page.resume.visibilityEvents.map(([state]) => state))}`,
    ],
    [
      'no request of any kind while the tab is hidden',
      page.hidden.anyRequest === 0,
      `${page.hidden.anyRequest} requests in ${page.hidden.windowS} s (visibilityState ${page.hidden.visibilityState}, ${page.hidden.how})`,
    ],
    [
      "first states request within 500 ms of the page's own visible event, at most 2 within 1.5 s",
      first.length >= 1 && first[0].t < 500 && first.length <= 2,
      `${first.length} requests at ${first.map((r) => `+${r.t} ms`).join(', ')}: ${first.map((r) => r.path).join(', ')}`,
    ],
  ];
  return checks.map(([name, pass, detail]) => ({ name, pass, detail }));
}

function summaryMarkdown(report) {
  const lines = [
    `# Browser audit ${report.label}`,
    '',
    `Real headless Chrome, built Doshy (${report.app}), FAKE Home Assistant (1200 entities, 5 ms latency), copy of the owner database. Machine at start: load average ${report.machine.loadavg.join(' / ')} on ${report.machine.cpus} cores (a loaded machine: CPU figures are relative, request counts are exact).`,
    '',
    '| page | /api per min (visible) | /api per min (hidden) | HA REST per min | HA WS opened per min | HA WS commands per min | server CPU % of a core | server log lines (steady) |',
    '| --- | ---: | ---: | --- | ---: | --- | ---: | ---: |',
  ];
  for (const r of report.pages) {
    const f = r.steady.fakeHa;
    const fmt = (o) =>
      Object.entries(o)
        .map(([k, v]) => `${k.replace(/^(GET|POST) /, '')} ${v}`)
        .join(', ') || '0';
    lines.push(
      `| ${r.kind} | ${r.steady.apiRequestsPerMinute} | ${r.hidden.apiRequestsPerMinute} | ${fmt(f.restPerMinute)} | ${f.wsOpenedPerMinute} | ${fmt(f.wsCommandsPerMinute)} | ${r.steady.server.cpuPercentOfOneCore} | ${r.steady.server.logLines.reduce((n, l) => n + l.count, 0)} |`,
    );
  }
  for (const r of report.pages) {
    lines.push(
      '',
      `## ${r.kind} (${r.url})`,
      '',
      `Hidden: ${r.hidden.how}; \`document.visibilityState\` = ${r.hidden.visibilityState}; visible again = ${r.resume.visibilityState}. Facts: ${JSON.stringify(r.facts)}`,
      '',
    );
    lines.push(
      '| /api route (steady, visible) | per min | count | status | 304 share | median gap s | KB |',
      '| --- | ---: | ---: | --- | ---: | ---: | ---: |',
    );
    for (const x of r.steady.routes)
      lines.push(
        `| ${x.route} | ${x.perMinute} | ${x.count} | ${JSON.stringify(x.status)} | ${x.conditional}/${x.count} | ${x.medianGapS ?? ''} | ${x.kb} |`,
      );
    lines.push(
      '',
      `Load burst (first 15 s): ${r.load.apiRequests} /api requests (${r.load.apiKb} KB), ${r.load.otherRequests} other requests, ${r.load.totalKb} KB in all.`,
      '',
    );
    lines.push(
      `Hidden ${r.hidden.windowS} s: ${r.hidden.anyRequest} requests (${r.hidden.apiRequests} /api). Resume: ${r.resume.apiRequests.map((x) => `${x.method} ${x.path}`).join(', ') || 'none'}.`,
    );
  }
  for (const r of report.pages)
    for (const c of r.proof ?? [])
      lines.push(`- ${c.pass ? 'PASS' : 'FAIL'} ${r.kind}: ${c.name} (${c.detail})`);
  for (const c of report.scrollProof?.checks ?? [])
    lines.push(`- ${c.pass ? 'PASS' : 'FAIL'} scroll: ${c.name} (${c.detail})`);
  return lines.join('\n');
}

async function main() {
  if (!opt.app || !opt.db) {
    console.error(
      'usage: ha-browser-audit.mjs --app <built folder> --db <copy of a database> [--label before] [--kinds ...] [--seconds 120] [--out file.json]',
    );
    process.exit(2);
  }
  await assertFree(opt.chromePort);
  await assertFree(opt.fakePort);
  const ha = await startBenchHa({ port: opt.fakePort });
  const doshy = await startDoshy({ app: opt.app, db: opt.db, port: opt.port, haUrl: ha.url });
  const chrome = await launchChrome({
    chrome: findChrome(),
    port: opt.chromePort,
    width: 1920,
    height: 1200,
    flags: ['--use-angle=metal'],
  });
  process.once('exit', () => chrome.stop());
  const report = {
    label: opt.label,
    app: opt.app,
    options: opt,
    machine: machine(),
    bootMs: doshy.bootMs,
    pages: [],
  };
  try {
    const version = await (await fetch(`${chrome.cdpUrl}/json/version`)).json();
    const browser = await connect(version.webSocketDebuggerUrl);
    await sleep(3000); // the server answers its first requests (compiles nothing: the build is done) and idles
    for (const name of opt.kinds) {
      if (!KINDS[name]) throw new Error(`unknown kind ${name}`);
      console.log(`auditing ${name} ...`);
      report.pages.push(await auditKind(name, { browser, ha, doshy }));
    }
    report.machineEnd = machine();
    if (opt.proof) {
      for (const p of report.pages) p.proof = proofOf(p);
      await assertFree(opt.parentPort);
      console.log('scroll proof (embed in a cross-origin parent page) ...');
      report.scrollProof = await scrollProof({
        browser,
        base: doshy.base,
        parentPort: opt.parentPort,
      });
    }
    browser.close();
  } finally {
    chrome.stop();
    await doshy.stop();
    await ha.close();
  }
  if (opt.out) {
    mkdirSync(dirname(opt.out), { recursive: true });
    writeFileSync(opt.out, JSON.stringify(report, null, 1));
    writeFileSync(opt.out.replace(/\.json$/, '.md'), summaryMarkdown(report));
    console.log(`wrote ${opt.out}`);
  } else console.log(summaryMarkdown(report));
  for (const p of report.pages)
    for (const c of p.proof ?? [])
      console.log(`${c.pass ? 'PASS' : 'FAIL'} ${p.kind}: ${c.name} (${c.detail})`);
  for (const c of report.scrollProof?.checks ?? [])
    console.log(`${c.pass ? 'PASS' : 'FAIL'} scroll: ${c.name} (${c.detail})`);
  if (
    report.pages.some((p) => p.proof?.some((c) => !c.pass)) ||
    report.scrollProof?.checks.some((c) => !c.pass)
  )
    process.exitCode = 1;
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
