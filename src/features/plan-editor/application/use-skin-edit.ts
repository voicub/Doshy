'use client';
import { useRef } from 'react';
import { withSkinMaterial, type SkinMaterial } from '@/features/models/domain/model-skin.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';

export type SkinEdit = {
  /** Sets one material's skin (`null` = back to the model's own look). One undo step, or part of the open drag's step. */
  set: (key: string, value: SkinMaterial | null) => void;
  /** Every material back to the model's own look. */
  clear: () => void;
  /** Pointer and focus handlers for a slider: the whole drag is one undo step. */
  drag: {
    onPointerDown: () => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onBlur: () => void;
  };
};

/** Writes `Item.skin` of one placed piece through the plans store, the way ModelColours writes `Item.tint`. */
export function useSkinEdit(item: Item): SkinEdit {
  const patch = useStore((s) => s.patch);
  const open = useRef(false);
  // read the newest skin: a slider drag writes many times before the next render
  const latest = () => useStore.getState().plan.items.find((i) => i.id === item.id)?.skin;
  const end = () => {
    if (!open.current) return;
    open.current = false;
    useStore.getState().endEdit();
  };
  return {
    set: (key, value) => patch('item', item.id, { skin: withSkinMaterial(latest(), key, value) }),
    clear: () => patch('item', item.id, { skin: undefined }),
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
