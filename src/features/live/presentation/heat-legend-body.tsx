'use client';
import { useMemo } from 'react';
import {
  effectivePalette,
  formatEnd,
  formatHeat,
  METRICS,
  type HeatMetric,
} from '@/features/live/domain/heatmap.utils';
import {
  analyseHeat,
  roomExtremes,
  type RoomStat,
} from '@/features/live/domain/heatmap-field.utils';
import {
  PALETTES,
  PALETTE_LABEL,
  paletteGradient,
} from '@/features/live/domain/heatmap-palette.utils';
import { useHeatMap } from '@/features/live/application/heatmap.store';
import { isLite, useQuality } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useLiveRooms } from '@/features/live/application/live.store';
import type { LegendChipData } from '@/features/time-machine/domain/overlay-legend.utils';
import Segmented from '@/core/components/ui/segmented';
import './heat-legend-body.css';

const QUESTION: Record<HeatMetric, string> = {
  temperature: 'Where is it cold?',
  humidity: 'Where is it dry or damp?',
  co2: 'Where is the air stale?',
  light: 'Where is it dark?',
  noise: 'Where is it quiet?',
};

/** What the heat map on the floors says: the numbers at the ends of its colour bar and the rooms at the extremes. The same call (and the same cache) as the scene draws from. */
function useHeatReading(metric: HeatMetric) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const live = useLiveRooms();
  const lite = useQuality((s) => isLite(s.tier));
  const palette = effectivePalette(
    metric,
    useHeatMap((s) => s.palette),
  );
  const a = useMemo(
    () => analyseHeat(plan, states, metric, lite, live),
    [plan, states, metric, lite, live],
  );
  return { a, palette };
}

/** The short key next to the Layers pill: the map's name, its colour bar and the two numbers at its ends. */
export function useHeatLegendChip(metric: HeatMetric): LegendChipData {
  const { a, palette } = useHeatReading(metric);
  const title = METRICS[metric].label;
  if (a.count === 0) return { title, hint: 'no sensors yet' };
  return {
    title,
    gradient: paletteGradient(palette),
    low: formatEnd(metric, a.range[0], a.fahrenheit),
    high: formatEnd(metric, a.range[1], a.fahrenheit),
  };
}

/** The full key inside the Layers sheet, under the map that is on: the colour bar, the coldest and hottest rooms, and what a striped room means. */
export function HeatLegendBody({ metric }: { metric: HeatMetric }) {
  const { a, palette } = useHeatReading(metric);
  const { low, high } = useMemo(() => roomExtremes(a.rooms), [a.rooms]);
  const def = METRICS[metric];
  const words = metric === 'temperature' ? ['Coldest', 'Hottest'] : ['Lowest', 'Highest'];
  const list = (rs: RoomStat[]) =>
    rs.map((r) => `${r.name} ${formatHeat(metric, r.mean as number, a.fahrenheit)}`).join(', ');
  const only = low.length + high.length === 1 ? [...low, ...high][0] : undefined;
  if (a.count === 0)
    return (
      <p className="hlb-text">
        No {def.noun} yet. Add one to a room or a piece of furniture in Link mode.
      </p>
    );
  return (
    <div className="hlb" role="group" aria-label={`${def.label} colours`}>
      <div className="hlb-scale">
        <span className="hlb-end">{formatEnd(metric, a.range[0], a.fahrenheit)}</span>
        <div
          className="hlb-bar"
          style={{ background: paletteGradient(palette) }}
          role="img"
          aria-label={`From ${formatEnd(metric, a.range[0], a.fahrenheit)} to ${formatEnd(metric, a.range[1], a.fahrenheit)}`}
        />
        <span className="hlb-end">{formatEnd(metric, a.range[1], a.fahrenheit)}</span>
      </div>
      {(low.length > 0 || high.length > 0) && (
        <div className="hlb-hint">
          <span className="hlb-q">{QUESTION[metric]}</span>
          {only ? (
            <p className="hlb-text">
              Only {only.name} has a sensor: {formatHeat(metric, only.mean as number, a.fahrenheit)}
              .
            </p>
          ) : (
            <>
              <p className="hlb-text">
                {words[0]}: {list(low)}
              </p>
              <p className="hlb-text">
                {words[1]}: {list(high)}
              </p>
            </>
          )}
        </div>
      )}
      {a.rooms.some((r) => r.estimated) && (
        <p className="hlb-key">
          <i className="hlb-hatch" aria-hidden />
          Striped: no sensor in that room, its colour is a guess from the rooms around it.
        </p>
      )}
    </div>
  );
}

/** The colour scheme choice of the heat map: the heat map's Options. */
export function HeatColours({ metric }: { metric: HeatMetric }) {
  const { palette } = useHeatReading(metric);
  const setPalette = useHeatMap((s) => s.setPalette);
  return (
    <Segmented
      className="hlb-seg"
      label="Colour scheme"
      value={palette}
      options={PALETTES.filter((p) => p !== 'diverging' || metric === 'temperature')}
      onChange={setPalette}
      format={(p) => PALETTE_LABEL[p]}
    />
  );
}
