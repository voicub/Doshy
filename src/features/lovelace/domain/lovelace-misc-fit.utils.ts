// Fitting things into boxes: the biggest font size that lets a text fit, and how many columns of a given minimum width fit a row. Pure, no measuring: text width is estimated
// from the character count, which is right for numbers and short labels (the use here) and errs slightly small for wide capitals.

export type FitOptions = {
  min?: number;
  max?: number;
  /** average glyph width as a fraction of the font size */ ratio?: number;
  /** line height as a fraction of the font size */ line?: number;
};

const AVG_GLYPH = 0.58;

/** The largest font size in px, between `min` and `max`, at which `text` fits `boxW` by `boxH` on one line. Empty text or a box with no room gives `min`. */
export function fitFontSize(text: string, boxW: number, boxH: number, o: FitOptions = {}): number {
  const min = o.min ?? 10;
  const max = Math.max(min, o.max ?? 64);
  const chars = Array.from(text).length;
  if (!chars || !(boxW > 0) || !(boxH > 0)) return min;
  const byWidth = boxW / (chars * (o.ratio ?? AVG_GLYPH));
  const byHeight = boxH / (o.line ?? 1.1);
  return Math.round(Math.min(max, Math.max(min, Math.min(byWidth, byHeight))) * 10) / 10;
}

/** Columns and the width of one tile: `fixed` columns, or as many as fit when it is 0 or missing. At least one column; tiles share the row width evenly. */
export function gridColumns(
  width: number,
  gap: number,
  minTile: number,
  fixed?: number,
): { cols: number; tileW: number } {
  const w = Math.max(0, width);
  const cols =
    fixed && fixed > 0
      ? Math.floor(fixed)
      : Math.max(1, Math.floor((w + gap) / (Math.max(20, minTile) + gap)));
  return { cols, tileW: Math.max(0, (w - gap * (cols - 1)) / cols) };
}
