#!/usr/bin/env node
// Runtime benchmark of the browser side: React commits, draw calls, triangles, long tasks, heap, DOM and listener counts per scenario, with Chrome DevTools Protocol only.
// Documentation: docs/performance-runtime.md. No dependencies (Node 22+ has WebSocket and fetch).
//
//   node scripts/perf/runtime-bench.mjs --url http://127.0.0.1:3000 --chrome "<path to Chrome>" --port 9444 --out docs/perf-baselines/runtime-before.json
//   node scripts/perf/runtime-bench.mjs --url http://127.0.0.1:3250 --cdp http://127.0.0.1:9391 --scenarios idle,orbit --tiers eco,medium
//
// Options (all optional except --url and one of --chrome or --cdp):
//   --url <base>          the dashboard to measure. The benchmark swallows every write to /api/db/* (the plan edits of the levels scenario never reach the database), but use a COPY of your data anyway.
//   --chrome <path>       start a private headless Chrome (own profile, stopped at the end) on --port; or --cdp <http://127.0.0.1:port> to use a Chrome you started yourself
//   --scenarios <list>    idle,hover,orbit,tier,levels,panels,plans,walk,replay,layers (default: all)
//   --tiers <list>        graphics tiers for idle: eco,low,medium,high,ultra (default: all); --tier <name>: the tier of every other scenario (default medium)
//   --plan <id>           open this plan (default: the home plan)
//   --viewport <WxH>      default 800x500 (software GL: keep it small)
//   --seconds <n>         idle window, default 10
//   --now <iso>           freeze the page clock to this date and time (sun, season, holiday decorations): default 2026-06-21T14:00:00
//   --ha fixture|server   fixture (default): a fake Home Assistant inside the tab; server: whatever the server answers
//   --filler <n>          fixture: extra entities so the list is as big as a real home (default 1100); --churn <n>: entities that change on every poll (default 6)
//   --cpu <n>             CPU throttle factor (4 = a phone, 6 = a Pi), default 1
//   --attribute           count re-renders by component name (needs a build with names: next dev, or next build --no-mangling)
//   --profile             add a CPU profile (top self time functions) to every measurement
//   --test-header <token>  send `X-Housey-Test: <token>` on every request: REQUIRED when --url is a `next dev` server running on your real data (it then works on a throwaway database
//                         in the temp folder, empty: use it only to see the app run; a production server ignores the header)
//   --flags <list>        extra Chrome flags (comma separated) for the Chrome --chrome starts, e.g. --flags --use-angle=metal for a real GPU on a Mac (the default flags are software GL)
//   --shots <dir>         idle: write one PNG per tier (named <label>-<tier>.png) after the window
//   --ls <k=v,k=v>        localStorage keys set before the app starts (a developer override such as doshy.batching=on)
//   --view <name>         switch the app to this view (live, furniture, plan, ha) after it loaded, then settle again (default: whatever the app opens in)
//   --busy                settle by frame count (40 frames and 4 s) instead of waiting for a quiet main thread: for plans whose every frame is a long task
//   --label <text>        free text stored in the report; --out <file> writes the JSON report
import { writeFileSync } from 'node:fs';
import { launchChrome, openTab, sleep } from './runtime-cdp.mjs';
import { initScript } from './runtime-page-hooks.mjs';
import { makeMeter, round } from './runtime-measure.mjs';
import { makeHa } from './runtime-fixture-ha.mjs';
import { SCENARIOS } from './runtime-scenarios.mjs';

const TIERS = ['eco', 'low', 'medium', 'high', 'ultra'];

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.url || (!args.chrome && !args.cdp)) {
  console.error(
    'usage: node scripts/perf/runtime-bench.mjs --url <base> (--chrome <path> --port <free port> | --cdp <url>) [options]; see the header of this file',
  );
  process.exit(2);
}

const opts = {
  url: String(args.url).replace(/\/$/, ''),
  plan: args.plan ? Number(args.plan) : null,
  viewport: String(args.viewport ?? '800x500')
    .split('x')
    .map(Number),
  seconds: Number(args.seconds ?? 10),
  now: String(args.now ?? '2026-06-21T14:00:00'),
  ha: String(args.ha ?? 'fixture'),
  filler: Number(args.filler ?? 1100),
  churn: Number(args.churn ?? 6),
  cpu: Number(args.cpu ?? 1),
  attribute: Boolean(args.attribute),
  profile: Boolean(args.profile),
  tiers: String(args.tiers ?? TIERS.join(',')).split(','),
  sceneTier: String(args.tier ?? 'medium'),
  scenarios: String(args.scenarios ?? Object.keys(SCENARIOS).join(',')).split(','),
  shots: args.shots ? String(args.shots) : null,
  label: String(args.label ?? ''),
  busy: Boolean(args.busy),
  view: args.view ? String(args.view) : null,
  ls: args.ls ? String(args.ls).split(',') : [],
};

const TEST_HEADER = 'X-Housey-Test'; // a `next dev` server works on a throwaway database for a request that carries it (docs/database.md)
const extraHeaders = args['test-header'] ? { [TEST_HEADER]: String(args['test-header']) } : {};

/** Fetch JSON from the dashboard (the benchmark's own calls). */
const api = async (path, init = {}) => {
  const res = await fetch(`${opts.url}${path}`, {
    ...init,
    headers: { ...extraHeaders, 'content-type': 'application/json', ...init.headers },
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
};

async function main() {
  let chrome = null;
  const cdpUrl = args.cdp
    ? String(args.cdp)
    : (chrome = await launchChrome({
        chrome: String(args.chrome),
        port: Number(args.port ?? 9444),
        width: opts.viewport[0],
        height: opts.viewport[1],
        flags: args.flags ? String(args.flags).split(',') : [],
      })).cdpUrl;
  const list = await api('/api/db/dashboards');
  const planId = opts.plan ?? list.defaultId;
  const planJson = JSON.stringify((await api(`/api/db/dashboards/${planId}/plan`)).plan);
  const ha = makeHa({
    planJson,
    filler: opts.filler,
    churn: opts.churn,
    now: Date.parse(opts.now),
  });
  const tab = await openTab(cdpUrl);
  const meter = makeMeter(tab, { profile: opts.profile });

  const state = { scriptId: null };
  const ctx = { opts, tab, meter, api, planId, ha, plans: list.dashboards, state, scenarios: {} };

  /** Load the app fresh with a tier (the saved choice of this browser profile) and wait until it is drawn and quiet. */
  ctx.load = async ({ tier = 'medium', plan = planId } = {}) => {
    if (state.scriptId)
      await tab.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: state.scriptId });
    const extra = opts.ls
      .map(
        (kv) =>
          `localStorage.setItem(${JSON.stringify(kv.split('=')[0])}, ${JSON.stringify(kv.split('=').slice(1).join('='))});`,
      )
      .join(' ');
    const seed = `try { localStorage.clear(); ${extra} localStorage.setItem('housey-quality', JSON.stringify({ state: { tier: ${JSON.stringify(tier)}, manual: true, godrays: 'auto' }, version: 1 })); } catch (e) {}`;
    const clock = `(() => { const off = ${Date.parse(opts.now)} - Date.now(); const D = Date; class F extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; })();`;
    state.scriptId = (
      await tab.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `${seed}${clock}${initScript({ attribute: opts.attribute })}`,
      })
    ).identifier;
    for (let attempt = 1; ; attempt++) {
      await tab.send('Page.navigate', { url: `${opts.url}/?plan=${plan}` });
      try {
        await meter.settle({ busy: opts.busy });
        if (opts.view) {
          await meter.ev(`window.__scene.store.getState().setView(${JSON.stringify(opts.view)})`);
          await meter.settle({ busy: true });
        }
        return;
      } catch (e) {
        if (attempt === 2) throw e; // a server that has just started can be slow once
      }
    }
  };

  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Performance.enable');
  await tab.send('Network.enable');
  await tab.send('Network.setBypassServiceWorker', { bypass: true }); // the offline worker would answer or forward requests outside the page's interception
  await tab.send('HeapProfiler.enable');
  if (opts.profile) {
    await tab.send('Profiler.enable');
    await tab.send('Profiler.setSamplingInterval', { interval: 500 });
  }
  if (Object.keys(extraHeaders).length)
    await tab.send('Network.setExtraHTTPHeaders', { headers: extraHeaders });
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width: opts.viewport[0],
    height: opts.viewport[1],
    deviceScaleFactor: 1,
    mobile: false,
  });
  if (opts.cpu > 1) await tab.send('Emulation.setCPUThrottlingRate', { rate: opts.cpu });
  await tab.send('Fetch.enable', {
    patterns: [
      { urlPattern: '*/api/db/*' },
      ...(opts.ha === 'fixture' ? [{ urlPattern: '*/api/ha/*' }] : []),
    ],
  });
  tab.on('Fetch.requestPaused', (p) => {
    const url = new URL(p.request.url);
    const reply = (code, body, headers = {}) =>
      tab
        .send('Fetch.fulfillRequest', {
          requestId: p.requestId,
          responseCode: code,
          body: Buffer.from(body).toString('base64'),
          responseHeaders: Object.entries({
            'content-type': 'application/json',
            'cache-control': 'no-store',
            ...headers,
          }).map(([name, value]) => ({ name, value })),
        })
        .catch(() => undefined);
    if (url.pathname.startsWith('/api/db/')) {
      if (p.request.method === 'GET' || p.request.method === 'HEAD')
        return tab.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => undefined);
      // a write: answer as a database would, store nothing
      let baseRev = 0;
      try {
        baseRev = JSON.parse(p.request.postData ?? '{}').baseRev ?? 0;
      } catch {
        /* not JSON (a thumbnail) */
      }
      return reply(
        200,
        JSON.stringify({ rev: baseRev + 1, updatedAt: Date.now(), changed: true, thumbRev: 1 }),
      );
    }
    if (url.pathname === '/api/ha/states') {
      const { body, etag } = ha.poll();
      const sent = p.request.headers['If-None-Match'] ?? p.request.headers['if-none-match'];
      return sent === etag ? reply(304, '', { etag }) : reply(200, body, { etag });
    }
    return reply(503, JSON.stringify({ error: 'not part of the benchmark fixture' })); // the other Home Assistant routes: an honest "unavailable"
  });

  const report = {
    label: String(args.label ?? ''),
    date: new Date().toISOString(),
    userAgent: null,
    options: { ...opts, tiers: opts.tiers, scenarios: opts.scenarios },
    fixture: { linkedEntities: ha.linked.length, entities: ha.size },
    scenarios: {},
  };
  report.userAgent = await meter.ev('navigator.userAgent');
  report.gpu = await meter
    .ev(
      `(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; })()`,
    )
    .catch(() => null);
  try {
    for (const name of opts.scenarios) {
      const run = SCENARIOS[name];
      if (!run) throw new Error(`unknown scenario ${name}`);
      process.stderr.write(`scenario ${name} ...\n`);
      try {
        report.scenarios[name] = await run(ctx);
      } catch (e) {
        report.scenarios[name] = { error: String(e.message ?? e) };
        process.stderr.write(`  failed: ${e.message}\n`);
      }
    }
  } finally {
    await tab.close();
    chrome?.stop();
  }
  const json = JSON.stringify(report, null, 2);
  if (args.out) writeFileSync(String(args.out), `${json}\n`);
  else console.log(json);
  void round;
  void sleep;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
