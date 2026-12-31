// What the idle and soak benchmark (scripts/perf/idle-soak.mjs) counts inside the page besides the runtime benchmark's hooks: timers (timeouts and animation frame requests per
// second, intervals alive and where they were made), fetches, object URLs, plus the small pure helpers that summarise a run. Documentation: docs/performance-runtime.md, "Idle and long sessions".

/** Source injected before the app runs (after the runtime benchmark's own hook script). */
export function timerHooks() {
  return `(${timerHooksBody.toString()})();`;
}

function timerHooksBody() {
  const t = {
    timeouts: 0,
    intervalsMade: 0,
    rafs: 0,
    fetches: 0,
    objectUrls: 0,
    revoked: 0,
    live: new Map(), // interval id -> where it was made
    sites: {}, // setTimeout call sites: where -> count
    intervalSites: {}, // setInterval call sites: where -> count made
  };
  window.__idle = t;
  const where = () => {
    const line = (new Error().stack || '').split('\n')[3] || '';
    return (
      line
        .replace(/^\s*at\s+/, '')
        .replace(/https?:\/\/[^/]+\//, '')
        .replace(/\?[^:)]*/, '')
        .slice(0, 110) || '?'
    );
  };
  const count = (bag, key) => (bag[key] = (bag[key] ?? 0) + 1);
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...rest) => {
    t.timeouts++;
    if (t.timeouts < 60000) count(t.sites, where());
    return st(fn, ms, ...rest);
  };
  const si = window.setInterval.bind(window);
  const ci = window.clearInterval.bind(window);
  window.setInterval = (fn, ms, ...rest) => {
    const id = si(fn, ms, ...rest);
    t.intervalsMade++;
    const w = `${where()} every ${ms}ms`;
    t.live.set(id, w);
    count(t.intervalSites, w);
    return id;
  };
  window.clearInterval = (id) => {
    t.live.delete(id);
    return ci(id);
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    t.rafs++;
    return raf(cb);
  };
  const f = window.fetch.bind(window);
  window.fetch = (...a) => {
    t.fetches++;
    return f(...a);
  };
  const cu = URL.createObjectURL.bind(URL);
  const ru = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (o) => (t.objectUrls++, cu(o));
  URL.revokeObjectURL = (u) => (t.revoked++, ru(u));
  t.snap = () => ({
    timeouts: t.timeouts,
    intervalsMade: t.intervalsMade,
    intervalsLive: t.live.size,
    rafs: t.rafs,
    fetches: t.fetches,
    objectUrls: t.objectUrls,
    revoked: t.revoked,
  });
  t.liveIntervals = () => {
    const out = {};
    for (const w of t.live.values()) count(out, w);
    return out;
  };
}

/** The median of a list of numbers (null for none). */
export function median(list) {
  const v = list.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Least squares slope of y over x (units of y per unit of x); null with fewer than 3 points. */
export function slope(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? null : num / den;
}

/** Entries of a counter object, biggest first, as { name, count }. */
export const topCounts = (counts, n = 10) =>
  Object.entries(counts)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));

/** Per process type CPU use in percent of one core between two `SystemInfo.getProcessInfo` answers over `seconds`. */
export function cpuPercent(before, after, seconds) {
  const sum = (info) => {
    const out = {};
    for (const p of info) out[p.type.toLowerCase()] = (out[p.type.toLowerCase()] ?? 0) + p.cpuTime;
    return out;
  };
  const a = sum(before);
  const b = sum(after);
  const out = {};
  for (const type of Object.keys(b)) out[type] = ((b[type] - (a[type] ?? 0)) / seconds) * 100;
  return out;
}
