#!/usr/bin/env node
// Panel lifecycle benchmark: open and close every heavy panel and tool N times and report what stays behind. Documentation: docs/lifecycle-memory.md, "How verified". No dependencies (Node 22+).
//
//   node scripts/perf/lifecycle-panels.mjs --url http://127.0.0.1:3151 --cdp http://127.0.0.1:9351 --rounds 20 --out /tmp/panels.json
//
// Run it against a PRODUCTION server on a COPY of the data (HOUSEY_DB_PATH) with the fake Home Assistant (scripts/perf/fake-ha.mjs, HA_URL and HA_TOKEN for the server), in a Chrome you started
// with --use-angle=metal. Per panel: one warm-up open and close (lazy chunks load once), then `rounds` open and close pairs, then 8 seconds with the panel closed.
// Reported per panel after a forced garbage collection (CDP HeapProfiler.collectGarbage): JS heap, DOM nodes, JS event listeners (CDP Performance metrics), renderer.info.memory geometries
// and textures, intervals still alive (and where they were made), object URLs made minus revoked, and the requests the page sent to the dashboard server while the panel was closed.
// Options: --url, --cdp (a running Chrome) or --chrome + --port, --rounds (20), --panels id,id (tool ids of the Tools sheet), --tier (medium), --viewport WxH (1366x768), --out, --label.
import { writeFileSync } from 'node:fs';
import { connect, launchChrome, openTab, sleep } from './runtime-cdp.mjs';
import { initScript } from './runtime-page-hooks.mjs';
import { makeMeter, round } from './runtime-measure.mjs';
import { centerOf, click, clickAt } from './runtime-ui.mjs';
import { timerHooks } from './idle-soak-hooks.mjs';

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
    'usage: node scripts/perf/lifecycle-panels.mjs --url <base> (--chrome <path> --port <n> | --cdp <url>) [options]; see the header of this file',
  );
  process.exit(2);
}
const base = String(args.url).replace(/\/$/, '');
const rounds = Number(args.rounds ?? 20);
const tier = String(args.tier ?? 'medium');
const viewport = String(args.viewport ?? '1366x768')
  .split('x')
  .map(Number);
const PANELS = String(
  args.panels ??
    'stats,entities,climate,scenes,energy,notifications,calendar,health,homehealth,advisor,twin-health,maintenance,routines,racks,occupancy,exploded,backup,optimise-home,mobile,share,night-sky,map,daylight,history,layers,site,building,plans',
).split(',');
const TOOLS = '.mode-bar [aria-haspopup="dialog"]';

const key = async (tab, name, code, vk) => {
  await tab.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: name,
    code,
    windowsVirtualKeyCode: vk,
  });
  await tab.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: name,
    code,
    windowsVirtualKeyCode: vk,
  });
};
const escape = (tab) => key(tab, 'Escape', 'Escape', 27);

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
  await connect((await (await fetch(`${cdpUrl}/json/version`)).json()).webSocketDebuggerUrl);
  const tab = await openTab(cdpUrl);
  const meter = makeMeter(tab);
  const out = { label: args.label ?? null, url: base, tier, rounds, panels: {} };
  try {
    for (const d of ['Page', 'Runtime', 'Performance', 'HeapProfiler', 'Network'])
      await tab.send(`${d}.enable`);
    await tab.send('Network.setBypassServiceWorker', { bypass: true }).catch(() => undefined);
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: viewport[0],
      height: viewport[1],
      deviceScaleFactor: 1,
      mobile: false,
    });
    const seed = `try { localStorage.clear(); localStorage.setItem('housey-quality', JSON.stringify({ state: { tier: ${JSON.stringify(tier)}, manual: true, godrays: 'auto' }, version: 1 })); localStorage.setItem('doshy.probe', '1'); } catch (e) {}`;
    await tab.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `${seed}${initScript({})}${timerHooks()}`,
    });
    await tab.send('Page.navigate', { url: `${base}/?plan=1` });
    await meter.settle({ busy: true });
    await sleep(3000);

    const sample = async () => {
      await meter.gc();
      const m = await meter.metrics();
      const page = JSON.parse(
        await meter.ev(
          `JSON.stringify((() => { const s = window.__scene; const i = window.__idle; return { geometries: s && s.gl ? s.gl.info.memory.geometries : null, textures: s && s.gl ? s.gl.info.memory.textures : null, programs: s && s.gl && s.gl.info.programs ? s.gl.info.programs.length : null, intervals: i.live.size, intervalSites: i.liveIntervals(), objectUrlsLive: i.objectUrls - i.revoked, fetches: i.fetches, timeouts: i.timeouts }; })())`,
        ),
      );
      return {
        heapMB: round(m.JSHeapUsedSize / 1048576, 2),
        domNodes: m.Nodes,
        listeners: m.JSEventListeners,
        ...page,
      };
    };

    const waitFor = async (selector, ms = 4000) => {
      for (const until = Date.now() + ms; Date.now() < until; await sleep(150))
        if (await centerOf(meter.ev, selector)) return true;
      return false;
    };
    const openTool = async (id) => {
      const tile = `[data-tool="${id}"]`;
      if (!(await centerOf(meter.ev, tile))) {
        if (!(await centerOf(meter.ev, '.tools-sheet'))) await click(tab, meter.ev, TOOLS);
        await waitFor(tile);
      }
      await click(tab, meter.ev, tile);
    };
    const closeAll = async () => {
      for (let i = 0; i < 4; i++) {
        await escape(tab);
        await sleep(150);
      }
      // a dialog that ignores Escape: its own close button
      for (let i = 0; i < 2; i++) {
        const c = await centerOf(meter.ev, '[role="dialog"] button[aria-label="Close" i]');
        if (!c) break;
        await clickAt(tab, c.x, c.y);
        await sleep(300);
      }
      if (await centerOf(meter.ev, '.tools-sheet')) await escape(tab);
    };
    const cycle = async (id) => {
      await openTool(id);
      await sleep(600);
      const during = (await meter.metrics()).Nodes;
      await closeAll();
      await sleep(350);
      // a tool that toggles (exploded view, walk, history) stays on after Escape: press its tile again
      if (await meter.ev(`!!document.querySelector('[data-tool="${id}"][aria-pressed="true"]')`)) {
        await openTool(id);
        await sleep(300);
        await closeAll();
      }
      return during;
    };

    out.baseline = await sample();
    for (const id of PANELS) {
      try {
        if (
          !(await centerOf(meter.ev, `[data-tool="${id}"]`)) &&
          !(await centerOf(meter.ev, TOOLS)) &&
          !(await centerOf(meter.ev, '.tools-sheet'))
        ) {
          out.panels[id] = { skipped: 'the Tools sheet button is not on screen' };
          continue;
        }
        const pre = await sample(); // the panel was never opened
        await cycle(id); // warm-up: the lazy chunk loads, the first mount allocates what stays cached by design
        await sleep(3000);
        const before = await sample(); // right after the first close: what the closed panel still holds
        let opened = 0;
        for (let r = 0; r < rounds; r++)
          opened = Math.max(opened, (await cycle(id)) - before.domNodes);
        await sleep(1000);
        const after = await sample();
        const idle0 = await sample();
        await sleep(8000);
        const idle1 = await sample();
        out.panels[id] = {
          pre,
          before,
          after,
          retainedMB: round(before.heapMB - pre.heapMB, 2),
          heapDeltaMB: round(after.heapMB - before.heapMB, 2),
          domDelta: after.domNodes - before.domNodes,
          listenerDelta: after.listeners - before.listeners,
          geometriesDelta: after.geometries - before.geometries,
          texturesDelta: after.textures - before.textures,
          intervalsAfter: after.intervals - before.intervals,
          intervalsVsNever: after.intervals - pre.intervals,
          objectUrlsLive: after.objectUrlsLive,
          nodesWhileOpen: opened,
          requestsClosed8s: idle1.fetches - idle0.fetches,
          timeoutsClosed8s: idle1.timeouts - idle0.timeouts,
        };
      } catch (e) {
        out.panels[id] = { error: String(e.message ?? e).slice(0, 160) };
        await closeAll().catch(() => undefined);
      }
      const p = out.panels[id];
      if (p && !p.error && !p.skipped)
        console.error(
          `${id}: retained ${p.retainedMB} MB, growth ${p.heapDeltaMB} MB, dom ${p.domDelta}, listeners ${p.listenerDelta}, geo ${p.geometriesDelta}, intervals vs never ${p.intervalsVsNever}`,
        );
      else console.error(`${id}: ${p?.error ?? p?.skipped}`);
      if (args.out) writeFileSync(String(args.out), JSON.stringify(out, null, 1));
    }
    out.final = await sample();
    if (args.out) writeFileSync(String(args.out), JSON.stringify(out, null, 1));
    console.log(JSON.stringify({ baseline: out.baseline, final: out.final }, null, 1));
    for (const [id, p] of Object.entries(out.panels))
      console.log(
        id.padEnd(14),
        p.error ??
          p.skipped ??
          `retained ${p.retainedMB} MB  growth ${p.heapDeltaMB} MB  dom ${p.domDelta}  listeners ${p.listenerDelta}  geo ${p.geometriesDelta}  tex ${p.texturesDelta}  intervals ${p.intervalsAfter}  urls ${p.objectUrlsLive}  req/8s ${p.requestsClosed8s}  open+${p.nodesWhileOpen}`,
      );
  } finally {
    await tab.close().catch(() => undefined);
    chrome?.stop();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
