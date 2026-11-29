'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace, type MeshStandardMaterial } from 'three';
import { live } from '@/features/sky/domain/sky-live.runtime';

export const FLOOR_T = 0.06; // the flat's floor thickness: the corridor floor lines up with it

export const PAINT = '#ece7dc'; // common-area walls

export const DADO = '#a9b3a4'; // sage lower band

export const RAIL = '#d9d2c4';

export const SKIRT = '#8b8479';

export const CAP = '#23262e'; // dark wall top, like the flat's walls

export const CONCRETE = '#8d8a84';

export const FLOOR_TINT = '#c9c4ba';

export const DOORS = ['#5b4332', '#34414d', '#6b6a62'];

export const BRASS = '#c9a95a';

export const DADO_H = 1.05;

export const NONE = () => null;

/** A small texture with centred text, drawn once. */

export function label(text: string, fg: string, bg: string, aspect: number) {
  const c = document.createElement('canvas');
  c.height = 64;
  c.width = Math.round(64 * aspect);
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.font = `700 ${Math.round(c.height * 0.62)}px ui-sans-serif, system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A flat plate with text on it, facing local +z. `glow` > 0 makes the text itself emissive (an exit sign). */

export function Plate({
  text,
  w,
  h,
  fg,
  bg,
  glow = 0,
}: {
  text: string;
  w: number;
  h: number;
  fg: string;
  bg: string;
  glow?: number;
}) {
  const tex = useMemo(() => label(text, fg, bg, w / h), [text, fg, bg, w, h]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh raycast={NONE}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial
        map={tex}
        roughness={0.6}
        {...(glow
          ? { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glow, toneMapped: false }
          : {})}
      />
    </mesh>
  );
}

/** Number plate and peephole on the outside of the flat's own door; lives in the door leaf's frame so it swings with it. `side` = which way (local z) the corridor lies. */

export function EntranceDoorOrnament({ x, y0, side }: { x: number; y0: number; side: 1 | -1 }) {
  return (
    <group position={[x, y0, side * 0.0215]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
      <group position={[0, 1.72, 0]}>
        <Plate text="5" w={0.14} h={0.09} fg="#23262e" bg={BRASS} />
      </group>
      <mesh position={[0, 1.5, -0.0015]} rotation={[Math.PI / 2, 0, 0]} raycast={NONE}>
        <cylinderGeometry args={[0.013, 0.013, 0.012, 14]} />
        <meshStandardMaterial color={BRASS} roughness={0.3} metalness={0.7} />
      </mesh>
      <mesh position={[0, 1.5, 0.0045]} raycast={NONE}>
        <circleGeometry args={[0.006, 10]} />
        <meshStandardMaterial color="#111318" roughness={0.2} />
      </mesh>
    </group>
  );
}

/** An emissive box that brightens at dusk: corridor lights and the lift indicator. Emissive only, so it adds no light to the scene. */

export function Glow({
  p,
  s,
  color,
  base = 0.9,
  boost = 1.6,
}: {
  p: [number, number, number];
  s: [number, number, number];
  color: string;
  base?: number;
  boost?: number;
}) {
  const mat = useRef<MeshStandardMaterial>(null);
  useFrame(() => {
    if (mat.current) mat.current.emissiveIntensity = base + (1 - live.daylight) * boost;
  });
  return (
    <mesh position={p} raycast={NONE}>
      <boxGeometry args={s} />
      <meshStandardMaterial
        ref={mat}
        color="#f5f1e8"
        emissive={color}
        emissiveIntensity={base}
        toneMapped={false}
      />
    </mesh>
  );
}

export const Box = ({
  p,
  s,
  color,
  rough = 0.8,
  metal = 0,
}: {
  p: [number, number, number];
  s: [number, number, number];
  color: string;
  rough?: number;
  metal?: number;
}) => (
  <mesh position={p} castShadow receiveShadow raycast={NONE}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
  </mesh>
);

/** A door set on a wall face: casing, leaf, handle, number plate and a peephole. Local +z points out of the wall into the corridor; origin on the wall face at the floor. */

export function WallDoor({ color, number, mat }: { color: string; number: number; mat?: boolean }) {
  return (
    <group>
      <Box p={[0, 1.07, 0.02]} s={[1.02, 2.14, 0.04]} color={RAIL} />
      <Box p={[0, 1.03, 0.045]} s={[0.9, 2.06, 0.03]} color={color} rough={0.7} />
      <Box p={[0.32, 1.0, 0.07]} s={[0.1, 0.025, 0.04]} color={BRASS} rough={0.35} metal={0.6} />
      <group position={[0, 1.68, 0.062]}>
        <Plate text={String(number)} w={0.14} h={0.09} fg="#e8e4dc" bg="#2a2d33" />
      </group>
      <mesh position={[0, 1.5, 0.062]} rotation={[Math.PI / 2, 0, 0]} raycast={NONE}>
        <cylinderGeometry args={[0.012, 0.012, 0.01, 12]} />
        <meshStandardMaterial color={BRASS} roughness={0.3} metalness={0.7} />
      </mesh>
      {mat && <Box p={[0, 0.0075, 0.4]} s={[0.8, 0.015, 0.5]} color="#3a3a3a" rough={1} />}
    </group>
  );
}
