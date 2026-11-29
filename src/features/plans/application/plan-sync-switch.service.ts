import { NetError, type ServerPlan } from '@/core/services/db/db-http.utils';
import { setPhase, type StashEntry } from '@/core/services/sync-status.store';
import type { DashboardList } from '@/features/plans/domain/dashboard.model';
import {
  asPersisted,
  putField,
  takeField,
  type Persisted,
} from '@/features/plans/domain/plan-merge.utils';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';
import { markSeen, readStash } from '@/features/plans/domain/plan-stash.utils';
import { planStatus, publish } from '@/features/plans/domain/plan-state.utils';
import { SwitchRefused } from '@/features/plans/domain/plan-sync.errors';
import { ACTIVE_PLAN_KEY } from '@/features/plans/domain/plan-sync.constants';
import { forget, read, store, write } from './local-copy.utils';
import type { Doc, PlanSyncContext } from './plan-sync-context.utils';

type StashChoice = { reason: string; loud: boolean; upload: boolean };
type LoadedPlan = { plan: ServerPlan; rest: Persisted | null };

/** What changes the plan on screen after the start: a kept plan or a server plan taking its place, the conflict choice, switching to another plan, a deleted plan, a backup import. */
export function createSwitcher(c: PlanSyncContext) {
  const { s, client, stash, helpers: h, hooks } = c;

  /** Write a plan from the server into the local copy and tell the store. `keep`: the plan now on this device is kept (and maybe sent to the server) first. */
  function applyServerPlan(server: ServerPlan, keep: StashChoice | null) {
    const doc = h.planDoc();
    if (!doc) return;
    if (keep) stash.stashLocal(doc, keep.reason, keep.loud, keep.upload);
    const local = read(doc.name);
    const text = putField(
      local ? (takeField(local, 'plan')?.rest ?? null) : null,
      'plan',
      server.plan,
      server.format,
    );
    write(doc.name, text);
    doc.last = text;
    s.planRev = server.rev;
    s.lastPlanJson = JSON.stringify(server.plan);
    h.endConflict();
    h.clearDirty(doc.name);
    doc.onData();
    stash.refreshBanner();
  }

  /** Show a plan the server just returned (after "Restore" in the Data panel). */
  const adoptServerPlan = (p: ServerPlan): void =>
    applyServerPlan(p, { reason: 'before restoring a version', loud: false, upload: false });

  /** Make a kept plan the plan on screen again. The plan being replaced is kept first, and the server keeps its own working plan as a saved version. */
  function restoreStash(e: StashEntry): void {
    const doc = h.planDoc();
    const st = store();
    const text = st ? readStash(st, e.slot) : null;
    const taken = text ? takeField(text, 'plan') : null;
    if (!doc || !st || !taken || taken.value === undefined) return;
    stash.stashLocal(doc, 'before restoring an earlier version', false, true);
    const local = read(doc.name);
    const next = putField(
      (local ? takeField(local, 'plan')?.rest : null) ?? taken.rest,
      'plan',
      taken.value,
      doc.version,
    );
    write(doc.name, next);
    doc.last = next;
    s.lastPlanJson = null; // send it even if it looks like what the server has
    s.forceOverwrite = true;
    s.editedAt = Date.now();
    h.endConflict();
    h.markDirty(doc.name);
    markSeen(st, e);
    h.saveMeta();
    doc.onData();
    hooks.schedule(doc, 0);
    stash.refreshBanner();
  }

  /**
   * The two choices when this device and the server hold different plans. "mine" keeps this device's plan and saves it over the server's (the server's
   * is kept as a saved version). "server" loads the server's plan; this device's plan is kept first (rotating stash + a saved version on the server).
   */
  async function resolveConflict(choice: 'server' | 'mine'): Promise<void> {
    const pending = s.conflict;
    const doc = h.planDoc();
    if (!pending || !doc) return;
    if (choice === 'server') {
      if (pending.server)
        applyServerPlan(pending.server, { reason: 'before loading', loud: true, upload: true });
      else h.endConflict();
      return;
    }
    const id = s.planId;
    const taken = takeField(read(doc.name) ?? '', 'plan');
    if (!taken || taken.value === undefined || id === null) return;
    try {
      const r = await client.savePlan(id, {
        plan: taken.value,
        baseRev: pending.server?.rev ?? 0,
        format: taken.rest.version,
        overwrite: true,
      });
      s.planRev = r.rev;
      s.lastPlanJson = JSON.stringify(taken.value);
      h.endConflict();
      h.clearDirty(doc.name);
      setPhase('saved');
    } catch (e) {
      hooks.fail(e); // another device saved again: the choice now offers that newer copy
    }
  }

  /** Read the plan list now (after this device changed a plan). When the plan on screen is gone the screen moves to the home plan. */
  async function refreshPlans(): Promise<DashboardList> {
    const a = await client.fetchDashboards();
    h.applyList(a.list, a.etag);
    if (s.planId !== null && !a.list.dashboards.some((d) => d.id === s.planId))
      void leaveMissingPlan();
    return a.list;
  }

  /** A save was answered "not found": either the plan was deleted on another device (then the screen moves to the home plan) or something else is wrong. */
  async function checkPlanStillThere(): Promise<void> {
    try {
      const list = await refreshPlans();
      if (s.planId !== null && list.dashboards.some((d) => d.id === s.planId))
        setPhase(
          'error',
          'The server could not find this plan. Your changes are still on this device.',
        );
    } catch (e) {
      if (e instanceof NetError) {
        setPhase('offline');
        hooks.retryLater();
      }
    }
  }

  /** The plan on screen was deleted on another device: keep this device's copy (stash, and a saved version of the home plan), then show the home plan. */
  async function leaveMissingPlan(): Promise<void> {
    const doc = h.planDoc();
    const home = s.planList?.defaultId;
    if (s.leaving || !doc || home === undefined) return;
    s.leaving = true;
    try {
      stash.stashLocal(doc, 'plan deleted on another device', false, true);
      bindLoaded(doc, home, await loadPlan(doc, home));
      publish({ notice: 'plan-removed' });
    } catch (e) {
      hooks.fail(e);
    } finally {
      s.leaving = false;
    }
  }

  async function startEmpty(doc: Doc, id: number): Promise<ServerPlan> {
    const plan = { walls: [], openings: [], rooms: [], items: [] };
    const saved = await client.savePlan(id, { plan, baseRev: 0, format: doc.version });
    return { rev: saved.rev, updatedAt: saved.updatedAt, format: doc.version, plan };
  }

  /** A plan's working plan and its own settings row, as the screen needs them. A plan that has no drawing yet starts empty. */
  async function loadPlan(doc: Doc, id: number): Promise<LoadedPlan> {
    const [reply, settings] = await Promise.all([client.fetchPlan(id), client.fetchSettings()]);
    const plan = 'format' in reply ? reply : await startEmpty(doc, id);
    return { plan, rest: asPersisted(settings[planSettingsKey(id)]?.value) };
  }

  /** Make plan `id` the plan on screen: its plan and settings row go into the local copy, the sync state is rebound and the store re-reads. No awaits, so all of it changes together. */
  function bindLoaded(doc: Doc, id: number, loaded: LoadedPlan) {
    s.planId = id;
    s.planRev = loaded.plan.rev;
    s.lastPlanJson = JSON.stringify(loaded.plan.plan);
    s.forceOverwrite = false;
    s.editedAt = null;
    h.endConflict();
    h.clearDirty(doc.name);
    const text = putField(loaded.rest, 'plan', loaded.plan.plan, loaded.plan.format);
    write(doc.name, text);
    doc.last = text;
    write(ACTIVE_PLAN_KEY, String(id));
    h.saveMeta();
    publish({ id, notice: null });
    doc.onData();
    stash.refreshBanner();
  }

  const unsaved = (doc: Doc) => s.dirty.has(doc.name) || !!s.conflict;

  /**
   * Show another plan. Everything unsaved is sent first and a switch is refused while anything is still waiting (never lose an edit); then the other plan
   * and its settings row are fetched and swapped in. The previous plan is safe on the server, so nothing needs stashing. An `ApiError` 404 means the plan is gone.
   */
  async function switchPlanTo(id: number): Promise<void> {
    const doc = h.planDoc();
    if (!doc?.synced || s.planId === null || s.frozen || planStatus() !== 'ready')
      throw new SwitchRefused('Doshy is still busy. Try again in a moment.');
    if (id === s.planId) return;
    await hooks.flushNow();
    if (unsaved(doc))
      throw new SwitchRefused("Can't switch plans while changes are waiting to be saved.");
    publish({ status: 'switching' });
    try {
      const loaded = await loadPlan(doc, id);
      if (unsaved(doc))
        throw new SwitchRefused("Can't switch plans while changes are waiting to be saved."); // edited while the other plan was loading
      bindLoaded(doc, id, loaded);
    } finally {
      publish({ status: 'ready' });
    }
  }

  /** After a backup import: forget this device's copy (it must not overwrite the restored data) and load everything fresh from the server. The plan on this device is stashed first and sent to the restored database as a saved version. */
  function discardLocalAndReload(): void {
    const doc = h.planDoc();
    if (doc) stash.stashLocal(doc, 'before a backup import', true, true);
    s.frozen = true;
    for (const d of s.docs.values()) clearTimeout(d.timer);
    for (const key of [...s.docs.keys(), ACTIVE_PLAN_KEY]) forget(key);
    s.planRev = null;
    s.planId = null; // the restored database may number its plans differently: the next start chooses again
    s.planList = null;
    s.listEtag = null;
    s.editedAt = null;
    s.dirty.clear();
    s.basePieces = new Set();
    h.saveMeta(); // keeps what is still waiting to be sent to the server (stashed plans)
    location.reload();
  }

  return {
    applyServerPlan,
    adoptServerPlan,
    restoreStash,
    resolveConflict,
    refreshPlans,
    checkPlanStillThere,
    leaveMissingPlan,
    switchPlanTo,
    discardLocalAndReload,
  };
}
