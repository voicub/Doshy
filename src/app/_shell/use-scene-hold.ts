'use client';
import { useEffect, useState } from 'react';
import { useCarModels } from '@/features/cars/application/car-model.store';
import { useCustom } from '@/features/catalog/application/custom.store';
import { useSync } from '@/core/services/sync-status.store';
import {
  SHOWN_FRAMES,
  SHOWN_WAIT_MS,
  START_WAIT_MS,
} from '@/features/models/domain/scene-ready.utils';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { releaseGate, startPlanGate } from './scene-gate.runtime';

/** `holding`: the loading screen stays. `leaving`: the models are drawn, the screen fades. `gone`: it is removed. */
export type Hold = 'holding' | 'leaving' | 'gone';

const LEAVE_MS = 260; // the fade of the splash (boot-splash.css); nothing moves under reduced motion or on Eco, the element is just removed

type Persisted = {
  hasHydrated: () => boolean;
  onFinishHydration: (fn: () => void) => () => void;
};

/** True once a persisted store has read what was saved (its pieces are in the catalog, its choices are known). */
function useHydrated(p: Persisted): boolean {
  const [done, setDone] = useState(p.hasHydrated());
  useEffect(() => {
    setDone(p.hasHydrated());
    return p.onFinishHydration(() => setDone(true));
  }, [p]);
  return done;
}

/**
 * How long the loading screen (the boot splash, or an embedded card's own wait) stays: until the plan is loaded, the imported models and skin pictures its pieces in view
 * need are loaded, parsed and warmed on the GPU (scene-gate.runtime.ts), and the scene drew a couple of frames with them in place. Safeguards: the models wait at most
 * `maxWaitMs` (the rest pops in as before), a missing model or an unreachable server counts as settled, and a plan that never arrives (`START_WAIT_MS`) does not hold the screen.
 * Call it after the effects that set the embedded view (`EmbedDashboard`): the start reads the room and the level they chose.
 */
export function useSceneHold(embed: boolean): Hold {
  const planReady = useActivePlan((s) => s.status === 'ready');
  const piecesReady = useHydrated(useCustom.persist);
  const carsReady = useHydrated(useCarModels.persist);
  const phase = useSceneReady((s) => s.phase);
  const unreachable = useSync((s) => s.phase === 'offline' || s.phase === 'error'); // the server said so: there is no plan coming to wait for
  const frames = useSceneReady((s) => s.frames);
  const [hold, setHold] = useState<Hold>('holding');

  useEffect(() => {
    if (planReady && piecesReady && carsReady) startPlanGate(embed);
  }, [planReady, piecesReady, carsReady, embed]);

  useEffect(() => {
    const timer = setTimeout(() => useSceneReady.getState().skipIfIdle(), START_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (unreachable) useSceneReady.getState().skipIfIdle();
  }, [unreachable]);

  useEffect(() => {
    if (phase !== 'ready') return;
    if (frames >= SHOWN_FRAMES) return setHold('leaving');
    const timer = setTimeout(() => setHold('leaving'), SHOWN_WAIT_MS);
    return () => clearTimeout(timer);
  }, [phase, frames]);

  useEffect(() => {
    if (hold !== 'leaving') return;
    performance.mark('gate:leaving');
    releaseGate();
    const timer = setTimeout(() => setHold('gone'), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [hold]);

  return hold;
}
