/** In-memory token bucket: `perMinute` takes, refilled continuously. Returns take() -> allowed. */
export function tokenBucket(perMinute: number, now: () => number = Date.now): () => boolean {
  let tokens = perMinute;
  let last = now();
  return () => {
    const t = now();
    tokens = Math.min(perMinute, tokens + ((t - last) * perMinute) / 60000);
    last = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
