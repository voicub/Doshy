'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import {
  leakRows,
  valveRows,
  type ValveRow,
} from '@/features/utilities-layers/domain/water-layer.utils';

export const VALVE_COLOR: Record<ValveRow['state'], string> = {
  open: '#4fd16a',
  closed: '#ff5a4a',
  unknown: '#8aa0ad',
};

/**
 * The Water layer's markers on one level: a ring on every valve (green open, red closed, grey unknown) and a dot on every leak sensor (red when wet). The pipes themselves
 * are drawn by src/features/utilities/presentation/pipes-layer.tsx, which shows them while this layer is on. Static at every tier.
 */
export default function WaterMarkers({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const valves = useMemo(
    () => valveRows(plan, states).filter((v) => v.level === levelId),
    [plan, states, levelId],
  );
  const leaks = useMemo(
    () => leakRows(plan, states).filter((l) => l.level === levelId),
    [plan, states, levelId],
  );
  return (
    <group renderOrder={20}>
      {valves.map((v) => (
        <mesh
          key={v.itemId}
          position={[v.x, 0.3, v.y]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={21}
        >
          <torusGeometry args={[0.16, 0.035, 8, 20]} />
          <meshBasicMaterial
            color={VALVE_COLOR[v.state]}
            transparent
            opacity={opacity}
            depthTest={false}
          />
        </mesh>
      ))}
      {leaks.map((l) => (
        <mesh key={l.itemId} position={[l.x, 0.25, l.y]} renderOrder={21}>
          <sphereGeometry args={[l.wet === 'wet' ? 0.2 : 0.1, 14, 10]} />
          <meshBasicMaterial
            color={l.wet === 'wet' ? '#ff3b2e' : l.wet === 'dry' ? '#39a0ff' : '#8aa0ad'}
            transparent
            opacity={opacity}
            depthTest={false}
          />
        </mesh>
      ))}
    </group>
  );
}
