'use client';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { useStore } from '@/features/plans/application/plans.store';
import { elevationOf } from '@/features/plans/domain/levels.utils';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import {
  allPaths,
  type CircuitPath,
} from '@/features/utilities-layers/domain/circuits-route.utils';
import { circuitRows, loadColor } from '@/features/utilities-layers/domain/circuits-load.utils';
import { circuitsOf, colorOf } from '@/features/utilities-layers/domain/circuits.utils';

const DIM = 0.22; // the other circuits while one is picked

/** The runs of one circuit on one level as line segments (x, height, plan y) and their end points. */
function geometries(runs: CircuitPath[], floor: number) {
  const seg: number[] = [];
  const ends: number[] = [];
  for (const run of runs) {
    run.pts.forEach((p, i) => {
      if (i) {
        const q = run.pts[i - 1];
        seg.push(q.x, q.z - floor, q.y, p.x, p.z - floor, p.y);
      }
    });
    const last = run.pts[run.pts.length - 1];
    ends.push(last.x, last.z - floor, last.y);
  }
  const line = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(seg, 3));
  const dots = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(ends, 3));
  return { line, dots };
}

/** The Electrical layer: thin lines from the consumer unit to what each breaker feeds, coloured by the circuit or, with a power sensor, by its load. One static draw: no frame loop at any tier. */
export default function CircuitLines({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const picked = useInfraUi((s) => s.circuit);
  const floor = elevationOf(plan, levelId);
  const runs = useMemo(() => allPaths(plan).filter((r) => r.level === levelId), [plan, levelId]);
  const built = useMemo(
    () =>
      circuitsOf(plan).flatMap((c) => {
        const mine = runs.filter((r) => r.circuit === c.id);
        return mine.length ? [{ id: c.id, ...geometries(mine, floor) }] : [];
      }),
    [plan, runs, floor],
  );
  useEffect(() => () => built.forEach((b) => (b.line.dispose(), b.dots.dispose())), [built]);
  const rows = useMemo(() => circuitRows(plan, states), [plan, states]);
  return (
    <group renderOrder={20}>
      {built.map((b) => {
        const row = rows.find((r) => r.circuit.id === b.id);
        if (!row) return null;
        const color = loadColor(row.load, colorOf(row.circuit, row.index));
        const o = opacity * (picked && picked !== b.id ? DIM : 1);
        return (
          <group key={b.id}>
            <lineSegments geometry={b.line}>
              <lineBasicMaterial color={color} transparent opacity={o} depthTest={false} />
            </lineSegments>
            <points geometry={b.dots}>
              <pointsMaterial
                color={color}
                size={6}
                sizeAttenuation={false}
                transparent
                opacity={o}
                depthTest={false}
              />
            </points>
          </group>
        );
      })}
    </group>
  );
}
