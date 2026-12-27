/** `ms` spread by +/- `jitter` (0.2 = 20 %), never below half of `ms`: browsers that opened together do not ask together. */
export function pollDelay(ms: number, jitter: number, random: () => number = Math.random): number {
  return Math.max(ms / 2, ms * (1 + (random() * 2 - 1) * jitter));
}

/**
 * Calls `tick` now, then after every `ms` (jittered, chained: a tick that returns a promise delays the next one until it settles).
 * Nothing runs while the page is hidden; showing it again ticks once at once. Returns the stop function.
 */
export function startPolling(
  tick: () => unknown,
  ms: number,
  { jitter = 0.2, immediate = true }: { jitter?: number; immediate?: boolean } = {},
): () => void {
  let timer: Parameters<typeof clearTimeout>[0];
  let run = 0; // a newer run (page shown again) retires the one still waiting for its tick
  const next = (): void => {
    const mine = ++run;
    clearTimeout(timer);
    if (document.hidden) return;
    const go = async (): Promise<void> => {
      try {
        await tick();
      } catch {
        // the next tick tries again; a poller reports its own failures
      }
      if (mine === run && !document.hidden)
        timer = setTimeout(() => void go(), pollDelay(ms, jitter));
    };
    if (mine === 1 && !immediate) timer = setTimeout(() => void go(), pollDelay(ms, jitter));
    else void go();
  };
  document.addEventListener('visibilitychange', next);
  next();
  return () => {
    run = -1;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', next);
  };
}
