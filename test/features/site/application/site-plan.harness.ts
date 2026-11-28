// A stand-in for the plans store, for the site stores' tests: they only read `plan.site`, Home Assistant's `states` and `haError`, and subscribe to changes.
//   vi.mock('@/features/plans/application/plans.store', async () => await import('@test/features/site/application/site-plan.harness'));
// Import the store under test after `vi.resetModules()` and get this same (fresh) `useStore` with `await import('@/features/plans/application/plans.store')`.
import { create } from 'zustand';
import type { Site } from '@/features/site/domain/site.model';

type States = Record<string, { attributes?: Record<string, unknown> }>;
type PlanState = { plan: { site?: Partial<Site> }; states: States; haError?: string };

export const useStore = create<PlanState>()(() => ({ plan: {}, states: {} }));
export type PlanHarnessStore = typeof useStore;

/** Back to an empty plan: the mock module is shared by every `vi.resetModules()` round of a test file, so its state would leak from test to test. */
export const reset = (store: typeof useStore) =>
  store.setState({ plan: {}, states: {}, haError: undefined }, true);

/** Replaces the plan's site (a new object, like an edit in the Site panel). */
export const setSite = (store: typeof useStore, site: Partial<Site> | undefined) =>
  store.setState((s) => ({ plan: { ...s.plan, site } }));

/** A Home Assistant poll: the same states in a new object, which the store must not mistake for a change of the site. */
export const poll = (store: typeof useStore) =>
  store.setState((s) => ({ states: { ...s.states } }));
