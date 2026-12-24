'use client';
import { useLayoutEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Mesh, type Material, type Object3D } from 'three';
import { createTinter, type GlowMaterial } from '@/features/models/domain/model-tint-apply.utils';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';
import { NO_SHADOW } from '@/features/scene3d/domain/point-shadow.utils';

const NO_GLOW: readonly GlowMaterial[] = [];

/**
 * Paints one placed copy of an imported model with the owner's `Item.tint`. A copy with no tint costs nothing (it keeps the model's shared materials);
 * a tinted copy gets private clones of the materials it paints, made once and only recoloured afterwards (a drag in the colour picker is one colour
 * write per material, no new material, no new picture, no shader build), and freed when the tint is cleared, the copy is replaced or the piece leaves.
 * The canvas draws on demand, so a recolour asks for a frame.
 *
 * A model light (`glow`: the keys of its glowing materials) also gets private clones of those materials, returned for the lamp's per frame glow to drive, and, when it
 * lights the room (`lamp`), none of its meshes cast a shadow into its own point light (the shade around the bulb would black out the room), like the catalog lamps.
 */
export function useModelTint(
  copy: Object3D | null,
  keys: Map<Material, string> | null,
  tint: ItemTint | undefined,
  glow?: readonly string[],
  lamp = false,
): readonly GlowMaterial[] {
  const invalidate = useThree((s) => s.invalidate);
  const painted = !!tint && (!!tint.all || Object.keys(tint.materials ?? {}).length > 0);
  const lit = !!glow?.length;
  const tinter = useMemo(
    () => (copy && keys && (painted || lit) ? createTinter(copy, keys, glow) : null),
    [copy, keys, painted, lit, glow],
  );
  const [glowMats, setGlowMats] = useState<readonly GlowMaterial[]>(NO_GLOW);
  useLayoutEffect(
    () => () => {
      tinter?.dispose();
      invalidate();
    },
    [tinter, invalidate],
  );
  useLayoutEffect(() => {
    tinter?.set(tint);
    setGlowMats(tinter?.glow ?? NO_GLOW); // the glow clones exist once `set` ran, so the lamp learns of them here
    invalidate();
  }, [tinter, tint, invalidate]);
  useLayoutEffect(() => {
    if (!copy || !lamp) return;
    copy.traverse((o) => {
      if (o instanceof Mesh) o.customDistanceMaterial = NO_SHADOW;
    });
    return () =>
      copy.traverse((o) => {
        if (o instanceof Mesh) o.customDistanceMaterial = undefined;
      });
  }, [copy, lamp]);
  return glowMats;
}
