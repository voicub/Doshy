/**
 * Reference counted start and stop for a shared resource (a poller, a listener, a timer, a store's load).
 * `start` runs when the first consumer retains, `stop` when the last one releases, so several components on one page share one owner
 * and nothing runs for a panel that is closed. `retain()` returns the release function (idempotent), so
 * `useEffect(() => retain(), [])` is the whole hook. A start that happens again after a full release starts again.
 */
export function createRetainer(start: () => void, stop: () => void): () => () => void {
  let holders = 0;
  return () => {
    if (holders++ === 0) start();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--holders === 0) stop();
    };
  };
}
