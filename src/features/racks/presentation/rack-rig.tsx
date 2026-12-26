'use client';
import { useMemo } from 'react';
import { useKnobs } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { useRackLive } from '@/features/racks/application/use-rack-live';
import { rigGearOf, rigSigOf } from '@/features/racks/domain/rack-rig-gear.utils';
import { hasStrip } from '@/features/racks/domain/rack-light.utils';
import { posesOf } from '@/features/racks/domain/rack-rig-merge.utils';
import RackDoors from './rack-doors';
import RackGearMesh from './rack-gear-mesh';
import RackLedsMesh from './rack-leds-mesh';
import RackLightMesh from './rack-light-mesh';
import RackSceneChip from './rack-scene-chip';
import RackSelectOutline from './rack-select-outline';

/**
 * The 3D side of a rack's contents, drawn inside the rack's own item group (so a rack that is moved or turned carries its equipment) at the rack's own height. ItemMesh draws
 * the carcass through its normal parts; this draws what is in it: the equipment (merged meshes), the status LEDs (one instanced mesh), the doors (two meshes each) and the
 * glow of the selected piece. A mounted piece is never drawn by ItemMesh, only here. Taps are handled by the rack's root group (rack-pointer.utils.ts); nothing here is raycast
 * except one invisible box the size of the rack.
 */
export default function RackRig({ item, def }: { item: Item; def: Def }) {
  const spec = def.rack;
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const sig = useStore((s) => rigSigOf(s.plan.items, item.id)); // changes only when a piece is added, moved, swapped or relinked: never on a poll
  const gear = useMemo(() => rigGearOf(useStore.getState().plan.items, item.id), [sig, item.id]); // `sig` says when the list changed: the items are read at that moment
  const live = useRackLive(gear, sig, item.rack?.door, item.rack?.rearDoor);
  const selected = useRackUi((s) => (s.open === item.id ? s.selected : null));
  const pinned = useRackUi((s) => s.pinned && s.open === item.id); // an embedded rack view: the camera fits the rack itself, so the chip rides on its top, not above it
  const poses = useMemo(() => (spec ? posesOf(spec, gear) : []), [spec, gear]);
  const strip = item.rack?.light;
  if (!spec) return null;
  const at = gear.findIndex((g) => g.id === selected);
  const pose = at >= 0 ? poses[at] : null;
  const animate = knobs.ambient && !reduced; // fans turn and LEDs blink at Balanced and up, never with reduced motion
  return (
    <group name={`rack-rig:${item.id}`} position={[0, item.elev ?? 0, 0]}>
      <RackGearMesh spec={spec} gear={gear} live={live} animate={animate} />
      <RackLedsMesh spec={spec} gear={gear} live={live} />
      {hasStrip(strip) && <RackLightMesh spec={spec} light={strip} />}
      {pose && <RackSelectOutline gear={gear[at]} pose={pose} />}
      <RackDoors rackId={item.id} def={def} spec={spec} meta={item.rack} live={live} />
      <RackSceneChip rack={item} y={pinned ? def.h : Math.min(def.h, 2.4) + 0.3} />
      {/* the tap target: one invisible box, so the pointer never raycasts the merged geometry */}
      <mesh visible={false} position={[0, def.h / 2, 0]}>
        <boxGeometry args={[def.w, def.h, def.d]} />
      </mesh>
    </group>
  );
}
