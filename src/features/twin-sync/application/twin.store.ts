'use client';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/twin-sync/domain/twin.module';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import { fixContextOf } from '@/features/twin-sync/domain/twin-fix-context.utils';
import { applyActions } from '@/features/twin-sync/domain/twin-fixes.utils';
import type { FixAction, TwinReport } from '@/features/twin-sync/domain/twin-finding.model';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';
import { restoreIn } from '@/features/twin-sync/domain/twin-prefs.utils';
import {
  applySync,
  type SyncChoice,
  type SyncPlan,
  type SyncResult,
} from '@/features/twin-sync/domain/twin-sync.utils';

type TwinState = {
  registry: HaRegistry | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  report: TwinReport | null;
  /** ms since 1970 of the last diff. */
  computedAt: number;
  /** Reads the registries (once; `force` asks again) and compares. */
  load: (force?: boolean) => Promise<void>;
  /** Compares the plan on screen with Home Assistant's states and registries again. Does nothing while a replay is showing. */
  recompute: () => void;
  /** Applies fixes as ONE undo step of the plan, then compares again. Refused during a replay (the states on screen are the past). */
  apply: (actions: readonly FixAction[]) => boolean;
  restore: (id: string) => void;
  /** Runs the sync from Home Assistant (the preview the owner confirmed) as ONE undo step; null when refused. */
  sync: (plan: SyncPlan, choice: SyncChoice) => SyncResult | null;
};

const client = getInjection<ITwinRegistryClient>(TWIN_TYPES.RegistryClient);
let inflight: Promise<void> | null = null;
let epoch = 0; // counts the homes shown so far: an answer from an older one is dropped

export const useTwin = create<TwinState>((set, get) => ({
  registry: null,
  status: 'idle',
  error: null,
  report: null,
  computedAt: 0,
  load: (force = false) => {
    if (!force && get().status === 'ready') return Promise.resolve();
    inflight ??= (async () => {
      const mine = epoch;
      set({ status: 'loading' });
      try {
        const registry = await client.fetch();
        if (mine !== epoch) return;
        set({ registry, status: 'ready', error: null });
        get().recompute();
      } catch (e) {
        if (mine === epoch) set({ status: 'error', error: errorMessage(e) });
      } finally {
        if (mine === epoch) inflight = null;
      }
    })();
    return inflight;
  },
  recompute: () => {
    const { registry } = get();
    if (!registry || isReplaying()) return;
    const { plan, states } = useStore.getState();
    set({ report: diffPlan({ plan, states, registry, now: Date.now() }), computedAt: Date.now() });
  },
  apply: (actions) => {
    const { registry } = get();
    if (!registry || isReplaying() || !actions.length) return false;
    const s = useStore.getState();
    const ctx = fixContextOf({ plan: s.plan, states: s.states, registry, now: Date.now() });
    s.editPlan((plan) => applyActions(plan, actions, ctx));
    get().recompute();
    return true;
  },
  sync: (preview, choice) => {
    const { registry } = get();
    if (!registry || isReplaying()) return null;
    const s = useStore.getState();
    const out: { result: SyncResult | null } = { result: null };
    s.editPlan((plan) => {
      out.result = applySync(
        { plan, states: s.states, registry, now: Date.now() },
        preview,
        choice,
      );
      return out.result.plan;
    });
    get().recompute();
    return out.result;
  },
  restore: (id) => {
    useStore.getState().editPlan((plan) => restoreIn(plan, id));
    get().recompute();
  },
}));

let watching = 0; // watches running: a home change reloads the registries only for a screen that shows the twin

const reset = () => {
  epoch++; // an answer still on its way is dropped
  inflight = null;
  useTwin.setState({ registry: null, status: 'idle', error: null, report: null, computedAt: 0 });
};

// Another home on screen: its registries are not this home's.
onHomeChange(() => {
  reset();
  if (watching) void useTwin.getState().load();
});

/** The Live view goes away: the registries (every entity Home Assistant knows) and the report are released; the next watch reads them again. */
export const destroyTwin = reset;

const PLAN_DEBOUNCE_MS = 400;
const STATES_THROTTLE_MS = 15_000;

/**
 * Keeps the report fresh: after a plan edit (a moment later), and, outside Eco, when the states change (at most every 15 seconds). Eco compares on plan edits and when the panel
 * asks, with no timer running in between. Returns what stops it.
 */
export function startTwinWatch(eco: boolean): () => void {
  watching++;
  void useTwin.getState().load();
  let planTimer: number | undefined;
  let lastStates = 0;
  let statesTimer: number | undefined;
  let prev = useStore.getState();
  const unsub = useStore.subscribe((s) => {
    if (s.plan !== prev.plan) {
      clearTimeout(planTimer);
      planTimer = window.setTimeout(() => useTwin.getState().recompute(), PLAN_DEBOUNCE_MS);
    } else if (!eco && s.states !== prev.states && !statesTimer) {
      const wait = Math.max(0, lastStates + STATES_THROTTLE_MS - Date.now());
      statesTimer = window.setTimeout(() => {
        statesTimer = undefined;
        lastStates = Date.now();
        useTwin.getState().recompute();
      }, wait);
    }
    prev = s;
  });
  return () => {
    watching--;
    unsub();
    clearTimeout(planTimer);
    clearTimeout(statesTimer);
  };
}
