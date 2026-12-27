'use client';
import { useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import type { BatchSpec } from '@/features/scene3d/domain/batch-registry.runtime';
import { useBatch } from './batch-scope';

/**
 * Draws these pieces as members of the scene's batches. It renders one empty group, the anchor, where the item's own matrix is read from (the pieces' `local`
 * matrices are relative to it); nothing else is added to the scene graph. Pieces go in when the list changes and out when it changes again or the item leaves.
 */
export default function BatchedParts({ specs }: { specs: readonly BatchSpec[] }) {
  const scope = useBatch();
  const anchor = useRef<Group>(null);
  useLayoutEffect(() => {
    const node = anchor.current;
    if (!scope || !node) return;
    const handles = specs.map((s) => scope.registry.add(node, s));
    return () => handles.forEach((h) => h.remove());
  }, [scope, specs]);
  return <group ref={anchor} />;
}
