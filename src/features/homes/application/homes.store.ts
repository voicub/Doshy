// The homes (Home Assistants) this Doshy knows, for the screen: the list for the Homes manager and the names that go with the plan on screen (docs/multi-home.md).
// The list is only fetched when it is needed: when a plan already shows an extra home, or when the manager opens. A single-home Doshy never asks.
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import type { IHomesClient } from '@/features/homes/domain/homes.http.repository.interface';
import {
  MAIN_NAME,
  type Home,
  type HomePatchInput,
  type HomesAnswer,
  type NewHomeInput,
  type TestHomeInput,
  type TestResult,
} from '@/features/homes/domain/homes.model';
import { HomesError } from '@/features/homes/domain/homes.errors';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import { useActivePlan, reloadPlans } from '@/features/plans/application/active-plan.store';
import { useHomeId } from './use-home-id';

type HomesData = HomesAnswer & { loaded: boolean; error: string | null };

type HomesActions = {
  /** Starts watching the plans: a plan that shows an extra home is the sign that there is more than one home, so their names are fetched, once. */
  init: () => void;
  /** Stops watching and forgets the list. */
  destroy: () => void;
  /** Read the list now (the manager after every change, and now and then while it is open so the dots stay true). */
  load: () => Promise<void>;
  /** After the homes changed: the list, and the plans (each one names its home). */
  changed: () => Promise<unknown>;
  /** The calls of the Homes manager. Each rejects with a `HomesError` carrying the plain sentence to show; the caller refreshes with `changed`. */
  add: (input: NewHomeInput) => Promise<{ home: Home }>;
  patch: (id: string, patch: HomePatchInput) => Promise<{ home: Home }>;
  /** `movePlans`: the plans that show this home show the main home instead (otherwise the server refuses while any do). */
  remove: (id: string, movePlans: boolean) => Promise<{ ok: true }>;
  test: (input: TestHomeInput) => Promise<TestResult>;
};

type HomesState = HomesData & { actions: HomesActions };

const IDLE: HomesData = {
  main: { name: MAIN_NAME, configured: true },
  homes: [],
  locked: null,
  loaded: false,
  error: null,
};

const createStore = (client: IHomesClient) =>
  create<HomesState>((set, get) => {
    let loading: Promise<void> | null = null;
    let unwatch: (() => void) | undefined;
    let generation = 0; // destroy bumps it: a list that was on its way writes nothing

    const actions: HomesActions = {
      init: () => {
        unwatch ??= useActivePlan.subscribe((s) => {
          if (!get().loaded && s.list?.some((d) => d.haConnection)) void actions.load();
        });
      },

      destroy: () => {
        unwatch?.();
        unwatch = undefined;
        generation++;
        loading = null;
        set(IDLE);
      },

      load: () => {
        const mine = generation;
        loading ??= client
          .list()
          .then((a) => mine === generation && set({ ...a, loaded: true, error: null }))
          .catch(
            (e: unknown) =>
              mine === generation &&
              set({ error: e instanceof HomesError ? e.message : 'The homes could not be read.' }),
          )
          .then(() => {
            if (mine === generation) loading = null;
          });
        return loading;
      },

      changed: () => Promise.all([actions.load(), reloadPlans()]),

      add: (input) => client.add(input),
      patch: (id, patch) => client.patch(id, patch),
      remove: (id, movePlans) => client.remove(id, movePlans),
      test: (input) => client.test(input),
    };

    return { ...IDLE, actions };
  });

export const useHomes = createStore(getInjection<IHomesClient>(HOMES_TYPES.HomesClient));
// Allowed global (docs/lifecycle-memory.md): one store subscription and a short list of homes, started once for the session.
useHomes.getState().actions.init(); // the names are wanted as soon as a plan shows an extra home, with no screen asking for them

/** Read the list now. */
export const loadHomes = (): Promise<void> => useHomes.getState().actions.load();

/** After the homes changed: the list, and the plans (each one names its home). */
export const homesChanged = (): Promise<unknown> => useHomes.getState().actions.changed();

/** The name of a home by connection id (null = the main home). A home this device has not heard of yet is "another home". */
export const homeName = (
  id: string | null,
  s: Pick<HomesData, 'homes' | 'main'> = useHomes.getState(),
): string =>
  id === null ? s.main.name : (s.homes.find((h) => h.id === id)?.name ?? 'Another home');

/**
 * What to say next to "Home Assistant" for the plan on screen: the name of its home, or null while there is only one home (nothing changes for a single-home Doshy).
 * Several homes = at least one plan shows an extra home.
 */
export function useHomeLabel(): string | null {
  const id = useHomeId();
  const several = useActivePlan((s) => !!s.list?.some((d) => d.haConnection));
  const loaded = useHomes((s) => s.loaded);
  const name = useHomes((s) => homeName(id, s));
  if (id !== null && !loaded) return null; // the names are still on their way: nothing is better than a wrong one
  return several || id !== null ? name : null;
}
