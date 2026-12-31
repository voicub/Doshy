'use client';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type ShaderMaterial,
} from 'three';
import { glowTexture } from '@/features/garden/domain/textures.utils';
import { useKnobs } from '@/core/lib/quality.store';
import { airHaze, sunShaftGain } from '@/core/lib/volumetric.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { live } from '@/features/sky/domain/sky-live.runtime';
import {
  GLOW_SHARE,
  PRISM_INDEX,
  PRISM_S,
  floorPatch,
  incidence,
  prismCorners,
  prismPositions,
  shaftLevels,
  shaftTravel,
  travelKey,
  wallReach,
  type V3,
} from '@/features/daylight/domain/sun-shaft.utils';
import { shaftMaterial } from './sun-shaft-material.utils';

const WARM = new Color('#ffc98a');
const SHOWN = 0.002; // below this a beam draws nothing: its meshes are skipped instead of blended
const NONE: V3 = [0, 0, 0];

const noRaycast = () => null;

type ShaftProps = {
  w: number;
  sill: number;
  top: number;
  glow: MutableRefObject<number>;
  cutaway: boolean;
  /** The storey the opening is on: only its walls stop the beam. */
  level: string;
};

/**
 * The sun's shafts and its patch on the floor for a glazed opening, in the sun's real direction: a light prism from the glass to the floor (or to the next wall), with a sunlit
 * patch where it lands. Strength follows the live sun (dimmed by cloud, thickened by fog and rain) and the window glow of lit lamps. With the God rays on, the real rays draw the
 * sun's beams and this only carries the lamps' glow and the floor patch. Off when volumetric light is off, and from Balanced up only (the calm tiers draw no sunbeams).
 */
export default function Shafts(props: ShaftProps) {
  const k = useKnobs();
  const reduced = useReducedMotion();
  if (!k.ambient || k.volumetric === 'off') return null;
  return (
    <ShaftBeams
      {...props}
      realRays={k.godrays !== 'off'}
      drift={k.volumetric === 'full' && !reduced}
    />
  );
}

/** Everything one opening draws and what the sun last asked of it. */
type Beam = { key: string; walls: unknown; travel: V3; reached: boolean };

function ShaftBeams({
  w,
  sill,
  top,
  glow,
  cutaway,
  level,
  realRays,
  drift,
}: ShaftProps & { realRays: boolean; drift: boolean }) {
  const root = useRef<Group>(null);
  const prism = useRef<Mesh>(null);
  const patch = useRef<Mesh>(null);
  const patchMat = useRef<MeshBasicMaterial>(null);
  const beam = useRef<Beam>({ key: '', walls: null, travel: NONE, reached: false });
  const planWalls = useStore((s) => s.plan.walls);
  const levels = useStore((s) => s.plan.levels);
  const walls = useMemo(
    () => planWalls.filter((x) => levelIdOf({ levels }, x) === level),
    [planWalls, levels, level],
  );
  const wallsRef = useRef(walls);
  wallsRef.current = walls;

  const prismGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(16 * 3), 3));
    g.setAttribute('aS', new BufferAttribute(PRISM_S, 1));
    g.setIndex(PRISM_INDEX);
    return g;
  }, []);
  const patchGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(4 * 3), 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }, []);
  const material = useMemo<ShaderMaterial>(() => shaftMaterial(drift), [drift]);
  useEffect(
    () => () => {
      prismGeo.dispose();
      patchGeo.dispose();
      material.dispose();
    },
    [prismGeo, patchGeo, material],
  );

  /** Lay the prism and the floor patch for a new sun direction: they end at the floor or at the next wall. */
  const rebuild = (t: V3, origin: { x: number; y: number }, across: { x: number; y: number }) => {
    const reach = wallReach(wallsRef.current, origin, across);
    prismGeo.attributes.position.array.set(prismPositions(prismCorners(w, sill, top, t, reach)));
    prismGeo.attributes.position.needsUpdate = true;
    const quad = floorPatch(w, sill, top, t, reach);
    if (quad) {
      const p = patchGeo.attributes.position.array;
      quad.forEach(([x, z], i) => {
        p[i * 3] = x;
        p[i * 3 + 1] = 0;
        p[i * 3 + 2] = z;
      });
      patchGeo.attributes.position.needsUpdate = true;
    }
    beam.current.reached = quad !== null;
  };

  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    const e = g.matrixWorld.elements; // x axis in e[0..2], z axis (into the room, mirrored or not) in e[8..10], origin in e[12..14]
    const s = live.sunDir;
    const travel = shaftTravel([s.x, s.y, s.z], [e[0], e[1], e[2]], [e[8], e[9], e[10]]);
    const b = beam.current;
    const key = travelKey(travel);
    if (key !== b.key || b.walls !== wallsRef.current) {
      b.key = key;
      b.walls = wallsRef.current;
      b.travel = travel ?? NONE;
      b.reached = false;
      if (travel) rebuild(travel, { x: e[12], y: e[14] }, { x: -s.x, y: -s.z });
    }
    const lit = travel ? incidence(b.travel) : 0;
    const levels = shaftLevels({
      sun: live.look.shaft,
      glow: glow.current,
      air: sunShaftGain(airHaze(live)),
      realRays,
      cutaway,
    });
    const share = live.look.shaft / (live.look.shaft + glow.current * GLOW_SHARE + 1e-3); // the sun's part of what lights the beam: the rest is lamp glow (warm)
    const u = material.uniforms;
    u.uOpacity.value = levels.beam * lit;
    u.uMotes.value = drift ? levels.motes * lit : 0;
    u.uColor.value.copy(WARM).lerp(live.look.sunC, share);
    if (drift) u.uTime.value = clock.elapsedTime;
    if (prism.current) prism.current.visible = (levels.beam + u.uMotes.value) * lit > SHOWN;
    if (patchMat.current) {
      patchMat.current.opacity = levels.patch * lit * (b.reached ? 1 : 0);
      patchMat.current.color.copy(u.uColor.value);
    }
    if (patch.current) patch.current.visible = (patchMat.current?.opacity ?? 0) > SHOWN;
  });

  return (
    <group ref={root}>
      <mesh
        ref={prism}
        geometry={prismGeo}
        material={material}
        raycast={noRaycast}
        renderOrder={3}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={patch}
        geometry={patchGeo}
        position={[0, 0.075, 0]}
        raycast={noRaycast}
        renderOrder={3}
        frustumCulled={false}
        visible={false}
      >
        <meshBasicMaterial
          ref={patchMat}
          map={glowTexture()}
          color={WARM}
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
