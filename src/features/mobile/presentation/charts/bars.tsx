/** One series as bars: a single path of rectangles from `bottoms` to `tops` (pixel rows), `width` wide, centred on `centres`. One element per series, not one per bar. */
export function barsPath(
  centres: readonly number[],
  width: number,
  tops: readonly number[],
  bottoms: readonly number[],
): string {
  const w = Math.max(1, width);
  return centres
    .map((c, i) =>
      Math.abs(tops[i] - bottoms[i]) < 0.5
        ? ''
        : `M${Math.round((c - w / 2) * 10) / 10} ${Math.round(bottoms[i] * 10) / 10}V${Math.round(tops[i] * 10) / 10}h${Math.round(w * 10) / 10}V${Math.round(bottoms[i] * 10) / 10}Z`,
    )
    .join('');
}

/** The bars of one series; they grow up from the baseline (a transform, see mobileCharts.css) when motion is on. */
export default function Bars({ d, color, draw }: { d: string; color: string; draw: boolean }) {
  return d ? <path className={draw ? 'mvc-bars mvc-grow' : 'mvc-bars'} d={d} fill={color} /> : null;
}
