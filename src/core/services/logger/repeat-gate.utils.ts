// The gate behind every server log line that can repeat: the first occurrence of a key passes, identical ones inside the window are only counted, and the first one after the
// window passes with a note of how many were held back ("(x37 in the last 10 minutes)"). Memory is bounded: at most MAX_KEYS keys, the oldest forgotten first.
const MAX_KEYS = 64;
const MINUTE_MS = 60_000;

/** `null`: hold this one back. A string: write it, followed by that text (empty for a first occurrence). */
export type RepeatGate = (key: string) => string | null;

export function repeatGate(windowMs = 10 * MINUTE_MS, now: () => number = Date.now): RepeatGate {
  const seen = new Map<string, { at: number; held: number }>();
  return (key) => {
    const s = seen.get(key);
    if (!s) {
      if (seen.size >= MAX_KEYS) seen.delete(seen.keys().next().value as string);
      seen.set(key, { at: now(), held: 0 });
      return '';
    }
    s.held++;
    if (now() - s.at < windowMs) return null;
    const note = ` (x${s.held} in the last ${Math.round(windowMs / MINUTE_MS)} minutes)`;
    s.at = now();
    s.held = 0;
    return note;
  };
}
