'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { useKnobs } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useRackLight } from '@/features/racks/application/use-rack-light';
import {
  DEFAULT_STRIP_STYLE,
  stripColor,
  stripSegments,
} from '@/features/racks/domain/rack-light.utils';
import type { RackLight, RackSpec } from '@/features/racks/domain/rack.model';
import { haloGeometry, stripGeometry } from './rack-light-bake.utils';

const noRaycast = () => null;
/** A strip that is switched off is a dark plastic line, not an absence. */
const OFF = new Color('#17181c');
/** Strength of the additive halo at full brightness. */
const HALO_OPACITY = 0.5;
/** A light that reports an effect breathes between this share and the full strength, once in about seven seconds. */
const BREATH_LOW = 0.78;
const BREATH_SPEED = 0.9;

/**
 * The LED strip inside a rack: the strip boxes as ONE mesh with ONE basic material, and (volumetric light on: Light and up) a halo ribbon along them, additive and flat. No real light, no shadow.
 * The colour is set when the light's state changes, never per frame. Only a light that reports an `effect` animates (a slow breathing, Balanced and up, never with reduced
 * motion), through one frame callback that does nothing otherwise. Eco: the flat strip alone.
 */
export default function RackLightMesh({ spec, light }: { spec: RackSpec; light: RackLight }) {
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const invalidate = useThree((s) => s.invalidate);
  const reading = useRackLight(light.entity);
  const style = light.style ?? DEFAULT_STRIP_STYLE;
  const boxes = useMemo(() => stripSegments(spec, style), [spec, style]);
  const strip = useMemo(() => stripGeometry(boxes), [boxes]);
  const halo = useMemo(
    () => (knobs.volumetric !== 'off' ? haloGeometry(boxes) : null),
    [boxes, knobs.volumetric],
  );
  useEffect(() => () => strip?.dispose(), [strip]);
  useEffect(() => () => halo?.dispose(), [halo]);

  const stripMat = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const haloMat = useMemo(
    () =>
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: DoubleSide,
      }),
    [],
  );
  useEffect(
    () => () => {
      stripMat.dispose();
      haloMat.dispose();
    },
    [stripMat, haloMat],
  );

  const look = useMemo(() => stripColor(reading, light.color), [reading, light.color]);
  const animated = !!reading.effect && knobs.ambient && !reduced && look.intensity > 0;
  const paint = (k: number) => {
    if (look.intensity === 0) {
      stripMat.color.copy(OFF);
      haloMat.opacity = 0;
      return;
    }
    const [r, g, b] = look.rgb;
    stripMat.color
      .setRGB(r / 255, g / 255, b / 255, SRGBColorSpace)
      .multiplyScalar(look.intensity * k);
    haloMat.color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
    haloMat.opacity = HALO_OPACITY * look.intensity * k;
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;
  useEffect(() => {
    paintRef.current(1);
    invalidate();
  }, [look, animated, stripMat, haloMat, invalidate]);

  useFrame((s) => {
    if (!animated) return;
    paintRef.current(
      BREATH_LOW + (1 - BREATH_LOW) * Math.sin(s.clock.elapsedTime * BREATH_SPEED) ** 2,
    );
    keepAlive(false); // a glow: no shadow pass
  });

  if (!strip) return null;
  return (
    <>
      <mesh geometry={strip} material={stripMat} raycast={noRaycast} />
      {halo && look.intensity > 0 && (
        <mesh geometry={halo} material={haloMat} raycast={noRaycast} renderOrder={2} />
      )}
    </>
  );
}
