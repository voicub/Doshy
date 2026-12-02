'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, MeshBasicMaterial } from 'three';
import { heatGroups } from '@/features/live/domain/heatmap.utils';
import { levelIdOf, onLevel } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useLeaks } from '@/features/thermal/application/use-leaks';
import { arrowGeometry } from '@/features/thermal/domain/arrow-geometry.utils';
import type { WashRoom } from '@/features/thermal/domain/wash-geometry.utils';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import WashMesh from './wash-mesh';

/** The tint of a leaking room: pale orange for a little heat, deep red-orange for a lot (3 kW and more). */
const tint = (watts: number): [number, number, number] => {
  const t = Math.min(1, watts / 3000);
  return [Math.round(255 - 25 * t), Math.round(176 - 120 * t), Math.round(70 - 40 * t)];
};
const OPEN: [number, number, number] = [255, 90, 30];
const ARROW_COLOR = '#ff8a3d'; // a physical colour (heat), not a HUD one

function Arrows({
  arrows,
  opacity,
}: {
  arrows: { from: { x: number; y: number }; to: { x: number; y: number } }[];
  opacity: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => {
    const b = arrowGeometry(arrows);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(b.positions, 3));
    g.setIndex(new BufferAttribute(b.index, 1));
    return g;
  }, [arrows]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: ARROW_COLOR,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    material.opacity = opacity;
    invalidate();
  }, [material, opacity, geometry, invalidate]);
  if (!arrows.length) return null;
  return <mesh geometry={geometry} material={material} renderOrder={4} raycast={() => null} />;
}

/**
 * Heat leaks on one level: rooms with an open window or door tinted by the estimated loss, the open openings marked, and a few draught arrows pointing into the room.
 * The arrows only illustrate that cold air comes in; they are not a simulation. Still on every tier: nothing animates.
 */
export default function LeaksScene({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const { leaks, arrows } = useLeaks();
  const { rooms, marks, mine } = useMemo(() => {
    const here = new Set(plan.rooms.filter((r) => levelIdOf(plan, r) === levelId).map((r) => r.id));
    const mineLeaks = leaks.filter((l) => here.has(l.roomId));
    const groups = heatGroups(onLevel(plan, levelId).rooms);
    const washed: WashRoom[] = groups.flatMap((g) => {
      const l = mineLeaks.find((x) => x.roomId === g.room.id);
      return l ? [{ rects: g.rects, bottom: tint(l.watts), top: tint(l.watts), height: 2.5 }] : [];
    });
    const spots: WashRoom[] = mineLeaks.flatMap((l) =>
      l.openings.map((o) => ({
        rects: [{ x: o.x - 0.22, y: o.y - 0.22, w: 0.44, h: 0.44 }],
        bottom: OPEN,
        top: OPEN,
        height: 2.5,
      })),
    );
    return { rooms: washed, marks: spots, mine: new Set(mineLeaks.map((l) => l.roomId)) };
  }, [plan, leaks, levelId]);
  const myArrows = useMemo(() => arrows.filter((a) => mine.has(a.roomId)), [arrows, mine]);
  return (
    <>
      <WashMesh rooms={rooms} volume={false} opacity={opacity * 0.55} order={3} />
      <WashMesh rooms={marks} volume={false} opacity={opacity} order={4} />
      <Arrows arrows={myArrows} opacity={opacity} />
    </>
  );
}
