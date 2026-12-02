'use client';
import { useMemo } from 'react';
import type { PaletteName } from '@/features/live/domain/heatmap-palette.utils';
import { legendRange } from '@/features/thermal/domain/thermal-metrics.utils';
import { useRoomClimate, type RoomClimate } from './use-room-climate';
import { useThermalUi } from './thermal-ui.store';

export type ClimatePaint = RoomClimate & {
  /** One number per room, null where there is none. */
  numbers: Record<string, number | null>;
  /** Colour range [low, high] for what is shown. */
  scale: [number, number];
  palette: PaletteName;
};

/** The room values with their colour range and palette: what the wash, the legend and the controls all read. */
export function useClimatePaint(): ClimatePaint {
  const climate = useRoomClimate();
  const palette = useThermalUi((s) => s.palette);
  const numbers = useMemo(
    () => Object.fromEntries(Object.entries(climate.values).map(([id, v]) => [id, v.value])),
    [climate.values],
  );
  const { metric, agg } = climate;
  const scale = useMemo(
    () =>
      legendRange(
        metric,
        agg,
        Object.values(numbers).filter((v): v is number => v !== null),
      ),
    [metric, agg, numbers],
  );
  return { ...climate, numbers, scale, palette };
}
