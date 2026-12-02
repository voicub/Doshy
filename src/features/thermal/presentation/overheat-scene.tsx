'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { useOverheat } from '@/features/thermal/application/use-overheat';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { paintLevel } from '@/features/thermal/domain/room-paint.utils';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import WashMesh from './wash-mesh';

/** Colour range of the overheating layer around the limit: five degrees under it to seven over (a room well under the limit is cool, well over it is red). */
export const overheatScale = (limit: number): [number, number] => [limit - 5, limit + 7];

/** Overheating on one level: each room coloured by its estimated indoor temperature at the hour of the slider. Still on every tier: the slider moves it, nothing animates. */
export default function OverheatScene({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const run = useOverheat();
  const hour = useThermalUi((s) => s.ohHour);
  const palette = useThermalUi((s) => s.palette);
  const rooms = useMemo(() => {
    if (!run) return [];
    const values = Object.fromEntries(run.rooms.map((r) => [r.roomId, r.hourly[hour] ?? null]));
    return paintLevel({
      plan,
      levelId,
      values,
      metric: 'temperature',
      range: overheatScale(run.limit),
      palette,
      volume: false,
    });
  }, [plan, levelId, run, hour, palette]);
  return <WashMesh rooms={rooms} volume={false} opacity={opacity} />;
}
