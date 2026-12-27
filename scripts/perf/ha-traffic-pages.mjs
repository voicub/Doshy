// VIRTUAL pages for scripts/perf/ha-traffic-bench.mjs: a page is a set of polling loops over HTTP, NOT a browser (no JavaScript, no rendering, no visibility). Each loop mirrors one route
// the real browser audit (ha-browser-audit.mjs) saw a page kind ask for. Like a browser, a page keeps the ETag per URL and sends it back, runs at most six requests at once and gives up after 15 s.
import http from 'node:http';
import { gunzipSync } from 'node:zlib';

const BROWSER_TIMEOUT_MS = 15_000;
const BODY_SAMPLE = 4000;
/** Pages opened together (a restart of the add-on, a tablet and phones waking up) keep their fixed intervals in step: `aligned` starts every loop within this spread instead of anywhere in its period. */
const ALIGNED_SPREAD_MS = 200;

/** One request over a keep-alive agent of at most six sockets (a browser's limit per origin); bytes are WIRE bytes (gzip as sent), like the browser's own count. */
function request(agent, base, method, path, headers, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const chunks = [];
    const done = (status, res) => {
      const raw = Buffer.concat(chunks);
      resolve({
        status,
        ms: performance.now() - t0,
        bytes: raw.length,
        headers: res?.headers ?? {},
        raw,
      });
    };
    const req = http.request(
      new URL(path, base),
      {
        method,
        agent,
        headers: { 'accept-encoding': 'gzip', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      },
      (res) => {
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => done(res.statusCode ?? 0, res));
        res.on('error', () => done(0, res));
      },
    );
    req.on('error', () => done(0));
    req.end();
  });
}
const textOf = (r) => {
  try {
    return (r.headers['content-encoding'] === 'gzip' ? gunzipSync(r.raw) : r.raw).toString('utf8');
  } catch {
    return '';
  }
};

const labelOf = (method, path) => `${method} ${path.split('?')[0]}`;

/** The kinds of N pages: one main tab, the rest embedded cards (rotating through `cards`). */
export function pageKinds(count, cards = ['room', '3d', 'rack']) {
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? 'main' : cards[(i - 1) % cards.length],
  );
}

/**
 * Starts one virtual page of `pattern` against `base`. Every finished request goes to `sink({ t, kind, label, status, ms, bytes, body })` (`body` only for `keepBody` routes).
 * Loops start at a random phase inside their period (or, with `aligned`, within 200 ms of each other: pages that were opened together). Returns `stop()`.
 */
export function startPage({
  base,
  kind,
  pattern,
  sink,
  keepBody = [],
  aligned = false,
  random = Math.random,
}) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 6 });
  const etags = new Map();
  const timers = [];
  let stopped = false;
  const call = async ({ method, path }, etag) => {
    if (stopped) return;
    const t = Date.now();
    const headers = etag && etags.has(path) ? { 'if-none-match': etags.get(path) } : {};
    const r = await request(agent, base, method, path, headers, BROWSER_TIMEOUT_MS);
    if (etag && r.headers.etag) etags.set(path, r.headers.etag);
    const label = labelOf(method, path);
    sink({
      t,
      kind,
      label,
      status: r.status,
      ms: r.ms,
      bytes: r.bytes,
      staleAt: r.headers['x-doshy-ha-stale-at'],
      body: keepBody.includes(label) ? textOf(r).slice(0, BODY_SAMPLE) : undefined,
    });
  };
  for (const item of pattern.load) void call(item, false);
  for (const loop of pattern.loops) {
    timers.push(
      setTimeout(
        () => {
          void call(loop, loop.etag);
          timers.push(setInterval(() => void call(loop, loop.etag), loop.everyMs));
        },
        Math.round(random() * (aligned ? ALIGNED_SPREAD_MS : loop.everyMs)),
      ),
    );
  }
  return () => {
    stopped = true;
    for (const t of timers) (clearTimeout(t), clearInterval(t));
    agent.destroy();
  };
}
