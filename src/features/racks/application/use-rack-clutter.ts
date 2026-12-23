'use client';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { isClutter } from '@/features/racks/domain/rack-rig-clutter.utils';
import { useRackUi } from './rack-ui.store';

/**
 * True while a rack is open and this piece stands in the way of it (rack-rig-clutter.utils.ts): ItemMesh then sinks it like Room mode sinks another room's furniture.
 * Costs one boolean selector per piece; with no rack open it answers false without looking at the plan.
 */
export function useRackClutter(item: Item): boolean {
  const open = useRackUi((s) => s.open);
  return useStore((s) => {
    if (!open || open === item.id) return false;
    const rack = s.plan.items.find((i) => i.id === open);
    return isClutter(rack, item, CATALOG[item.kind], (e) => levelIdOf(s.plan, e));
  });
}
