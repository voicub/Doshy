/** Fixed-window counter: `hit()` is false once more than `max` calls landed in the current window. */
export function windowLimiter(max: number, windowMs: number): (now?: number) => boolean {
  let start = 0;
  let n = 0;
  return (now = Date.now()) => {
    if (now - start >= windowMs) {
      start = now;
      n = 0;
    }
    return ++n <= max;
  };
}
