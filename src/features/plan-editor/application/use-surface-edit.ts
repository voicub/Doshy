'use client';
import { useRef } from 'react';
import {
  withSurfaceAll,
  withSurfaceMaterial,
  type ItemSurface,
} from '@/features/models/domain/model-surface.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';

/** A change to glossiness (`rough`, 0 = mirror smooth, 1 = matt) and metal; `null` clears a field. */
export type SurfacePatch = { rough?: number | null; metal?: number | null };

export type SurfaceEdit = {
  /** Changes the whole piece's surface. One undo step, or part of the open drag's step. */
  all: (patch: SurfacePatch) => void;
  /** Changes one material's surface (an imported model only). */
  material: (key: string, patch: SurfacePatch) => void;
  /** Back to the finish the catalog or the model's file gives. */
  clear: () => void;
  /** Pointer and focus handlers for a slider: the whole drag is one undo step. */
  drag: {
    onPointerDown: () => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onBlur: () => void;
  };
};

/** Writes `Item.surface` of one placed piece through the plans store, the way useSkinEdit writes `Item.skin`. */
export function useSurfaceEdit(item: Item): SurfaceEdit {
  const patch = useStore((s) => s.patch);
  const open = useRef(false);
  // read the newest surface: a slider drag writes many times before the next render
  const latest = (): ItemSurface | undefined =>
    useStore.getState().plan.items.find((i) => i.id === item.id)?.surface;
  const save = (surface: ItemSurface | undefined) => patch('item', item.id, { surface });
  const end = () => {
    if (!open.current) return;
    open.current = false;
    useStore.getState().endEdit();
  };
  return {
    all: (p) => save(withSurfaceAll(latest(), p)),
    material: (key, p) => save(withSurfaceMaterial(latest(), key, p)),
    clear: () => save(undefined),
    drag: {
      onPointerDown: () => {
        if (open.current || useStore.getState().gesture) return;
        useStore.getState().beginEdit();
        open.current = true;
      },
      onPointerUp: end,
      onPointerCancel: end,
      onBlur: end,
    },
  };
}
