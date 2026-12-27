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
    gl: {
      calls: 0,
      tris: 0,
      frames: 0,
      maxCalls: 0,
      maxTris: 0,
      rafMs: 0,
      rafs: 0,
      gpuMs: 0,
      gpuFrames: 0,
      itris: 0,
      icalls: 0,
    },
    targetTris: {}, // triangles per render target
    targetSize: {}, // viewport (w x h) of each target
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
        const tris = countTris(mode, n, inst);
        bench.targetTris[id] = (bench.targetTris[id] || 0) + tris;
        if (!bench.targetSize[id])
          bench.targetSize[id] = this.getParameter(this.VIEWPORT).slice(2).join('x'); // the viewport of the first draw: shadow maps are square, the screen is not
        g.calls++;
        g.tris += tris;
        return orig.apply(this, args);
      };
    }
  }
  // WEBGL_multi_draw (BatchedMesh): one call draws many ranges; count it as one draw call with the triangles of every range
  for (const Ctx of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Ctx) continue;
    const getExt = Ctx.prototype.getExtension;
    Ctx.prototype.getExtension = function (name) {
      const ext = getExt.call(this, name);
      if (name === 'WEBGL_multi_draw' && ext && !ext.__counted) {
        ext.__counted = true;
        const fbOf = () => this.__fb;
        const wrap = (fn, tris) => {
          const orig = ext[fn];
          if (!orig) return;
          ext[fn] = (...a) => {
            const mode = a[0];
            const t = mode === TRIANGLES ? tris(a) : 0;
            const fb = fbOf();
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
            bench.targetTris[id] = (bench.targetTris[id] || 0) + t;
            g.calls++;
            g.tris += t;
            g.multi = (g.multi || 0) + 1;
            return orig.apply(ext, a);
          };
        };
        // (mode, counts, countsOffset, [type,] offsets, offsetsOffset, drawcount)
        const sum = (counts, off, n) => {
          let t = 0;
          for (let i = 0; i < n; i++) t += counts[off + i];
          return t / 3;
        };
        wrap('multiDrawArraysWEBGL', (a) => sum(a[1], a[2], a[5]));
        wrap('multiDrawElementsWEBGL', (a) => sum(a[1], a[2], a[6]));
        wrap('multiDrawArraysInstancedWEBGL', (a) => 0);
        wrap('multiDrawElementsInstancedWEBGL', (a) => 0);
      }
      return ext;
    };
  }
  // GPU time per drawn frame (EXT_disjoint_timer_query_webgl2): one TIME_ELAPSED query around every animation frame callback that drew; results are read a few frames later.
  let gpuCtx = null;
  let gpuExt = null;
  const gpuPending = [];
  const getCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const c = getCtx.call(this, type, ...rest);
    if (c && type === 'webgl2' && !gpuCtx) {
      gpuCtx = c;
      gpuExt = c.getExtension('EXT_disjoint_timer_query_webgl2');
    }
    return c;
  };
  const gpuPoll = () => {
    while (
      gpuPending.length &&
      gpuCtx.getQueryParameter(gpuPending[0], gpuCtx.QUERY_RESULT_AVAILABLE)
    ) {
      const q = gpuPending.shift();
      if (!gpuCtx.getParameter(gpuExt.GPU_DISJOINT_EXT)) {
        g.gpuMs += gpuCtx.getQueryParameter(q, gpuCtx.QUERY_RESULT) / 1e6;
        g.gpuFrames++;
      }
      gpuCtx.deleteQuery(q);
    }
  };
  const rafOrig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    rafOrig((t) => {
      const gl = window.__scene && window.__scene.gl;
      if (gl && !gl.__benchWrapped) {
        // three's own count per render() call (shadow passes included): exact for BatchedMesh multi draws, which the GL level counts only roughly
        gl.__benchWrapped = true;
        const render = gl.render.bind(gl);
        gl.render = (...a) => {
          render(...a);
          g.itris += gl.info.render.triangles;
          g.icalls += gl.info.render.calls;
        };
      }
      const c0 = g.calls;
      const t0 = g.tris;
      const s = performance.now();
      const timed = gpuExt && gpuPending.length < 8;
      const q = timed ? gpuCtx.createQuery() : null;
      if (q) gpuCtx.beginQuery(gpuExt.TIME_ELAPSED_EXT, q);
      try {
        cb(t);
      } finally {
        g.rafMs += performance.now() - s;
        g.rafs++;
        if (q) {
          gpuCtx.endQuery(gpuExt.TIME_ELAPSED_EXT);
          if (g.calls > c0) gpuPending.push(q);
          else gpuCtx.deleteQuery(q);
        }
        if (gpuExt) gpuPoll();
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
        targetTris: bench.targetTris,
        gl: g,
        longTasks: bench.longTasks,
      }),
    );
  /** Where the triangles of the main scene are: every mesh that is visible (itself and its parents), by what it belongs to (an imported model's piece, a procedural piece of the catalog, walls, the rest by name), with how many of them the camera's frustum keeps. */
  bench.attribute = () => {
    const s = window.__scene;
    if (!s || !s.scene || !s.camera) return null;
    const cam = s.camera;
    cam.updateMatrixWorld();
    const e = cam.projectionMatrix.elements.slice();
    const v = cam.matrixWorldInverse.elements;
    const pm = new Array(16).fill(0);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) pm[c * 4 + r] += e[k * 4 + r] * v[c * 4 + k];
    const planes = [];
    const row = (i) => [pm[i], pm[4 + i], pm[8 + i], pm[12 + i]];
    const r3 = row(3);
    for (const i of [0, 1, 2]) {
      const ri = row(i);
      planes.push(
        r3.map((x, k) => x + ri[k]),
        r3.map((x, k) => x - ri[k]),
      );
    }
    const items = new Map((s.store?.getState().plan.items ?? []).map((it) => [it.id, it.kind]));
    const out = {};
    const add = (key, tris, inView) => {
      const o = (out[key] ??= { tris: 0, inView: 0, meshes: 0 });
      o.tris += tris;
      o.inView += inView;
      o.meshes++;
    };
    const sphere = { c: [0, 0, 0], r: 0 };
    s.scene.updateMatrixWorld();
    const walk = (o, hidden) => {
      if (!o.visible) return;
      if (o.isMesh || o.isPoints) {
        const g = o.geometry;
        const pos = g && g.getAttribute && g.getAttribute('position');
        if (pos) {
          const per = (g.index ? g.index.count : pos.count) / 3;
          const n = o.isInstancedMesh ? o.count : o.isBatchedMesh ? (o.instanceCount ?? 1) : 1;
          const tris = o.isPoints ? 0 : per * n;
          let owner = o;
          let id = null;
          while (owner) {
            if (typeof owner.name === 'string' && owner.name.startsWith('item:')) {
              id = owner.name.slice(5);
              break;
            }
            owner = owner.parent;
          }
          let key;
          if (id) {
            const kind = items.get(id) ?? '?';
            key = kind.startsWith('my_')
              ? 'imported:item'
              : kind.startsWith('car_')
                ? 'car:item'
                : 'catalog:item';
          } else {
            let top = o;
            while (top.parent && top.parent.parent) top = top.parent;
            key = `${o.isInstancedMesh ? 'inst' : 'mesh'}:${top.name || top.type}`;
          }
          let inView = tris;
          if (!o.isInstancedMesh && o.frustumCulled !== false) {
            if (!g.boundingSphere) g.computeBoundingSphere();
            const bs = g.boundingSphere;
            const m = o.matrixWorld.elements;
            const cx = m[0] * bs.center.x + m[4] * bs.center.y + m[8] * bs.center.z + m[12];
            const cy = m[1] * bs.center.x + m[5] * bs.center.y + m[9] * bs.center.z + m[13];
            const cz = m[2] * bs.center.x + m[6] * bs.center.y + m[10] * bs.center.z + m[14];
            const sc = Math.max(
              Math.hypot(m[0], m[1], m[2]),
              Math.hypot(m[4], m[5], m[6]),
              Math.hypot(m[8], m[9], m[10]),
            );
            const rad = bs.radius * sc;
            for (const p of planes) {
              if (p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -rad * Math.hypot(p[0], p[1], p[2])) {
                inView = 0;
                break;
              }
            }
          }
          add(key, tris, inView);
        }
      }
      for (const c of o.children) walk(c, hidden);
    };
    walk(s.scene, false);
    void sphere;
    return Object.entries(out)
      .map(([key, o]) => ({ key, ...o }))
      .sort((a, b) => b.tris - a.tris)
      .slice(0, 14);
  };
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
