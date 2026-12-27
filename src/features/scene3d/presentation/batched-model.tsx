'use client';
import { useLayoutEffect } from 'react';
import { Mesh, type Object3D } from 'three';
import { batchable, fitsInstanceColour } from '@/features/scene3d/domain/batch-eligible.utils';
import { useBatch } from './batch-scope';

/** The layer a mesh sits on while a batch draws it for it: the camera never renders it, so the mesh stays in the graph (its matrix, its parents' visibility) but costs no draw call. */
const BATCHED_LAYER = 31;

/**
 * Draws the meshes of one placed copy of an imported model as members of the scene's batches (copies of the same model share their geometry and materials, so a
 * hundred copies of a bookcase are one geometry in a batch and a hundred instances). The copy stays in the scene graph, where its place, its near and far levels
 * and any hidden storey are read from; its meshes are only taken off the camera's layer. Meshes that cannot batch (see-through glass, a material that needs too
 * many pictures) keep drawing as they did. Renders nothing.
 */
export default function BatchedModel({ copy }: { copy: Object3D }) {
  const scope = useBatch();
  useLayoutEffect(() => {
    if (!scope) return;
    const undo: (() => void)[] = [];
    copy.traverse((o) => {
      if (!(o instanceof Mesh) || !batchable(o.material, o.geometry, scope.limits)) return;
      const mask = o.layers.mask;
      const handle = scope.registry.add(o, {
        geometry: o.geometry,
        material: o.material,
        local: null,
        castShadow: o.castShadow,
        receiveShadow: o.receiveShadow,
        colour: fitsInstanceColour(o.material, scope.limits),
      });
      o.layers.set(BATCHED_LAYER);
      undo.push(() => {
        handle.remove();
        o.layers.mask = mask;
      });
    });
    return () => undo.forEach((u) => u());
  }, [scope, copy]);
  return null;
}
