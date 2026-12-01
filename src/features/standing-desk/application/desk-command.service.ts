// Moving a desk: the plan keeps the new height (and the pieces standing on the desk move with it, one undo step) and, when the desk is linked to a real one that can be
// told to move, the guarded Home Assistant service path (the one every other device control uses) asks the real desk for the same height. Nothing is sent unless one of
// these is called by a press, a click or a drag that ends.
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { setDeskHeightIn } from '@/features/standing-desk/domain/desk-carry.utils';
import { deskServiceCall } from '@/features/standing-desk/domain/desk-entity.utils';
import {
  clampHeight,
  deskHeight,
  deskRange,
  withDeskMemory,
} from '@/features/standing-desk/domain/desk-height.utils';
import { COMMAND_HOLD_S } from '@/features/standing-desk/domain/desk-motion.utils';
import { deskLiveOf, deskNow } from './desk-live.runtime';

const actions = () => getInjection<IDeviceActionsService>(DEVICES_TYPES.ActionsService);

/** Controls are off while a past moment is replayed and on the read-only guest page. */
const locked = () => isReplaying() || onGuestPage();

/** The desk piece and its range, or null. */
function deskOf(id: string) {
  const item = useStore.getState().plan.items.find((i) => i.id === id);
  const def = item && CATALOG[item.kind];
  const range = deskRange(def);
  return item && def && range ? { item, def, range } : null;
}

/** Stores the desk's height in the plan: the pieces on it move with it, one undo step (inside a drag it joins the drag's step). Does not touch a real desk. */
export function commitDeskHeight(id: string, height: number): void {
  if (locked() || !deskOf(id)) return;
  useStore.getState().editPlan((plan) => setDeskHeightIn(plan, id, height));
}

/** Asks the real desk the item is linked to for its stored height. Resolves to an error sentence, or null (also when there is nothing to ask). */
export async function sendDeskHeight(id: string): Promise<string | null> {
  const d = deskOf(id);
  const entity = d?.item.entity;
  if (locked() || !d || !entity) return null;
  const h = deskHeight(d.item.params, d.range);
  const call = deskServiceCall(entity, useStore.getState().states[entity], d.range, h);
  if (!call) return null;
  const live = deskLiveOf(id);
  if (live) live.command = { h, until: deskNow() + COMMAND_HOLD_S };
  const err = await actions().runService(call);
  if (err && live) live.command = undefined;
  return err ? `Could not move the desk: ${err}` : null;
}

/** Moves the desk to `height`: stored in the plan and sent to the real desk. */
export async function moveDesk(id: string, height: number): Promise<string | null> {
  const d = deskOf(id);
  if (!d) return null;
  commitDeskHeight(id, clampHeight(d.range, height));
  return sendDeskHeight(id);
}

/** Stores the desk's current height in memory slot `slot` (1..4). */
export function storeDeskMemory(id: string, slot: number): void {
  const d = deskOf(id);
  if (locked() || !d) return;
  const params = withDeskMemory(d.item.params, d.range, slot, deskHeight(d.item.params, d.range));
  useStore.getState().patch('item', id, { params });
}
