// Measurement probe for the Doshy server, preloaded with `node --require` (or NODE_OPTIONS="--require ...").
// It changes nothing about the app: it only watches. Set DOSHY_PROBE_OUT=/tmp/probe.json; every 5 s and at exit it writes
// /tmp/probe.json.<pid> with, per route: request count, status counts, bytes sent, latency percentiles; and per 5 s window the
// event loop delay (p50, p99, max), CPU time, RSS and heap. Read by scripts/perf/server-bench.mjs; see docs/performance-server.md.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const { monitorEventLoopDelay } = require('node:perf_hooks');

const OUT = process.env.DOSHY_PROBE_OUT;
if (OUT) {
  const SAMPLES_PER_ROUTE = 4000; // latency samples kept per route (reservoir)
  const WINDOW_MS = 5000;
  const routes = new Map();
  const windows = [];
  const startedAt = Date.now();
  const loop = monitorEventLoopDelay({ resolution: 5 });
  loop.enable();
  let lastCpu = process.cpuUsage();
  let lastAt = Date.now();
  let seen = 0;
  let loopMaxEver = 0; // the loop histogram is reset every window, so the overall worst stall is kept here

  // ids, tokens and timestamps become :id so counts group per route
  const normalise = (path) =>
    path
      .replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/:id')
      .replace(/\/m_[a-z0-9]+(?=\/|$)/gi, '/:id')
      .replace(/\/\d+(?=\/|$)/g, '/:n');

  const origEmit = http.Server.prototype.emit;
  http.Server.prototype.emit = function emit(event, req, res) {
    if (event !== 'request' || !req || !res) return origEmit.apply(this, arguments);
    seen++;
    const t0 = process.hrtime.bigint();
    const c0 = process.cpuUsage(); // the whole process, other threads too (gzip runs in the thread pool): exact for requests that do not overlap, a share for those that do
    let bytes = 0;
    const write = res.write;
    const end = res.end;
    const count = (c) => {
      if (c) bytes += typeof c === 'string' ? Buffer.byteLength(c) : c.byteLength || 0;
    };
    res.write = function (c) {
      count(c);
      return write.apply(this, arguments);
    };
    res.end = function (c) {
      if (typeof c !== 'function') count(c);
      return end.apply(this, arguments);
    };
    res.once('close', () => {
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      const cu = process.cpuUsage(c0);
      const cpu = (cu.user + cu.system) / 1000;
      let path = req.url || '';
      const q = path.indexOf('?');
      if (q >= 0) path = path.slice(0, q);
      const label = req.headers['x-bench-label']; // set by scripts/perf/server-bench.mjs to tell apart calls to one route with different queries
      const key = `${req.method} ${normalise(path)}${label ? ` [${label}]` : ''}`;
      let r = routes.get(key);
      if (!r) routes.set(key, (r = { count: 0, status: {}, bytes: 0, ms: [], cpu: [], seen: 0 }));
      r.count++;
      r.bytes += bytes;
      r.status[res.statusCode] = (r.status[res.statusCode] || 0) + 1;
      r.seen++;
      if (r.ms.length < SAMPLES_PER_ROUTE) {
        r.ms.push(ms);
        r.cpu.push(cpu);
      } else {
        const j = Math.floor(Math.random() * r.seen);
        if (j < SAMPLES_PER_ROUTE) {
          r.ms[j] = ms;
          r.cpu[j] = cpu;
        }
      }
    });
    return origEmit.apply(this, arguments);
  };

  const pct = (a, p) => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y);
    return +s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(2);
  };
  const mb = (n) => +(n / 1048576).toFixed(1);

  const snapshot = () => {
    const out = {};
    for (const [k, r] of routes)
      out[k] = {
        count: r.count,
        status: r.status,
        bytes: r.bytes,
        p50: pct(r.ms, 50),
        p95: pct(r.ms, 95),
        p99: pct(r.ms, 99),
        max: pct(r.ms, 100),
        meanMs: +(r.ms.reduce((a, b) => a + b, 0) / (r.ms.length || 1)).toFixed(2),
        cpuP50: pct(r.cpu, 50),
        cpuMax: pct(r.cpu, 100),
        cpuMeanMs: +(r.cpu.reduce((a, b) => a + b, 0) / (r.cpu.length || 1)).toFixed(2),
      };
    return {
      pid: process.pid,
      startedAt,
      requests: seen,
      routes: out,
      windows,
      loopMaxEver: +Math.max(loopMaxEver, loop.max / 1e6).toFixed(2),
    };
  };

  const flush = () => {
    try {
      fs.writeFileSync(`${OUT}.${process.pid}`, JSON.stringify(snapshot()));
    } catch {
      /* the folder is gone: nothing to write to */
    }
  };

  let rssPeak = 0;
  const timer = setInterval(() => {
    const cpu = process.cpuUsage(lastCpu);
    const now = Date.now();
    const m = process.memoryUsage();
    windows.push({
      t: Math.round((now - startedAt) / 1000),
      cpuPct: +(((cpu.user + cpu.system) / 1000 / (now - lastAt)) * 100).toFixed(1),
      rssMB: mb(m.rss),
      rssPeakMB: mb(Math.max(rssPeak, m.rss)),
      heapMB: mb(m.heapUsed),
      externalMB: mb(m.external + m.arrayBuffers),
      loopP99: +(loop.percentile(99) / 1e6).toFixed(2),
      loopMax: +(loop.max / 1e6).toFixed(2),
      requests: seen,
    });
    if (windows.length > 2000) windows.shift();
    loopMaxEver = Math.max(loopMaxEver, loop.max / 1e6);
    loop.reset();
    lastCpu = process.cpuUsage();
    rssPeak = 0;
    lastAt = now;
    flush();
  }, WINDOW_MS);
  const sampler = setInterval(() => {
    rssPeak = Math.max(rssPeak, process.memoryUsage.rss());
  }, 200); // short memory spikes (an upload being read) between two windows
  sampler.unref();
  timer.unref();
  process.on('exit', flush);
  for (const sig of ['SIGTERM', 'SIGINT'])
    process.on(sig, () => {
      flush();
      process.exit(0);
    });
}
