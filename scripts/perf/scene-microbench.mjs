#!/usr/bin/env node
// Two micro benchmarks of the 3D frame that do not depend on the frame pacer, the sun's shadow cadence or the machine's mood minute to minute (docs/performance-runtime.md, "Runtime audit").
// A frame's average draw calls and GPU time in the idle scenario swing with whether the sun's shadow map happened to be redrawn and with what else uses the GPU. These draw the scene
// a fixed number of times in a row, in the page, with a GPU timer query around the batch, and ALTERNATE the pages being compared, round after round.
//
//   node scripts/perf/scene-microbench.mjs ab   --cdp http://127.0.0.1:9370 --tier high --rounds 8 "http://127.0.0.1:3180/" "http://localhost:3190/|doshy.batching=on"
//       Main scene (sun and lamp shadow maps included, no post stack) of each page, one after the other: draw calls, triangles, GPU and CPU milliseconds per render. A page is
//       `url` or `url|key=value,key=value` (localStorage keys set before the app starts). Use a different origin for pages that set different keys (127.0.0.1 and localhost): they
//       share localStorage otherwise.
//   node scripts/perf/scene-microbench.mjs post --cdp http://127.0.0.1:9370 --tier medium --dpr 2 --rounds 4 "http://127.0.0.1:3180/"
//       The whole frame through the post stack against the scene alone, then the stack without each pass and without each effect of its passes (GPU and CPU ms per frame).
//
// Both open one private tab per page on a Chrome you started yourself (with `--use-angle=metal` on a Mac; the default flags are software GL), wait for the app and for the imported
// models, and need a build in which `localStorage['doshy.probe'] = '1'` exposes `window.__scene` (every build has it). Use a COPY of your data. GPU numbers include what other
// processes do to the GPU meanwhile: compare rows of one run, and prefer `min` when the machine is shared.
import { openTab, sleep } from './runtime-cdp.mjs';

const argv = process.argv.slice(2);
const mode = argv.shift();
const opt = {};
const pages = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i];
  else pages.push(argv[i]);
}
if (!['ab', 'post'].includes(mode) || !opt.cdp || !pages.length) {
  console.error(
    'usage: scene-microbench.mjs ab|post --cdp <url> [--tier high] [--rounds 8] [--dpr 1] <page> [<page>...]; see the header of this file',
  );
  process.exit(2);
}
const tier = opt.tier ?? 'high';
const rounds = Number(opt.rounds ?? 6);
const dpr = Number(opt.dpr ?? 1);
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const ms = (a) => (a.length ? med(a).toFixed(2) : 'n/a');

/** One tab on the app, loaded on `tier`, with the models in. */
async function open(spec) {
  const [url, ls = ''] = spec.split('|');
  const tab = await openTab(opt.cdp);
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
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Network.enable');
  await tab.send('Network.setBypassServiceWorker', { bypass: true });
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 768,
    deviceScaleFactor: dpr,
    mobile: false,
  });
  const keys = ls
    .split(',')
    .filter(Boolean)
    .map(
      (kv) =>
        `localStorage.setItem(${JSON.stringify(kv.split('=')[0])}, ${JSON.stringify(kv.split('=')[1])});`,
    )
    .join('');
  const quality = JSON.stringify({ state: { tier, manual: true, godrays: 'auto' }, version: 1 });
  await tab.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.clear(); localStorage.setItem('doshy.probe', '1'); ${keys} localStorage.setItem('housey-quality', ${JSON.stringify(quality)}); } catch (e) {}`,
  });
  await tab.send('Page.navigate', { url });
  await tab.send('Page.bringToFront'); // a tab in the background draws nothing
  for (let i = 0; i < 150; i++) {
    await sleep(1000);
    if (await ev('!!(window.__scene && window.__scene.scene)').catch(() => false)) break;
  }
  await ev(`window.__scene.store.getState().setView('live')`);
  for (let i = 0; i < 150; i++) {
    await sleep(1000);
    if (!(await ev(`/import it in my pieces/i.test(document.body.innerText)`))) break; // the stand-in label is up until the models are in
  }
  await sleep(15000);
  return { tab, ev, spec };
}

/** Installed in the page: `__time(n, how)` draws the scene (`how` 'scene': renderer.render, 'post': the composer) n times and returns GPU and CPU ms per draw. */
const INSTALL = `(() => {
  const s = window.__scene; const gl = s.gl; const ctx = gl.getContext(); const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const draw = (how) => (how === 'post' ? () => s.composer.render(0.016) : () => gl.render(s.scene, s.camera));
  window.__time = async (n, how, shadows = true) => {
    s.get().set({ frameloop: 'never' });
    s.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) o.shadow.autoUpdate = shadows; });
    gl.info.autoReset = how !== 'post';
    const d = draw(how);
    for (let i = 0; i < 4; i++) d();
    const q = ctx.createQuery(); const t0 = performance.now(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q);
    let calls = 0; let tris = 0;
    for (let i = 0; i < n; i++) { d(); if (how !== 'post') { calls += gl.info.render.calls; tris += gl.info.render.triangles; } }
    ctx.endQuery(ext.TIME_ELAPSED_EXT); const cpu = (performance.now() - t0) / n;
    for (let k = 0; k < 600; k++) { if (ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) break; await new Promise((r) => setTimeout(r, 10)); }
    const gpu = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6 / n; ctx.deleteQuery(q);
    return { gpu, cpu, calls: calls / n, tris: tris / n, ok: !ctx.getParameter(ext.GPU_DISJOINT_EXT) && gpu > 0 };
  };
  window.__without = async (n, pass, effect) => {
    const p = s.composer.passes[pass];
    if (effect < 0) p.enabled = false;
    const removed = effect >= 0 ? p.effects.splice(effect, 1) : [];
    if (effect >= 0) p.recompile();
    const r = await window.__time(n, 'post', false);
    if (effect < 0) p.enabled = true;
    else { p.effects.splice(effect, 0, ...removed); p.recompile(); }
    return r;
  };
})()`;

const opened = [];
for (const spec of pages) {
  const p = await open(spec);
  await p.ev(INSTALL);
  opened.push(p);
}
if (mode === 'post' && !(await opened[0].ev('!!window.__scene.composer'))) {
  console.error(`tier ${tier} has no post stack (Eco draws straight to the screen)`);
  process.exit(2);
}
const front = (p) => p.tab.send('Page.bringToFront').then(() => sleep(300));

if (mode === 'ab') {
  const rows = opened.map(() => []);
  for (let r = 0; r < rounds; r++)
    for (let i = 0; i < opened.length; i++) {
      await front(opened[i]);
      rows[i].push(await opened[i].ev('window.__time(30, "scene")'));
    }
  opened.forEach((p, i) => {
    const ok = rows[i].filter((x) => x.ok);
    console.log(
      `${p.spec}  tier=${tier} rounds=${ok.length}  calls ${Math.round(med(ok.map((x) => x.calls)))}  triangles ${Math.round(med(ok.map((x) => x.tris)) / 1000)}k  GPU ms med ${ms(ok.map((x) => x.gpu))} min ${ok.length ? Math.min(...ok.map((x) => x.gpu)).toFixed(2) : 'n/a'}  CPU ms med ${ms(rows[i].map((x) => x.cpu))} min ${Math.min(...rows[i].map((x) => x.cpu)).toFixed(2)}`,
    );
  });
} else {
  const p = opened[0];
  const layout = JSON.parse(
    await p.ev(
      `JSON.stringify({ size: [window.__scene.gl.domElement.width, window.__scene.gl.domElement.height], passes: window.__scene.composer.passes.map((q) => [q.constructor.name.length > 20 ? 'AO/other' : q.constructor.name, (q.effects || []).map((e) => e.constructor.name)]) })`,
    ),
  );
  console.log('canvas', layout.size.join('x'), 'tier', tier);
  const variants = [
    { name: 'scene alone (no post stack)', run: 'window.__time(20, "scene", false)' },
    { name: 'whole frame', run: 'window.__time(20, "post", false)' },
    ...layout.passes.flatMap(([name, effects], pass) =>
      pass === 0
        ? []
        : [
            { name: `without pass ${pass} ${name}`, run: `window.__without(20, ${pass}, -1)` },
            ...effects.map((e, k) => ({
              name: `without ${e} (pass ${pass})`,
              run: `window.__without(20, ${pass}, ${k})`,
            })),
          ],
    ),
  ];
  const rows = variants.map(() => []);
  for (let r = 0; r < rounds; r++)
    for (let v = 0; v < variants.length; v++) rows[v].push(await p.ev(variants[v].run));
  variants.forEach((v, i) => {
    const ok = rows[i].filter((x) => x.ok);
    console.log(
      v.name.padEnd(40),
      'GPU ms med',
      ms(ok.map((x) => x.gpu)),
      '| CPU ms med',
      ms(rows[i].map((x) => x.cpu)),
    );
  });
}
for (const p of opened) await p.tab.close();
process.exit(0);
