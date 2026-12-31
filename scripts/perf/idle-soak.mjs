#!/usr/bin/env node
// Idle and long-session benchmark: what a tab costs when nothing is touched, and whether it grows over time. Documentation: docs/performance-runtime.md, "Idle and long sessions". No dependencies (Node 22+).
//
//   node scripts/perf/idle-soak.mjs --url http://127.0.0.1:3151 --chrome "<Chrome>" --port 9351 --flags --use-angle=metal --tier medium --phases static:60,hidden:30,orbit:40 --out /tmp/idle.json
//
// Run it against a PRODUCTION server on a COPY of the data (HOUSEY_DB_PATH) with the fake Home Assistant pushing changes (scripts/perf/fake-ha.mjs --churn 50, HA_URL and HA_TOKEN for the server).
// Per phase it reports CPU of the renderer, GPU and browser processes (`SystemInfo.getProcessInfo`, percent of one core), React commits, drawn frames, timers, fetches, long tasks, DOM nodes, listeners, geometries, textures,
// programs and the JS heap after a garbage collection at every sample (the slope in MB per hour is the leak signal).
// Options: --url, --chrome + --port (+ --flags a,b), --tier, --view (default live), --page main|embed|kiosk or --path /?x=y, --viewport WxH, --cpu <n> (CDP throttle), --now <iso> (frozen clock, default 2026-06-21T14:00:00),
//   --phases name:seconds,... (static, hidden, orbit, panels), --sample <s> (default 15), --attribute (React components by name; needs a build with names), --label, --out <file>.
import { writeFileSync } from 'node:fs';
import { connect, launchChrome, openTab, sleep } from './runtime-cdp.mjs';
import { initScript } from './runtime-page-hooks.mjs';
import { makeMeter, delta, round, top } from './runtime-measure.mjs';
import { canvasBox, drag } from './runtime-ui.mjs';
import { cpuPercent, median, slope, timerHooks, topCounts } from './idle-soak-hooks.mjs';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((a, i, all) =>
      a.startsWith('--')
        ? [a.slice(2), all[i + 1]?.startsWith('--') ? true : (all[i + 1] ?? true)]
        : null,
    )
    .filter(Boolean),
);
if (!args.url || (!args.chrome && !args.cdp)) {
  console.error(
    'usage: node scripts/perf/idle-soak.mjs --url <base> (--chrome <path> --port <free port> | --cdp <url>) [options]; see the header of this file',
  );
  process.exit(2);
}
const viewport = String(args.viewport ?? '1366x768')
  .split('x')
  .map(Number);
const base = String(args.url).replace(/\/$/, '');
const PAGES = { main: '/?plan=1', embed: '/?embed=1&view=3d&plan=1', kiosk: '/?kiosk=1&plan=1' };
const path = String(args.path ?? PAGES[args.page ?? 'main']);
const tier = String(args.tier ?? 'medium');
const sampleS = Number(args.sample ?? 15);
const nowMs = Date.parse(String(args.now ?? '2026-06-21T14:00:00'));
let lastInput = Date.now(); // the page counts as attended for PACE.unattendedAfterMs (5 minutes) after the last input
const UNATTENDED_S = 310;
const skipS = Number(args.skip ?? 0);
const phases = String(args.phases ?? 'static:60')
  .split(',')
  .map((p) => ({ name: p.split(':')[0], seconds: Number(p.split(':')[1] ?? 30) }));

async function main() {
  let chrome = null;
  const cdpUrl = args.cdp
    ? String(args.cdp)
    : (chrome = await launchChrome({
        chrome: String(args.chrome),
        port: Number(args.port ?? 9351),
        width: viewport[0],
        height: viewport[1],
        flags: args.flags ? String(args.flags).split(',') : [],
      })).cdpUrl;
  const browser = await connect(
    (await (await fetch(`${cdpUrl}/json/version`)).json()).webSocketDebuggerUrl,
  );
  const tab = await openTab(cdpUrl);
  const meter = makeMeter(tab);
  const other = { tab: null };
  try {
    for (const d of ['Page', 'Runtime', 'Performance', 'HeapProfiler'])
      await tab.send(`${d}.enable`);
    await tab.send('Network.setBypassServiceWorker', { bypass: true }).catch(() => undefined);
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: viewport[0],
      height: viewport[1],
      deviceScaleFactor: 1,
      mobile: false,
    });
    if (Number(args.cpu) > 1)
      await tab.send('Emulation.setCPUThrottlingRate', { rate: Number(args.cpu) });
    const extraLs = Object.entries(JSON.parse(String(args.lsjson ?? '{}')))
      .map(
        ([k, v]) =>
          `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`,
      )
      .join(' ');
    const seed = `try { localStorage.clear(); localStorage.setItem('housey-quality', JSON.stringify({ state: { tier: ${JSON.stringify(tier)}, manual: true, godrays: 'auto' }, version: 1 })); ${extraLs} } catch (e) {}`;
    const clock = `(() => { const off = ${nowMs} - Date.now(); const D = Date; class F extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; })();`;
    await tab.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `${seed}${clock}${initScript({ attribute: Boolean(args.attribute) })}${timerHooks()}`,
    });
    await tab.send('Page.navigate', { url: `${base}${path}` });
    await meter.settle({ busy: true });
    if (args.view !== 'none' && !args.page)
      await meter
        .ev(
          `window.__scene.store.getState().setView(${JSON.stringify(String(args.view ?? 'live'))})`,
        )
        .catch(() => undefined);
    await meter.settle({ busy: true });
    lastInput = Date.now();
    const report = {
      label: String(args.label ?? ''),
      date: new Date().toISOString(),
      url: `${base}${path}`,
      tier,
      viewport,
      cpuThrottle: Number(args.cpu ?? 1),
      phases: {},
    };
    report.gpu = await meter
      .ev(
        `(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; })()`,
      )
      .catch(() => null);
    for (const phase of phases) {
      process.stderr.write(`phase ${phase.name} ${phase.seconds}s ...\n`);
      report.phases[phase.name] = await runPhase(phase, {
        tab,
        meter,
        browser,
        cdpUrl,
        other,
        args,
      });
    }
    const json = JSON.stringify(report, null, 2);
    if (args.out) writeFileSync(String(args.out), `${json}\n`);
    console.log(summaryTable(report));
  } finally {
    await other.tab?.close();
    await tab.close();
    browser.close();
    chrome?.stop();
  }
}

/** One reading of everything: process CPU times, page counters, browser metrics (taken after a garbage collection when `gc`). */
async function reading({ tab, meter, browser }, gc) {
  const t = Date.now();
  const proc = (await browser.send('SystemInfo.getProcessInfo')).processInfo;
  const page = JSON.parse(
    await meter.ev(
      'JSON.stringify({ bench: window.__bench.snap(), idle: window.__idle.snap(), sites: window.__idle.sites, intervals: window.__idle.liveIntervals(), intervalSites: window.__idle.intervalSites, keep: window.__keep || {} })',
    ),
  );
  if (gc) await meter.gc();
  const m = await meter.metrics();
  const scene = await meter.ev('window.__bench.scene()').catch(() => null);
  return { t, proc, page, m, scene };
}

async function runPhase(phase, ctx) {
  const { tab, meter, cdpUrl, other } = ctx;
  if (phase.name === 'hidden') {
    other.tab ??= await openTab(cdpUrl);
    await tab
      .send('Target.activateTarget', { targetId: other.tab.targetId })
      .catch(() => undefined);
    await ctx.browser.send('Target.activateTarget', { targetId: other.tab.targetId });
    await sleep(1500);
  }
  if (phase.name === 'unattended') {
    const wait = UNATTENDED_S - (Date.now() - lastInput) / 1000;
    process.stderr.write(
      `waiting ${Math.max(0, Math.round(wait))}s until nobody has touched the page for five minutes\n`,
    );
    if (wait > 0) await sleep(wait * 1000);
  }
  if (['orbit', 'panels', 'cycle'].includes(phase.name)) lastInput = Date.now();
  const box = phase.name === 'orbit' ? await canvasBox(meter.ev) : null;
  const samples = [];
  let prev = await reading(ctx, true);
  const first = prev;
  const end = Date.now() + phase.seconds * 1000;
  while (Date.now() < end) {
    const until = Math.min(end, Date.now() + sampleS * 1000);
    if (phase.name === 'orbit')
      while (Date.now() < until) {
        await drag(
          tab,
          { x: box.x + box.w * 0.35, y: box.y + box.h * 0.5 },
          { x: box.x + box.w * 0.6, y: box.y + box.h * 0.45 },
          { ms: 2500, steps: 50 },
        );
        await sleep(Math.max(0, Math.min(3500, until - Date.now())));
      }
    else if (phase.name === 'panels')
      while (Date.now() < until) {
        await meter.ev(
          `(() => { const b = document.querySelector('.mode-bar [aria-haspopup="dialog"]'); b && b.click(); })()`,
        );
        await sleep(1200);
        await tab.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: 'Escape',
          code: 'Escape',
          windowsVirtualKeyCode: 27,
        });
        await tab.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: 'Escape',
          code: 'Escape',
          windowsVirtualKeyCode: 27,
        });
        await sleep(Math.max(0, Math.min(2500, until - Date.now())));
      }
    else if (phase.name === 'cycle')
      while (Date.now() < until) {
        // 200 pieces of the plan's own kinds are added and removed again: geometries, textures and programs must come back to where they were
        await meter.ev(`(() => {
          const s = window.__scene.store;
          const known = new Set(s.getState().plan.items.map((i) => i.id));
          const kinds = [...new Set(s.getState().plan.items.map((i) => i.kind))].slice(0, 40);
          for (let i = 0; i < 200; i++) s.getState().addItem(kinds[i % kinds.length], 2 + (i % 20) * 0.5, 2 + Math.floor(i / 20) * 0.5);
          window.__cycle = s.getState().plan.items.filter((i) => !known.has(i.id)).map((i) => i.id);
        })()`);
        await sleep(2500);
        await meter.ev(
          `(() => { for (const id of window.__cycle) window.__scene.store.getState().remove('item', id); window.__cycle = []; })()`,
        );
        await sleep(Math.max(0, Math.min(2500, until - Date.now())));
      }
    else await sleep(Math.max(0, until - Date.now()));
    const now = await reading(ctx, false);
    const dtS = (now.t - prev.t) / 1000;
    const d = delta(prev.page.bench, now.page.bench);
    const frames = d.gl.frames;
    samples.push({
      at: round((now.t - first.t) / 1000, 0),
      cpu: Object.fromEntries(
        Object.entries(cpuPercent(prev.proc, now.proc, dtS)).map(([k, v]) => [k, round(v, 1)]),
      ),
      commitsDomPerS: round((d.commits['react-dom'] ?? 0) / dtS, 2),
      commitsSceneThreePerS: round((d.commits['@react-three/fiber'] ?? 0) / dtS, 2),
      fps: round(frames / dtS, 2),
      drawCallsPerFrame: frames ? Math.round(d.gl.calls / frames) : 0,
      rafsPerS: round((now.page.idle.rafs - prev.page.idle.rafs) / dtS, 1),
      timeoutsPerS: round((now.page.idle.timeouts - prev.page.idle.timeouts) / dtS, 1),
      fetchesPerS: round((now.page.idle.fetches - prev.page.idle.fetches) / dtS, 2),
      longTasks: d.longTasks.count,
      rendered: ctx.args.attribute
        ? top(delta(prev.page.bench.names, now.page.bench.names), 6).map(
            ([n, c]) => `${n} ${round(c / dtS, 2)}/s`,
          )
        : undefined,
    });
    // heap after GC, then the next interval starts from a clean reading (the collection is not counted as the page's CPU)
    await meter.gc();
    const settled = await meter.metrics();
    samples[samples.length - 1].heapMB = round(settled.JSHeapUsedSize / 1048576, 1);
    samples[samples.length - 1].nodes = settled.Nodes;
    samples[samples.length - 1].listeners = settled.JSEventListeners;
    samples[samples.length - 1].scene = now.scene && {
      geometries: now.scene.glGeometries,
      textures: now.scene.glTextures,
      programs: now.scene.programs,
      objects: now.scene.objects,
      labels: now.scene.labels,
    };
    prev = await reading(ctx, false);
  }
  if (phase.name === 'hidden') {
    await ctx.browser.send('Target.activateTarget', { targetId: tab.targetId });
    await sleep(500);
  }
  const last = samples[samples.length - 1];
  const dt = (n) => (n === undefined ? 0 : n);
  void dt;
  const a = first.page;
  const z = prev.page;
  const secs = (prev.t - first.t) / 1000;
  const sites = Object.fromEntries(
    Object.entries(z.sites).map(([k, v]) => [k, v - (a.sites[k] ?? 0)]),
  );
  const xs = samples.map((s) => s.at / 3600);
  const kept = samples.filter((s) => s.at >= skipS);
  const body = kept.slice(1).length ? kept.slice(1) : kept.length ? kept : samples; // the first window still has the settle tail in it
  const med = (key) => median(body.map((s) => s[key]));
  return {
    seconds: round(secs, 0),
    visible: await meter.ev('document.visibilityState').catch(() => null),
    cpuPercent: Object.fromEntries(
      ['renderer', 'gpu', 'browser'].map((k) => [k, round(median(body.map((s) => s.cpu[k])), 1)]),
    ),
    commitsDomPerS: med('commitsDomPerS'),
    commitsSceneThreePerS: med('commitsSceneThreePerS'),
    fps: med('fps'),
    drawCallsPerFrame: med('drawCallsPerFrame'),
    rafsPerS: med('rafsPerS'),
    timeoutsPerS: med('timeoutsPerS'),
    fetchesPerS: med('fetchesPerS'),
    longTasks: samples.reduce((n, s) => n + s.longTasks, 0),
    heapMB: {
      start: round(first.m.JSHeapUsedSize / 1048576, 1),
      end: last.heapMB,
      slopeMBPerHour: round(
        slope(
          xs,
          samples.map((s) => s.heapMB),
        ),
        1,
      ),
    },
    domNodes: { start: first.m.Nodes, end: last.nodes },
    listeners: { start: first.m.JSEventListeners, end: last.listeners },
    scene: {
      start: first.scene && {
        geometries: first.scene.glGeometries,
        textures: first.scene.glTextures,
        programs: first.scene.programs,
        objects: first.scene.objects,
      },
      end: last.scene,
    },
    intervalsLive: z.idle.intervalsLive,
    liveIntervals: topCounts(z.intervals, 12),
    keepAliveSitesPerS: topCounts(
      Object.fromEntries(Object.entries(z.keep).map(([k, v]) => [k, v - (a.keep[k] ?? 0)])),
      8,
    ).map((s) => ({ name: s.name, perS: round(s.count / secs, 2) })),
    timeoutSitesPerS: topCounts(sites, 8).map((s) => ({
      name: s.name,
      perS: round(s.count / secs, 2),
    })),
    objectUrls: {
      made: z.idle.objectUrls - a.idle.objectUrls,
      revoked: z.idle.revoked - a.idle.revoked,
    },
    topRendered: ctx.args.attribute
      ? top(delta(a.bench.names, z.bench.names), 12).map(([name, c]) => ({
          name,
          perS: round(c / secs, 2),
        }))
      : undefined,
    topTriggers: ctx.args.attribute
      ? top(delta(a.bench.triggers, z.bench.triggers), 12).map(([name, c]) => ({
          name,
          perS: round(c / secs, 2),
        }))
      : undefined,
    samples,
  };
}

function summaryTable(report) {
  const rows = Object.entries(report.phases).map(([name, p]) =>
    [
      name,
      `${p.cpuPercent.renderer}`,
      `${p.cpuPercent.gpu}`,
      `${p.cpuPercent.browser}`,
      `${p.fps}`,
      `${p.commitsDomPerS}+${p.commitsSceneThreePerS}`,
      `${p.timeoutsPerS}`,
      `${p.rafsPerS}`,
      `${p.fetchesPerS}`,
      `${p.longTasks}`,
      `${p.heapMB.start}>${p.heapMB.end} (${p.heapMB.slopeMBPerHour}/h)`,
      `${p.domNodes.start}>${p.domNodes.end}`,
      `${p.intervalsLive}`,
    ].join(' | '),
  );
  return [
    `${report.label} tier=${report.tier} ${report.url} gpu=${report.gpu}`,
    'phase | renderer% | gpu% | browser% | fps | commits dom+scene /s | timeouts/s | rafs/s | fetch/s | long | heap MB | nodes | intervals',
    ...rows,
  ].join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
