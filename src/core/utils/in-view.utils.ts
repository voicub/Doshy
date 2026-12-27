/**
 * `tick` for an embedded card: it does nothing while `el` is out of sight of the TOP page (the dashboard around the card scrolled it away; an observer without a root measures against
 * the top page's viewport, also inside a cross-origin frame), runs once at once when it is back, and never twice within `gapMs`. Reports that arrive while the page is hidden are ignored:
 * startPolling already pauses a hidden page and ticks at once when it is shown again. Without IntersectionObserver the card counts as in sight.
 */
export function gateInView(
  el: Element,
  tick: () => unknown,
  gapMs: number,
): { tick: () => unknown; stop: () => void } {
  let away = false;
  let last = 0;
  const run = (): unknown => {
    last = Date.now();
    return tick();
  };
  const seen =
    typeof IntersectionObserver === 'undefined'
      ? undefined
      : new IntersectionObserver((entries) => {
          if (document.hidden) return;
          const out = !entries[entries.length - 1].isIntersecting;
          if (!out && away) void run();
          away = out;
        });
  seen?.observe(el);
  return {
    tick: () => (away || Date.now() - last < gapMs ? undefined : run()),
    stop: () => seen?.disconnect(),
  };
}
