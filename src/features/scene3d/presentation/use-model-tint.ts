'use client';
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import type { Material, Object3D } from 'three';
import { createTinter } from '@/features/models/domain/model-tint-apply.utils';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';

/**
 * Paints one placed copy of an imported model with the owner's `Item.tint`. A copy with no tint costs nothing (it keeps the model's shared materials);
 * a tinted copy gets private clones of the materials it paints, made once and only recoloured afterwards (a drag in the colour picker is one colour
 * write per material, no new material, no new picture, no shader build), and freed when the tint is cleared, the copy is replaced or the piece leaves.
 * The canvas draws on demand, so a recolour asks for a frame.
 */
export function useModelTint(
  copy: Object3D | null,
  keys: Map<Material, string> | null,
  tint: ItemTint | undefined,
) {
  const invalidate = useThree((s) => s.invalidate);
  const painted = !!tint && (!!tint.all || Object.keys(tint.materials ?? {}).length > 0);
  const tinter = useMemo(
    () => (copy && keys && painted ? createTinter(copy, keys) : null),
    [copy, keys, painted],
  );
  useLayoutEffect(
    () => () => {
      tinter?.dispose();
      invalidate();
    },
    [tinter, invalidate],
  );
  useLayoutEffect(() => {
    tinter?.set(tint);
    invalidate();
  }, [tinter, tint, invalidate]);
}
