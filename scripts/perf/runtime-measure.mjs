// Measuring helpers of the runtime benchmark: one `Measure` per window of time, built from two snapshots (page counters from runtime-page-hooks.mjs, Chrome's Performance
// metrics, the requests seen on the network) and an optional CPU profile. Pure functions where possible (see runtime-measure.test.mjs).
import { sleep } from './runtime-cdp.mjs';

export const round = (n, digits = 2) => (Number.isFinite(n) ? Number(n.toFixed(digits)) : null);

/** Subtract two numeric objects of the same shape (counters). */
export function delta(a, b) {
  const out = {};
  for (const k of Object.keys(b))
    out[k] = typeof b[k] === 'number' ? b[k] - (a[k] ?? 0) : delta(a[k] ?? {}, b[k]);
  return out;
}

/** The top `n` entries of a counter object, as [name, count] pairs, biggest first. */
export const top = (counts, n = 12) =>
  Object.entries(counts)
    .filter(([, c]) => c > 0)
    .sort((x, y) => y[1] - x[1])
    .slice(0, n);

/** A request path as a family: numbers and long ids collapse (`/api/db/dashboards/7/plan` and `/9/plan` are one). */
export const requestFamily = (url) => {
  try {
    return new URL(url).pathname.replace(/\/[a-f0-9]{16,}/g, '/:h').replace(/\/\d+/g, '/:n');
  } catch {
    return url.slice(0, 60);
  }
};

/** Self time per function from a CDP CPU profile: [{ name, ms }] biggest first. */
export function selfTimes(profile, n = 15) {
  const byId = new Map(profile.nodes.map((node) => [node.id, node]));
  const self = new Map();
  profile.samples.forEach((id, i) =>
    self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)),
  );
  const byName = new Map();
  for (const [id, us] of self) {
    const f = byId.get(id).callFrame;
    const where = f.url ? `${f.url.split('/').pop()}:${f.lineNumber + 1}` : '(native)';
    const name = `${f.functionName || '(anonymous)'} ${where}`;
    byName.set(name, (byName.get(name) ?? 0) + us / 1000);
  }
  return [...byName]
    .map(([name, ms]) => ({ name, ms: round(ms, 1) }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, n);
}

/** What the session needs to measure a window. */
export function makeMeter(tab, { profile = false } = {}) {
  const requests = {};
  tab.on('Network.requestWillBeSent', (p) => {
    const fam = requestFamily(p.request.url);
    if (!fam.startsWith('/') || fam.startsWith('/_next/') || fam.startsWith('/__')) return;
    requests[fam] = (requests[fam] ?? 0) + 1;
  });
  const ev = async (expression) => {
    const r = await tab.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const metrics = async () =>
    Object.fromEntries(
      (await tab.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]),
    );
  const grab = async () => ({
    page: await ev('window.__bench.snap()'),
    cdp: await metrics(),
    requests: { ...requests },
    at: Date.now(),
  });
  const gc = async () => {
    await tab.send('HeapProfiler.collectGarbage');
    await tab.send('HeapProfiler.collectGarbage');
  };

  /** Run `action` and report what the page did meanwhile. */
  async function measure(action) {
    await gc();
    const a = await grab();
    if (profile) await tab.send('Profiler.start');
    const t0 = performance.now();
    await action();
    const wall = (performance.now() - t0) / 1000;
    const prof = profile ? (await tab.send('Profiler.stop')).profile : null;
    const b = await grab();
    await gc();
    const after = await metrics();
    const d = delta(a.page, b.page);
    const sizes = await ev('window.__bench.targetSize');
    const frames = d.gl.frames;
    const out = {
      seconds: round(wall, 1),
      commitsDom: d.commits['react-dom'] ?? 0,
      commitsScene: d.commits['@react-three/fiber'] ?? 0,
      commitsPerSecond: round(
        ((d.commits['react-dom'] ?? 0) + (d.commits['@react-three/fiber'] ?? 0)) / wall,
        2,
      ),
      drawnFrames: frames,
      fps: round(frames / wall, 1),
      drawCallsPerFrame: frames ? Math.round(d.gl.calls / frames) : 0,
      trianglesPerFrame: frames ? Math.round((d.gl.itris || d.gl.tris) / frames) : 0,
      trianglesPerFrameGl: frames ? Math.round(d.gl.tris / frames) : 0,
      drawCallsPerFrameInfo: frames ? Math.round(d.gl.icalls / frames) : 0,
      frameCallbackMsPerFrame: frames ? round(d.gl.rafMs / frames, 2) : 0,
      gpuMsPerFrame: d.gl.gpuFrames ? round(d.gl.gpuMs / d.gl.gpuFrames, 2) : null,
      passes: Object.entries(d.targets)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({
          target: id === '0' ? 'screen' : `t${id}`,
          size: sizes[id] ?? null,
          calls: frames ? Math.round(n / frames) : 0,
          tris: frames ? Math.round((d.targetTris[id] ?? 0) / frames) : 0,
        }))
        .sort((x, y) => y.tris - x.tris)
        .slice(0, 8),
      drawCallsPerFrameByTarget: Object.fromEntries(
        Object.entries(d.targets)
          .filter(([, n]) => n > 0)
          .map(([id, n]) => [
            id === '0' ? 'screen' : `target${id}`,
            frames ? Math.round(n / frames) : 0,
          ]),
      ),
      mainThreadBusyPercent: round(((b.cdp.TaskDuration - a.cdp.TaskDuration) / wall) * 100, 1),
      scriptMs: round((b.cdp.ScriptDuration - a.cdp.ScriptDuration) * 1000, 0),
      layouts: b.cdp.LayoutCount - a.cdp.LayoutCount,
      styleRecalcs: b.cdp.RecalcStyleCount - a.cdp.RecalcStyleCount,
      longTasks: d.longTasks.count,
      longTaskMs: round(d.longTasks.ms, 0),
      heapMB: round(after.JSHeapUsedSize / 1048576, 1),
      domNodes: after.Nodes,
      eventListeners: after.JSEventListeners,
      requests: Object.fromEntries(
        Object.entries(delta(a.requests, b.requests)).filter(([, n]) => n > 0),
      ),
    };
    const rendered = delta(a.page.names, b.page.names);
    if (Object.keys(rendered).length)
      out.topRendered = top(rendered).map(([name, count]) => ({
        name,
        count,
        perSecond: round(count / wall, 2),
      }));
    const triggers = delta(a.page.triggers, b.page.triggers);
    if (Object.keys(triggers).length)
      out.topTriggers = top(triggers).map(([name, count]) => ({
        name,
        count,
        perSecond: round(count / wall, 2),
      }));
    if (prof) out.cpuSelfTop = selfTimes(prof);
    return out;
  }

  /** Wait until the scene has drawn and the main thread has been free of long tasks for `quietMs`. */
  async function settle({ quietMs = 2500, maxMs = 120_000, needFrames = 3, busy = false } = {}) {
    const until = Date.now() + maxMs;
    if (busy) {
      // a scene that never goes quiet (every frame is a long task: a big plan, a loaded machine): wait for frames and the first shader builds, then a fixed pause
      while (Date.now() < until && (await ev('window.__bench.gl.frames').catch(() => 0)) < 40)
        await sleep(500);
      // imported models stream in after the first frames (read, parsed, pictures shrunk): wait until the number of drawn meshes has not changed for 5 s
      let last = -1;
      let since = Date.now();
      while (Date.now() < until && Date.now() - since < 5000) {
        await sleep(1000);
        // a stand-in label ("Missing: ... Import it in My pieces") is up until the pieces and their models have loaded
        const waiting = await ev(
          `/import it in my pieces/i.test(document.body.innerText) ? 1 : 0`,
        ).catch(() => 0);
        const n = waiting
          ? Math.random()
          : await ev('window.__bench.scene() && window.__bench.scene().meshes').catch(() => null);
        if (n !== last) {
          last = n;
          since = Date.now();
        }
      }
      return;
    }
    let last = -1;
    let lastChange = Date.now();
    while (Date.now() < until) {
      await sleep(500);
      const s = await ev(
        'JSON.stringify([window.__bench.gl.frames, window.__bench.longTasks.count])',
      ).catch(() => null);
      if (s === null) continue;
      const [frames, tasks] = JSON.parse(s);
      if (tasks !== last) {
        last = tasks;
        lastChange = Date.now();
      }
      if (frames >= needFrames && Date.now() - lastChange >= quietMs) return;
    }
    throw new Error(
      'the page did not settle (no scene frames, or the main thread kept being busy)',
    );
  }

  return { ev, measure, settle, grab, gc, metrics };
}
