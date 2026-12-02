'use client';
// The overheating layer (which rooms get too warm from the sun): registers itself in the overlay registry; imported once by src/app/_shell/overlay-layers.registry.ts.
import { SunHorizonIcon } from '@phosphor-icons/react';
import { paletteColor } from '@/features/live/domain/heatmap-palette.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useOverheat } from '@/features/thermal/application/use-overheat';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { registerOverlayLayer } from '@/features/time-machine/application/overlay-layer.registry';
import type { OverlayLegend } from '@/features/time-machine/application/overlay-layer.registry';
import OverheatControls from './overheat-controls';
import OverheatScene, { overheatScale } from './overheat-scene';

const STOPS = 5;

function useOverheatLegend(): OverlayLegend | null {
  const run = useOverheat();
  const hour = useThermalUi((s) => s.ohHour);
  const palette = useThermalUi((s) => s.palette);
  const limit = run?.limit ?? 26;
  const [lo, hi] = overheatScale(limit);
  return {
    title: `Estimated indoor temperature at ${String(hour).padStart(2, '0')}:00`,
    unit: '°C',
    ramp: Array.from({ length: STOPS }, (_, i) => ({
      value: i,
      color: `rgb(${paletteColor(palette, i / (STOPS - 1)).join(',')})`,
      label: `${Math.round(lo + ((hi - lo) * i) / (STOPS - 1))}`,
    })),
    note: `An estimate from the sun through your windows and the weather: rooms above ${limit} °C count as too warm.`,
  };
}

const useHasWindows = (): boolean =>
  useStore((s) => s.plan.openings.some((o) => o.type === 'window'));

registerOverlayLayer({
  id: 'overheating',
  label: 'Overheating',
  hint: 'Which rooms get too warm from the sun, hour by hour',
  icon: SunHorizonIcon,
  group: 'analysis',
  Scene: OverheatScene,
  Controls: OverheatControls,
  useLegend: useOverheatLegend,
  useAvailable: useHasWindows,
});
