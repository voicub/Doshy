'use client';
import { useThree } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useKnobs } from '@/core/lib/quality.store';
import type { BatchLimits } from '@/features/scene3d/domain/batch-eligible.utils';
import { BatchRegistry } from '@/features/scene3d/domain/batch-registry.runtime';
import { probe } from './dev-probe.utils';

/** What a piece needs to join the scene's batches: the registry and the limits its material must fit in. */
export type BatchContext = { registry: BatchRegistry; limits: BatchLimits };

const BatchCtx = createContext<BatchContext | null>(null);

/** The batches of the scene this component is in, or null (not enabled, the browser cannot multi draw, a thumbnail or a guest scene): the piece then draws as plain meshes. */
export const useBatch = (): BatchContext | null => useContext(BatchCtx);

/** The most point light shadow maps a lit shader samples (src/features/scene3d/domain/point-shadow.utils.ts keeps it at 9). */
const POINT_SHADOWS = 9;

/** A developer or bench override of the tier's choice: `localStorage['doshy.batching']` = 'on' or 'off'. */
function override(): boolean | null {
  try {
    const v = localStorage.getItem('doshy.batching');
    return v === 'on' ? true : v === 'off' ? false : null;
  } catch {
    return null; // storage blocked
  }
}

/**
 * Holds the scene's `BatchedMesh` host: children register static pieces with `useBatch()`, the host (the LAST child, so every item's matrix is current when it
 * reads them) draws them. Wraps the part of the scene that holds the placed items. Batching needs the multi draw extension (one call for many instances); without
 * it the pieces simply stay meshes.
 */
export default function BatchScope({ children }: { children: ReactNode }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const knobs = useKnobs();
  const on = override() ?? knobs.batching;
  const maxTextures = gl.capabilities.maxTextures;
  const pointShadows = knobs.pointShadows ? POINT_SHADOWS : 0;
  const ctx = useMemo<BatchContext | null>(
    () =>
      on && gl.extensions.has('WEBGL_multi_draw')
        ? { registry: new BatchRegistry(), limits: { maxTextures, pointShadows } }
        : null,
    [on, gl, maxTextures, pointShadows],
  );
  useEffect(() => {
    if (!ctx) return;
    ctx.registry.setOnChange(invalidate);
    probe({ batch: ctx.registry });
    return () => ctx.registry.dispose();
  }, [ctx, invalidate]);
  return (
    <BatchCtx.Provider value={ctx}>
      {children}
      {ctx && <primitive object={ctx.registry.host} />}
    </BatchCtx.Provider>
  );
}
