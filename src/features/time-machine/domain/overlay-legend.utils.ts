// The colour key of an overlay layer in the two sizes the Layers UI draws: the full legend of the sheet and the one-line chip next to the Layers pill. Pure.

type Stop = { value: number; color: string; label?: string };

/** A CSS gradient left to right through the stops, evenly spaced; undefined without stops. */
export function rampGradient(ramp: readonly Stop[] | undefined): string | undefined {
  if (!ramp?.length) return undefined;
  const last = Math.max(1, ramp.length - 1);
  return `linear-gradient(90deg, ${ramp.map((s, i) => `${s.color} ${Math.round((i / last) * 100)}%`).join(', ')})`;
}

const textOf = (s: Stop): string => s.label ?? String(s.value);

/** The words at the two ends of a ramp ("-90" and "-45"); undefined without a ramp. */
export function rampEnds(
  ramp: readonly Stop[] | undefined,
): { low: string; high: string } | undefined {
  if (!ramp?.length) return undefined;
  return { low: textOf(ramp[0]), high: textOf(ramp[ramp.length - 1]) };
}

/** A title with its unit: "Wi-Fi 5 GHz (dBm)". */
export const legendTitle = (l: { title: string; unit?: string }): string =>
  l.unit ? `${l.title} (${l.unit})` : l.title;

type Swatch = { label: string; color: string };
export type LegendChipData = {
  title: string;
  gradient?: string;
  low?: string;
  high?: string;
  swatches?: Swatch[];
  /** A few words in place of the colours ("no sensors yet"). */
  hint?: string;
};

/** The short form of a legend for the chip next to the Layers pill: the title, and the ramp with its two ends or up to three swatches. */
export function legendChip(legend: {
  title: string;
  unit?: string;
  ramp?: readonly Stop[];
  items?: readonly Swatch[];
}): LegendChipData {
  const ends = rampEnds(legend.ramp);
  return {
    title: legendTitle(legend),
    gradient: rampGradient(legend.ramp),
    low: ends?.low,
    high: ends?.high,
    swatches: legend.ramp?.length ? undefined : legend.items?.slice(0, 3),
  };
}
