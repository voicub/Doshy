'use client';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { useKnobs } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { useDoorSwing } from '@/features/racks/application/use-rack-door';
import {
  doorLayout,
  doorTarget,
  DOOR_T,
  type DoorLayout,
} from '@/features/racks/domain/rack-rig-door.utils';
import type { RackLive } from '@/features/racks/domain/rack-rig-live.utils';
import type { RackMeta, RackSpec } from '@/features/racks/domain/rack.model';
import { doorGeometry, frameMaterial, lockMaterial, panelMaterial } from './rack-door-mesh.utils';

const noRaycast = () => null;
const LOCK_SIZE = 0.05;

/** One door: a leaf (frame mesh and panel mesh) on a group at the hinge, turned about the vertical axis by the swing hook. Transforms only. */
function Door({
  layout,
  target,
  locked,
  instant,
  seeThrough,
}: {
  layout: DoorLayout;
  /** Degrees. */
  target: number;
  /** The contact sensor linked to this door is unavailable: the door is drawn shut with a small grey padlock. */
  locked: boolean;
  instant: boolean;
  seeThrough: boolean;
}) {
  const leaf = useRef<Group>(null);
  useDoorSwing(leaf, target, layout.turn, instant);
  const geometry = useMemo(() => doorGeometry(layout), [layout]);
  const out = layout.face === 'front' ? 1 : -1; // the leaf's outer face
  return (
    <group position={[layout.hingeX, layout.y0, layout.z]}>
      <group ref={leaf}>
        <mesh geometry={geometry.frame} material={frameMaterial()} raycast={noRaycast} />
        <mesh
          geometry={geometry.panel}
          material={panelMaterial(layout.style, seeThrough)}
          raycast={noRaycast}
        />
        {locked && (
          <mesh
            position={[layout.reach * (layout.w - 0.075), layout.h / 2, out * (DOOR_T / 2 + 0.003)]}
            rotation={[0, out === 1 ? 0 : Math.PI, 0]}
            material={lockMaterial()}
            raycast={noRaycast}
          >
            <planeGeometry args={[LOCK_SIZE, LOCK_SIZE]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * The front and the rear door of a rack (from `Def.rack.doors`). The front opens fully while its contact sensor says open, or while the panel has the rack open and has not
 * shut the view door; the rear one while its own sensor says open, or while the panel looks at the rear. A door whose sensor is unavailable stays shut and shows a padlock.
 * Eco, Light and reduced motion: no swing, the door jumps. Each door is two meshes (frame, panel) and nothing runs per frame once it has settled.
 */
export default function RackDoors({
  rackId,
  def,
  spec,
  meta,
  live,
}: {
  rackId: string;
  def: Pick<Def, 'w' | 'd'>;
  spec: RackSpec;
  meta: RackMeta | undefined;
  live: RackLive;
}) {
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const viewOpen = useRackUi((s) => s.open === rackId && !s.doorShut);
  const rearView = useRackUi((s) => s.open === rackId && !s.doorShut && s.face === 'rear');
  const front = useMemo(() => doorLayout(def, spec, 'front'), [def, spec]);
  const rear = useMemo(() => doorLayout(def, spec, 'rear'), [def, spec]);
  const instant = !knobs.ambient || reduced;
  const seeThrough = knobs.detail >= 1; // Balanced and up
  return (
    <>
      {front && (
        <Door
          layout={front}
          target={doorTarget(meta?.door ? live.front : undefined, viewOpen)}
          locked={!!meta?.door && live.front === 'unknown'}
          instant={instant}
          seeThrough={seeThrough}
        />
      )}
      {rear && (
        <Door
          layout={rear}
          target={doorTarget(meta?.rearDoor ? live.rear : undefined, rearView)}
          locked={!!meta?.rearDoor && live.rear === 'unknown'}
          instant={instant}
          seeThrough={seeThrough}
        />
      )}
    </>
  );
}
