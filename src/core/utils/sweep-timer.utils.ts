const MIN_EVERY_MS = 1000;

/**
 * The timer behind a server cache that must let go of its data when nobody asks any more: `arm()` (call it after every store) starts ONE timer when none is
 * waiting; when it fires `sweep()` drops what expired and answers whether anything is left, which arms the next one. Idle (nothing stored) it costs no timer at all.
 * The timer is `unref`'d: it never keeps the process alive, and a hot reload that leaves a cache behind only leaves one sleeping timer that ends by itself.
 * Server only (`unref` is Node's).
 */
export function sweepTimer(sweep: () => boolean, everyMs: number): () => void {
  let timer: NodeJS.Timeout | undefined;
  const arm = (): void => {
    if (timer) return;
    timer = setTimeout(
      () => {
        timer = undefined;
        if (sweep()) arm();
      },
      Math.max(everyMs, MIN_EVERY_MS),
    );
    timer.unref();
  };
  return arm;
}
