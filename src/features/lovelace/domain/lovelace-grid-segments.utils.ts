import type { Win } from '@/features/lovelace/domain/lovelace-grid-window.utils';
import type { Segment } from '@/features/lovelace/domain/lovelace-series.utils';

// The segments of a timeline lane: folding blips, capping long histories, clipping to the window, keeping the current state live. Pure.

/** No lane draws more than one segment per this many px, nor more than MAX_SEGMENTS. */
export const MIN_SEGMENT_PX = 1.5;
export const MAX_SEGMENTS = 400;

/** Segments with those shorter than `minMs` folded into the one before (a blip of another state is ignored), or into the next when it comes first. The last segment (the state right now) always stays. */
export function mergeShort(segs: readonly Segment[], minMs: number): Segment[] {
  if (segs.length < 2 || !(minMs > 0)) return segs.map((s) => ({ ...s }));
  const out: Segment[] = [];
  let carry: number | null = null;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const prev = out[out.length - 1];
    if (s.end - s.start < minMs && i < segs.length - 1) {
      if (prev) prev.end = s.end;
      else if (carry === null) carry = s.start;
      continue;
    }
    const start: number = carry ?? s.start;
    carry = null;
    if (prev && prev.state === s.state) prev.end = s.end;
    else out.push({ start, end: s.end, state: s.state });
  }
  return out;
}

/** At most `max` segments: time is cut into `max` equal bins, each bin shows the state that lasted longest inside it, neighbouring bins of one state join. Segments under the cap are returned as they are. */
export function capSegments(segs: readonly Segment[], max: number): Segment[] {
  if (segs.length <= max || max < 1) return segs.map((s) => ({ ...s }));
  const from = segs[0].start;
  const to = segs[segs.length - 1].end;
  const bin = (to - from) / max;
  const out: Segment[] = [];
  let at = 0;
  for (let b = 0; b < max; b++) {
    const lo = from + b * bin;
    const hi = b === max - 1 ? to : lo + bin;
    const lasted = new Map<string, number>();
    while (at < segs.length && segs[at].end <= lo) at++;
    for (let i = at; i < segs.length && segs[i].start < hi; i++)
      lasted.set(
        segs[i].state,
        (lasted.get(segs[i].state) ?? 0) + Math.min(hi, segs[i].end) - Math.max(lo, segs[i].start),
      );
    let best = '';
    let most = -1;
    for (const [state, ms] of lasted)
      if (ms > most) {
        best = state;
        most = ms;
      }
    if (most < 0) continue;
    const prev = out[out.length - 1];
    if (prev && prev.state === best && prev.end >= lo) prev.end = hi;
    else out.push({ start: lo, end: hi, state: best });
  }
  return out;
}

/** The part of time ordered segments inside `[from, to]`, cut at the edges (binary search for the first one). */
export function clipSegments(segs: readonly Segment[], from: number, to: number): Segment[] {
  let lo = 0;
  let hi = segs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].end <= from) lo = mid + 1;
    else hi = mid;
  }
  const out: Segment[] = [];
  for (let i = lo; i < segs.length && segs[i].start < to; i++)
    out.push({
      start: Math.max(segs[i].start, from),
      end: Math.min(segs[i].end, to),
      state: segs[i].state,
    });
  return out;
}

export type LiveState = { state: string; changedAt: number | null };

/** The history as it is now: the last segment runs to `now`, and when the entity's current state is not the last one in the history (it changed after the history was read) a segment for it starts when it changed. With no history at all the current state fills from when it began. */
export function liveSegments(
  segs: readonly Segment[],
  live: LiveState | undefined,
  now: number,
  from: number,
): Segment[] {
  const out = segs.map((s) => ({ ...s }));
  const last = out[out.length - 1];
  if (!live) {
    if (last) last.end = Math.max(last.end, now);
    return out;
  }
  const began =
    live.changedAt === null || !Number.isFinite(live.changedAt)
      ? null
      : Math.min(now, live.changedAt);
  if (!last)
    return began !== null && began < now
      ? [{ start: Math.max(from, began), end: now, state: live.state }]
      : [];
  if (last.state === live.state) {
    last.end = Math.max(last.end, now);
    return out;
  }
  const at = Math.max(last.start, began ?? last.end);
  if (at >= now) return out;
  last.end = at;
  if (last.end <= last.start) out.pop();
  out.push({ start: at, end: now, state: live.state });
  return out;
}

/** A rectangle of a lane in percent of the window. */
export type SegmentRect = { seg: Segment; x: number; w: number };

/** The segments of a lane to draw in `win` for a plot `widthPx` wide: clipped, blips under `mergeBelowMs` folded away, and no more than one segment per MIN_SEGMENT_PX (and MAX_SEGMENTS). Brief blips of a few pixels stay: the card draws them at least a pixel wide. */
export function laneRects(
  segs: readonly Segment[],
  win: Win,
  widthPx: number,
  mergeBelowMs: number,
): SegmentRect[] {
  const span = win.to - win.from;
  if (!(span > 0)) return [];
  const cap = Math.min(MAX_SEGMENTS, Math.max(20, Math.floor(widthPx / MIN_SEGMENT_PX)));
  const merged = capSegments(mergeShort(clipSegments(segs, win.from, win.to), mergeBelowMs), cap);
  return merged.map((seg) => ({
    seg,
    x: ((seg.start - win.from) / span) * 100,
    w: ((seg.end - seg.start) / span) * 100,
  }));
}

export type LegendState = { state: string; ms: number };

/** The states present in the lanes, the longest lasting first. */
export function statesPresent(lanes: readonly (readonly Segment[])[]): LegendState[] {
  const total = new Map<string, number>();
  for (const lane of lanes)
    for (const s of lane) total.set(s.state, (total.get(s.state) ?? 0) + (s.end - s.start));
  return [...total].map(([state, ms]) => ({ state, ms })).sort((a, b) => b.ms - a.ms);
}
