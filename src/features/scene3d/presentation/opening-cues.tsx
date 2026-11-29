'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshBasicMaterial, type Group, type Mesh } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { styleDef, styleOf } from '@/features/plans/domain/openings.utils';
import { glowTexture } from '@/features/garden/domain/textures.utils';
import type { Opening } from '@/features/plans/domain/plan.model';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import type { Ref } from './opening-parts';
import { Marker } from './declutter-marker';
import { live } from '@/features/sky/domain/sky-live.runtime';
import Stream, { type StreamDrive, type StreamShape } from '@/features/ambient/presentation/stream';

export const ALERT = '#ff5b2a'; // open-window hairline: red-orange, kept below the bloom threshold

export const GLAZED_DOOR_MIN = 1.5; // doors this wide are glass patio doors

export const GLAZED_DOOR_TALL = 2.15; // ... and so are floor-to-ceiling ones

export const SWING_RATE = 3.2; // damping of the leaf swing and every open-state cue (1/s)

export const TWO_LEAF_MIN = 1.2; // wider windows get two casements

export const SILL_SPLASH_MIN = 0.15; // drops only fall in over a raised sill

export const PLAIN_WALL = '#f1efea';

/** A plain single door still goes glass when it is wide or floor-to-ceiling (as before styles existed); every other style says for itself. */

export const isGlazed = (o: Opening) =>
  styleOf(o) === 'single'
    ? o.width >= GLAZED_DOOR_MIN || o.height >= GLAZED_DOOR_TALL
    : !!styleDef(o).glazed;

/** Hairline red-orange frame that pulses around an open opening. */

export function OpenGlow({
  w,
  y0,
  y1,
  depth,
  amount,
  sill,
}: {
  w: number;
  y0: number;
  y1: number;
  depth: number;
  amount: Ref;
  sill: number;
}) {
  const group = useRef<Group>(null);
  const mat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: ALERT,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const reduced = useReducedMotion();
  useFrame(({ clock }) => {
    const a = amount.current;
    if (group.current) group.current.visible = a > 0.01;
    mat.opacity = a * (reduced ? 0.85 : 0.6 + 0.4 * Math.sin(clock.elapsedTime * 3.4));
    if (a > 0.01 && !reduced) keepAlive(false);
  });
  const L = 0.014;
  const h = y1 - y0;
  const D = depth + 0.05;
  const bars: [number, number, number, number][] = [
    [-w / 2 - L / 2, (y0 + y1) / 2, L, h + L * 2],
    [w / 2 + L / 2, (y0 + y1) / 2, L, h + L * 2],
    [0, y1 + L / 2, w + L * 2, L],
  ];
  if (sill > 0.01) bars.push([0, y0 - L / 2, w + L * 2, L]);
  return (
    <group ref={group} visible={false}>
      {bars.map(([px, py, bw, bh], i) => (
        <mesh key={i} position={[px, py, 0]} renderOrder={6} raycast={() => null} material={mat}>
          <boxGeometry args={[bw, bh, D]} />
        </mesh>
      ))}
    </group>
  );
}

/** Cold air drifting in through an open opening; rain or snow falling in over an open window sill. */

export function OpenAir({
  o,
  amount,
  inward,
  cut,
}: {
  o: Opening;
  amount: Ref;
  inward: 1 | -1;
  cut: boolean;
}) {
  const dpr = useThree((s) => s.gl.getPixelRatio());
  const reduced = useReducedMotion();
  const w = o.width;
  const draught = useMemo<StreamShape>(
    () => ({
      origin: [0, o.sill + o.height / 2, 0.02 * inward],
      ext: [w * 0.9, o.height * 0.9, 0.05],
      dir: [0, -0.1, 1.5 * inward],
      g: -0.4,
      sway: 0.1,
      px: 3.4,
    }),
    [w, o.sill, o.height, inward],
  );
  const drips = useMemo<StreamShape>(
    () => ({
      origin: [0, o.sill + 0.02, 0.05 * inward],
      ext: [w * 0.85, 0, 0],
      dir: [0, 0, 0.3 * inward],
      g: -(o.sill - 0.05),
      flat: 1,
      px: 2.6,
    }),
    [w, o.sill, inward],
  );
  const hidden = cut && o.sill >= WALL_CUT_H;
  const coldDrive = useMemo<StreamDrive>(
    () => (u) => {
      u.uLevel.value = hidden ? 0 : amount.current * 0.5;
      u.uColor.value.set(0.72, 0.86, 1);
      return 0.2 + 0.05 * live.wind;
    },
    [amount, hidden],
  );
  const dripDrive = useMemo<StreamDrive>(
    () => (u) => {
      const snow = live.snow > live.rain;
      const fall = Math.max(live.rain, live.snow);
      u.uLevel.value = hidden ? 0 : amount.current * Math.min(1, fall * 1.6) * (snow ? 0.75 : 0.85);
      if (snow) u.uColor.value.set(0.93, 0.96, 1);
      else u.uColor.value.set(0.68, 0.8, 1);
      return snow ? 0.3 : 1.7 + live.pour;
    },
    [amount, hidden],
  );
  const patch = useRef<Mesh>(null);
  useFrame(() => {
    const p = patch.current;
    if (!p) return;
    const k = hidden ? 0 : amount.current * live.wet;
    (p.material as MeshBasicMaterial).opacity = k * 0.55;
    p.visible = k > 0.01;
  });
  if (reduced) return null;
  return (
    <>
      <Stream count={56} shape={draught} drive={coldDrive} dpr={dpr} />
      {o.type === 'window' && o.sill >= SILL_SPLASH_MIN && (
        <>
          <Stream count={40} shape={drips} drive={dripDrive} dpr={dpr} />
          <mesh
            ref={patch}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.078, 0.3 * inward]}
            renderOrder={2}
            raycast={() => null}
            visible={false}
          >
            <planeGeometry args={[w * 1.1, 0.7]} />
            <meshBasicMaterial
              map={glowTexture()}
              color="#0a1626"
              transparent
              opacity={0}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </>
      )}
    </>
  );
}

/** Pulsing "OPEN" tag above an open opening; fades out and unmounts after it closes. Cinema mode hides badges in CSS. */

export function OpenTag({ open, position }: { open: boolean; position: [number, number, number] }) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), 700);
    return () => clearTimeout(t);
  }, [open]);
  if (!mounted) return null;
  return (
    <Marker kind="badge" alert position={position} label="Open">
      <div className={`badge warn${open ? '' : ' off'}`} role="status">
        OPEN
      </div>
    </Marker>
  );
}
