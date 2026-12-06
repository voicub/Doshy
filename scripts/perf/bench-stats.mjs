// Small shared helpers of scripts/perf/server-bench.mjs: percentiles, a recording HTTP client that keeps ETags, and process helpers.
// Dependency free (Node built-ins only). See docs/performance-server.md.

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The route key the probe (scripts/perf/server-probe.cjs) groups by: ids and numbers in the path become `:id` and `:n`. */
export const normaliseRoute = (path) =>
  path
    .replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/:id')
    .replace(/\/m_[a-z0-9]+(?=\/|$)/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:n');

export function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

export const round = (n, d = 1) => +Number(n).toFixed(d);

/** Collects latency samples per label and summarises them. */
export function createRecorder() {
  const labels = new Map();
  return {
    add(label, ms, status, bytes, error) {
      let r = labels.get(label);
      if (!r) labels.set(label, (r = { ms: [], status: {}, bytes: 0, errors: {} }));
      r.ms.push(ms);
      r.bytes += bytes;
      r.status[status] = (r.status[status] || 0) + 1;
      if (error) r.errors[error] = (r.errors[error] || 0) + 1;
    },
    summary() {
      const out = {};
      for (const [label, r] of labels) {
        const s = [...r.ms].sort((a, b) => a - b);
        out[label] = {
          n: s.length,
          p50: round(pct(s, 50)),
          p95: round(pct(s, 95)),
          p99: round(pct(s, 99)),
          max: round(s[s.length - 1] ?? 0),
          kb: round(r.bytes / 1024),
          status: r.status,
          ...(Object.keys(r.errors).length ? { errors: r.errors } : {}),
        };
      }
      return out;
    },
  };
}

/** A browser keeps at most six connections to one origin; the rest of its requests wait their turn. */
const BROWSER_CONNECTIONS = 6;

/**
 * A browser-like client for one origin: remembers the ETag per URL and sends it back (so a poll that changed nothing is a 304), keeps to six connections like a
 * browser, and records every call (the time a request waited for a free connection is not counted). `label` groups the numbers (usually the route with ids removed).
 */
export function createClient(base, recorder, extraHeaders = {}) {
  const etags = new Map();
  let active = 0;
  const queue = [];
  const acquire = async () => {
    if (active >= BROWSER_CONNECTIONS) await new Promise((resolve) => queue.push(resolve));
    active++;
  };
  const release = () => {
    active--;
    queue.shift()?.();
  };
  return {
    etags,
    async call(
      path,
      {
        method = 'GET',
        body,
        headers = {},
        label = `${method} ${path.split('?')[0]}`,
        etag = false,
        signal,
      } = {},
    ) {
      const h = { ...extraHeaders, ...headers };
      if (etag && etags.has(path)) h['if-none-match'] = etags.get(path);
      await acquire();
      const t0 = performance.now();
      let status = 0;
      let bytes = 0;
      let text = '';
      let error = '';
      try {
        const res = await fetch(base + path, {
          method,
          body,
          headers: h,
          signal: signal ?? AbortSignal.timeout(60_000),
        });
        status = res.status;
        const buf = Buffer.from(await res.arrayBuffer());
        bytes = buf.length;
        const tag = res.headers.get('etag');
        if (etag && tag) etags.set(path, tag);
        if (bytes < 4_000_000) text = buf.toString('utf8');
      } catch (e) {
        status = 0;
        error = e?.cause?.code ?? e?.name ?? 'error';
      } finally {
        release();
      }
      const ms = performance.now() - t0;
      recorder?.add(label, ms, status, bytes, error);
      return { status, ms, bytes, text };
    },
  };
}

/** The probe files of scripts/perf/server-probe.cjs: the one with the most requests is the server (Next may start a child). */
export async function readProbe(prefix) {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { dirname, basename } = await import('node:path');
  const dir = dirname(prefix);
  const base = basename(prefix);
  let best = null;
  for (const f of readdirSync(dir)) {
    if (!f.startsWith(`${base}.`)) continue;
    try {
      const j = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
      if (!best || j.requests > best.requests) best = j;
    } catch {
      /* half written: next window */
    }
  }
  return best;
}

export async function json(url, init) {
  const res = await fetch(url, init);
  return res.json();
}
