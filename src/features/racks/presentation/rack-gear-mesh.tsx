'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { useKnobs } from '@/core/lib/quality.store';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { gearDefOf } from '@/features/racks/domain/rack-geometry.utils';
import type { RigGear } from '@/features/racks/domain/rack-rig-gear.utils';
import type { RackLive } from '@/features/racks/domain/rack-rig-live.utils';
import { lookOf, planRigMerge } from '@/features/racks/domain/rack-rig-merge.utils';
import type { RackSpec } from '@/features/racks/domain/rack.model';
import { bakeGroup, bakeSpinner, partPlace, rigMaterial } from './rack-gear-bake.utils';

const TAU = Math.PI * 2;
const noRaycast = () => null;

/**
 * All the equipment of one rack: ONE merged mesh per look (colour, roughness, metalness) for every part of every piece, plus a small mesh for each fan (up to the cap
 * in rack-rig-merge.utils.ts) that turns while its piece's fan is spinning. The merge is rebuilt only when the piece list or the tier's detail changes, never on a poll.
 * Nothing runs per frame unless a fan is spinning at Balanced and up (and never with reduced motion).
 */
export default function RackGearMesh({
  spec,
  gear,
  live,
  animate,
}: {
  spec: RackSpec;
  gear: readonly RigGear[];
  live: RackLive;
  /** Balanced and up, no reduced motion: fans may turn. */
  animate: boolean;
}) {
  const knobs = useKnobs();
  const invalidate = useThree((s) => s.invalidate);
  const plan = useMemo(
    () =>
      planRigMerge(spec, gear, {
        detail: knobs.detail,
        textures: knobs.textures,
        pbr: knobs.pbr,
        spin: animate,
      }),
    [spec, gear, knobs.detail, knobs.textures, knobs.pbr, animate],
  );
  const merged = useMemo(
    () =>
      plan.groups.flatMap((g) => {
        const geometry = bakeGroup(g, gear, plan.poses, knobs.bevelSegments);
        return geometry ? [{ key: g.key, geometry, material: rigMaterial(g.look) }] : [];
      }),
    [plan, gear, knobs.bevelSegments],
  );
  useEffect(() => () => merged.forEach((m) => m.geometry.dispose()), [merged]);

  // a fan: its blades baked around the pivot, one mesh, on a group that is turned
  const spinners = useMemo(
    () =>
      plan.spinners.flatMap((s) => {
        const pose = plan.poses[s.dev];
        const parts = gearDefOf(gear[s.dev].kind)?.parts;
        const geometry = pose && parts ? bakeSpinner(s, parts, knobs.bevelSegments) : null;
        if (!pose || !parts || !geometry) return [];
        const look = lookOf(parts[s.parts[0]], knobs.textures, knobs.pbr);
        return [{ ...s, ...partPlace(pose, s.at), geometry, material: rigMaterial(look) }];
      }),
    [plan, gear, knobs.bevelSegments, knobs.textures, knobs.pbr],
  );
  useEffect(() => () => spinners.forEach((s) => s.geometry.dispose()), [spinners]);

  const turners = useRef<(Group | null)[]>([]);
  const fans = useRef(live);
  useEffect(() => {
    fans.current = live;
    invalidate(); // a fan started or stopped: draw once so a stopped one is seen stopped
  }, [live, invalidate]);

  useFrame((_, dt) => {
    if (!spinners.length) return;
    let any = false;
    spinners.forEach((s, i) => {
      if (!fans.current.gear[s.dev]?.fan) return;
      const g = turners.current[i];
      if (!g) return;
      g.rotation[s.axis] += (s.rpm / 60) * TAU * Math.min(dt, 0.1);
      any = true;
    });
    if (any) keepAlive(false); // fans are small and inside the case: the sun's shadow pass is skipped
  });

  return (
    <>
      {merged.map((m) => (
        <mesh
          key={m.key}
          geometry={m.geometry}
          material={m.material}
          receiveShadow
          raycast={noRaycast}
        />
      ))}
      {spinners.map((s, i) => (
        <group key={`${s.dev}:${i}`} position={s.pos} rotation={[0, s.yaw, 0]}>
          <group ref={(g) => void (turners.current[i] = g)}>
            <mesh geometry={s.geometry} material={s.material} receiveShadow raycast={noRaycast} />
          </group>
        </group>
      ))}
    </>
  );
}
