import type { DashboardList } from '@/features/plans/domain/dashboard.model';
import {
  asPersisted,
  decidePlan,
  diffPieces,
  mergePieces,
  parsePlanParam,
  pickPlan,
  putField,
  takeField,
  type Taken,
} from '@/features/plans/domain/plan-merge.utils';
import { publish } from '@/features/plans/domain/plan-state.utils';
import { ACTIVE_PLAN_KEY } from '@/features/plans/domain/plan-sync.constants';
import type {
  PlanReply,
  ServerSettings,
} from '@/features/plans/domain/plans.http.repository.interface';
import { forget, read, write } from './local-copy.utils';
import { singleFlight } from '@/core/utils/single-flight.utils';
import { hasKind, type Doc, type PlanSyncContext } from './plan-sync-context.utils';

type Remote = {
  settings: ServerSettings;
  plan: PlanReply | null;
  pieces: unknown[] | null;
  plans: DashboardList | null;
  choice: { id: number; fellBack: boolean } | null;
};

type Next = { changed: boolean; value: unknown; version?: number };

/** Reconciling at start: what the server has and what this device has are brought together once per store, and the plan on screen is chosen. */
export function createReconciler(c: PlanSyncContext) {
  const { s, client, stash, helpers: h } = c;

  /** The plan the copy in localStorage is of: recorded since several plans exist; before that it was the one plan, which migration 4 made plan 1 'Home'. */
  const localOwner = (plans: DashboardList) =>
    s.planId ?? (plans.dashboards.some((d) => d.id === 1) ? 1 : plans.defaultId);

  /** URL `?plan=`, else this device's last choice, else the server's home plan (see `pickPlan`). */
  function choosePlan(plans: DashboardList) {
    const saved = Number(read(ACTIVE_PLAN_KEY));
    return pickPlan({
      param: typeof location === 'undefined' ? null : parsePlanParam(location.search),
      saved: Number.isInteger(saved) && saved > 0 ? saved : null,
      defaultId: plans.defaultId,
      plans: plans.dashboards,
      localId: localOwner(plans),
    });
  }

  // Every persisted store reconciles on its own as it is created (stores load lazily, 20 or more in the first second): the settings answer is the same for all that overlap, so they share one request.
  const settingsOnce = singleFlight(() => client.fetchSettings());

  async function fetchRemote(list: Doc[]): Promise<Remote> {
    const [settings, plans, pieces] = await Promise.all([
      settingsOnce(),
      list.some((d) => d.kind === 'plan') ? client.fetchDashboards().then((a) => a.list) : null,
      list.some((d) => d.kind === 'pieces')
        ? client.fetchResources('piece', true).then((r) => r.resources.map((x) => x.json))
        : null,
    ]);
    const choice = plans ? choosePlan(plans) : null;
    return {
      settings,
      plan: choice ? await client.fetchPlan(choice.id) : null,
      pieces,
      plans,
      choice,
    };
  }

  /** Drop everything this device knows about the plan it showed (its copy, revision, unsent edits, conflict). */
  function forgetLocalPlan(doc: Doc) {
    forget(doc.name);
    doc.last = null;
    h.clearDirty(doc.name);
    s.planRev = null;
    s.lastPlanJson = null;
    s.editedAt = null;
    s.forceOverwrite = false;
    h.endConflict();
  }

  /**
   * The plan store is about to be reconciled with plan `remote.choice`. When the copy in localStorage is of ANOTHER plan (a kiosk opened with `?plan=`, a
   * restored backup that renumbered the plans) it is kept in the stash first (and sent to the server as a saved version) and the local state starts over.
   */
  function bindPlan(list: Doc[], remote: Remote) {
    const doc = list.find((d) => d.kind === 'plan');
    const { plans, choice } = remote;
    if (!doc || !plans || !choice) return;
    h.applyList(plans, null);
    const owner = localOwner(plans);
    if (owner !== choice.id) {
      s.planId = owner;
      if (read(doc.name) !== null)
        stash.stashLocal(doc, 'before opening another plan', false, true);
      forgetLocalPlan(doc);
    }
    s.planId = choice.id;
    h.saveMeta();
    publish({ id: s.planId, notice: choice.fellBack ? 'plan-missing' : null });
  }

  function reconcilePlan(
    doc: Doc,
    reply: PlanReply | null,
    taken: Taken | null,
    isDirty: boolean,
  ): Next {
    const localPlan = taken?.value;
    const server = reply && 'format' in reply ? reply : null;
    const decision = decidePlan({
      serverRev: reply?.rev ?? 0,
      localRev: s.planRev,
      hasLocal: localPlan !== undefined,
      dirty: isDirty,
      sameContent: () => !!server && JSON.stringify(localPlan) === JSON.stringify(server.plan),
      serverPristine: () => !!server && !!doc.isStarter?.(server.plan),
      localPristine: () => localPlan !== undefined && !!doc.isStarter?.(localPlan),
    });
    switch (decision) {
      case 'apply':
        if (!server) break;
        if (localPlan !== undefined)
          stash.stashLocal(doc, "before taking the server's plan", false, false); // never replace a plan without keeping it
        s.planRev = server.rev;
        s.lastPlanJson = JSON.stringify(server.plan);
        h.endConflict();
        h.saveMeta();
        return { changed: true, value: server.plan, version: server.format };
      case 'adopt':
      case 'same':
        if (server) {
          s.planRev = server.rev;
          s.lastPlanJson = JSON.stringify(server.plan);
          h.saveMeta();
        }
        break;
      case 'keep-local': // this device's own plan wins over a server that only has the untouched starter; the server's plan is kept as a version
        if (server) s.planRev = server.rev;
        s.lastPlanJson = null;
        s.forceOverwrite = true;
        h.markDirty(doc.name);
        h.saveMeta();
        break;
      case 'upload':
        h.markDirty(doc.name);
        break;
      case 'conflict':
        h.showConflict(server);
        break;
      default:
        break; // "push" is sent next; "none" has nothing to do
    }
    return { changed: false, value: localPlan };
  }

  function reconcilePieces(
    doc: Doc,
    serverList: unknown[],
    taken: Taken | null,
    isDirty: boolean,
  ): Next {
    const localList = (Array.isArray(taken?.value) ? taken.value : []).filter(hasKind);
    const serverPieces = serverList.filter(hasKind);
    s.onServer.clear();
    for (const p of serverPieces) s.onServer.set(p.kind, JSON.stringify(p));
    const merged = mergePieces(localList, serverPieces, s.basePieces, isDirty);
    if (!isDirty) s.basePieces = new Set(s.onServer.keys());
    const { put, remove } = diffPieces(merged, s.onServer);
    if (put.length || remove.length) h.markDirty(doc.name); // pieces only this device has: the one-time move
    h.saveMeta();
    return { changed: JSON.stringify(merged) !== JSON.stringify(localList), value: merged };
  }

  /** Bring one store's local copy and the server's together. Returns true when the local copy was rewritten (the store must re-read it). */
  function reconcile(doc: Doc, remote: Remote): boolean {
    const serverRest = asPersisted(remote.settings[h.serverKey(doc)]?.value);
    const local = read(doc.name);
    const isDirty = s.dirty.has(doc.name);

    if (doc.kind === 'settings') {
      if (isDirty) return false; // this device's edits win and are sent next
      if (!serverRest) {
        if (local !== null) h.markDirty(doc.name); // the database has nothing yet: the one-time move of what this device has
        return false;
      }
      const text = JSON.stringify(serverRest);
      if (text === local) return false;
      write(doc.name, text);
      doc.last = text;
      return true;
    }

    const field = doc.kind === 'plan' ? 'plan' : 'pieces';
    const taken = local ? takeField(local, field) : null;
    const rest = isDirty ? (taken?.rest ?? null) : (serverRest ?? taken?.rest ?? null);
    const restChanged =
      !isDirty &&
      !!serverRest &&
      JSON.stringify(serverRest) !== JSON.stringify(taken?.rest ?? null);
    if (!isDirty && !serverRest && taken) h.markDirty(doc.name); // the settings part: the one-time move too

    const next =
      doc.kind === 'plan'
        ? reconcilePlan(doc, remote.plan, taken, isDirty)
        : reconcilePieces(doc, remote.pieces ?? [], taken, isDirty);
    if (!next.changed && !restChanged) return false;
    const text = putField(rest, field, next.value, next.version ?? rest?.version ?? doc.version);
    write(doc.name, text);
    doc.last = text;
    return true;
  }

  /** Reads the server once (nothing is applied unless everything arrived), chooses the plan, and rewrites the local copies that differ. */
  async function reconcileDocs(list: Doc[]): Promise<void> {
    const remote = await fetchRemote(list);
    bindPlan(list, remote);
    const changed = list.filter((d) => reconcile(d, remote));
    for (const d of list) d.synced = true;
    for (const d of changed) d.onData();
  }

  return { reconcileDocs };
}
