#!/usr/bin/env node
// How much a built Doshy asks of Home Assistant, and how it behaves when Home Assistant is slow, silent or restarting. The Doshy server and the fake Home Assistant (scripts/perf/fake-ha.mjs, counting
// every REST call, WebSocket connection and command) run for real; the PAGES are VIRTUAL: polling loops that copy what the real browser audit measured (scripts/perf/ha-patterns.mjs). They are not browsers:
// no rendering, no JavaScript, no tab visibility. Real browser numbers come from scripts/perf/ha-browser-audit.mjs. Never run against a real database or Home Assistant (a copy and a fake only).
//
//   node scripts/perf/ha-traffic-bench.mjs --app /tmp/prodopt-before --db /tmp/prodopt-owner.db --scenario pages|latency|stall|restart|soak [--patterns before|after|file.json] [--label before]
//        [--pages 1,4,8] [--seconds N] [--kinds room,3d,rack] [--latency 300] [--stall-ms 30000] [--down-ms 40000] [--aligned] [--churn 5] [--stall-after 60] [--port 3251] [--fake-port 3291] [--out /tmp/prodopt-results/before-pages.json]
//   --aligned starts every page's loops within 200 ms of each other (tabs opened together keep their fixed intervals in step); --kinds sets the kinds of pages 2..N (`--kinds main` = N main tabs).
//   defaults: pages 180 s per count, latency 120 s (4 pages), stall 900 s (8 pages), restart 30 s warm + 40 s down + 60 s after (4 pages), soak 1800 s (8 pages, a sample every 30 s).
// The same command with `--app /tmp/prodopt-after --patterns <after patterns> --label after` gives the AFTER numbers. The report is JSON plus a markdown table next to it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { percentile } from './ha-bench-lib.mjs';
import {
  machine,
  perMinute,
  processUsage,
  round,
  sleep,
  startBenchHa,
  startDoshy,
  statsDelta,
  summariseLog,
} from './ha-bench-lib.mjs';
import { loadPatterns } from './ha-patterns.mjs';
import { pageKinds, startPage } from './ha-traffic-pages.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const SECONDS = { pages: 180, latency: 120, stall: 900, restart: 60, soak: 1800 };
const opt = {
  app: arg('app'),
  db: arg('db'),
  scenario: String(arg('scenario', 'pages')),
  patterns: String(arg('patterns', 'before')),
  label: String(arg('label', 'before')),
  pages: String(arg('pages', '1,4,8')).split(',').map(Number),
  cards: String(arg('kinds', 'room,3d,rack')).split(','),
  latency: Number(arg('latency', 300)),
  stallMs: Number(arg('stall-ms', 30_000)),
  downMs: Number(arg('down-ms', 40_000)),
  warmupS: Number(arg('warmup', 15)),
  aligned: arg('aligned', false) === true,
  churn: arg('churn') === undefined ? undefined : Number(arg('churn')),
  stallAfterS: Number(arg('stall-after', 60)),
  port: Number(arg('port', 3251)),
  fakePort: Number(arg('fake-port', 3291)),
  out: arg('out'),
};
opt.seconds = Number(arg('seconds', SECONDS[opt.scenario]));
const NOTIFICATIONS = 'GET /api/ha/notifications';
const STATES = 'GET /api/ha/states';

async function withStack(fakeOptions, run) {
  const ha = await startBenchHa({
    port: opt.fakePort,
    ...(opt.churn === undefined ? {} : { churnPerSecond: opt.churn }),
    ...fakeOptions,
  });
  let doshy;
  try {
    doshy = await startDoshy({ app: opt.app, db: opt.db, port: opt.port, haUrl: ha.url });
    return await run({ ha, doshy });
  } finally {
    await doshy?.stop();
    await ha.close();
  }
}

/** Starts the virtual pages; `calls` fills with every finished request. */
function openPages(stack, patterns, kinds) {
  const calls = [];
  const stops = kinds.map((kind) => {
    if (!patterns[kind]) throw new Error(`no pattern for page kind "${kind}" in ${opt.patterns}`);
    return startPage({
      base: stack.doshy.base,
      kind,
      pattern: patterns[kind],
      sink: (c) => calls.push(c),
      keepBody: [NOTIFICATIONS],
      aligned: opt.aligned,
    });
  });
  return { calls, stop: () => stops.forEach((s) => s()) };
}

const latencyOf = (ms) => ({
  n: ms.length,
  p50: round(percentile(ms, 50)),
  p95: round(percentile(ms, 95)),
  max: round(Math.max(0, ...ms)),
});

/** Calls of a window grouped by route: count per minute, status mix, latency, KB. */
function routeTable(calls, seconds) {
  const groups = new Map();
  for (const c of calls) groups.set(c.label, [...(groups.get(c.label) ?? []), c]);
  return Object.fromEntries(
    [...groups]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([label, list]) => {
        const status = {};
        for (const c of list) status[c.status] = (status[c.status] ?? 0) + 1;
        return [
          label,
          {
            count: list.length,
            perMinute: round((list.length * 60) / seconds, 2),
            status,
            ...latencyOf(list.map((c) => c.ms)),
            kb: round(list.reduce((n, c) => n + c.bytes, 0) / 1024),
          },
        ];
      }),
  );
}

/** One measurement window over running pages: fake HA deltas, server CPU and RSS, log lines, calls by route. */
async function measure({ ha, doshy }, pg, seconds) {
  const a = {
    t: Date.now(),
    stats: ha.stats(),
    usage: processUsage(doshy.pid),
    log: doshy.logs.length,
  };
  await sleep(seconds * 1000);
  const b = {
    t: Date.now(),
    stats: ha.stats(),
    usage: processUsage(doshy.pid),
    log: doshy.logs.length,
  };
  const s = (b.t - a.t) / 1000;
  const delta = statsDelta(a.stats, b.stats);
  const calls = pg.calls.filter((c) => c.t >= a.t && c.t < b.t);
  const probe = await doshy.probe();
  const lastWindow = probe?.windows?.at(-1);
  return {
    windowS: round(s, 1),
    api: routeTable(calls, s),
    apiPerMinute: round((calls.length * 60) / s, 2),
    apiKbPerMinute: round((calls.reduce((n, c) => n + c.bytes, 0) * 60) / s / 1024),
    fakeHa: {
      restPerMinute: perMinute(delta.rest, s),
      restTotalPerMinute: round((delta.restTotal * 60) / s, 2),
      wsOpenedPerMinute: round((delta.wsOpened * 60) / s, 2),
      wsCommandsPerMinute: perMinute(delta.wsCommands, s),
      wsCommandsTotalPerMinute: round((delta.wsCommandsTotal * 60) / s, 2),
      kbOutPerMinute: round((delta.bytesOut * 60) / s / 1024),
      subscribers: delta.subscribersAtEnd,
      wsOpenAtEnd: delta.wsOpenAtEnd,
      eventsPushedPerMinute: round((delta.eventsPushed * 60) / s, 2),
    },
    server: {
      cpuSeconds: round(b.usage.cpuSeconds - a.usage.cpuSeconds, 2),
      cpuPercentOfOneCore: round(((b.usage.cpuSeconds - a.usage.cpuSeconds) / s) * 100, 1),
      rssMbStart: a.usage.rssMb,
      rssMbEnd: b.usage.rssMb,
      heapMbEnd: lastWindow?.heapMB ?? null,
      eventLoopMaxMsEver: probe?.loopMaxEver ?? null,
      logLines: summariseLog(doshy.logs.slice(a.log, b.log)),
    },
    calls,
  };
}
const withoutCalls = ({ calls: _calls, ...rest }) => rest;

async function pagesScenario(patterns) {
  const runs = [];
  for (const n of opt.pages) {
    const kinds = pageKinds(n, opt.cards);
    runs.push(
      await withStack({}, async (stack) => {
        const pg = openPages(stack, patterns, kinds);
        await sleep(opt.warmupS * 1000);
        const m = await measure(stack, pg, opt.seconds);
        pg.stop();
        return {
          pages: n,
          kinds,
          states: m.api[STATES] ?? null,
          notifications: m.api[NOTIFICATIONS] ?? null,
          ...withoutCalls(m),
        };
      }),
    );
  }
  return { runs };
}

async function latencyScenario(patterns) {
  const kinds = pageKinds(4, opt.cards);
  return {
    runs: [
      await withStack({ latencyMs: opt.latency }, async (stack) => {
        const pg = openPages(stack, patterns, kinds);
        await sleep(opt.warmupS * 1000);
        const m = await measure(stack, pg, opt.seconds);
        pg.stop();
        return {
          pages: kinds.length,
          kinds,
          haLatencyMs: opt.latency,
          states: m.api[STATES] ?? null,
          notifications: m.api[NOTIFICATIONS] ?? null,
          ...withoutCalls(m),
        };
      }),
    ],
  };
}

const bodyShape = (text = '') => {
  try {
    const j = JSON.parse(text);
    return Object.keys(j)
      .map((k) =>
        Array.isArray(j[k])
          ? `${k}[${j[k].length}]`
          : k === 'staleAt'
            ? 'staleAt'
            : `${k}=${JSON.stringify(j[k])}`,
      )
      .join(',');
  } catch {
    return text.slice(0, 80) || '(empty)';
  }
};

/** Home Assistant answers REST at once but holds every WebSocket command for `stallMs`: the notifications read (a WebSocket command) can never finish in time. */
async function stallScenario(patterns) {
  const kinds = pageKinds(8, opt.cards);
  return await withStack({}, async (stack) => {
    const pg = openPages(stack, patterns, kinds);
    await sleep(opt.stallAfterS * 1000); // Home Assistant answers normally first, so a last good notification list exists
    const goodPolls = pg.calls.filter((c) => c.label === NOTIFICATIONS);
    await fetch(`${stack.ha.url}/__mode`, {
      method: 'POST',
      body: JSON.stringify({ wsStallMs: opt.stallMs }),
    });
    const t0 = Date.now();
    const m = await measure(stack, pg, opt.seconds);
    pg.stop();
    const polls = m.calls.filter((c) => c.label === NOTIFICATIONS);
    const shapes = {};
    for (const p of polls) {
      const k = `${p.status} ${bodyShape(p.body)}`;
      shapes[k] = (shapes[k] ?? 0) + 1;
    }
    const lines = m.server.logLines;
    const total = lines.reduce((n, l) => n + l.count, 0);
    return {
      pages: kinds.length,
      kinds,
      wsStallMs: opt.stallMs,
      stallStartedAfterS: opt.stallAfterS,
      pollsBeforeStall: {
        n: goodPolls.length,
        lastReply: goodPolls.length
          ? `${goodPolls.at(-1).status} ${bodyShape(goodPolls.at(-1).body)}`
          : null,
      },
      ...withoutCalls(m),
      logLinesTotal: total,
      logLinesPerHourExtrapolated: round((total * 3600) / m.windowS, 0),
      extrapolationNote: `linear extrapolation of ${m.windowS} s to one hour; not measured over an hour`,
      biggestBurstInOneSecond: Math.max(0, ...lines.map((l) => l.maxPerSecond)),
      notificationPolls: {
        n: polls.length,
        answeredWithLastData: shapes,
        latencyMs: latencyOf(polls.map((p) => p.ms)),
        timeline: polls.map((p) => ({
          tS: round((p.t - t0) / 1000, 1),
          status: p.status,
          ms: round(p.ms),
          body: bodyShape(p.body),
        })),
      },
      states: m.api[STATES] ?? null,
      statesWithStaleHeader: m.calls.filter((c) => c.label === STATES && c.staleAt).length,
      statesPolls: m.calls.filter((c) => c.label === STATES).length,
      statesWaitingOver1s: m.calls.filter((c) => c.label === STATES && c.ms > 1000).length,
    };
  });
}

const runsOf = (samples, pick) => {
  const out = [];
  for (const s of samples) {
    const v = pick(s);
    if (!out.length || out.at(-1).status !== v) out.push({ status: v, fromS: s.tS, toS: s.tS });
    else out.at(-1).toS = s.tS;
  }
  return out;
};

/** Home Assistant core restarts: every socket dies, connections are refused for `downMs`, then it answers again. */
async function restartScenario(patterns) {
  const kinds = pageKinds(4, opt.cards);
  return await withStack({}, async (stack) => {
    const { ha, doshy } = stack;
    const pg = openPages(stack, patterns, kinds);
    await sleep(30_000);
    const log0 = doshy.logs.length;
    const stats0 = ha.stats();
    const t0 = Date.now();
    const probes = [];
    const prober = setInterval(async () => {
      const t = Date.now();
      const r = await fetch(`${doshy.base}/api/ha/states`, {
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      probes.push({
        tS: round((t - t0) / 1000, 1),
        status: r?.status ?? 0,
        stale: Boolean(r?.headers.get('x-doshy-ha-stale-at')),
        ms: round(Date.now() - t),
      });
      await r?.arrayBuffer().catch(() => undefined);
    }, 1000);
    await fetch(`${ha.url}/__restart`, {
      method: 'POST',
      body: JSON.stringify({ downMs: opt.downMs }),
    });
    const downAt = Date.now();
    let backAt = 0;
    while (
      await fetch(`${ha.url}/__stats`).then(
        (r) => r.ok,
        () => false,
      )
    )
      await sleep(20); // still inside the 25 ms grace: wait until the port is closed
    while (!backAt && Date.now() - downAt < opt.downMs + 30_000) {
      const up = await fetch(`${ha.url}/__stats`).then(
        (r) => r.ok,
        () => false,
      );
      if (up) backAt = Date.now();
      else await sleep(100);
    }
    const statsBack = ha.stats();
    await sleep(opt.seconds * 1000);
    clearInterval(prober);
    pg.stop();
    const statsEnd = ha.stats();
    const backS = (backAt - t0) / 1000;
    const okAfter = probes.find((p) => p.tS >= backS && p.status === 200);
    const freshAfter = probes.find((p) => p.tS >= backS && p.status === 200 && !p.stale);
    const calls = pg.calls.filter((c) => c.t >= t0);
    return {
      pages: kinds.length,
      kinds,
      downMs: opt.downMs,
      restartRequestedAtS: round((downAt - t0) / 1000, 1),
      haBackAtS: round(backS, 1),
      statesProbeEverySecond: runsOf(probes, (p) => `${p.status}${p.stale ? ' stale' : ''}`),
      firstStates200AfterBackS: okAfter ? round(okAfter.tS - backS, 1) : null,
      statesProbeMaxMs: Math.max(0, ...probes.map((p) => p.ms)),
      firstFreshStates200AfterBackS: freshAfter ? round(freshAfter.tS - backS, 1) : null,
      statesStaleHeaderProbes: probes.filter((p) => p.stale).length,
      states200DuringDown: probes.filter(
        (p) => p.tS >= (downAt - t0) / 1000 && p.tS < backS && p.status === 200,
      ).length,
      pagesApiByRoute: routeTable(calls, (Date.now() - t0) / 1000),
      fakeHaWholeRun: statsDelta(stats0, statsEnd),
      fakeHaAfterBack: statsDelta(statsBack, statsEnd),
      wsReconnectsAfterBack: statsDelta(statsBack, statsEnd).wsOpened,
      logLines: summariseLog(doshy.logs.slice(log0)),
      logLinesTotal: doshy.logs.length - log0,
    };
  });
}

async function soakScenario(patterns) {
  const kinds = pageKinds(8, opt.cards);
  return await withStack({}, async (stack) => {
    const { ha, doshy } = stack;
    const pg = openPages(stack, patterns, kinds);
    await sleep(opt.warmupS * 1000);
    const t0 = Date.now();
    const start = processUsage(doshy.pid);
    const samples = [];
    while (Date.now() - t0 < opt.seconds * 1000) {
      await sleep(30_000);
      const u = processUsage(doshy.pid);
      const w = (await doshy.probe())?.windows?.at(-1);
      samples.push({
        tS: Math.round((Date.now() - t0) / 1000),
        rssMb: u.rssMb,
        heapMb: w?.heapMB ?? null,
        cpuSeconds: round(u.cpuSeconds - start.cpuSeconds, 2),
        restTotal: ha.stats().totals.rest,
        wsOpened: ha.stats().ws.opened,
      });
    }
    pg.stop();
    const heaps = samples.map((x) => x.heapMb).filter((h) => h !== null);
    const last = samples.at(-1);
    return {
      pages: kinds.length,
      kinds,
      windowS: opt.seconds,
      rssMb: { start: start.rssMb, end: last.rssMb, max: Math.max(...samples.map((x) => x.rssMb)) },
      heapMb: heaps.length
        ? { first: heaps[0], last: heaps.at(-1), max: Math.max(...heaps) }
        : null,
      cpuPercentOfOneCore: round((last.cpuSeconds / opt.seconds) * 100, 1),
      logLines: summariseLog(doshy.logs),
      samples,
    };
  });
}

const row = (cells) => `| ${cells.join(' | ')} |`;
const fmtMap = (o) =>
  Object.entries(o)
    .map(([k, v]) => `${k.replace(/^(GET|POST) /, '')} ${v}`)
    .join(', ') || '0';
const logTotal = (lines) => lines.reduce((n, l) => n + l.count, 0);

function markdown(report) {
  const r = report;
  const out = [
    `# HA traffic bench: ${r.label}, scenario ${r.scenario}`,
    '',
    `VIRTUAL pages (polling loops copied from the real browser audit, patterns: ${r.patterns}), not browsers. Real built Doshy (${r.app}) on a COPY of the owner database; FAKE Home Assistant (1200 entities, 5 ms latency unless stated). Machine at start: load average ${r.machine.loadavg.join(' / ')} on ${r.machine.cpus} cores: CPU figures are relative, counts are exact.`,
    '',
  ];
  const result = r.result;
  if (result.runs) {
    out.push(
      row([
        'pages',
        'window s',
        '/api per min',
        '/api KB per min',
        'HA REST per min',
        'HA WS opened per min',
        'HA WS commands per min',
        'states p50/p95 ms',
        'notifications p50/p95 ms',
        'CPU % of a core',
        'RSS MB start/end',
        'log lines',
      ]),
      row(Array(12).fill('---')),
    );
    for (const x of result.runs)
      out.push(
        row([
          `${x.pages} (${x.kinds.join('+')})`,
          x.windowS,
          x.apiPerMinute,
          x.apiKbPerMinute,
          fmtMap(x.fakeHa.restPerMinute),
          x.fakeHa.wsOpenedPerMinute,
          fmtMap(x.fakeHa.wsCommandsPerMinute),
          x.states ? `${x.states.p50}/${x.states.p95}` : '-',
          x.notifications ? `${x.notifications.p50}/${x.notifications.p95}` : '-',
          x.server.cpuPercentOfOneCore,
          `${x.server.rssMbStart}/${x.server.rssMbEnd}`,
          logTotal(x.server.logLines),
        ]),
      );
    for (const x of result.runs) {
      out.push(
        '',
        `### ${x.pages} pages: /api by route (per minute)`,
        '',
        row(['route', 'per min', 'status', 'p50 ms', 'p95 ms', 'KB']),
        row(Array(6).fill('---')),
      );
      for (const [k, v] of Object.entries(x.api))
        out.push(row([k, v.perMinute, JSON.stringify(v.status), v.p50, v.p95, v.kb]));
      if (x.server.logLines.length)
        out.push(
          '',
          'Log lines: ' +
            x.server.logLines
              .map((l) => `${l.count}x "${l.example}" (max ${l.maxPerSecond} in one second)`)
              .join('; '),
        );
    }
  } else if (r.scenario === 'stall') {
    out.push(
      `WebSocket commands held ${result.wsStallMs} ms by the fake from ${result.stallStartedAfterS} s on (REST answers at once; last reply before the stall: ${result.pollsBeforeStall.lastReply}), ${result.pages} pages (${result.kinds.join('+')}), ${result.windowS} s.`,
      '',
      `- server log lines: ${result.logLinesTotal} in ${result.windowS} s; ${result.logLinesPerHourExtrapolated} per hour (${result.extrapolationNote})`,
      `- biggest burst: ${result.biggestBurstInOneSecond} identical lines in one second`,
      `- notification polls: ${result.notificationPolls.n}; latency ms ${JSON.stringify(result.notificationPolls.latencyMs)}; replies ${JSON.stringify(result.notificationPolls.answeredWithLastData)}`,
      `- /api/ha/states: ${JSON.stringify(result.states)}; polls carrying x-doshy-ha-stale-at: ${result.statesWithStaleHeader} of ${result.statesPolls}; states polls that waited over 1 s: ${result.statesWaitingOver1s}`,
      `- HA side per minute: REST ${fmtMap(result.fakeHa.restPerMinute)}; WS opened ${result.fakeHa.wsOpenedPerMinute}; WS commands ${fmtMap(result.fakeHa.wsCommandsPerMinute)}`,
      `- log: ${result.server.logLines.map((l) => `${l.count}x "${l.example}" (max ${l.maxPerSecond} in one second)`).join('; ') || 'none'}`,
    );
  } else if (r.scenario === 'restart') {
    out.push(
      `HA core down ${result.downMs} ms (the port is closed), ${result.pages} pages.`,
      '',
      `- HA back at ${result.haBackAtS} s (restart requested at ${result.restartRequestedAtS} s); first /api/ha/states 200 after it was back: ${result.firstStates200AfterBackS} s (first one WITHOUT the stale header: ${result.firstFreshStates200AfterBackS} s)`,
      `- /api/ha/states probed every second, status runs: ${JSON.stringify(result.statesProbeEverySecond)}; 200s while HA was down: ${result.states200DuringDown} (stale header on ${result.statesStaleHeaderProbes} probes); slowest probe ${result.statesProbeMaxMs} ms`,
      `- WebSocket connections opened after HA was back: ${result.wsReconnectsAfterBack}; REST+WS after back: ${JSON.stringify(result.fakeHaAfterBack)}`,
      `- log lines: ${result.logLinesTotal}: ${result.logLines.map((l) => `${l.count}x "${l.example}" (max ${l.maxPerSecond} in one second)`).join('; ') || 'none'}`,
    );
  } else if (r.scenario === 'soak') {
    out.push(
      `${result.pages} pages for ${result.windowS} s. RSS MB start ${result.rssMb.start}, end ${result.rssMb.end}, max ${result.rssMb.max}; heap MB ${JSON.stringify(result.heapMb)}; CPU ${result.cpuPercentOfOneCore} % of a core; log lines ${logTotal(result.logLines)}.`,
      '',
      row(['t s', 'RSS MB', 'heap MB', 'CPU s', 'HA REST total', 'HA WS opened']),
      row(Array(6).fill('---')),
      ...result.samples.map((s) =>
        row([s.tS, s.rssMb, s.heapMb, s.cpuSeconds, s.restTotal, s.wsOpened]),
      ),
    );
  }
  return out.join('\n');
}

async function main() {
  if (!opt.app || !opt.db) {
    console.error(
      'usage: ha-traffic-bench.mjs --app <built folder> --db <copy of a database> --scenario pages|latency|stall|restart|soak [--patterns before|after|file.json] [--out file.json]',
    );
    process.exit(2);
  }
  const scenarios = {
    pages: pagesScenario,
    latency: latencyScenario,
    stall: stallScenario,
    restart: restartScenario,
    soak: soakScenario,
  };
  if (!scenarios[opt.scenario]) throw new Error(`unknown scenario ${opt.scenario}`);
  const patterns = loadPatterns(opt.patterns);
  const report = {
    label: opt.label,
    scenario: opt.scenario,
    app: opt.app,
    patterns: opt.patterns,
    options: { ...opt, db: undefined },
    machine: machine(),
  };
  report.result = await scenarios[opt.scenario](patterns);
  report.machineEnd = machine();
  if (opt.out) {
    mkdirSync(dirname(opt.out), { recursive: true });
    writeFileSync(opt.out, JSON.stringify(report, null, 1));
    writeFileSync(opt.out.replace(/\.json$/, '.md'), markdown(report));
    console.log(`wrote ${opt.out}`);
  } else console.log(markdown(report));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
