#!/usr/bin/env node
// First-load benchmark: drives a private headless Chrome over the DevTools protocol (no dependencies, Node 22+) and reports, per visit,
// the requests, bytes (wire and decoded), long tasks, layout shift and the time until the 3D canvas exists.
//
//   node scripts/perf/load-bench.mjs --url http://127.0.0.1:3201/ [--runs 3] [--viewport 800x480] [--throttle] [--offline] [--out file.json]
//
//   --url        the app to load (a production `next start`; see docs/performance-load.md). Default http://127.0.0.1:3000/
//   --runs       repeat the whole cold + warm sequence N times in fresh profiles (default 3); medians are printed
//   --viewport   WxH (default 800x480, the Pi kiosk)
//   --throttle   4x CPU slowdown and "Slow 4G" (1.6 Mbit/s down, 150 ms RTT), the low end device preset of docs/performance-load.md
//   --offline    after the warm visit, go offline and reload: the service worker must still boot the app
//   --gl metal   launch Chrome with --use-angle=metal (a real GPU; the default is software GL and stalls on 3D). Also reports splashOffMs, the time until the loading splash is gone with the canvas drawn
//   --tier       eco | low | medium | high | ultra: pin the graphics tier (default: what Auto picks for this Chrome, software GL usually lands on Eco)
//   --profile    file.cpuprofile: V8 CPU profile of the main thread of the WARM visit (until the splash is gone), summarise with scripts/perf/cpu-profile-summary.mjs
//   --ready      JS expression that is true when the page is "ready" (default: a canvas with a size; use it for pages without 3D, e.g. /m/2); the splash wait is skipped then
//   --probe      JS expression evaluated in the page at the end of every visit, its JSON value is kept as `probe` in the raw output
//   --shot       path.png: save a screenshot of the first cold visit of the first run (eyeball a change)
//   --query      extra query string, e.g. "kiosk=1" (default none)
//   --chrome     path of the Chrome binary (default: the omp puppeteer Chrome for Testing)
//
// Visits: "cold" = empty profile (no HTTP cache, no service worker), "warm" = reload in the same profile (HTTP cache + the worker's caches).
// Deterministic numbers: request count, JS/CSS/font bytes, number of scripts before the canvas, long task count. Times depend on machine load.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? fallback : argv[i + 1];
};
const flag = (name) => argv.includes(`--${name}`);
const baseUrl = opt('url', 'http://127.0.0.1:3000/');
const runs = Number(opt('runs', '3'));
const [vw, vh] = opt('viewport', '800x480').split('x').map(Number);
let port = 0; // chosen by Chrome (--remote-debugging-port=0), read from the profile's DevToolsActivePort file
const query = opt('query', '');
const throttle = flag('throttle');
const tier = opt('tier', '');
const gl = opt('gl', '');

function findChrome() {
  const root = join(homedir(), '.omp/puppeteer/chrome');
  const dir = readdirSync(root).find((d) => d.startsWith('mac_arm-') && !d.endsWith('.lock'));
  return join(
    root,
    dir,
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) =>
  xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null;

/** Minimal CDP session over one page WebSocket. */
async function attach() {
  const target = await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
  ).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)));
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
  };
  return {
    send: (method, params = {}) =>
      new Promise((res, rej) => {
        pending.set(++id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      }),
    on: (method, fn) => listeners.set(method, [...(listeners.get(method) ?? []), fn]),
    close: () => ws.close(),
    targetId: target.id,
  };
}

// Injected before any page script: no-op console (Next forwards it), long task / layout shift / paint observers.
const INIT = `(() => {
  for (const k of ['log','info','debug','trace']) console[k] = () => {};
  const m = (window.__pm = { longTasks: [], cls: 0, fcp: null, lcp: null });
  const obs = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch {} };
  obs('longtask', (e) => m.longTasks.push([Math.round(e.startTime), Math.round(e.duration)]));
  obs('layout-shift', (e) => { if (!e.hadRecentInput) m.cls += e.value; });
  obs('paint', (e) => { if (e.name === 'first-contentful-paint') m.fcp = Math.round(e.startTime); });
  obs('largest-contentful-paint', (e) => { m.lcp = Math.round(e.startTime); });
  // the loading splash (.boot) is gone for good with a canvas on screen: the home looks finished
  const check = () => {
    const off = !document.querySelector('.boot') && !!document.querySelector('canvas');
    if (off && m.splashOff == null) m.splashOff = Math.round(performance.now());
    if (!off) m.splashOff = null;
  };
  m.splashOff = null;
  new MutationObserver(check).observe(document, { childList: true, subtree: true });
  addEventListener('DOMContentLoaded', check);
})();`;

const READY =
  opt('ready', '') ||
  `(() => { const c = document.querySelector('canvas'); return !!c && c.width > 0 && c.height > 0; })()`;

/** One navigation; resolves with the numbers. */
async function visit(c, label, navigate, afterSplash) {
  const reqs = new Map();
  const t0 = { v: 0 };
  c.on(
    'Network.requestWillBeSent',
    (p) => (
      (t0.v ||= p.timestamp),
      reqs.set(p.requestId, {
        url: p.request.url,
        type: p.type,
        t: p.timestamp,
        status: 0,
        wire: 0,
        decoded: 0,
        sw: false,
        cache: false,
      })
    ),
  );
  c.on('Network.responseReceived', (p) => {
    const r = reqs.get(p.requestId);
    if (r)
      Object.assign(r, {
        status: p.response.status,
        sw: !!p.response.fromServiceWorker,
        cache: !!p.response.fromDiskCache || !!p.response.fromPrefetchCache,
        enc: p.response.headers['content-encoding'] ?? '',
        mime: p.response.mimeType,
      });
  });
  c.on('Network.dataReceived', (p) => {
    const r = reqs.get(p.requestId);
    if (r) r.decoded += p.dataLength;
  });
  c.on('Network.loadingFinished', (p) => {
    const r = reqs.get(p.requestId);
    if (r) Object.assign(r, { wire: p.encodedDataLength, done: p.timestamp });
  });
  c.on('Network.loadingFailed', (p) => {
    const r = reqs.get(p.requestId);
    if (r) r.failed = p.errorText;
  });
  const started = Date.now();
  await navigate();
  let readyMs = null;
  let readyAt = null;
  while (Date.now() - started < 60000) {
    const ok = (await c.send('Runtime.evaluate', { expression: READY, returnByValue: true })).result
      .value;
    if (ok) {
      readyMs = Date.now() - started;
      readyAt = Date.now();
      break;
    }
    await sleep(100);
  }
  const beforeReady = new Set(reqs.keys());
  // wait (at most 40 s) for the splash to be gone for good, then let the lazy chunks that load right after the first frame arrive: 4 s of settle time
  for (let i = 0; i < (opt('ready', '') ? 0 : 400); i++) {
    const off = (
      await c.send('Runtime.evaluate', {
        expression: 'window.__pm.splashOff',
        returnByValue: true,
      })
    ).result.value;
    if (off != null) break;
    await sleep(100);
  }
  await afterSplash?.();
  await sleep(4000);
  const m = JSON.parse(
    (
      await c.send('Runtime.evaluate', {
        expression: 'JSON.stringify(window.__pm)',
        returnByValue: true,
      })
    ).result.value ?? '{}',
  );
  const probe = opt('probe', '')
    ? (
        await c.send('Runtime.evaluate', {
          expression: `JSON.stringify(${opt('probe', '')})`,
          returnByValue: true,
        })
      ).result.value
    : undefined;
  const marks = JSON.parse(
    (
      await c.send('Runtime.evaluate', {
        expression:
          'JSON.stringify(performance.getEntriesByType("mark").filter((e) => e.name.startsWith("gate:")).map((e) => [e.name, Math.round(e.startTime)]))',
        returnByValue: true,
      })
    ).result.value ?? '[]',
  );
  const markAt = (re) => marks.find(([n]) => re.test(n))?.[1] ?? null;
  const settles = marks.filter(([n]) => n.startsWith('gate:settle')).map(([, t]) => t);
  const perf = Object.fromEntries(
    (await c.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
  );
  const sum = (filter, key) =>
    [...reqs.entries()].filter(([id, r]) => filter(r, id)).reduce((a, [, r]) => a + r[key], 0);
  const count = (filter) => [...reqs.entries()].filter(([id, r]) => filter(r, id)).length;
  const js = (r) => r.type === 'Script';
  const blocking = m.longTasks.reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  return {
    label,
    readyMs,
    fcp: m.fcp,
    lcp: m.lcp,
    splashOffMs: m.splashOff,
    probe: probe === undefined ? undefined : JSON.parse(probe ?? 'null'),
    gateMarks: process.env.LP_ALLMARKS
      ? marks
      : marks.length > 12
        ? [...marks.slice(0, 3), '...', ...marks.slice(-3)]
        : marks,
    gateBeginMs: markAt(/^gate:begin/),
    gateFirstSettleMs: settles.length ? Math.min(...settles) : null,
    gateLastSettleMs: settles.length ? Math.max(...settles) : null,
    gateOpenMs: markAt(/^gate:open/),
    gateOpenedBy: marks.find(([n]) => n.startsWith('gate:open'))?.[0]?.slice(10) ?? null,
    cls: Number(m.cls.toFixed(4)),
    longTasks: m.longTasks.length,
    totalBlockingMs: Math.round(blocking),
    requests: reqs.size,
    requestsBeforeCanvas: beforeReady.size,
    requestsFromWorker: count((r) => r.sw),
    requestsFromCache: count((r) => r.cache),
    failed: count((r) => r.failed),
    scripts: count(js),
    scriptsBeforeCanvas: count((r, id) => js(r) && beforeReady.has(id)),
    jsWire: sum(js, 'wire'),
    jsDecoded: sum(js, 'decoded'),
    jsDecodedBeforeCanvas: sum((r, id) => js(r) && beforeReady.has(id), 'decoded'),
    cssWire: sum((r) => r.type === 'Stylesheet', 'wire'),
    fontWire: sum((r) => r.type === 'Font', 'wire'),
    modelRequests: count((r) => /^\/api\/db\/resources\/[^/]+$/.test(new URL(r.url).pathname)),
    modelWire: sum((r) => /^\/api\/db\/resources\/[^/]+$/.test(new URL(r.url).pathname), 'wire'),
    modelLastDoneMs: Math.round(
      Math.max(
        0,
        ...[...reqs.values()]
          .filter((r) => r.done && /^\/api\/db\/resources\/[^/]+$/.test(new URL(r.url).pathname))
          .map((r) => (r.done - t0.v) * 1000),
      ),
    ),
    apiRequests: count((r) => new URL(r.url).pathname.startsWith('/api/')),
    totalWire: sum(() => true, 'wire'),
    jsHeapMB: Number((perf.JSHeapUsedSize / 1048576).toFixed(1)),
    scriptTimeMs: Math.round(perf.ScriptDuration * 1000),
    taskTimeMs: Math.round(perf.TaskDuration * 1000),
    top: [...reqs.values()]
      .filter(js)
      .sort((a, b) => b.decoded - a.decoded)
      .slice(0, 5)
      .map((r) => [r.url.split('/').pop(), r.decoded]),
    repeated: Object.entries(
      [...reqs.values()].reduce(
        (m, r) => ((m[new URL(r.url).pathname] = (m[new URL(r.url).pathname] ?? 0) + 1), m),
        {},
      ),
    )
      .filter(([, n]) => n > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    bigOther: [...reqs.values()]
      .filter((r) => !js(r))
      .sort((a, b) => b.wire - a.wire)
      .slice(0, 8)
      .map((r) => [
        new URL(r.url).pathname + new URL(r.url).search,
        r.type,
        r.status,
        r.wire,
        r.decoded,
      ]),
    waterfall: [...reqs.values()]
      .filter((r) => r.done)
      .sort((a, b) => a.t - b.t)
      .map((r) => [
        new URL(r.url).pathname.split('/').pop(),
        Math.round((r.t - t0.v) * 1000),
        Math.round((r.done - t0.v) * 1000),
        r.type[0],
        r.decoded,
      ]),
    scriptPaths: [...reqs.values()].filter(js).map((r) => new URL(r.url).pathname),
    enc: [...new Set([...reqs.values()].filter(js).map((r) => r.enc))].join(','),
    readyAt,
  };
}

async function oneRun(n) {
  const profile = mkdtempSync(join(tmpdir(), 'pl-bench-'));
  const chrome = spawn(
    opt('chrome', findChrome()),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      `--window-size=${vw},${vh}`,
      ...(gl === 'metal' ? ['--use-angle=metal'] : []),
    ],
    { stdio: 'ignore' },
  );
  try {
    for (let i = 0; i < 200 && !port; i++) {
      try {
        port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
      } catch {
        await sleep(100);
      }
    }
    const c = await attach();
    await c.send('Page.enable');
    await c.send('Network.enable');
    await c.send('Performance.enable');
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: vw,
      height: vh,
      deviceScaleFactor: 1,
      mobile: vw < 600,
    });
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    if (tier)
      await c.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `localStorage.setItem('housey-quality', JSON.stringify({ state: { tier: '${tier}', manual: true, godrays: 'auto' }, version: 1 }));`,
      });
    await c.send('Network.setCacheDisabled', { cacheDisabled: false });
    if (throttle) {
      await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await c.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: (1.6 * 1024 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      });
    }
    const url = baseUrl + (query ? (baseUrl.includes('?') ? '&' : '?') + query : '');
    const out = [];
    out.push(await visit(c, 'cold', () => c.send('Page.navigate', { url })));
    if (opt('shot') && n === 0)
      writeFileSync(
        opt('shot'),
        Buffer.from((await c.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      );
    await sleep(3000); // the worker installs and precaches
    const profileFile = opt('profile', '');
    if (profileFile) {
      await c.send('Profiler.enable');
      await c.send('Profiler.setSamplingInterval', { interval: 500 });
    }
    out.push(
      await visit(
        c,
        'warm',
        async () => {
          await c.send('Page.reload');
          if (profileFile) await c.send('Profiler.start');
        },
        profileFile
          ? async () =>
              writeFileSync(profileFile, JSON.stringify((await c.send('Profiler.stop')).profile))
          : undefined,
      ),
    );
    if (flag('offline')) {
      await c.send('Network.emulateNetworkConditions', {
        offline: true,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      });
      out.push(await visit(c, 'offline', () => c.send('Page.reload')));
    }
    await c.send('Storage.clearDataForOrigin', {
      origin: new URL(baseUrl).origin,
      storageTypes: 'all',
    });
    c.close();
    console.error(`run ${n + 1}/${runs} done`);
    return out;
  } finally {
    const exited = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    port = 0;
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const all = [];
for (let n = 0; n < runs; n++) all.push(await oneRun(n));
const labels = all[0].map((v) => v.label);
const summary = {};
for (const label of labels) {
  const vs = all.map((r) => r.find((v) => v.label === label)).filter(Boolean);
  summary[label] = Object.fromEntries(
    Object.keys(vs[0])
      .filter((k) => typeof vs[0][k] === 'number' && k !== 'readyAt')
      .map((k) => [k, median(vs.map((v) => v[k]).filter((x) => x !== null))]),
  );
}
const result = { url: baseUrl, viewport: `${vw}x${vh}`, throttle, runs, summary, raw: all };
if (opt('out')) writeFileSync(opt('out'), JSON.stringify(result, null, 1) + '\n');
console.log(
  JSON.stringify({ url: baseUrl, viewport: result.viewport, throttle, runs, summary }, null, 1),
);
