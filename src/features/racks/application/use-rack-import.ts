'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';
import '@/features/twin-sync/domain/twin.module';
import {
  applyImport,
  setRackDoor,
  type PreviewLine,
} from '@/features/racks/domain/rack-import-preview.utils';
import { setRackLightEntity } from '@/features/racks/domain/rack-import-light.utils';
import { refreshMounted, type Refresh } from '@/features/racks/domain/rack-import-refresh.utils';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { useRackUi } from './rack-ui.store';

export type RackScan = {
  /** The states as they were at the last scan (the wizard works on a snapshot, so rows do not jump while it is open). */
  states: HAState[];
  /** The registry, when Home Assistant gave it; undefined while it loads or when it could not be read. */
  registry: HaRegistry | undefined;
  /** The registry could not be read at all (offline, or the route refused). */
  registryFailed: boolean;
  busy: boolean;
  /** Reads again. `fresh` asks Home Assistant for newer states first (Check again); the first scan uses the states already on screen. */
  scan: (fresh: boolean) => void;
};

/**
 * The wizard's source: a snapshot of the live states and the registry, read the way the Twin sync tab reads it (the registry client behind its DI symbol, through our own
 * /api/ha/registry route). Read only: nothing is written to Home Assistant. Scans once when the wizard opens.
 */
export function useRackScan(): RackScan {
  const [states, setStates] = useState<HAState[]>(() => Object.values(useStore.getState().states));
  const [registry, setRegistry] = useState<HaRegistry | undefined>();
  const [registryFailed, setRegistryFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const alive = useRef(true);
  const round = useRef(0);

  const scan = useCallback((fresh: boolean) => {
    const mine = ++round.current;
    setBusy(true);
    void (async () => {
      if (fresh) await useStore.getState().refreshStates();
      let reg: HaRegistry | undefined;
      let failed = false;
      try {
        reg = await getInjection<ITwinRegistryClient>(TWIN_TYPES.RegistryClient).fetch();
      } catch {
        failed = true; // the wizard says plainly that devices are grouped by their names then
      }
      if (!alive.current || mine !== round.current) return;
      setStates(Object.values(useStore.getState().states));
      setRegistry(reg);
      setRegistryFailed(failed);
      setBusy(false);
    })();
  }, []);

  useEffect(() => {
    alive.current = true;
    scan(false);
    return () => {
      alive.current = false;
    };
  }, [scan]);

  return { states, registry, registryFailed, busy, scan };
}

/** Edits are off on the read-only guest page and while a past moment is replayed. */
const readOnly = (): boolean => isReplaying() || onGuestPage();

/**
 * Mount the previewed devices in the rack as ONE undo step, select the first new one and open the rack on it. Null when the page is read-only; `left` counts devices that
 * did not fit after all (the plan changed since the preview).
 */
export function importIntoRack(
  rackId: string,
  lines: readonly PreviewLine[],
): { ids: string[]; left: number } | null {
  if (readOnly() || !lines.length) return null;
  const out = { ids: [] as string[], left: 0 };
  useStore.getState().editPlan((plan) => {
    const done = applyImport(plan, rackId, lines);
    out.ids = done.ids;
    out.left = done.left;
    return done.plan;
  });
  const ui = useRackUi.getState();
  if (ui.open !== rackId) ui.openRack(rackId);
  if (out.ids[0]) useRackUi.getState().select(out.ids[0]);
  return out;
}

/** Link a contact sensor as the door of a rack that has none, as ONE undo step. False when read-only or the rack already has a door. */
export function linkRackDoor(rackId: string, entity: string): boolean {
  if (readOnly()) return false;
  const s = useStore.getState();
  const next = setRackDoor(s.plan, rackId, entity);
  if (!next) return false;
  s.editPlan(() => next);
  return true;
}

/** Link a light as the LED strip of a rack that has none, as ONE undo step. False when read-only or the rack already has one. */
export function linkRackLight(rackId: string, entity: string): boolean {
  if (readOnly()) return false;
  const s = useStore.getState();
  const next = setRackLightEntity(s.plan, rackId, entity);
  if (!next) return false;
  s.editPlan(() => next);
  return true;
}

/** Bring the pieces already mounted up to date with a scan (name and Home Assistant links, never position or kind), as ONE undo step. Null when read-only or nothing changes. */
export function refreshRackPieces(candidates: readonly ImportCandidate[]): Refresh | null {
  if (readOnly()) return null;
  const s = useStore.getState();
  const done = refreshMounted(s.plan, candidates);
  if (done.plan === s.plan) return null;
  s.editPlan(() => done.plan);
  return done;
}
