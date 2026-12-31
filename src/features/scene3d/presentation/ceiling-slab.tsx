'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { useExploded, useExplodedActive } from '@/core/lib/exploded.store';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import { levelsOf, onLevel, sortedLevels } from '@/features/plans/domain/levels.utils';
import { roofOf } from '@/features/plans/domain/roof.utils';
import { isOpenAir } from '@/features/plans/domain/stairs.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { explodedLive } from '@/features/scene3d/domain/exploded.runtime';
import { modeFor } from '@/features/scene3d/domain/exploded.utils';
import BoxInstances, { type BoxSpec } from './box-instances';

const THICK = 0.12; // m
const OVERHANG = 0.1; // m past the room rectangles: the walls' outer face
const PLASTER = '#e6e2d9';
const GROW = 8; // the slab grows from nothing while the first 12 % of the explosion happens, so it does not pop in over the rooms

/**
 * The ceiling of the top storey, drawn only in Layers mode and only when the house has no roof (an apartment, a flat top): the fourth layer, so the explosion has something to lift
 * off the walls. One instanced draw, mounted only while the view is lifted. A storey below another needs none: the slab of the one above is its ceiling.
 */
export default function CeilingSlab({ levelId }: { levelId: string }) {
  const active = useExplodedActive();
  const mode = useExploded((s) => s.mode);
  const plan = useStore((s) => s.plan);
  const layers = modeFor(mode, levelsOf(plan).length) === 'layers';
  const top = sortedLevels(plan).at(-1)?.id === levelId;
  const hasRoof = !!roofOf(plan);
  const boxes = useMemo<BoxSpec[]>(
    () =>
      active && layers && top && !hasRoof
        ? onLevel(plan, levelId)
            .rooms.filter((r) => !isOpenAir(r))
            .map((r) => ({
              x: r.x + r.w / 2,
              y: THICK / 2,
              z: r.y + r.h / 2,
              sx: r.w + 2 * OVERHANG,
              sy: THICK,
              sz: r.h + 2 * OVERHANG,
            }))
        : [],
    // the rooms decide the slab; a moved sofa must not rebuild it
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, layers, top, hasRoof, plan.rooms, plan.levels, levelId],
  );
  const g = useRef<Group>(null);
  useFrame(() => {
    const grp = g.current;
    if (!grp) return;
    const k = Math.min(1, explodedLive.k * GROW);
    grp.scale.y = Math.max(0.001, k);
    grp.visible = k > 0.02;
  });
  if (!boxes.length) return null;
  return (
    <group ref={g} position={[0, WALL_H, 0]} visible={false}>
      <BoxInstances boxes={boxes} color={PLASTER} />
    </group>
  );
}
