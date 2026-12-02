'use client';
// The heat leak layer: registers itself in the overlay registry; imported once by src/app/_shell/overlay-layers.registry.ts.
import { WindIcon } from '@phosphor-icons/react';
import { useStore } from '@/features/plans/application/plans.store';
import { useLeaks } from '@/features/thermal/application/use-leaks';
import { leakOpenings } from '@/features/thermal/domain/leak.utils';
import { registerOverlayLayer } from '@/features/time-machine/application/overlay-layer.registry';
import type { OverlayLegend } from '@/features/time-machine/application/overlay-layer.registry';
import LeaksControls from './leaks-controls';
import LeaksScene from './leaks-scene';

function useLeaksLegend(): OverlayLegend | null {
  const { leaks } = useLeaks();
  const total = leaks.reduce((s, l) => s + l.watts, 0);
  return {
    title: 'Heat leaking out',
    items: [
      { label: 'Open window or door', color: 'rgb(255 90 30)' },
      { label: 'Room losing heat', color: 'rgb(240 120 50)' },
    ],
    note: leaks.length
      ? `About ${total >= 1000 ? `${(total / 1000).toFixed(1)} kW` : `${Math.round(total)} W`} in all (estimated). Arrows only illustrate the draught.`
      : 'Nothing is open right now.',
  };
}

const useHasOpenings = (): boolean => useStore((s) => leakOpenings(s.plan).length > 0);

registerOverlayLayer({
  id: 'heat-leaks',
  label: 'Heat leaks',
  hint: 'Open windows and doors, and the heat they let out',
  icon: WindIcon,
  group: 'infrastructure',
  Scene: LeaksScene,
  Controls: LeaksControls,
  useLegend: useLeaksLegend,
  useAvailable: useHasOpenings,
});
