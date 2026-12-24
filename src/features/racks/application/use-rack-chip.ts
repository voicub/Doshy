'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { rackChipOf, type RackChip } from '@/features/racks/domain/rack-scene-chip.utils';

/**
 * What the chip on a rack says (its strip light and the doors its contacts report open), as a stable object: the selector returns it as text, so a poll that changes nothing
 * about this rack's light or doors does not render the chip, and a change does once.
 */
export function useRackChip(rack: Item): RackChip | null {
  const key = useStore((s) => JSON.stringify(rackChipOf(rack, s.states)));
  return useMemo(() => JSON.parse(key) as RackChip | null, [key]);
}
