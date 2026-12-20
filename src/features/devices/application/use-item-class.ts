'use client';
import { classifyState, type EntityClass } from '@/features/devices/domain/entity-class.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';

/** What the item's linked entity is (a light, a fan, ...), or undefined when nothing is linked. A string, so a poll that changes nothing about it renders nothing again. */
export function useItemClass(
  item: Pick<Item, 'entity'> & { kind?: string },
): EntityClass | undefined {
  return useStore((s) =>
    item.entity ? classifyState(item.entity, s.states[item.entity], item.kind).cls : undefined,
  );
}
