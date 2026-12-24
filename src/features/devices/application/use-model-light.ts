'use client';
import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { ItemFrame } from '@/features/devices/domain/item-frame.model';
import type { GlowMaterial } from '@/features/models/domain/model-tint-apply.utils';
import type { Item } from '@/features/plans/domain/plan.model';

/**
 * A light made from a model: hands the model's glowing materials to the item's frame, so the linked light's colour, brightness, effect and on/off drive them like the glow parts of a
 * catalog lamp (src/features/devices/application/use-item-frame.ts), and says where its point light sits (metres from the item's centre, at the item's size). A catalog piece is not
 * touched: its glow parts register themselves. The frame loop is asked for a frame so the glow is painted right after the model loads or the owner changes which materials glow.
 */
export function useModelLight(
  item: Pick<Item, 'w' | 'd'>,
  def: Def,
  glow: readonly GlowMaterial[],
  frame: ItemFrame,
): { x: number; z: number; drop: number } {
  const invalidate = useThree((s) => s.invalidate);
  const model = !!def.model;
  useLayoutEffect(() => {
    if (!model) return;
    frame.glowMats.current = [...glow];
    invalidate();
  }, [model, glow, frame, invalidate]);
  const at = def.light;
  const placed = model && !!at?.role; // the owner put the emitter inside the model: the light sits exactly there, not a little below like a catalog lamp's
  return {
    x: ((at?.x ?? 0) * item.w) / def.w,
    z: ((at?.z ?? 0) * item.d) / def.d,
    drop: placed ? 0 : 0.15,
  };
}
