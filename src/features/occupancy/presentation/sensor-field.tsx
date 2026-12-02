'use client';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute } from 'three';
import {
  fieldOf,
  planTargets,
  readTargets,
} from '@/features/occupancy/domain/occupancy-field.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { fanOf } from '@/features/scene3d/domain/camera-fov.utils';

const FLOOR_Y = 0.066; // just above the floor slab, below furniture (like the camera cone)
const CORE = [0.45, 1, 0.65].map((c) => c * 0.45);
const EDGE = [0.45, 1, 0.65].map((c) => c * 0.04);

/**
 * What a presence sensor sees, drawn on the floor of its storey as a soft green fan stopped by walls, with a white dot for every person the radar reports right now
 * (the calibration check: walk across the room and watch the dot follow you). Shown only for the selected sensor while furnishing or linking; `always` is the Presence sensors layer.
 */
export default function SensorField({ item, always = false }: { item: Item; always?: boolean }) {
  const show = useStore(
    (s) =>
      always ||
      ((s.view === 'furniture' || s.view === 'ha') &&
        s.sel?.type === 'item' &&
        s.sel.id === item.id),
  );
  const walls = useStore((s) => s.plan.walls);
  const openings = useStore((s) => s.plan.openings);
  const levels = useStore((s) => s.plan.levels);
  const states = useStore((s) => s.states);
  const entity = item.entity;
  const unit = entity ? readTargets(states, entity)?.unit : undefined;
  const fan = useMemo(() => {
    if (!show) return null;
    const f = fieldOf(item, unit);
    const poly = fanOf(
      { walls, openings, rooms: [], items: [], levels },
      item,
      f.fov,
      f.range,
      f.fov >= 360 ? 72 : 32,
    );
    const pos = poly.flatMap((p) => [p.x, FLOOR_Y, p.y]);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute(
      'color',
      new Float32BufferAttribute(
        poly.flatMap((_, i) => (i === 0 ? CORE : EDGE)),
        3,
      ),
    );
    geo.setIndex(poly.slice(1, -1).flatMap((_, i) => [0, i + 1, i + 2]));
    return geo;
  }, [show, walls, openings, levels, item, unit]);
  useEffect(() => () => fan?.dispose(), [fan]);
  if (!show || !fan) return null;
  const dots = entity ? (planTargets(item, states, entity)?.points ?? []) : [];
  return (
    <group renderOrder={2}>
      <mesh geometry={fan}>
        <meshBasicMaterial
          vertexColors
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={DoubleSide}
        />
      </mesh>
      {dots.map((p, i) => (
        <mesh key={i} position={[p.x, FLOOR_Y + 0.01, p.y]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.13, 20]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
