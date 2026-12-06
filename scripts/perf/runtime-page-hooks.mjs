// The script injected before the app runs (Page.addScriptToEvaluateOnNewDocument): everything the benchmark counts inside the page.
//   commits     React commits, from the DevTools global hook (React calls it in production builds too). Per renderer: 'react-dom' (the HUD) and '@react-three/fiber' (the scene).
//   names       with `attribute: true` (a build with component names): which components re-rendered, counted by name
//   triggers    with `attribute: true`: the components that rendered although their parent did not (a store subscription, state or context changed): where a re-render cascade starts
//   gl          draw calls, triangles and drawn frames counted at the WebGL call level (exact, independent of three.js bookkeeping), plus the JS time spent in animation frame callbacks
//   longTasks   main-thread tasks over 50 ms (count, total, worst)
// Reading: `window.__bench.snap()` returns plain JSON; the runner subtracts two snapshots.
export function initScript({ attribute = false, probe = true } = {}) {
  return `(${pageHooks.toString()})(${JSON.stringify({ attribute, probe })});`;
}

function pageHooks(opts) {
  const noop = () => undefined;
  for (const k of ['log', 'info', 'debug', 'trace']) console[k] = noop; // Next dev forwards console output to a log file and can reload-loop

  const bench = {
    commits: {},
    names: {},
    triggers: {},
    gl: { calls: 0, tris: 0, frames: 0, maxCalls: 0, maxTris: 0, rafMs: 0, rafs: 0 },
    targets: {}, // draw calls per render target: 0 is the screen, the others in the order they were first drawn into (shadow maps, the post stack's buffers)
    longTasks: { count: 0, ms: 0, worst: 0 },
    shortCommitMs: 0,
  };
  window.__bench = bench;
  if (opts.probe) {
    try {
      localStorage.setItem('doshy.probe', '1'); // makes window.__scene (renderer, stores) exist in a production build too
    } catch {
      /* storage blocked */
    }
  }

  // React commits. DevTools hook protocol: React calls inject() once per renderer and onCommitFiberRoot() after every commit.
  const PERFORMED_WORK = 1;
  const rendererNames = new Map();
  let nextRenderer = 0;
  const nameOf = (fiber) => {
    const t = fiber.type;
    if (!t) return null;
    if (typeof t === 'function') return t.displayName || t.name || null;
    if (typeof t === 'object') return t.displayName || t.render?.name || t.type?.name || null;
    return null;
  };
  const isComponent = (f) => f.tag === 0 || f.tag === 11 || f.tag === 14 || f.tag === 15;
  // seen: every component that rendered; trig: the ones whose parent component did not (their own store, state or context changed)
  const walk = (fiber, seen, trig, parentRendered) => {
    for (let f = fiber; f; f = f.sibling) {
      const rendered = Boolean(f.flags & PERFORMED_WORK) && isComponent(f);
      if (rendered) {
        const n = nameOf(f);
        if (n) {
          seen.push(n);
          if (!parentRendered) trig.push(n);
        }
      }
      if (f.child && (f.subtreeFlags & PERFORMED_WORK || f.flags & PERFORMED_WORK))
        walk(f.child, seen, trig, rendered || (parentRendered && !isComponent(f)));
    }
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    isDisabled: false,
    renderers: new Map(),
    inject(internals) {
      const id = ++nextRenderer;
      rendererNames.set(id, internals.rendererPackageName || 'renderer' + id);
      return id;
    },
    checkDCE: noop,
    onScheduleFiberRoot: noop,
    onCommitFiberUnmount: noop,
    onPostCommitFiberRoot: noop,
    onCommitFiberRoot(id, root) {
      const name = rendererNames.get(id) || 'renderer' + id;
      bench.commits[name] = (bench.commits[name] || 0) + 1;
      if (!opts.attribute) return;
      const seen = [];
      const trig = [];
      walk(root.current, seen, trig, false);
      for (const n of seen) bench.names[name + ':' + n] = (bench.names[name + ':' + n] || 0) + 1;
      for (const n of trig)
        bench.triggers[name + ':' + n] = (bench.triggers[name + ':' + n] || 0) + 1;
    },
  };

  // WebGL: count every draw call at the context, per animation frame callback.
  const TRIANGLES = 4;
  const STRIP = 5;
  const FAN = 6;
  const g = bench.gl;
  const countTris = (mode, n, instances) =>
    mode === TRIANGLES
      ? (n / 3) * instances
      : mode === STRIP || mode === FAN
        ? Math.max(0, n - 2) * instances
        : 0;
  const draws = {
    drawArrays: (mode, a, b) => [b, 1, mode],
    drawElements: (mode, a) => [a, 1, mode],
    drawArraysInstanced: (mode, a, b, c) => [b, c, mode],
    drawElementsInstanced: (mode, a, b, c, d) => [a, d, mode],
    drawRangeElements: (mode, a, b, c) => [c, 1, mode],
  };
  const targetIds = new WeakMap();
  for (const Ctx of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Ctx) continue;
    const bindFb = Ctx.prototype.bindFramebuffer;
    Ctx.prototype.bindFramebuffer = function (target, fb) {
      this.__fb = fb;
      return bindFb.call(this, target, fb);
    };
    for (const [fn, pick] of Object.entries(draws)) {
      const orig = Ctx.prototype[fn];
      if (!orig) continue;
      Ctx.prototype[fn] = function (...args) {
        const [n, inst, mode] = pick(...args);
        const fb = this.__fb;
        let id = 0;
        if (fb) {
          id = targetIds.get(fb);
          if (!id)
            targetIds.set(
              fb,
              (id = Object.keys(bench.targets).filter((k) => k !== '0').length + 1),
            );
        }
        bench.targets[id] = (bench.targets[id] || 0) + 1;
        g.calls++;
        g.tris += countTris(mode, n, inst);
        return orig.apply(this, args);
      };
    }
  }
  const rafOrig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    rafOrig((t) => {
      const c0 = g.calls;
      const t0 = g.tris;
      const s = performance.now();
      try {
        cb(t);
      } finally {
        g.rafMs += performance.now() - s;
        g.rafs++;
        if (g.calls > c0) {
          g.frames++;
          g.maxCalls = Math.max(g.maxCalls, g.calls - c0);
          g.maxTris = Math.max(g.maxTris, g.tris - t0);
        }
      }
    });

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        bench.longTasks.count++;
        bench.longTasks.ms += e.duration;
        bench.longTasks.worst = Math.max(bench.longTasks.worst, e.duration);
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* long task timing not available */
  }

  bench.snap = () =>
    JSON.parse(
      JSON.stringify({
        commits: bench.commits,
        names: bench.names,
        triggers: bench.triggers,
        targets: bench.targets,
        gl: g,
        longTasks: bench.longTasks,
      }),
    );
  bench.scene = () => {
    const s = window.__scene;
    if (!s || !s.scene || !s.gl) return null;
    const geos = new Set();
    const mats = new Set();
    const o = {
      objects: 0,
      meshes: 0,
      visibleMeshes: 0,
      instanced: 0,
      instances: 0,
      lights: 0,
      shadowCasters: 0,
      points: 0,
      lines: 0,
    };
    s.scene.traverse((x) => {
      o.objects++;
      if (x.isLight) o.lights++;
      if (x.isPoints) o.points++;
      if (x.isLine) o.lines++;
      if (!x.isMesh) return;
      o.meshes++;
      if (x.visible) o.visibleMeshes++;
      if (x.castShadow) o.shadowCasters++;
      if (x.isInstancedMesh) {
        o.instanced++;
        o.instances += x.count;
      }
      geos.add(x.geometry);
      for (const m of Array.isArray(x.material) ? x.material : [x.material]) mats.add(m);
    });
    const info = s.gl.info;
    const internal = s.get ? s.get().internal : null;
    return {
      ...o,
      frameCallbacks: internal ? internal.subscribers.length : null, // useFrame callbacks run on every drawn frame
      pointerTargets: internal ? internal.interaction.length : null, // objects the pointer is raycast against on every move
      hudNodes: document.querySelectorAll('.chrome *').length,
      labels: document.querySelectorAll('.dc-host').length,
      uniqueGeometries: geos.size,
      uniqueMaterials: mats.size,
      glGeometries: info.memory.geometries,
      glTextures: info.memory.textures,
      programs: info.programs ? info.programs.length : null,
    };
  };
}
