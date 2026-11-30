// The choices of the gauge card, shared by its spec and its element.
export const GAUGE_STYLES = [
  'radial',
  'speedometer',
  'half',
  'linear',
  'rings',
  'thermometer',
  'tank',
] as const;
export type GaugeStyle = (typeof GAUGE_STYLES)[number];
export const COLOR_MODES = ['solid', 'zone', 'segments', 'gradient'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export const EXTREMES = ['none', 'day', 'week', 'month'] as const;
export type ExtremesPeriod = (typeof EXTREMES)[number];
