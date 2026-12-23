'use client';
import { useCallback, type KeyboardEvent } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { ElevationDevice } from '@/features/racks/domain/rack-elevation.utils';
import { checkFit } from '@/features/racks/domain/rack-fit.utils';
import { uRange, gearName } from '@/features/racks/domain/rack-names.utils';
import { fitSentence, nudgeGear, removeGear } from '@/features/racks/domain/rack-ops.utils';
import { useRackUi } from './rack-ui.store';
import { rackEdit } from './use-rack-edit';

/** Why one row up or down is refused, in a sentence (the pure edit only answers null). */
export function whyNudge(plan: Plan, rack: Item, item: Item, du: number): string {
  if (!item.mount) return '';
  return fitSentence(
    checkFit(rack, plan.items, item.kind, { ...item.mount, u: item.mount.u + du }, item.id),
  );
}

type Args = {
  rack: Item;
  /** Devices of the face on screen, top row first. */
  devices: readonly ElevationDevice[];
  editable: boolean;
  /** Said politely; `undo` offers the Undo button next to it. */
  say: (text: string, undo?: boolean) => void;
  /** Moves the keyboard focus to a device of the elevation. */
  focusItem: (id: string) => void;
};

/**
 * Keys of the elevation, acting on the focused device: arrow up and down move it one U, `[` and `]` or arrow left and right walk to the previous and next device, Home and End to the
 * first and last, Enter or Space select it, Delete removes it (with Undo), Escape lets go of it. An Escape with nothing selected is left for the panel, which closes.
 */
export function useRackKeys({ rack, devices, editable, say, focusItem }: Args) {
  return useCallback(
    (e: KeyboardEvent<Element>) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const ui = useRackUi.getState();
      const focusId = (e.target as Element).closest?.('[data-rk-id]')?.getAttribute('data-rk-id');
      const at = devices.findIndex((d) => d.item.id === focusId);
      const from = at >= 0 ? at : devices.findIndex((d) => d.item.id === ui.selected);
      const walk = (to: number) => {
        const next = devices[Math.min(devices.length - 1, Math.max(0, to))];
        if (!next) return;
        e.preventDefault();
        ui.select(next.item.id);
        focusItem(next.item.id);
      };
      if (e.key === 'Escape' && ui.selected) {
        e.preventDefault();
        return ui.select(null);
      }
      if (e.key === '[' || e.key === 'ArrowLeft') return walk(from < 0 ? 0 : from - 1);
      if (e.key === ']' || e.key === 'ArrowRight') return walk(from < 0 ? 0 : from + 1);
      if (e.key === 'Home') return walk(0);
      if (e.key === 'End') return walk(devices.length - 1);
      const device = devices[at];
      if (!device) return;
      const id = device.item.id;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        ui.select(id);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!editable || device.n === 0) return;
        const du = e.key === 'ArrowUp' ? 1 : -1;
        const plan = useStore.getState().plan;
        const u = (device.item.mount?.u ?? 0) + du;
        if (rackEdit((p) => nudgeGear(p, id, du)))
          say(`${gearName(device.item)} is at ${uRange(u, device.n)}.`);
        else say(whyNudge(plan, rack, device.item, du));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && editable) {
        e.preventDefault();
        const name = gearName(device.item);
        const next = devices[at + 1] ?? devices[at - 1];
        if (rackEdit((p) => removeGear(p, id))) {
          say(`Removed ${name}.`, true);
          ui.select(next?.item.id ?? null);
          if (next) focusItem(next.item.id);
        }
      }
    },
    [rack, devices, editable, say, focusItem],
  );
}
