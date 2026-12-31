import { create } from 'zustand';

/**
 * The "scene ready" gate (docs/performance-load.md, "The splash waits for the models"): which models and skin pictures the loaded plan needs, how each one ended, and
 * whether the loading splash may go.
 *
 *   phase   `idle` until the plan is loaded and the gate was started (or given up), `waiting` while the needed files load, `ready` when the splash may leave
 *   needed  the keys the plan needs (a stored model id, or `skin:<ref>` for a skin picture), each once
 *   settled how each key ended: `loaded`, or `failed` (missing, unreadable, server out of reach). A failed key counts as settled: its piece keeps its stand-in
 *   end     why the gate opened: `all` settled, `timeout` (the max wait ran out, the rest pops in as it loads), `none` (nothing to wait for), `skipped` (the plan never arrived)
 *   frames  frames the scene drew after `ready`: the splash leaves once the real models were on screen for a couple of them
 *
 * A page start is one pass: `begin` after the first one does nothing, so a plan switch later never brings the splash back.
 */
export type GateOutcome = 'loaded' | 'failed';
export type GatePhase = 'idle' | 'waiting' | 'ready';
export type GateEnd = 'all' | 'timeout' | 'none' | 'skipped';

type SceneReadyState = {
  phase: GatePhase;
  needed: string[];
  settled: Record<string, GateOutcome>;
  end: GateEnd | null;
  frames: number;
  /** Start waiting for `keys`; opens by itself after `maxMs` (at once when there is nothing to wait for). */
  begin: (keys: readonly string[], maxMs: number) => void;
  /** The wait turns out to be shorter (every model is in this browser): it now ends `maxMs` after `begin`. Never makes it longer. */
  shorten: (maxMs: number) => void;
  settle: (key: string, outcome: GateOutcome) => void;
  /** The plan never arrived in time: nothing to hold the splash for. Only acts before `begin`. */
  skipIfIdle: () => void;
  noteFrame: () => void;
  /** Back to the start (tests). */
  reset: () => void;
};

const INITIAL = {
  phase: 'idle' as GatePhase,
  needed: [] as string[],
  settled: {} as Record<string, GateOutcome>,
  end: null as GateEnd | null,
  frames: 0,
};

let timer: NodeJS.Timeout | number | undefined;
let startedAt = 0;
let limit = 0;

export const useSceneReady = create<SceneReadyState>((set, get) => {
  const open = (end: GateEnd) => {
    clearTimeout(timer);
    timer = undefined;
    if (get().phase !== 'ready') {
      set({ phase: 'ready', end });
      performance.mark(`gate:open:${end}`);
    }
  };
  return {
    ...INITIAL,
    begin: (keys, maxMs) => {
      if (get().phase !== 'idle') return;
      const needed = [...new Set(keys)];
      set({ phase: 'waiting', needed, settled: {} });
      performance.mark('gate:begin', { detail: needed.length }); // read by scripts/perf/load-bench.mjs
      if (!needed.length) return open('none');
      startedAt = Date.now();
      limit = maxMs;
      timer = setTimeout(() => open('timeout'), maxMs);
    },
    shorten: (maxMs) => {
      if (get().phase !== 'waiting' || maxMs >= limit) return;
      clearTimeout(timer);
      limit = maxMs;
      timer = setTimeout(() => open('timeout'), Math.max(0, maxMs - (Date.now() - startedAt)));
    },
    settle: (key, outcome) => {
      const s = get();
      if (s.phase !== 'waiting' || !s.needed.includes(key) || s.settled[key]) return;
      const settled = { ...s.settled, [key]: outcome };
      set({ settled });
      performance.mark(`gate:settle:${outcome}`, { detail: key });
      if (s.needed.every((k) => settled[k])) open('all');
    },
    skipIfIdle: () => {
      if (get().phase === 'idle') open('skipped');
    },
    noteFrame: () => {
      performance.mark('gate:frame');
      set((s) => ({ frames: s.frames + 1 }));
    },
    reset: () => {
      clearTimeout(timer);
      timer = undefined;
      set({ ...INITIAL, settled: {} });
    },
  };
});
