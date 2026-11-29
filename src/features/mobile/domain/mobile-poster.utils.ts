// The poster tiles of the Scenes card and its swipe carousel (docs/mobile.md): every scene gets its own gradient, always dark enough for white text. Pure.

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** The same name always gives the same hue (0..359), so a scene keeps its colour between visits. */
export const posterHue = (name: string): number => hash(name.trim().toLowerCase()) % 360;

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** hsl (h 0..360, s and l 0..1) to sRGB bytes. */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** WCAG contrast of white text on this hsl colour. */
export function whiteContrast(h: number, s: number, l: number): number {
  const [r, g, b] = hslToRgb(h, s, l).map((v) => lin(v / 255));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** The lightest lightness (stepping down from `from`) at which white text still reads at `ratio` or better. */
function darkEnough(h: number, s: number, from: number, ratio: number): number {
  let l = from;
  while (l > 0.08 && whiteContrast(h, s, l) < ratio) l -= 0.02;
  return Math.round(l * 100) / 100;
}

export type Poster = { from: string; to: string; hue: number };

/** Two stops of a diagonal gradient for a scene: white text on both reads at 4.5:1 or better (AA). */
export function posterColors(name: string): Poster {
  const hue = posterHue(name);
  const s = 0.72;
  const fromL = darkEnough(hue, s, 0.42, 4.6);
  const toH = (hue + 38) % 360;
  const toL = darkEnough(toH, s, 0.3, 4.6);
  const css = (h: number, l: number) => `hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
  return { from: css(hue, fromL), to: css(toH, toL), hue };
}

/** Which slide of a snap scroller is in front: the one whose left edge is nearest the scroll position. */
export function snapIndex(
  scrollLeft: number,
  slideWidth: number,
  gap: number,
  count: number,
): number {
  if (count <= 0 || !(slideWidth > 0) || !Number.isFinite(scrollLeft)) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / (slideWidth + Math.max(0, gap)))));
}
