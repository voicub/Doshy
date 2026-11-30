// The liquid of a tank gauge: a wave that loops when it is slid one wavelength sideways, and the level offset. Pure.

const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * A closed wave path from x = 0 to at least `width` (plus one wavelength so a slide of exactly `wavelength` loops), the surface at `top`, filled down to `bottom`. Each half
 * wavelength is one quadratic curve whose control point sits at twice the amplitude (the curve peaks at the amplitude). Zero amplitude gives a flat surface.
 */
export function wavePath(
  width: number,
  top: number,
  bottom: number,
  amplitude: number,
  wavelength: number,
): string {
  const w = Math.max(1, width);
  const wl = Math.max(4, wavelength);
  const half = wl / 2;
  const n = Math.ceil((w + wl) / half);
  let d = `M0 ${round(top)}`;
  for (let i = 0; i < n; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    d += `Q${round(i * half + half / 2)} ${round(top + dir * 2 * amplitude)} ${round((i + 1) * half)} ${round(top)}`;
  }
  return `${d}L${round(n * half)} ${round(bottom)}L0 ${round(bottom)}Z`;
}

/** How far down from the full position the liquid sits for a level (0..1) in a container `height` tall. */
export const levelOffset = (fraction: number, height: number): number =>
  round((1 - Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0))) * height);
