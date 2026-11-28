// The adapter of core's IHomeScope: it follows the plan on screen (docs/multi-home.md). Every plan names one home (`Dashboard.haConnection`, null = the main home the server was
// set up with); this puts that choice on every request to /api/ha/* as `X-Doshy-Home`, and tells the places that hold data of the old home to let go of it.
import { injectable } from 'inversify';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import type { IHomeScope } from '@/core/services/home-assistant/home-scope.service.interface';
import { homeOfSnapshot } from '@/features/homes/domain/home-scope.utils';
import { onPlanState } from '@/features/plans/domain/plan-state.utils';

/** A server that never says which plan is on screen (offline at start, no database) must not leave the dashboard without Home Assistant for ever: after this long the main home is assumed. */
export const KNOWN_FALLBACK_MS = 4000;

@injectable()
export class HomeScopeService implements IHomeScope {
  private home: string | null = null;
  private known = typeof window === 'undefined'; // tests and server rendering have no plan list to wait for
  private pinned = false;
  private readonly listeners = new Set<(id: string | null) => void>();
  // Everything that asks Home Assistant waits here until the plan on screen has said which home it shows (see `whenKnown`).
  private readonly gate = Promise.withResolvers<void>();
  private fallback: NodeJS.Timeout | undefined;

  constructor() {
    if (this.known) this.gate.resolve();
    // Follow the plan on screen. Not while the first sync is still deciding which plan that is, and not mid-switch: the old home stays until the new plan is there.
    onPlanState((s) => {
      if (this.pinned || s.status === 'booting' || s.status === 'switching') return;
      this.set(homeOfSnapshot(s));
    });
  }

  current(): string | null {
    return this.home;
  }

  headers(): Record<string, string> {
    return this.home === null ? {} : { [HOME_HEADER]: this.home };
  }

  onChange(listener: (id: string | null) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  whenKnown(): Promise<void> {
    if (!this.known) this.fallback ??= setTimeout(() => this.release(), KNOWN_FALLBACK_MS);
    return this.gate.promise;
  }

  pin(id: string | null): void {
    this.pinned = true;
    this.set(id);
  }

  /** Says which home the plan on screen shows. The first call also releases everything waiting in `whenKnown`. Returns true when the home changed. */
  set(id: string | null): boolean {
    const changed = this.home !== id;
    this.home = id;
    if (!this.known) this.release();
    if (changed) for (const l of this.listeners) l(id);
    return changed;
  }

  private release(): void {
    this.known = true;
    clearTimeout(this.fallback);
    this.gate.resolve();
  }
}
