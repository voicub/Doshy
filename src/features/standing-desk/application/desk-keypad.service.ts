// The keypad of a desk in the 3D view: hold an arrow and the desk runs until it is let go (a real desk does the same), a quick tap moves it a few centimetres,
// a double tap jumps to a memory (up: memory 2, down: memory 1). The height is stored, and sent to a real desk, when the press ends.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import {
  DESK_NUDGE,
  clampHeight,
  deskMemory,
  deskRange,
} from '@/features/standing-desk/domain/desk-height.utils';
import { isDeskSensor } from '@/features/standing-desk/domain/desk-sensor.utils';
import { moveDesk } from './desk-command.service';
import { deskLiveOf } from './desk-live.runtime';

const TAP_MS = 250;

/** The arrow went down: the desk starts to run toward the end of its range. Ends on the next pointer up or cancel anywhere. */
export function pressDeskArrow(id: string, dir: 1 | -1): void {
  const live = deskLiveOf(id);
  const item = useStore.getState().plan.items.find((i) => i.id === id);
  const range = deskRange(item && CATALOG[item.kind]);
  if (!live || !range || isReplaying() || onGuestPage() || isDeskSensor(item?.entity)) return; // the keypad is dead in a replay, on the read-only guest page and on a desk a contact sensor decides
  const from = live.shown;
  const at = performance.now();
  live.hold = dir;
  const end = () => {
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    live.hold = undefined;
    const tap = performance.now() - at < TAP_MS;
    void moveDesk(id, clampHeight(range, tap ? from + dir * DESK_NUDGE : live.shown));
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/** A double tap on an arrow: up goes to memory 2 (standing unless stored over), down to memory 1 (sitting). */
export function recallDeskMemory(id: string, dir: 1 | -1): void {
  const item = useStore.getState().plan.items.find((i) => i.id === id);
  const range = deskRange(item && CATALOG[item.kind]);
  if (isDeskSensor(item?.entity)) return;
  const h = item && range ? deskMemory(item.params, range, dir > 0 ? 2 : 1) : null;
  if (h !== null) void moveDesk(id, h);
}
