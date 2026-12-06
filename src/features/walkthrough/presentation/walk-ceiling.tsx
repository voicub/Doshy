'use client';
import { useMemo } from 'react';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import { hallwayOf } from '@/features/plans/domain/hallway.utils';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import { roofForPlan } from '@/features/plans/domain/roof.utils';
import { isOpenAir } from '@/features/plans/domain/stairs.utils';
import { useStore } from '@/features/plans/application/plans.store';

const THICKNESS = 0.1;
const CEILING = '#ebe8e1';

/**
 * A flat ceiling over every indoor room, for a walker in a home with no roof (an apartment): without it the sky shows through the top of the walls. One slab per room, drawn from
 * its storey's wall height up. A home with a roof has its own overhead, and a balcony or terrace has none. The building's shared corridor outside the front door has its own
 * ceiling whatever the home has over it.
 */
export default function WalkCeiling() {
  const plan = useStore((s) => s.plan);
  const slabs = useMemo(() => {
    const levels = levelsOf(plan);
    const centre = (elevation: number) => elevation + WALL_H - 0.01 + THICKNESS / 2; // the slab's middle, from the storey's wall height up
    const out: { key: string; x: number; y: number; w: number; h: number; at: number }[] = [];
    if (!roofForPlan({ ...plan, openings: [], items: [] }))
      for (const r of plan.rooms.filter((q) => !isOpenAir(q)))
        out.push({
          key: r.id,
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
          at: centre((levels.find((l) => l.id === r.level) ?? levels[0]).elevation),
        });
    const hall = hallwayOf(plan);
    if (hall) out.push({ key: 'hall', ...hall.shell, at: centre(hall.elevation) });
    return out;
  }, [plan]);
  return (
    <>
      {slabs.map((s) => (
        <mesh
          key={s.key}
          position={[s.x + s.w / 2, s.at, s.y + s.h / 2]}
          castShadow
          receiveShadow
          raycast={() => null}
        >
          <boxGeometry args={[s.w, THICKNESS, s.h]} />
          <meshStandardMaterial
            color={CEILING}
            emissive={CEILING}
            emissiveIntensity={0.28}
            roughness={0.95}
          />
        </mesh>
      ))}
    </>
  );
}
