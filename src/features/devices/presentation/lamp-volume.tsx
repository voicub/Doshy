'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Vector3, type Group, type SpriteMaterial } from 'three';
import { useKnobs } from '@/core/lib/quality.store';
import { airHaze } from '@/core/lib/volumetric.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { glowTexture } from '@/features/garden/domain/textures.utils';
import { live } from '@/features/sky/domain/sky-live.runtime';
import { lampVolumeOpacity, lampVolumeShape } from '@/features/devices/domain/lamp-volume.utils';
import type { ItemFrame } from '@/features/devices/domain/item-frame.model';
import { CONE_GEOMETRY, CONE_TIME, coneMaterial } from './lamp-volume-material.utils';

const SHOWN = 0.003; // below this a lamp draws nothing: its meshes are skipped instead of blended
const WORLD = new Vector3();
const noRaycast = () => null;

/**
 * The light a lit lamp puts in the air: a soft cone under a ceiling fixture (apex at the bulb, base on the floor) and a halo around the bulb. Colour and level are the lamp's
 * own (its frame: Home Assistant's brightness and colour, eased), so an unlit lamp draws nothing, not even a draw call. Fainter against the day, stronger at night and in fog and
 * rain (`lampGain`). A walker sees them out to 18 m, fading over the last 6. Mounted only for the first lamps in line (`volumeLamps`), inside the lamp's own group.
 */
export default function LampVolume({
  frame,
  lightY,
  drop,
  x,
  z,
  span,
  k,
}: {
  frame: ItemFrame;
  lightY: number;
  drop: number;
  x: number;
  z: number;
  span: number;
  /** The lamp's intensity share (`light.k`). */
  k: number;
}) {
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const noise = knobs.volumetric === 'full';
  const shape = useMemo(() => lampVolumeShape({ lightY, drop, span }), [lightY, drop, span]);
  const cone = useMemo(() => coneMaterial(noise), [noise]);
  const root = useRef<Group>(null);
  const halo = useRef<SpriteMaterial>(null);
  useEffect(() => () => cone.dispose(), [cone]);

  useFrame(({ camera, clock }) => {
    if (!shape) return;
    let distance: number | undefined;
    if (camera.type === 'PerspectiveCamera' && root.current)
      distance = camera.position.distanceTo(root.current.getWorldPosition(WORLD));
    const o = lampVolumeOpacity({
      level: frame.level.current,
      k,
      daylight: live.daylight,
      air: airHaze(live),
      distance,
    });
    cone.color.copy(frame.work);
    cone.opacity = o.cone;
    cone.visible = o.cone > SHOWN;
    const h = halo.current;
    if (h) {
      h.color.copy(frame.work);
      h.opacity = o.halo;
      h.visible = o.halo > SHOWN;
    }
    if (noise && !reduced) CONE_TIME.value = clock.elapsedTime;
  });

  if (!shape) return null;
  const apex = lightY - drop;
  return (
    <group ref={root} position={[x, 0, z]}>
      {shape.cone && (
        <mesh
          geometry={CONE_GEOMETRY}
          material={cone}
          position={[0, apex - shape.cone.height / 2, 0]}
          scale={[shape.cone.radius, shape.cone.height, shape.cone.radius]}
          raycast={noRaycast}
          renderOrder={3}
        />
      )}
      <sprite
        position={[0, apex, 0]}
        scale={[shape.halo, shape.halo, 1]}
        raycast={noRaycast}
        renderOrder={3}
      >
        <spriteMaterial
          ref={halo}
          map={glowTexture()}
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
}
