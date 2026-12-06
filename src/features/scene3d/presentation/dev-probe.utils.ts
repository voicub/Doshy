// window.__scene: the renderer, scene, camera and stores, for measuring a frame in the browser console (per-pass cost, frames per second) and for the runtime benchmark
// (scripts/perf/runtime-bench.mjs, docs/performance-runtime.md). A development build always has it; a production build only when localStorage has `doshy.probe` = `1`, so
// nothing is exposed (and nothing is copied per frame) for anybody else.
type Probe = Record<string, unknown>;
declare global {
  interface Window {
    __scene?: Probe;
  }
}

let enabled: boolean | undefined;
function probeOn(): boolean {
  if (typeof window === 'undefined') return false;
  if (process.env.NODE_ENV !== 'production') return true;
  if (enabled === undefined) {
    try {
      enabled = localStorage.getItem('doshy.probe') === '1';
    } catch {
      enabled = false; // storage blocked: no probe
    }
  }
  return enabled;
}

export function probe(patch: Probe): void {
  if (!probeOn()) return;
  Object.assign((window.__scene ??= {}), patch);
}
