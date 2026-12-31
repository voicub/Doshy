// The benchmark's scenarios. Each takes the session context built in runtime-bench.mjs and returns plain JSON (one Measure per step, see runtime-measure.mjs).
//   ctx.load({ tier, plan })        open the app fresh on a tier and wait until it is drawn and quiet
//   ctx.meter.measure(async fn)     run fn and report what the page did meanwhile
//   ctx.meter.ev(expr)              evaluate in the page; window.__scene (renderer, scene, stores) is there (docs/performance-runtime.md)
// Steps that change the plan do it in the page only: the benchmark swallows every write to /api/db/* (runtime-bench.mjs), the database never changes.
import { sleep } from './runtime-cdp.mjs';
import { canvasBox, click, clickAt, centerOf, drag, hoverSweep } from './runtime-ui.mjs';

const TOOLS = '.mode-bar [aria-haspopup="dialog"]'; // the Tools button of the mode bar
const TILE = '.ts-tile'; // a tool of the Tools sheet
const SHEET_ROWS = ['Entities', 'Statistics', 'Climate', 'Scenes', 'Energy', 'Media'];
const LAYER_ROWS = [
  'Room climate',
  'Circuits',
  'Heat leaks',
  'Network',
  'Presence sensors',
  'Overheating',
];

const key = (tab, name, code, vk) =>
  tab
    .send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: vk })
    .then(() =>
      tab.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: name,
        code,
        windowsVirtualKeyCode: vk,
      }),
    );
const escape = (tab) => key(tab, 'Escape', 'Escape', 27);
const scene = (ctx) => ctx.meter.ev('window.__bench.scene()');
const stats = async (ctx) => ({
  scene: await scene(ctx),
  heapMB: (await ctx.meter.metrics()).JSHeapUsedSize / 1048576,
});
const tierOf = (ctx) => ctx.opts.sceneTier;

/** Open the Layers sheet (the pill) and pick the layer whose label starts with `text`, or the Tools sheet and the tool whose label contains `text`. History is the Y key (the bar's own door). */
async function openRow(ctx, text) {
  const { tab, meter } = ctx;
  if (text === 'History') {
    await key(tab, 'y', 'KeyY', 89);
    return sleep(350);
  }
  const layer = LAYER_ROWS.includes(text) || text === 'None';
  if (layer) {
    if (!(await centerOf(meter.ev, '.lay-panel'))) {
      await click(tab, meter.ev, '.lpill-btn');
      await sleep(1500); // the sheet is a lazy chunk
    }
    await meter.ev(
      `[...document.querySelectorAll('.lyr-row')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))?.scrollIntoView({ block: 'center' })`,
    ); // the list scrolls inside the sheet
    await sleep(150);
    await click(tab, meter.ev, '.lyr-row', text);
    return sleep(350);
  }
  if (!(await centerOf(meter.ev, TILE, text))) {
    if (!(await centerOf(meter.ev, '.tools-sheet'))) await click(tab, meter.ev, TOOLS);
    await sleep(250);
  }
  await sleep(250);
  await click(tab, meter.ev, TILE, text);
  await sleep(350);
}

/** Installed in the page by the `ablate` scenario: `names()` lists what can be taken away, `apply(name)` takes it away, `undo()` puts it back. */
const ABLATE_PAGE = `(() => {
  const s = window.__scene;
  const kinds = new Map(s.store.getState().plan.items.map((i) => [i.id, i.kind]));
  const itemGroups = [];
  s.scene.traverse((o) => { if (typeof o.name === 'string' && o.name.startsWith('item:')) itemGroups.push(o); });
  const meshesIn = (root) => { let n = 0; root.traverse((o) => { if (o.isMesh) n++; }); return n; };
  const tops = s.scene.children.filter((c) => !c.isLight && meshesIn(c) > 8).map((c, i) => ({ c, label: 'top' + i + ':' + (c.name || c.type) + '(' + meshesIn(c) + ')' }));
  const imported = (g) => (kinds.get(g.name.slice(5)) || '').startsWith('my_');
  const car = (g) => (kinds.get(g.name.slice(5)) || '').startsWith('car_');
  const hideSets = {
    'items:imported': () => itemGroups.filter(imported),
    'items:catalog': () => itemGroups.filter((g) => !imported(g) && !car(g)),
    'items:all': () => itemGroups,
    ...Object.fromEntries(tops.map((t) => [t.label, () => [t.c]])),
  };
  let undo = () => {};
  const passes = () => (s.composer && s.composer.passes) || [];
  window.__abl = {
    names: () => [
      ...Object.keys(hideSets),
      'shadow:sun',
      'shadow:points',
      'shadow:all',
      ...passes().map((p, i) => 'pass' + i + ':' + p.constructor.name),
    ],
    apply(name) {
      if (hideSets[name]) {
        const list = hideSets[name]();
        list.forEach((o) => (o.visible = false));
        undo = () => list.forEach((o) => (o.visible = true));
      } else if (name.startsWith('shadow:')) {
        const lights = [];
        s.scene.traverse((o) => {
          const sun = o.isDirectionalLight && o.castShadow;
          const pt = o.isPointLight && o.castShadow;
          if ((name !== 'shadow:points' && sun) || (name !== 'shadow:sun' && pt)) lights.push(o);
        });
        lights.forEach((l) => (l.castShadow = false));
        undo = () => lights.forEach((l) => (l.castShadow = true));
      } else if (name.startsWith('pass')) {
        const p = passes()[Number(name.slice(4, name.indexOf(':')))];
        p.enabled = false;
        undo = () => (p.enabled = true);
      }
      s.get().invalidate();
    },
    undo() { undo(); undo = () => {}; s.get().invalidate(); },
  };
})()`;

export const SCENARIOS = {
  /** Nothing touched: the cost of just leaving the Live view open, per graphics tier. */
  async idle(ctx) {
    const out = {};
    for (const tier of ctx.opts.tiers) {
      await ctx.load({ tier });
      out[tier] = {
        ...(await ctx.meter.measure(() => sleep(ctx.opts.seconds * 1000))),
        scene: await scene(ctx),
        attribution: await ctx.meter.ev('window.__bench.attribute()'),
      };
      if (ctx.opts.shots) {
        const { data } = await ctx.tab.send('Page.captureScreenshot', { format: 'png' });
        const { writeFileSync, mkdirSync } = await import('node:fs');
        mkdirSync(ctx.opts.shots, { recursive: true });
        writeFileSync(
          `${ctx.opts.shots}/${ctx.opts.label || 'shot'}-${tier}.png`,
          Buffer.from(data, 'base64'),
        );
      }
    }
    return out;
  },

  /** Where the frame goes: the same scene with one part taken away at a time (the owner's items by kind, each top level group of the scene, the sun's and the lamps' shadows, each pass of the post stack), measured back to back. The difference to the first row is that part's draw calls, triangles and GPU time. */
  async ablate(ctx) {
    const tier = tierOf(ctx);
    await ctx.load({ tier });
    await ctx.meter.ev(ABLATE_PAGE);
    const names = await ctx.meter.ev('window.__abl.names()');
    const out = {};
    const run = async (name) => {
      await ctx.meter.ev(`window.__abl.apply(${JSON.stringify(name)})`);
      await sleep(1500);
      const m = await ctx.meter.measure(() => sleep(ctx.opts.seconds * 1000));
      await ctx.meter.ev('window.__abl.undo()');
      await sleep(500);
      out[name] = {
        calls: m.drawCallsPerFrame,
        tris: m.trianglesPerFrame,
        jsMs: m.frameCallbackMsPerFrame,
        gpuMs: m.gpuMsPerFrame,
        fps: m.fps,
      };
    };
    await run('none');
    for (const n of names) await run(n);
    await run('none');
    return out;
  },

  /** Pointer moving over the scene, no button: picking and hover handling. */
  async hover(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const box = await canvasBox(ctx.meter.ev);
    return ctx.meter.measure(() => hoverSweep(ctx.tab, box, { ms: 5000 }));
  },

  /** A 3 s drag across the scene (orbit) and then 2 s of easing out. */
  async orbit(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const b = await canvasBox(ctx.meter.ev);
    return ctx.meter.measure(async () => {
      await drag(
        ctx.tab,
        { x: b.x + b.w * 0.35, y: b.y + b.h * 0.5 },
        { x: b.x + b.w * 0.65, y: b.y + b.h * 0.45 },
        { ms: 3000 },
      );
      await sleep(2000);
    });
  },

  /** Change the graphics tier through every tier and back, 2 rounds: the canvas is rebuilt each time (heap, geometries, programs must not climb). */
  async tier(ctx) {
    await ctx.load({ tier: 'eco' });
    const before = await stats(ctx);
    const steps = [];
    for (let round = 0; round < 2; round++) {
      for (const tier of ['low', 'medium', 'high', 'ultra', 'eco']) {
        const m = await ctx.meter.measure(async () => {
          await ctx.meter.ev(`window.__scene.quality.getState().setTier(${JSON.stringify(tier)})`);
          await ctx.meter.settle({ needFrames: 2 });
        });
        steps.push({
          tier,
          round,
          seconds: m.seconds,
          longTaskMs: m.longTaskMs,
          heapMB: m.heapMB,
          listeners: m.eventListeners,
        });
      }
    }
    return { before, after: await stats(ctx), steps };
  },

  /** Level switching x10 on a plan with two levels (one is added in the page if the plan has only one, and removed after). */
  async levels(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const ids = await ctx.meter.ev(
      `(() => { const s = window.__scene.store.getState(); const had = (s.plan.levels || []).length; let added = null; if (had < 2) added = s.addLevel(); return JSON.stringify({ ids: window.__scene.store.getState().plan.levels.map((l) => l.id), added }); })()`,
    );
    const { ids: all, added } = JSON.parse(ids);
    await ctx.meter.settle({ needFrames: 2 });
    const before = await stats(ctx);
    const m = await ctx.meter.measure(async () => {
      for (let i = 0; i < 10; i++) {
        await ctx.meter.ev(
          `window.__scene.store.getState().setActiveLevel(${JSON.stringify(all[i % all.length])})`,
        );
        await sleep(700);
      }
    });
    if (added)
      await ctx.meter.ev(`window.__scene.store.getState().removeLevel(${JSON.stringify(added)})`);
    return {
      levelsOnPlan: all.length,
      addedForTheTest: Boolean(added),
      measure: m,
      before,
      after: await stats(ctx),
    };
  },

  /** Open and close six panels, 10 rounds in total: DOM nodes, listeners and heap must come back. */
  async panels(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const before = await stats(ctx);
    const domBefore = await ctx.meter.metrics();
    const m = await ctx.meter.measure(async () => {
      for (let round = 0; round < 10; round++) {
        const text = SHEET_ROWS[round % SHEET_ROWS.length];
        await openRow(ctx, text);
        await sleep(500);
        await escape(ctx.tab);
        await sleep(300);
        if (await centerOf(ctx.meter.ev, '.tools-sheet')) await escape(ctx.tab); // the Tools sheet itself
        await sleep(200);
      }
    });
    const domAfter = await ctx.meter.metrics();
    return {
      rows: SHEET_ROWS,
      measure: m,
      domNodes: [domBefore.Nodes, domAfter.Nodes],
      listeners: [domBefore.JSEventListeners, domAfter.JSEventListeners],
      before,
      after: await stats(ctx),
    };
  },

  /** Switch between plans x5 (needs two plans in the database: the benchmark never creates one). */
  async plans(ctx) {
    const others = ctx.plans.filter((p) => p.id !== ctx.planId);
    if (!others.length)
      return {
        skipped:
          'the database has one plan only: create another (Plans, duplicate) in your copy of the data',
      };
    await ctx.load({ tier: tierOf(ctx) });
    const before = await stats(ctx);
    const steps = [];
    for (let i = 0; i < 5; i++) {
      const target = i % 2 === 0 ? others[0].id : ctx.planId;
      steps.push(
        await ctx.meter.measure(async () => {
          await ctx.meter.ev(`window.__scene.switchPlan(${target})`);
          await sleep(300);
          await ctx.meter.settle({ needFrames: 2, quietMs: 1500 });
        }),
      );
    }
    return {
      before,
      after: await stats(ctx),
      steps: steps.map((m) => ({
        seconds: m.seconds,
        longTaskMs: m.longTaskMs,
        longTasks: m.longTasks,
        commits: m.commitsDom + m.commitsScene,
        heapMB: m.heapMB,
        listeners: m.eventListeners,
        domNodes: m.domNodes,
      })),
    };
  },

  /** Enter the first-person walkthrough, stand 4 s, leave: the walker's scene must unmount completely. */
  async walk(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const before = await stats(ctx);
    const entered = await ctx.meter.measure(async () => {
      await openRow(ctx, 'Walk');
      await sleep(4000);
    });
    const inside = await scene(ctx);
    const left = await ctx.meter.measure(async () => {
      await escape(ctx.tab);
      await sleep(2500);
    });
    return { before, entered, inside, left, after: await stats(ctx) };
  },

  /** Turn the history replay on, let it run 4 s, turn it off. */
  async replay(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const before = await stats(ctx);
    const on = await ctx.meter.measure(async () => {
      await openRow(ctx, 'History');
      await sleep(4000);
    });
    const off = await ctx.meter.measure(async () => {
      await escape(ctx.tab);
      await sleep(2500);
    });
    return { before, on, off, after: await stats(ctx) };
  },

  /** Each overlay layer on for 4 s and off again (the Layers sheet's None row): idle cost of the layer, and what it leaves behind. */
  async layers(ctx) {
    await ctx.load({ tier: tierOf(ctx) });
    const baseline = await ctx.meter.measure(() => sleep(4000));
    const out = { baseline };
    for (const text of LAYER_ROWS) {
      try {
        const on = await ctx.meter.measure(async () => {
          await openRow(ctx, text);
          await sleep(4000);
        });
        const off = await ctx.meter.measure(async () => {
          await openRow(ctx, 'None'); // one layer at a time: None turns it off
          await sleep(1500);
        });
        out[text] = { on, off, sceneOff: await scene(ctx) };
      } catch (e) {
        out[text] = { error: String(e.message ?? e) };
      }
    }
    return out;
  },
};

void clickAt;
