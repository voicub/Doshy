import type { Mood } from '@/features/mobile/domain/mobile-view.utils';
import type { ForecastRow } from '@/features/weather/domain/weather-forecast.model';

export const WEEK_DAYS = 7;

export type Pt = { x: number; y: number };

/** A smooth curve through the points: cubic segments with horizontal tangents at every point, so it never overshoots a high or a low. */
export function smoothPath(pts: Pt[]): string {
  if (!pts.length) return '';
  const f = (n: number) => Math.round(n * 10) / 10;
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += `C${f(mx)} ${f(a.y)} ${f(mx)} ${f(b.y)} ${f(b.x)} ${f(b.y)}`;
  }
  return d;
}

export type WeekDay = {
  row: ForecastRow;
  x: number;
  hi: Pt | null;
  lo: Pt | null;
};
export type Week = {
  days: WeekDay[];
  hiPath: string;
  loPath: string;
  /** The high curve closed down to the baseline, for the gradient fill. */
  hiArea: string;
  min: number;
  max: number;
  base: number;
};

/**
 * Lays a week out in a `w` x `h` box with `padX` / `padY` inside it. Each day sits in the middle of its own column (so day names line up under it); temperatures are
 * scaled over the whole week's range. Days that do not report a high (or a low) have no dot there and the curve skips over them.
 */
export function weekLayout(rows: ForecastRow[], w: number, h: number, padX = 0, padY = 0): Week {
  const list = rows.slice(0, WEEK_DAYS);
  const temps = list
    .flatMap((r) => [r.temperature, r.templow])
    .filter((t): t is number => t !== null);
  const min = temps.length ? Math.min(...temps) : 0;
  const max = temps.length ? Math.max(...temps) : 0;
  const span = max - min || 1;
  const col = (w - padX * 2) / Math.max(1, list.length);
  const base = h - padY;
  const y = (t: number) => padY + (1 - (t - min) / span) * (h - padY * 2);
  const days = list.map((row, i): WeekDay => {
    const x = padX + col * (i + 0.5);
    return {
      row,
      x,
      hi: row.temperature !== null ? { x, y: y(row.temperature) } : null,
      lo: row.templow !== null ? { x, y: y(row.templow) } : null,
    };
  });
  const his = days.flatMap((d) => (d.hi ? [d.hi] : []));
  const hiPath = smoothPath(his);
  const hiArea = his.length
    ? `${hiPath}L${his[his.length - 1].x} ${base}L${his[0].x} ${base}Z`
    : '';
  return {
    days,
    hiPath,
    loPath: smoothPath(days.flatMap((d) => (d.lo ? [d.lo] : []))),
    hiArea,
    min,
    max,
    base,
  };
}

/** The orb's colours per sky: deep tones, so white text on any of them keeps contrast (large text 3:1 at the lightest, `hi`); `glow` is the halo around it. */
export type OrbPalette = { hi: string; mid: string; lo: string; glow: string };
const ORBS: Record<Mood, OrbPalette> = {
  clear: { hi: '#d97706', mid: '#b45309', lo: '#7c2d12', glow: '#f59e0b' },
  night: { hi: '#4f46e5', mid: '#3730a3', lo: '#1e1b4b', glow: '#818cf8' },
  cloud: { hi: '#64748b', mid: '#475569', lo: '#1e293b', glow: '#94a3b8' },
  rain: { hi: '#0e7490', mid: '#155e75', lo: '#082f49', glow: '#22d3ee' },
  snow: { hi: '#5b7fa8', mid: '#3f5f88', lo: '#1e3350', glow: '#bae6fd' },
  storm: { hi: '#6d28d9', mid: '#4c1d95', lo: '#1e1038', glow: '#a78bfa' },
  fog: { hi: '#78716c', mid: '#57534e', lo: '#292524', glow: '#d6d3d1' },
  wind: { hi: '#0f766e', mid: '#115e59', lo: '#042f2e', glow: '#5eead4' },
};
export const orbPalette = (mood: Mood): OrbPalette => ORBS[mood];
