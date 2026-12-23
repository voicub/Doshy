import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { sparkGeometry } from '@/features/lovelace/domain/lovelace-gauge-trend.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { downsample } from '@/features/lovelace/domain/lovelace-series.utils';
import { sparkSvg } from '@/features/lovelace/presentation/gauge-spark.runtime';

const HEIGHT = 48;
const PAD_PX = 12;

/** The area graph of the stat variant for a card `cardWidth` px wide, or '' when there are fewer than two points. */
export function trendMarkup(
  ctx: CardContext,
  uid: string,
  pts: readonly SeriesPoint[],
  cardWidth: number,
): string {
  if (pts.length < 2) return '';
  const w = Math.max(120, Math.round((cardWidth || 360) - 2 * PAD_PX));
  const geo = sparkGeometry(downsample(pts, w), w, HEIGHT, { mode: 'area', smooth: true, pad: 3 });
  return sparkSvg(ctx, {
    geo,
    w,
    h: HEIGHT,
    mode: 'area',
    color: 'var(--tone)',
    uid,
    key: 'trend',
    showLast: false,
    showMinMax: false,
    fmt: (v) => `${Math.round(v)} %`,
  });
}
