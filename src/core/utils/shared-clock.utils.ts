// One timer per period for the whole page, and none while the page is hidden. A component that wants to be told the time now and then subscribes here instead of owning an interval:
// the sky hook alone had 22 timers of 30 s, the clock hook one per caller, and all of them kept running in a hidden tab. A tick runs every subscriber of that period in one go (React
// batches their state updates into one commit); showing the page again ticks every period once at once, so a "5 min ago" is never stale after a long absence.
type Clock = { subscribers: Set<() => void>; timer: number | undefined };

const clocks = new Map<number, Clock>();
let watching = false;

const tick = (clock: Clock): void => clock.subscribers.forEach((onTick) => onTick());

function start(ms: number, clock: Clock): void {
  if (clock.timer === undefined && !document.hidden)
    clock.timer = window.setInterval(() => tick(clock), ms);
}

function stop(clock: Clock): void {
  window.clearInterval(clock.timer);
  clock.timer = undefined;
}

function onVisibility(): void {
  for (const [ms, clock] of clocks) {
    if (document.hidden) stop(clock);
    else {
      tick(clock);
      start(ms, clock);
    }
  }
}

/** Calls `onTick` every `ms` while the page is visible (and once when it becomes visible again). Returns the unsubscribe function. */
export function subscribeClock(ms: number, onTick: () => void): () => void {
  let clock = clocks.get(ms);
  if (!clock) {
    clock = { subscribers: new Set(), timer: undefined };
    clocks.set(ms, clock);
  }
  if (!watching) {
    document.addEventListener('visibilitychange', onVisibility);
    watching = true;
  }
  clock.subscribers.add(onTick);
  start(ms, clock);
  return () => {
    const mine = clocks.get(ms);
    if (!mine) return;
    mine.subscribers.delete(onTick);
    if (mine.subscribers.size > 0) return;
    stop(mine);
    clocks.delete(ms);
    if (clocks.size === 0) {
      document.removeEventListener('visibilitychange', onVisibility);
      watching = false;
    }
  };
}
