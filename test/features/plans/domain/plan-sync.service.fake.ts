import type { ServerPlan } from '@/core/services/db/db-http.utils';
import type { DbStorage } from '@/core/services/db/document-sync.service.interface';
import type { StashEntry } from '@/core/services/sync-status.store';
import type { DashboardList } from '@/features/plans/domain/dashboard.model';
import { publish } from '@/features/plans/domain/plan-state.utils';
import { SwitchRefused } from '@/features/plans/domain/plan-sync.errors';
import type { IPlanSync } from '@/features/plans/domain/plan-sync.service.interface';
import type { IPlansClient } from '@/features/plans/domain/plans.http.repository.interface';
import { FakeBase } from '@test/support/fake-base';

/**
 * In-memory `IPlanSync`: it keeps the plan on screen and the plan list the way the engine publishes them (`publish` of plan-state.utils, which
 * the active plan store listens to), and reads the plans from the `IPlansClient` it is given. Nothing is saved anywhere.
 *
 *  - `ready()` is the first sync: it reads the list and shows the home plan.
 *  - `hasUnsavedEdits = true` makes every switch refuse with `SwitchRefused`, as the engine does while edits are waiting.
 *  - `refreshPlans` moves the screen to the home plan when the plan on screen is gone, with the "plan-removed" notice.
 *  - `switchPlanTo` reads the plan from the client first, so a plan that is gone is the client's `ApiError` 404.
 *
 * It must share its module graph with the store under test (one copy of plan-state.utils): import both statically, or both after `vi.resetModules()`.
 */
export class FakePlanSync extends FakeBase<keyof IPlanSync> implements IPlanSync {
  hasUnsavedEdits = false;
  stash: StashEntry[] = [];
  private shown: number | null = null;

  constructor(private readonly client: IPlansClient) {
    super();
  }

  /** The first sync: the plan list is read and the home plan is on screen. */
  async ready(): Promise<void> {
    const list = await this.client.fetchDashboards().then((a) => a.list);
    this.shown = list.defaultId;
    publish({
      id: list.defaultId,
      list: list.dashboards,
      defaultId: list.defaultId,
      status: 'ready',
      notice: null,
    });
  }

  storage(name: string): DbStorage {
    this.record('storage', [name]);
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
      removeItem: (key) => void memory.delete(key),
      bind: () => undefined,
    };
  }

  async flushNow(): Promise<void> {
    await this.enter('flushNow', []);
  }

  discardLocalAndReload(): void {
    this.record('discardLocalAndReload', []);
  }

  activePlanId(): number | null {
    return this.shown;
  }

  adoptServerPlan(plan: ServerPlan): void {
    this.record('adoptServerPlan', [plan]);
  }

  async refreshPlans(): Promise<DashboardList> {
    await this.enter('refreshPlans', []);
    const { list } = await this.client.fetchDashboards();
    publish({ list: list.dashboards, defaultId: list.defaultId });
    if (this.shown !== null && !list.dashboards.some((d) => d.id === this.shown)) {
      this.shown = list.defaultId;
      publish({ id: list.defaultId, notice: 'plan-removed' });
    }
    return list;
  }

  async switchPlanTo(id: number): Promise<void> {
    await this.enter('switchPlanTo', [id]);
    if (id === this.shown) return;
    if (this.hasUnsavedEdits)
      throw new SwitchRefused("Can't switch plans while changes are waiting to be saved.");
    await this.client.fetchPlan(id);
    this.shown = id;
    publish({ id, notice: null, status: 'ready' });
  }

  dismissPlanNotice(): void {
    this.record('dismissPlanNotice', []);
    publish({ notice: null });
  }

  async resolveConflict(choice: 'server' | 'mine'): Promise<void> {
    await this.enter('resolveConflict', [choice]);
  }

  stashEntries(): StashEntry[] {
    this.record('stashEntries', []);
    return this.stash;
  }

  restoreStash(entry: StashEntry): void {
    this.record('restoreStash', [entry]);
  }

  dismissStash(entry: StashEntry): void {
    this.record('dismissStash', [entry]);
    this.stash = this.stash.filter((e) => e !== entry);
  }
}
