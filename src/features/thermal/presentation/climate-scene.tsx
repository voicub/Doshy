'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { useClimatePaint } from '@/features/thermal/application/use-climate-paint';
import { paintLevel } from '@/features/thermal/domain/room-paint.utils';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import WashMesh from './wash-mesh';

/**
 * The Rooms layer on one level. Eco, Light and reduced motion (static): one flat colour per room. Balanced (calm): the same wash, a little softer. Detailed and Ultra (full):
 * a soft volume through the room, warmer at the ceiling than at the floor, the two meeting at the slab between stacked rooms. None of them animates.
 */
export default function ClimateScene({ levelId, opacity, mode }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const paint = useClimatePaint();
  const volume = mode === 'full';
  const rooms = useMemo(
    () =>
      paintLevel({
        plan,
        levelId,
        values: paint.numbers,
        metric: paint.metric,
        range: paint.scale,
        palette: paint.palette,
        volume,
      }),
    [plan, levelId, paint.numbers, paint.metric, paint.scale, paint.palette, volume],
  );
  return (
    <WashMesh rooms={rooms} volume={volume} opacity={mode === 'calm' ? opacity * 0.8 : opacity} />
  );
}
