// The single-purpose scenarios of scripts/perf/server-bench.mjs: a big file upload and download, a backup export and import, big history reads, big plans, and Home Assistant going away.
// Each one watches what happens to a cheap route (`GET /api/db/dashboards`, pinged every few ms) while the heavy thing runs: a stall of the server's event loop shows up as
// the ping's slowest answer. Server CPU per request comes from the probe (scripts/perf/server-probe.cjs), keyed by the `x-bench-label` header the calls carry.
import {
  createClient,
  createRecorder,
  json,
  pct,
  readProbe,
  round,
  sleep,
} from './bench-stats.mjs';
import { runBrowser } from './bench-profile.mjs';

const MB = 1024 * 1024;

/** A plan padded with items to about `mb` megabytes of JSON (the server accepts 5 MB at most). */
function paddedPlan(plan, mb) {
  const items = [...plan.items];
  let bytes = JSON.stringify(plan).length;
  for (let i = 0; bytes < mb * MB; i++) {
    const it = {
      id: `pad${i}`,
      kind: 'lv_entry_table_marble',
      x: i % 50,
      y: Math.floor(i / 50),
      rot: 0,
      w: 0.3,
      d: 0.3,
      h: 0.8,
      note: 'x'.repeat(500),
    };
    items.push(it);
    bytes += JSON.stringify(it).length + 1;
  }
  return { ...plan, items };
}

/** What a big plan costs the server: 8 saves, a full read, an unchanged-since read and the plan list, for 1, 3 and 4.8 MB plans (CPU per request from the probe). */
export async function planScenario(base, probePrefix) {
  const c = createClient(base, null);
  const first = JSON.parse((await c.call('/api/db/dashboards/1/plan')).text);
  let rev = first.rev;
  const out = {};
  const labelled = (label) => ({ label, headers: { 'x-bench-label': label } });
  for (const mb of [1, 3, 4.8]) {
    const padded = paddedPlan(first.plan, mb);
    const key = `${mb}mb`;
    const times = [];
    for (let i = 0; i < 8; i++) {
      const plan = {
        ...padded,
        items: [
          { ...padded.items[0], x: +(padded.items[0].x + 0.01 * (i + 1)).toFixed(2) },
          ...padded.items.slice(1),
        ],
      };
      const r = await c.call('/api/db/dashboards/1/plan', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-bench-label': `save ${key}` },
        body: JSON.stringify({ plan, baseRev: rev, format: first.format }),
        label: `save ${key}`,
      });
      if (r.status === 200) rev = JSON.parse(r.text).rev;
      times.push(r.ms);
    }
    for (let i = 0; i < 3; i++) await c.call('/api/db/dashboards/1/plan', labelled(`read ${key}`));
    for (let i = 0; i < 5; i++)
      await c.call(`/api/db/dashboards/1/plan?since=${rev}`, labelled(`read since ${key}`));
    for (let i = 0; i < 5; i++) await c.call('/api/db/dashboards', labelled(`list ${key}`));
    out[key] = {
      planKB: round(JSON.stringify(padded).length / 1024, 0),
      saveWallMs: round(
        pct(
          times.sort((a, b) => a - b),
          50,
        ),
      ),
    };
  }
  await sleep(6000);
  const probe = await readProbe(probePrefix);
  for (const key of Object.keys(out)) {
    const cpu = (label, route) => probe?.routes[`${route} [${label} ${key}]`]?.cpuP50;
    out[key].serverCpuMs = {
      save: cpu('save', 'PUT /api/db/dashboards/:n/plan'),
      read: cpu('read', 'GET /api/db/dashboards/:n/plan'),
      readSince: cpu('read since', 'GET /api/db/dashboards/:n/plan'),
      list: cpu('list', 'GET /api/db/dashboards'),
    };
  }
  return out;
}

/** Pings a cheap route until stopped. `done()` returns the latency summary. */
function pinger(base, gapMs = 5) {
  const c = createClient(base, null);
  const ms = [];
  let stop = false;
  const loop = (async () => {
    while (!stop) {
      ms.push((await c.call('/api/db/dashboards', { etag: true })).ms);
      await sleep(gapMs);
    }
  })();
  return async () => {
    stop = true;
    await loop;
    const s = [...ms].sort((a, b) => a - b);
    return {
      n: s.length,
      p50: round(pct(s, 50)),
      p99: round(pct(s, 99)),
      maxMs: round(s.at(-1) ?? 0),
      over50: s.filter((x) => x > 50).length,
    };
  };
}

/** The highest memory the server reached since `sinceSec` (probe windows keep a 200 ms peak), and the memory just before. */
async function rssSince(probePrefix, sinceSec) {
  await sleep(6000);
  const p = await readProbe(probePrefix);
  if (!p) return null;
  const during = p.windows.filter((w) => w.t >= sinceSec);
  const before = p.windows.filter((w) => w.t < sinceSec).at(-1);
  return {
    beforeMB: before?.rssMB,
    peakMB: Math.max(0, ...during.map((w) => w.rssPeakMB)),
    heapPeakMB: Math.max(0, ...during.map((w) => w.heapMB)),
    loopMaxMs: Math.max(0, ...during.map((w) => w.loopMax)),
  };
}

const probeNow = async (prefix) => {
  const p = await readProbe(prefix);
  return p ? Math.round((Date.now() - p.startedAt) / 1000) : 0;
};

/** A 20 MB model: stored in the database, downloaded back plain and revalidated. */
export async function uploadScenario(base, probePrefix) {
  const size = 20 * MB;
  const body = Buffer.alloc(size, 7);
  body.write('glTF', 0, 'latin1');
  body.writeUInt32LE(2, 4);
  body.writeUInt32LE(size, 8);
  const c = createClient(base, null);
  const t = await probeNow(probePrefix);
  const done = pinger(base);
  const up = await c.call('/api/db/resources?id=m_benchmodel&kind=model&name=bench&meta=%7B%7D', {
    method: 'POST',
    headers: { 'content-type': 'model/gltf-binary' },
    body,
  });
  const ping = await done();
  const hash = up.status === 201 ? JSON.parse(up.text).resource?.hash : undefined;
  const get1 = await c.call('/api/db/resources/m_benchmodel');
  const get2 = await c.call(`/api/db/resources/m_benchmodel?h=${hash}`);
  const etag = (await fetch(`${base}/api/db/resources/m_benchmodel`)).headers.get('etag');
  const get3 = await c.call('/api/db/resources/m_benchmodel', {
    headers: etag ? { 'if-none-match': etag } : {},
  });
  await c.call('/api/db/resources/m_benchmodel', { method: 'DELETE' });
  const mem = await rssSince(probePrefix, t);
  return {
    uploadMB: size / MB,
    uploadStatus: up.status,
    uploadMs: round(up.ms, 0),
    downloadMs: [get1.ms, get2.ms].map((x) => round(x, 0)),
    revalidate: { status: get3.status, ms: round(get3.ms) },
    pingDuringUpload: ping,
    memory: mem,
  };
}

/** Export (GET) and import (POST) of the whole database; the import only on a spawned server, which works on a copy. */
export async function backupScenario(base, probePrefix, dbFile) {
  const c = createClient(base, null);
  const t = await probeNow(probePrefix);
  const done = pinger(base);
  const t0 = performance.now();
  const res = await fetch(`${base}/api/db/backup`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const exportMs = performance.now() - t0;
  const exportPing = await done();
  const out = {
    exportStatus: res.status,
    exportMB: round(bytes.length / MB),
    exportMs: round(exportMs, 0),
    pingDuringExport: exportPing,
  };
  if (dbFile) {
    const done2 = pinger(base);
    const imp = await c.call('/api/db/backup', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: bytes,
    });
    out.import = { status: imp.status, ms: round(imp.ms, 0), pingDuringImport: await done2() };
  }
  out.memory = await rssSince(probePrefix, t);
  return out;
}

/** The heaviest history reads (a month of 40 sensors, a replay of 720 h) with a cold cache each time: how long the server stalls other users, and its memory peak. */
export async function historyScenario(base, probePrefix, ids) {
  const t = await probeNow(probePrefix);
  const c = createClient(base, null);
  const to = Date.now();
  const day = 86_400_000;
  const pick = (n, shift) => ids.sensors.slice(shift, shift + n).join(',');
  const calls = [
    [
      'series 30d x40',
      `/api/ha/series?entities=${pick(40, 0)}&from=${to - 30 * day}&to=${to}&points=720`,
    ],
    ['replay 720h x40', `/api/ha/history/replay?entities=${pick(40, 0)}&hours=720`],
    ['replay 168h x20', `/api/ha/history/replay?entities=${pick(20, 5)}&hours=168`],
    ['history 720h x24', `/api/ha/history?entities=${pick(24, 0)}&hours=720&points=500`],
    ['logbook 31d x40', `/api/ha/logbook?entities=${pick(40, 0)}&from=${to - 31 * day}&to=${to}`],
  ];
  const out = {};
  for (const [label, path] of calls) {
    const done = pinger(base, 2);
    const r = await c.call(path);
    const ping = await done();
    out[label] = {
      status: r.status,
      ms: round(r.ms, 0),
      kb: round(r.bytes / 1024),
      pingMaxMs: ping.maxMs,
      pingP99: ping.p99,
      pingOver50: ping.over50,
    };
  }
  out.memory = await rssSince(probePrefix, t);
  return out;
}

/** Home Assistant refuses, then hangs, while 5 tabs run: how fast the server answers, how many calls reach Home Assistant, and that it recovers. */
export async function hadownScenario(base, fake, ids) {
  const setMode = (m) =>
    fake.setMode
      ? fake.setMode(m)
      : fetch(`${fake.url}/__mode`, { method: 'POST', body: JSON.stringify(m) });
  const stats = () => (fake.stats ? fake.stats() : json(`${fake.url}/__stats`));
  const phases = {};
  let phase = 'healthy';
  const recorder = {
    add: (label, ms, status, bytes) =>
      (phases[phase] ??= createRecorder()).add(label, ms, status, bytes),
  };
  const stop = { stopped: false };
  const tabs = Array.from({ length: 5 }, () =>
    runBrowser(createClient(base, recorder), ids, stop, { bootSettings: 1 }),
  );
  const mark = async (name, ms, mode) => {
    phase = name;
    await setMode(mode);
    const s0 = await stats();
    const t0 = Date.now();
    await sleep(ms);
    const s1 = await stats();
    return {
      seconds: round((Date.now() - t0) / 1000, 0),
      haCalls: s1.totals.rest + s1.totals.ws - s0.totals.rest - s0.totals.ws,
      haRefused: (s1.totals.refused ?? 0) - (s0.totals.refused ?? 0),
      maxConcurrent: s1.maxConcurrent,
    };
  };
  const out = {};
  await setMode({ down: false, hang: false });
  out.healthy = await mark('healthy', 10_000, {});
  out.down = await mark('down', 20_000, { down: true });
  out.recovered = await mark('recovered', 12_000, { down: false });
  out.hang = await mark('hang', 25_000, { hang: true });
  await setMode({ hang: false });
  out.afterHang = await mark('afterHang', 12_000, {});
  stop.stopped = true;
  await Promise.race([Promise.all(tabs), sleep(15_000)]);
  for (const [name, r] of Object.entries(phases)) {
    const s = r.summary();
    out[name].states = s['GET /api/ha/states'];
    out[name].dashboards = s['GET /api/db/dashboards'];
  }
  return out;
}
