// The chart of "why was it cold": the room's temperature curve with the outdoor temperature and the setpoint, and bands behind it for when the heating ran and when a
// window was open, as plain numbers and SVG path text (the panel only draws them). Pure.
import { fmtClock, type Interval, type Series } from '@/features/live/domain/stats.utils';
import { valueAt } from './series-math.utils';

export type ChartLine = { id: 'temp' | 'outdoor' | 'setpoint'; d: string };
export type ChartBand = { kind: 'window' | 'heating'; x: number; w: number };
export type WhyChart = {
  lines: ChartLine[];
  bands: ChartBand[];
  /** x of the asked moment. */
  cursorX: number;
  yTicks: { y: number; label: string }[];
  xTicks: { x: number; label: string }[];
  /** The value range the y axis covers, degrees. */
  low: number;
  high: number;
};

export type WhyChartArgs = {
  from: number;
  to: number;
  at: number;
  temp?: Series;
  outdoor?: Series;
  setpoint?: Series;
  heating: readonly Interval[];
  windows: readonly Interval[];
  width: number;
  height: number;
  /** How long a reading may hold before the line breaks (ms). */
  hold: number;
};

const STEPS = 120;
const f = (n: number) => Math.round(n * 10) / 10;

function bands(
  kind: ChartBand['kind'],
  iv: readonly Interval[],
  from: number,
  to: number,
  x: (t: number) => number,
): ChartBand[] {
  return iv
    .filter((i) => i.end > from && i.start < to)
    .map((i) => ({
      kind,
      x: x(Math.max(i.start, from)),
      w: Math.max(1, x(Math.min(i.end, to)) - x(Math.max(i.start, from))),
    }));
}

export function whyChart(a: WhyChartArgs): WhyChart {
  const span = Math.max(1, a.to - a.from);
  const x = (t: number) => f(((t - a.from) / span) * a.width);
  const times = Array.from({ length: STEPS + 1 }, (_, i) => a.from + (span * i) / STEPS);
  const samples = (s: Series | undefined) => (s ? times.map((t) => valueAt(s, t, a.hold)) : []);
  const raw = { temp: samples(a.temp), outdoor: samples(a.outdoor), setpoint: samples(a.setpoint) };
  const all = Object.values(raw)
    .flat()
    .filter((v): v is number => v !== undefined);
  let low = all.length ? Math.floor(Math.min(...all)) : 0;
  let high = all.length ? Math.ceil(Math.max(...all)) : 1;
  if (high - low < 4) {
    high += 2;
    low -= 2;
  }
  const y = (v: number) => f(a.height - ((v - low) / (high - low)) * a.height);
  const path = (vs: (number | undefined)[]) => {
    let d = '';
    let pen = false;
    vs.forEach((v, i) => {
      if (v === undefined) pen = false;
      else {
        d += `${pen ? 'L' : 'M'}${x(times[i])} ${y(v)}`;
        pen = true;
      }
    });
    return d;
  };
  const lines: ChartLine[] = (['temp', 'outdoor', 'setpoint'] as const)
    .map((id) => ({ id, d: path(raw[id]) }))
    .filter((l) => l.d);
  const ticks = 4;
  return {
    lines,
    bands: [
      ...bands('heating', a.heating, a.from, a.to, x),
      ...bands('window', a.windows, a.from, a.to, x),
    ],
    cursorX: x(Math.min(a.to, Math.max(a.from, a.at))),
    yTicks: Array.from({ length: ticks + 1 }, (_, i) => {
      const v = low + ((high - low) * i) / ticks;
      return { y: y(v), label: `${Math.round(v)}` };
    }),
    xTicks: [0, 0.25, 0.5, 0.75, 1].map((p) => ({
      x: x(a.from + span * p),
      label: fmtClock(a.from + span * p),
    })),
    low,
    high,
  };
}
