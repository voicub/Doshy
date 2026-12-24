'use client';
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { gearDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { headerFacts, type HeaderFacts } from '@/features/racks/domain/rack-header.utils';
import { readoutOf, type Chip, type RackStatus } from '@/features/racks/domain/rack-readout.utils';
import type { States } from '@/features/racks/domain/rack-reading.utils';
import { deviceStatus, stoppedServices } from '@/features/racks/domain/rack-service.utils';
import { rackStats } from '@/features/racks/domain/rack-stats.utils';

/** The rack item and what is mounted in it, recomputed only when the plan's items change. */
export function useRackData(rackId: string | null): { rack: Item | undefined; mounted: Item[] } {
  const items = useStore((s) => s.plan.items);
  return useMemo(
    () => ({
      rack: rackId ? items.find((i) => i.id === rackId && CATALOG[i.kind]?.rack) : undefined,
      mounted: rackId ? items.filter((i) => i.mount?.rack === rackId) : [],
    }),
    [items, rackId],
  );
}

/** The header figures of a rack, recomputed on a state poll but only re-rendering when a figure changed. */
export function useRackFacts(rackId: string): HeaderFacts {
  return useStore(
    useShallow((s) => headerFacts(rackStats(s.plan, rackId, s.states, (k) => CATALOG[k]))),
  );
}

/** `stopped` is how many of the device's services are stopped (0 for a device with none). */
export type DeviceLive = { status: RackStatus; chips: Chip[]; stopped: number };

const liveKey = (id: string, l: DeviceLive) =>
  `${id}:${l.status}:${l.stopped}:${l.chips.map((c) => `${c.text}${c.level}`).join(',')}`;

function liveOf(mounted: readonly Item[], states: States): Map<string, DeviceLive> {
  const out = new Map<string, DeviceLive>();
  const now = Date.now();
  for (const it of mounted)
    out.set(it.id, {
      status: deviceStatus(it, states),
      chips: readoutOf(it, gearDefOf(it.kind), states, now),
      stopped: stoppedServices(it, states).length,
    });
  return out;
}

/** Status LED and readout chips of every device. A poll that changes nothing a chip shows does not re-render the panel: the selector compares one signature string. */
export function useRackLive(mounted: readonly Item[]): Map<string, DeviceLive> {
  const signature = useStore((s) =>
    [...liveOf(mounted, s.states)].map(([id, l]) => liveKey(id, l)).join('|'),
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => liveOf(mounted, useStore.getState().states), [mounted, signature]);
}
