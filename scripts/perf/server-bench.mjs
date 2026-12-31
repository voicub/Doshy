#!/usr/bin/env node
// Load test of the Doshy server against a fake Home Assistant and a COPY of a database. Dependency free. Full usage and numbers: docs/performance-server.md.
//
//   node scripts/perf/server-bench.mjs --app /tmp/doshy-build --db /tmp/copy.db [--scenarios routes,load,upload,backup,hadown]
//        [--browsers 20] [--seconds 60] [--active 0.2] [--entities 1200] [--latency-ms 5] [--drift] [--port 3210] [--out report.json]
//   node scripts/perf/server-bench.mjs --url http://127.0.0.1:3210 --fake-url http://127.0.0.1:3290   (servers you started yourself; no probe numbers)
//
// With --app it starts the fake Home Assistant in this process and `next start` in that built folder, with scripts/perf/server-probe.cjs preloaded
// (event loop delay, CPU, RSS and per-route server times). It refuses a database that looks like the real data/housey.db: pass a COPY
// (`sqlite3 -readonly data/housey.db "VACUUM INTO '/tmp/copy.db'"`).
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeHa } from './fake-ha.mjs';
import {
  createClient,
  createRecorder,
  json,
  normaliseRoute,
  readProbe,
  round,
  sleep,
} from './bench-stats.mjs';
import { discover, runBrowser } from './bench-profile.mjs';
import {
  backupScenario,
  hadownScenario,
  historyScenario,
  planScenario,
  uploadScenario,
} from './bench-scenarios.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const opt = {
  app: arg('app'),
  url: arg('url'),
  fakeUrl: arg('fake-url'),
  db: arg('db'),
  port: Number(arg('port', 3210)),
  scenarios: String(arg('scenarios', 'idle,routes,load,history,plan,upload,backup,hadown')).split(
    ',',
  ),
  browsers: Number(arg('browsers', 20)),
  seconds: Number(arg('seconds', 60)),
  cpuProf: arg('cpu-prof'),
  active: Number(arg('active', 0.2)),
  entities: Number(arg('entities', 1200)),
  latencyMs: Number(arg('latency-ms', 5)),
  drift: arg('drift', false) === true,
  automation: arg('automation', 'off'),
  out: arg('out'),
};
if (!opt.app && !opt.url) {
  console.error(
    'Give --app <built folder> --db <copy of a database>, or --url <running server> [--fake-url <fake HA>].',
  );
  process.exit(2);
}

let app = null; // the spawned server
let fake = null; // the in-process fake Home Assistant
const probePrefix = join(mkdtempSync(join(tmpdir(), 'doshy-bench-')), 'probe.json');

async function cleanup() {
  if (app && app.exitCode === null) {
    const gone = new Promise((r) => app.once('exit', r));
    app.kill('SIGTERM');
    await Promise.race([gone, sleep(10_000)]); // it writes its probe file and cpu profile on the way out
  }
  await fake?.close().catch(() => undefined);
}
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => void cleanup().then(() => process.exit(130)));

/** The real database must never be a bench target. */
function assertCopy(file) {
  const abs = resolve(file);
  if (basename(abs) === 'housey.db' && basename(dirname(abs)) === 'data')
    throw new Error(
      `${abs} looks like the real database: bench a copy (VACUUM INTO '/tmp/copy.db').`,
    );
}

async function startServer() {
  fake = await startFakeHa({
    port: 0,
    entities: opt.entities,
    latencyMs: opt.latencyMs,
    drift: opt.drift,
  });
  if (opt.url) return opt.url;
  if (!opt.db) throw new Error('--app needs --db <copy of a database>');
  assertCopy(opt.db);
  const work = join(dirname(probePrefix), 'bench.db');
  copyFileSync(opt.db, work);
  const t0 = performance.now();
  app = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', String(opt.port)],
    {
      cwd: opt.app,
      env: {
        ...process.env,
        HA_URL: fake.url,
        HA_TOKEN: 'fake-token',
        HOUSEY_DB_PATH: work,
        HOUSEY_AUTOMATION: opt.automation,
        NODE_ENV: 'production',
        NEXT_TELEMETRY_DISABLED: '1',
        DOSHY_PROBE_OUT: probePrefix,
        NODE_OPTIONS: `--require ${join(here, 'server-probe.cjs')}${opt.cpuProf ? ` --cpu-prof --cpu-prof-dir=${resolve(String(opt.cpuProf))}` : ''}`,
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  const base = `http://127.0.0.1:${opt.port}`;
  for (let i = 0; i < 600; i++) {
    const ok = await fetch(`${base}/api/db/dashboards`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) {
      report.boot = { firstAnswerMs: round(performance.now() - t0, 0) };
      return base;
    }
    await sleep(100);
  }
  throw new Error('the server did not answer within 60 s');
}

const report = {
  meta: {
    node: process.version,
    cpus: cpus().length,
    loadavg: loadavg().map((n) => round(n, 2)),
    at: new Date().toISOString(),
    options: { ...opt, db: opt.db ? basename(opt.db) : null },
  },
};
const fakeStats = async () =>
  opt.fakeUrl || fake ? json(`${opt.fakeUrl ?? fake.url}/__stats`) : null;

/** Per-route latency of one client: the first call, then warm repeats, with a conditional call where the route sends an ETag. */
async function routes(base, ids) {
  const to = Date.now();
  const s = ids.sensors.slice(0, 5).join(',');
  const list = [
    ['/api/db/settings'],
    ['/api/db/dashboards'],
    ['/api/db/dashboards/1/plan'],
    ['/api/db/dashboards/1/versions'],
    ['/api/db/resources'],
    ['/api/db/resources?kind=piece&inline=1'],
    ['/api/db/info'],
    ['/api/db/mobile'],
    ['/api/index'],
    ['/api/advisor/settings'],
    ['/api/ha/states'],
    ['/api/ha/areas'],
    ['/api/ha/registry'],
    ['/api/ha/notifications'],
    ['/api/ha/calendar/list'],
    [`/api/ha/history?entities=${s}&hours=24`],
    [`/api/ha/series?entities=${s}&from=${to - 86_400_000}&to=${to}&points=240`],
    [
      `/api/ha/series?entities=${ids.sensors.join(',')}&from=${to - 30 * 86_400_000}&to=${to}&points=720`,
    ],
    [`/api/ha/logbook?entities=${s}&from=${to - 86_400_000}&to=${to}`],
    [`/api/ha/history/replay?entities=${ids.sensors.slice(0, 20).join(',')}&hours=24`],
    [`/api/ha/history/replay?entities=${ids.sensors.slice(0, 40).join(',')}&hours=720`],
  ];
  const rows = [];
  for (const [path] of list) {
    const rec = createRecorder();
    const c = createClient(base, rec);
    const headers = { 'x-bench-label': path }; // the probe keeps one line per label (a route is called with different queries)
    const first = await c.call(path, { label: 'first', etag: true, headers });
    for (let i = 0; i < 12; i++) await c.call(path, { label: 'warm', etag: true, headers });
    const s2 = rec.summary();
    rows.push({
      key: `GET ${normaliseRoute(path.split('?')[0])} [${path}]`,
      path: path.length > 70 ? `${path.slice(0, 67)}...` : path,
      status: first.status,
      kb: round(first.bytes / 1024),
      firstMs: round(first.ms),
      warmP50: s2.warm?.p50,
      warmP95: s2.warm?.p95,
      notModified: s2.warm?.status?.[304] ?? 0,
    });
  }
  await sleep(6000);
  const probe = await readProbe(probePrefix);
  for (const r of rows) {
    const p = probe?.routes[r.key];
    r.cpuP50 = p?.cpuP50;
    r.cpuMax = p?.cpuMax; // the first call: cold caches and, for a route not yet used, loading its code
    delete r.key;
  }
  return rows;
}

async function load(base, ids) {
  const before = await fakeStats();
  const rec = createRecorder();
  const stop = { stopped: false };
  const t0 = Date.now();
  const tabs = Array.from({ length: opt.browsers }, (_, i) =>
    sleep((i / opt.browsers) * 5000).then(() =>
      runBrowser(createClient(base, rec), ids, stop, {
        active: i < Math.round(opt.browsers * opt.active),
      }),
    ),
  );
  await sleep(opt.seconds * 1000);
  stop.stopped = true;
  const seconds = (Date.now() - t0) / 1000;
  await Promise.race([Promise.all(tabs), sleep(15_000)]);
  const after = await fakeStats();
  const perMinute = (n) => round((n / seconds) * 60);
  return {
    browsers: opt.browsers,
    seconds: round(seconds, 0),
    client: rec.summary(),
    fakeHa: {
      restPerMin: perMinute(after.totals.rest - before.totals.rest),
      wsPerMin: perMinute(after.totals.ws - before.totals.ws),
      mbOut: round((after.totals.bytesOut - before.totals.bytesOut) / 1048576),
      maxConcurrent: after.maxConcurrent,
      perBrowserPerMin: round(
        ((after.totals.rest + after.totals.ws - before.totals.rest - before.totals.ws) /
          seconds /
          opt.browsers) *
          60,
        2,
      ),
    },
  };
}

/**
 * MB per hour a memory column grows by, the least squares line through the windows after the first fifth (warm-up). A leak is a steady positive slope over a 30 minute soak;
 * the heap's saw tooth between two garbage collections and the first and last sample alone say nothing. Null with fewer than 12 windows (a minute).
 */
function trendPerHour(w, key) {
  const s = w.slice(Math.floor(w.length / 5));
  if (s.length < 12) return null;
  const n = s.length;
  const mx = s.reduce((a, x) => a + x.t, 0) / n;
  const my = s.reduce((a, x) => a + x[key], 0) / n;
  const num = s.reduce((a, x) => a + (x.t - mx) * (x[key] - my), 0);
  const den = s.reduce((a, x) => a + (x.t - mx) ** 2, 0);
  return den ? round((num / den) * 3600, 1) : null;
}

/** What the probe saw: loop delay, CPU and memory per window, per-route server time. Spawned runs only. */
async function probeSummary(sinceSec = 0) {
  await sleep(6000);
  const p = await readProbe(probePrefix);
  if (!p) return null;
  const w = p.windows.filter((x) => x.t >= sinceSec);
  const rss = w.map((x) => x.rssMB);
  const avg = (a) => round(a.reduce((x, y) => x + y, 0) / (a.length || 1));
  const first =
    p.windows.find((x) => x.t < sinceSec && x.t >= sinceSec - 6) ??
    p.windows.filter((x) => x.t < sinceSec).at(-1);
  const requests = p.requests - (first?.requests ?? 0);
  const cpuSeconds = w.reduce((s, x) => s + (x.cpuPct / 100) * 5, 0); // windows are 5 s long (WINDOW_MS in server-probe.cjs)
  return {
    requests,
    cpuSeconds: round(cpuSeconds, 2),
    cpuMsPerRequest: requests ? round((cpuSeconds * 1000) / requests, 2) : null,
    cpuPctAvg: avg(w.map((x) => x.cpuPct)),
    cpuPctMax: Math.max(0, ...w.map((x) => x.cpuPct)),
    loopP99Max: Math.max(0, ...w.map((x) => x.loopP99)),
    loopMaxMs: Math.max(0, ...w.map((x) => x.loopMax)),
    rssMB: {
      first: rss[0],
      last: rss.at(-1),
      max: Math.max(0, ...rss),
      trendPerHour: trendPerHour(w, 'rssMB'),
    },
    heapMB: {
      first: w[0]?.heapMB,
      last: w.at(-1)?.heapMB,
      trendPerHour: trendPerHour(w, 'heapMB'),
    },
    externalMB: { trendPerHour: trendPerHour(w, 'externalMB') },
    memoryEveryMinute: w
      .filter((_, i) => i % 12 === 0)
      .map((x) => [x.t, x.rssMB, x.heapMB, x.externalMB]), // [seconds, rss, heapUsed, external + arrayBuffers]
    routes: Object.fromEntries(
      Object.entries(p.routes).map(([k, v]) => [
        k,
        {
          n: v.count,
          p50: v.p50,
          p95: v.p95,
          p99: v.p99,
          max: v.max,
          kb: round(v.bytes / v.count / 1024, 1),
          status: v.status,
          cpuMeanMs: v.cpuMeanMs,
        },
      ]),
    ),
  };
}

function printRoutes(rows) {
  console.log(
    'route'.padEnd(72),
    'st',
    'kb'.padStart(7),
    'first'.padStart(8),
    'p50'.padStart(7),
    'p95'.padStart(7),
    '304s',
    'cpu p50'.padStart(8),
    'cpu max'.padStart(8),
  );
  for (const r of rows)
    console.log(
      r.path.padEnd(72),
      String(r.status).padEnd(3),
      String(r.kb).padStart(6),
      String(r.firstMs).padStart(8),
      String(r.warmP50).padStart(7),
      String(r.warmP95).padStart(7),
      r.notModified,
      String(r.cpuP50 ?? '').padStart(8),
      String(r.cpuMax ?? '').padStart(8),
    );
}

try {
  const base = await startServer();
  console.log(
    `server ${base}, fake HA ${opt.fakeUrl ?? fake?.url}, node ${process.version}, load average ${loadavg()
      .map((n) => n.toFixed(1))
      .join(' ')}`,
  );
  const ids = await discover(createClient(base, null));
  report.meta.entities = ids.count;
  const on = (name) => opt.scenarios.includes(name);
  if (on('idle')) {
    // first: the daily backup runs 15 s after the database opens, once the server has been quiet for 10 s (its stall shows as the loop's worst delay)
    const p0 = await readProbe(probePrefix);
    const sinceSec = p0 ? Math.round((Date.now() - p0.startedAt) / 1000) : 0;
    await sleep(30_000);
    const s = await probeSummary(sinceSec);
    report.idle = s && { ...s, routes: undefined };
    console.log('idle', JSON.stringify(report.idle));
  }
  if (on('routes')) {
    report.routes = await routes(base, ids);
    printRoutes(report.routes);
  }
  if (on('load')) {
    const p0 = await readProbe(probePrefix);
    const sinceSec = p0 ? Math.round((Date.now() - p0.startedAt) / 1000) : 0;
    report.load = await load(base, ids);
    report.load.server = await probeSummary(sinceSec);
    console.log(
      JSON.stringify(
        {
          ...report.load,
          client: undefined,
          server: report.load.server && {
            ...report.load.server,
            routes: undefined,
            memoryEveryMinute: undefined,
          }, // the series stays in the --out report
        },
        null,
        1,
      ),
    );
    for (const [k, v] of Object.entries(report.load.client))
      console.log(
        k.padEnd(48),
        `n=${v.n}`.padEnd(8),
        `p50 ${v.p50}`.padEnd(11),
        `p95 ${v.p95}`.padEnd(11),
        `p99 ${v.p99}`.padEnd(11),
        `max ${v.max}`,
        JSON.stringify(v.status),
      );
  }
  if (on('history')) report.history = await historyScenario(base, probePrefix, ids);
  if (on('plan')) report.plan = await planScenario(base, probePrefix);
  if (on('upload')) report.upload = await uploadScenario(base, probePrefix);
  if (on('backup')) report.backup = await backupScenario(base, probePrefix, opt.db);
  if (on('hadown')) report.hadown = await hadownScenario(base, fake ?? { url: opt.fakeUrl }, ids);
  for (const k of ['history', 'plan', 'upload', 'backup', 'hadown'])
    if (report[k]) console.log(k, JSON.stringify(report[k], null, 1));
  if (opt.out) {
    writeFileSync(opt.out, JSON.stringify(report, null, 1));
    console.log(`report written to ${opt.out} (${statSync(opt.out).size} bytes)`);
  }
} finally {
  await cleanup();
  rmSync(dirname(probePrefix), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
