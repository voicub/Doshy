'use client';
// The Rooms layer: registers itself in the overlay registry (src/features/time-machine/application/overlay-layer.registry.ts); imported once by
// src/app/_shell/overlay-layers.registry.ts.
import { ThermometerSimpleIcon } from '@phosphor-icons/react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { paletteColor } from '@/features/live/domain/heatmap-palette.utils';
import { fromScale } from '@/features/live/domain/heatmap.utils';
import { useClimatePaint } from '@/features/thermal/application/use-climate-paint';
import { useRoomPicks } from '@/features/thermal/application/use-room-climate';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { entitiesOfMetric, roomPicks } from '@/features/thermal/domain/room-sensors.utils';
import {
  aggregateLabel,
  formatThermal,
  THERMAL_DEFS,
  unitOf,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { registerOverlayLayer } from '@/features/time-machine/application/overlay-layer.registry';
import type { OverlayLegend } from '@/features/time-machine/application/overlay-layer.registry';
import ClimateControls from './climate-controls';
import ClimateScene from './climate-scene';

const STOPS = 5;

function useClimateLegend(): OverlayLegend | null {
  const p = useClimatePaint();
  const [lo, hi] = p.scale;
  const rgb = (t: number) => `rgb(${paletteColor(p.palette, t).join(',')})`;
  const at = (t: number) =>
    p.metric === 'light'
      ? fromScale('light', Math.log1p(lo) + t * (Math.log1p(hi) - Math.log1p(lo)))
      : lo + t * (hi - lo);
  return {
    title: `${THERMAL_DEFS[p.metric].label}${p.range === 'now' ? ', now' : `, ${aggregateLabel(p.agg, p.metric).toLowerCase()} over ${p.range}`}`,
    unit: unitOf(p.metric, p.agg),
    ramp: Array.from({ length: STOPS }, (_, i) => ({
      value: i,
      color: rgb(i / (STOPS - 1)),
      label: formatThermal(p.metric, p.agg, at(i / (STOPS - 1))),
    })),
    note: 'Grey rooms have no sensor or no data. Each colour is the sensor of that room, not a measurement of every corner.',
  };
}

function useHasSensors(): boolean {
  return Object.values(useRoomPicks()).some((r) => Object.keys(r).length > 0);
}

registerOverlayLayer({
  id: 'room-climate',
  label: 'Room climate',
  hint: 'Temperature, humidity, CO2, light, noise, people and power by room, now or over days',
  icon: ThermometerSimpleIcon,
  group: 'analysis',
  Scene: ClimateScene,
  Controls: ClimateControls,
  useLegend: useClimateLegend,
  useAvailable: useHasSensors,
  replayEntities: (plan, states) => {
    const { entityArea, areas } = useAreas.getState();
    const picks = roomPicks(plan, states, { entityArea, areas });
    return entitiesOfMetric(picks, useThermalUi.getState().metric);
  },
});
