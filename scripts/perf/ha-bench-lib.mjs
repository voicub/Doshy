// Shared parts of the Home Assistant traffic harness (scripts/perf/ha-traffic-bench.mjs, ha-browser-audit.mjs): the fake Home Assistant with the synthetic labs, the built Doshy server as a child process
// (with its log lines timestamped), CPU and memory of a process, /__stats deltas, log grouping. Dependency free. Nothing here ever touches a real database or a real Home Assistant.
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { copyFileSync, cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, loadavg, cpus, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createConnection } from 'node:net';
import { readProbe } from './bench-stats.mjs';
import { startFakeHa } from './fake-ha.mjs';
import { addHomelab } from './fake-ha-homelab.mjs';
import { addOwnerLab } from './fake-ha-owner-lab.mjs';

const PROBE = join(dirname(fileURLToPath(import.meta.url)), 'server-probe.cjs');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const round = (n, d = 1) => +Number(n).toFixed(d);
export const percentile = (values, p) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0;
};

/** The real database must never be a bench target. */
export function assertCopy(file) {
  const abs = resolve(file);
  if (basename(abs) === 'housey.db' && basename(dirname(abs)) === 'data')
    throw new Error(
      `${abs} looks like the real database: bench a copy (VACUUM INTO '/tmp/copy.db').`,
    );
}

/** Throws unless nothing listens on `port` (127.0.0.1). */
export const assertFree = (port) =>
  new Promise((resolveFree, reject) => {
    const s = createConnection({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), reject(new Error(`port ${port} is in use`))));
    s.once('error', () => resolveFree());
  });

/** The machine as the numbers were taken: load average (1, 5, 15 minutes) and CPU count. */
export const machine = () => ({
  loadavg: loadavg().map((n) => round(n, 1)),
  cpus: cpus().length,
  node: process.version,
  at: new Date().toISOString(),
});

/** The first Chrome for Testing found in ~/.omp/puppeteer, or $CHROME. */
export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(homedir(), '.omp/puppeteer/chrome');
  const dir = readdirSync(root).find((d) => d.startsWith('mac_arm-') && !d.endsWith('.lock'));
  if (!dir) throw new Error(`no Chrome under ${root}; set CHROME`);
  return join(
    root,
    dir,
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  );
}

/** The fake Home Assistant of the owner's shape: 1200 entities, the Proxmox/TrueNAS and homelab labs, 5 ms latency unless told otherwise. */
export function startBenchHa(options = {}) {
  return startFakeHa({
    port: 0,
    entities: 1200,
    latencyMs: 5,
    churnPerSecond: 3, // a live home: three sensors change every second
    ...options,
    extend: (home) => {
      addHomelab(home);
      addOwnerLab(home);
    },
  });
}

/** `[cpuSeconds, rssMb]` of a process, from ps (cputime is `[H:]MM:SS.cc`). */
export function processUsage(pid) {
  try {
    const [rss, cpu] = execFileSync('ps', ['-o', 'rss=,cputime=', '-p', String(pid)], {
      encoding: 'utf8',
    })
      .trim()
      .split(/\s+/);
    const parts = cpu.split(':').map(Number);
    const cpuSeconds = parts.reduce((total, p) => total * 60 + p, 0);
    return { cpuSeconds: round(cpuSeconds, 2), rssMb: round(Number(rss) / 1024) };
  } catch {
    return null;
  }
}

/** A log line without its numbers, so `(x37 in the last 10 minutes)` and counts group together. */
export const logKey = (line) =>
  line
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\d+/g, '#')
    .slice(0, 200);

/** Log lines (`{ t, line }`) grouped by message with the biggest burst: most identical lines inside one wall-clock second. */
export function summariseLog(entries) {
  const groups = new Map();
  for (const { t, line } of entries) {
    const key = logKey(line);
    const g = groups.get(key) ?? { count: 0, example: line.slice(0, 200), perSecond: new Map() };
    g.count++;
    const sec = Math.floor(t / 1000);
    g.perSecond.set(sec, (g.perSecond.get(sec) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({
      count: g.count,
      example: g.example,
      maxPerSecond: Math.max(...g.perSecond.values()),
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Starts the built Doshy server (the standalone `server.js` the Docker image and the add-on run; `next start` when the build is not standalone) on a COPY of a database.
 * Returns `{ base, pid, logs, stop }`; `logs` fills with `{ t, line }` for every stdout and stderr line.
 */
export async function startDoshy({ app, db, port, haUrl, env = {}, probe = true }) {
  assertCopy(db);
  await assertFree(port);
  const work = join(mkdtempSync(join(tmpdir(), 'doshy-ha-bench-')), 'bench.db');
  copyFileSync(db, work);
  const standalone = join(app, '.next/standalone');
  const hasStandalone = existsSync(join(standalone, 'server.js'));
  if (hasStandalone && !existsSync(join(standalone, '.next/static')))
    cpSync(join(app, '.next/static'), join(standalone, '.next/static'), { recursive: true });
  const probeOut = join(dirname(work), 'probe.json');
  const logs = [];
  const child = spawn(
    process.execPath,
    hasStandalone
      ? ['server.js']
      : ['node_modules/next/dist/bin/next', 'start', '-p', String(port)],
    {
      cwd: hasStandalone ? standalone : app,
      env: {
        ...process.env,
        PORT: String(port),
        HOSTNAME: '127.0.0.1',
        HA_URL: haUrl,
        HA_TOKEN: 'fake-token',
        HOUSEY_DB_PATH: work,
        HOUSEY_SITE_CACHE: join(dirname(work), 'site-cache'),
        HOUSEY_AUTOMATION: 'off',
        NODE_ENV: 'production',
        NEXT_TELEMETRY_DISABLED: '1',
        // scripts/perf/server-probe.cjs only watches: per route counts and times, event loop, CPU, RSS and heap every 5 s
        ...(probe ? { DOSHY_PROBE_OUT: probeOut, NODE_OPTIONS: `--require ${PROBE}` } : {}),
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  for (const stream of [child.stdout, child.stderr]) {
    let rest = '';
    stream.on('data', (chunk) => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      const t = Date.now();
      for (const line of lines) if (line.trim()) logs.push({ t, line });
    });
  }
  // a killed bench never leaves its server behind
  process.once('exit', () => child.kill('SIGKILL'));
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => process.exit(130));
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    const ok = await fetch(`${base}/api/db/dashboards`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) break;
    if (child.exitCode !== null || i > 600) throw new Error('the Doshy server did not start');
    await sleep(100);
  }
  return {
    base,
    pid: child.pid,
    logs,
    bootMs: Date.now() - t0,
    /** The probe's last flush (every 5 s): { routes, windows (cpu, rss, heap), loopMaxEver }, or null. */
    probe: () => (probe ? readProbe(probeOut) : null),
    async stop() {
      if (child.exitCode === null) {
        const gone = new Promise((r) => child.once('exit', r));
        child.kill('SIGTERM');
        await Promise.race([gone, sleep(8000)]);
      }
      rmSync(dirname(work), { recursive: true, force: true });
    },
  };
}

/** Difference of two /__stats snapshots of the fake: REST per path, WebSocket commands per type, connections and events, bytes. */
export function statsDelta(a, b) {
  const diff = (x = {}, y = {}) =>
    Object.fromEntries(
      Object.keys(y)
        .map((k) => [k, (y[k] ?? 0) - (x[k] ?? 0)])
        .filter(([, n]) => n),
    );
  const perPath = (s) =>
    Object.fromEntries(Object.entries(s.perPath).map(([k, e]) => [k, e.count]));
  const rest = diff(perPath(a), perPath(b));
  const ws = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('WS ')));
  for (const k of Object.keys(ws)) delete rest[k];
  return {
    rest,
    restTotal: b.totals.rest - a.totals.rest,
    wsCommands: diff(a.wsCommands, b.wsCommands),
    wsCommandsTotal: b.totals.ws - a.totals.ws,
    wsOpened: b.ws.opened - a.ws.opened,
    wsClosed: b.ws.closed - a.ws.closed,
    wsOpenAtEnd: b.ws.open,
    subscribersAtEnd: b.ws.subscribers,
    eventsPushed: b.ws.eventsPushed - a.ws.eventsPushed,
    bytesOut: b.totals.bytesOut - a.totals.bytesOut,
    refused: b.totals.refused - a.totals.refused,
  };
}

/** Counts per minute from a delta over `seconds`. */
export const perMinute = (counts, seconds) =>
  Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, round((n * 60) / seconds, 2)]));

export const fakeStats = (fake) => fake.stats();
