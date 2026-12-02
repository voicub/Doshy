'use client';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { useStore } from '@/features/plans/application/plans.store';
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import {
  liveLinks,
  netRole,
  onlineOf,
  type Online,
} from '@/features/utilities-layers/domain/network.utils';

export const ONLINE_COLOR: Record<Online, string> = {
  online: '#4fd16a',
  offline: '#ff5a4a',
  unknown: '#8aa0ad',
};

/** The Network layer: a marker on every router, switch and access point coloured by whether it is up, and the cables between them. Static at every tier. */
export default function NetworkLines({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const floor = elevationOf(plan, levelId);
  const mine = useMemo(
    () => plan.items.filter((i) => netRole(i.kind) && levelIdOf(plan, i) === levelId),
    [plan, levelId],
  );
  const cables = useMemo(() => {
    const at = (id: string) => plan.items.find((i) => i.id === id);
    const pos: number[] = [];
    for (const l of liveLinks(plan)) {
      const a = at(l.a),
        b = at(l.b);
      if (!a || !b || levelIdOf(plan, a) !== levelId) continue;
      const z = (i: typeof a) =>
        elevationOf(plan, levelIdOf(plan, i)) + (i.elev ?? 0) + i.h / 2 - floor;
      pos.push(a.x, z(a), a.y, b.x, z(b), b.y);
    }
    return pos.length
      ? new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3))
      : null;
  }, [plan, levelId, floor]);
  useEffect(() => () => cables?.dispose(), [cables]);
  return (
    <group renderOrder={20}>
      {cables && (
        <lineSegments geometry={cables}>
          <lineBasicMaterial color="#7ad1ff" transparent opacity={opacity} depthTest={false} />
        </lineSegments>
      )}
      {mine.map((i) => (
        <mesh key={i.id} position={[i.x, (i.elev ?? 0) + i.h + 0.12, i.y]} renderOrder={21}>
          <sphereGeometry args={[netRole(i.kind)?.ap ? 0.09 : 0.06, 12, 8]} />
          <meshBasicMaterial
            color={ONLINE_COLOR[onlineOf(i.entity, states)]}
            transparent
            opacity={opacity}
            depthTest={false}
          />
        </mesh>
      ))}
    </group>
  );
}
