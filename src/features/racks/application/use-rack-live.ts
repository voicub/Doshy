'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import type { RigGear } from '@/features/racks/domain/rack-rig-gear.utils';
import { liveKey, parseLiveKey, type RackLive } from '@/features/racks/domain/rack-rig-live.utils';

// A store update asks every rack for its signature; the answer only changes with the states object (a poll), so it is computed once per (states, rack) and reused by every
// other update (a plan edit, a selection) that leaves the states alone.
const memo = new WeakMap<object, Map<string, string>>();

/**
 * What a rack's 3D rig reads from Home Assistant: ONE store subscription that boils the states of the rack's pieces and its two door contacts down to a signature string
 * (rack-rig-live.utils.ts). The hook re-renders only when that string changes, so a poll that moves nothing the rig draws costs nothing. `sig` = the rack's gear signature
 * (it keys the cache and says when the piece list changed).
 */
export function useRackLive(
  gear: readonly RigGear[],
  sig: string,
  frontDoor: string | undefined,
  rearDoor: string | undefined,
): RackLive {
  const key = useStore((s) => {
    const id = `${sig}#${frontDoor ?? ''}#${rearDoor ?? ''}`;
    let byRack = memo.get(s.states);
    if (!byRack) memo.set(s.states, (byRack = new Map()));
    let k = byRack.get(id);
    if (k === undefined)
      byRack.set(id, (k = liveKey(gear, { front: frontDoor, rear: rearDoor }, s.states)));
    return k;
  });
  return useMemo(() => parseLiveKey(key), [key]);
}
