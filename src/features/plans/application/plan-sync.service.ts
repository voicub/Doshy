import {
  ApiError,
  ConflictError,
  NetError,
  type ServerPlan,
} from '@/core/services/db/db-http.utils';
import { startPolling } from '@/core/utils/poll.utils';
import type { DbStorage, DocKind } from '@/core/services/db/document-sync.service.interface';
import type { IPendingUploads } from '@/core/services/db/pending-uploads.service.interface';
import { setPhase, useSync, type StashEntry } from '@/core/services/sync-status.store';
import type { DashboardList } from '@/features/plans/domain/dashboard.model';
import {
  KEEPALIVE_MAX_BYTES,
  decidePoll,
  diffPieces,
  modelIds,
  retryDelay,
  takeField,
} from '@/features/plans/domain/plan-merge.utils';
import { mirrorLegacy } from '@/features/plans/domain/plan-stash.utils';
import { publish } from '@/features/plans/domain/plan-state.utils';
import type { IPlanSync } from '@/features/plans/domain/plan-sync.service.interface';
import type { IPlansClient } from '@/features/plans/domain/plans.http.repository.interface';
import { PLAN_STORE_KEY } from '@/features/plans/domain/plan-sync.constants';
import { guestStorage, onGuestPage } from '@/core/lib/guest-mode.utils';
import { embedded, forget, read, store, write } from './local-copy.utils';
import {
  createHelpers,
  createPlanSyncState,
  hasKind,
  type Doc,
  type PlanSyncContext,
} from './plan-sync-context.utils';
import { createReconciler } from './plan-sync-reconcile.service';
import { createSwitcher } from './plan-sync-switch.service';
import { createStash } from './plan-stash.service';

const DEBOUNCE_MS = 800;
const POLL_MS = 15_000;

/**
 * Persistence for the zustand stores: the browser's localStorage stays the instant, always-working copy (first paint never waits for the
 * network, and it keeps everything while the server is down); the server database is the shared copy. See docs/database.md.
 *
 *  - writes go to localStorage at once and to the server ~0.8 s later (and right away when the page is hidden);
 *  - at start the two copies are reconciled once (plan-merge.utils decides), then polled for plan changes made elsewhere;
 *  - a store is `settings` (one JSON row), `plan` (the plan in its own table with revisions, the rest as settings) or
 *    `pieces` (each custom piece as a file, the rest as settings).
 *
 * This file sends, retries, polls and starts; reconciling at start and plan switching live in the two services beside it. One engine per page.
 */
export class PlanSyncService implements IPlanSync {
  private readonly ctx: PlanSyncContext;
  private readonly reconcileDocs: (list: Doc[]) => Promise<void>;

  readonly stashEntries: () => StashEntry[];
  readonly dismissStash: (e: StashEntry) => void;
  readonly restoreStash: (e: StashEntry) => void;
  readonly adoptServerPlan: (p: ServerPlan) => void;
  readonly resolveConflict: (choice: 'server' | 'mine') => Promise<void>;
  readonly refreshPlans: () => Promise<DashboardList>;
  readonly switchPlanTo: (id: number) => Promise<void>;
  readonly discardLocalAndReload: () => void;
  private readonly leaveMissingPlan: () => Promise<void>;
  private readonly checkPlanStillThere: () => Promise<void>;

  constructor(client: IPlansClient, uploads: () => IPendingUploads | undefined) {
    const s = createPlanSyncState(embedded);
    const helpers = createHelpers(s);
    const stash = createStash({
      client,
      stashUp: s.stashUp,
      saveMeta: () => helpers.saveMeta(),
      frozen: () => s.frozen,
      ids: () => ({ planId: s.planId, defaultId: s.planList?.defaultId ?? null }),
      planName: () => helpers.planDoc()?.name ?? PLAN_STORE_KEY,
    });
    const hooks = {
      fail: (e: unknown) => this.fail(e),
      flushNow: () => this.flushNow(),
      retryLater: () => this.retryLater(),
      schedule: (doc: Doc, ms: number) => this.schedule(doc, ms),
    };
    this.ctx = { s, client, uploads, stash, helpers, hooks };
    this.reconcileDocs = createReconciler(this.ctx).reconcileDocs;
    const switcher = createSwitcher(this.ctx);
    this.stashEntries = stash.stashEntries;
    this.dismissStash = stash.dismissStash;
    this.restoreStash = switcher.restoreStash;
    this.adoptServerPlan = switcher.adoptServerPlan;
    this.resolveConflict = switcher.resolveConflict;
    this.refreshPlans = switcher.refreshPlans;
    this.switchPlanTo = switcher.switchPlanTo;
    this.discardLocalAndReload = switcher.discardLocalAndReload;
    this.leaveMissingPlan = switcher.leaveMissingPlan;
    this.checkPlanStillThere = switcher.checkPlanStillThere;
    this.applyServerPlan = switcher.applyServerPlan;
  }

  private readonly applyServerPlan: (
    server: ServerPlan,
    keep: { reason: string; loud: boolean; upload: boolean } | null,
  ) => void;

  // ---- the storage adapter ----------------------------------------------------------------------------------------------------------

  /** `StateStorage` for zustand's `createJSONStorage`. Call once per persisted store with the store's persist `name` and `version`; then `bind` its rehydrate so server data that arrives later reaches the screen. */
  storage(
    name: string,
    kind: DocKind,
    version: number,
    isStarter?: (plan: unknown) => boolean,
  ): DbStorage {
    const { s, helpers: h } = this.ctx;
    if (onGuestPage()) return guestStorage(name); // the guest page (/view/<token>) keeps everything in this tab's memory: no localStorage, no sync, no request to /api/db (docs/sharing.md)
    if (!s.started) h.loadMeta();
    clearTimeout(s.docs.get(name)?.timer); // a hot reload re-creates the store
    const doc: Doc = {
      name,
      kind,
      version,
      isStarter,
      onData: () => undefined,
      timer: undefined,
      last: read(name),
      synced: false,
    };
    s.docs.set(name, doc);
    // A store that registers after the first reconcile (the custom pieces: they load with the 3D scene) still reads the server. A frozen sync (another tab moved to a different plan) must not, but an embedded page is frozen only so it never SENDS: without this its pieces never arrived and every imported model showed "Missing" in the 3D card.
    if (s.started && (!s.frozen || embedded))
      void this.reconcileDocs([doc]).then(() => this.afterReconcile([doc]), this.fail);
    else this.start();
    return {
      getItem: (key) => read(key),
      setItem: (key, value) => {
        if (s.frozen || value === doc.last) return; // persist also writes on every unrelated state change: unchanged text costs nothing
        if (kind === 'plan' && h.metaPlanId() !== s.planId) return this.movedAway(); // another tab of this browser opened a different plan: writing here would overwrite that tab's copy
        doc.last = value;
        write(key, value);
        if (kind === 'plan') s.editedAt = Date.now();
        h.markDirty(name);
        h.saveMeta();
        this.schedule(doc, DEBOUNCE_MS);
      },
      removeItem: (key) => forget(key),
      bind: (onData) => {
        doc.onData = onData;
      },
    };
  }

  activePlanId = (): number | null => this.ctx.s.planId;

  dismissPlanNotice = (): void => publish({ notice: null });

  // ---- sending ----------------------------------------------------------------------------------------------------------------------

  private schedule = (doc: Doc, ms: number): void => {
    clearTimeout(doc.timer);
    doc.timer = setTimeout(() => void this.enqueue(() => this.flush(doc)), ms);
  };

  /** Saves go out one at a time, in order. */
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const { s } = this.ctx;
    const run = s.chain.then(fn, fn);
    s.chain = run.catch(() => undefined);
    return run;
  }

  /** Send one store's pending changes. Returns false when part of it had to wait (a conflict, or too big for a page-hide send). */
  private async push(doc: Doc, value: string, keepalive: boolean): Promise<boolean> {
    const { client, helpers: h } = this.ctx;
    if (doc.kind === 'settings') {
      await client.saveSettings({ [doc.name]: JSON.parse(value) }, keepalive);
      return true;
    }
    const taken = takeField(value, doc.kind === 'plan' ? 'plan' : 'pieces');
    if (!taken) return true; // unreadable local text: nothing to send
    await client.saveSettings({ [h.serverKey(doc)]: taken.rest }, keepalive);
    return doc.kind === 'plan'
      ? this.pushPlan(taken.value, taken.rest.version, keepalive)
      : this.pushPieces(taken.value, keepalive);
  }

  private async pushPlan(plan: unknown, format: number, keepalive: boolean): Promise<boolean> {
    const { s, client, helpers: h } = this.ctx;
    const id = s.planId;
    if (s.conflict || id === null) return false; // waits for the user's choice
    if (plan === undefined) return true;
    const json = JSON.stringify(plan);
    if (json === s.lastPlanJson) return true;
    const body = {
      plan,
      baseRev: s.planRev ?? 0,
      format,
      ...(s.forceOverwrite ? { overwrite: true } : {}),
    };
    if (keepalive && JSON.stringify(body).length > KEEPALIVE_MAX_BYTES) return false;
    const r = await client.savePlan(id, body, keepalive);
    if (s.planId !== id) return true; // cannot happen while a send is queued (a switch waits for it), but never record a revision on the wrong plan
    s.planRev = r.rev;
    s.lastPlanJson = json;
    s.forceOverwrite = false;
    h.saveMeta();
    return true;
  }

  private async pushPieces(pieces: unknown, keepalive: boolean): Promise<boolean> {
    const { s, client, helpers: h } = this.ctx;
    const { put, remove } = diffPieces(
      (Array.isArray(pieces) ? pieces : []).filter(hasKind),
      s.onServer,
    );
    let complete = true;
    for (const p of put) {
      const json = JSON.stringify(p);
      if (keepalive && json.length > KEEPALIVE_MAX_BYTES) {
        complete = false;
        continue;
      }
      await client.putResource(
        {
          id: p.kind,
          kind: 'piece',
          mime: 'application/json',
          name: typeof p.name === 'string' ? p.name : p.kind,
        },
        json,
        keepalive,
      );
      s.onServer.set(p.kind, json);
    }
    for (const kind of remove) {
      await client.deleteResource(kind);
      s.onServer.delete(kind);
    }
    s.basePieces = new Set(s.onServer.keys());
    h.saveMeta();
    return complete;
  }

  private async flush(doc: Doc, keepalive = false): Promise<void> {
    const { s, helpers: h } = this.ctx;
    if (s.frozen || !doc.synced || !s.dirty.has(doc.name)) return;
    if (doc.kind === 'plan' && h.metaPlanId() !== s.planId) return this.movedAway(); // another tab of this browser opened a different plan: the local copy is no longer this tab's
    const value = read(doc.name);
    if (value === null) return h.clearDirty(doc.name);
    s.inflight++;
    if (useSync.getState().phase !== 'offline') setPhase('saving');
    try {
      const complete = await this.push(doc, value, keepalive);
      if (complete && read(doc.name) === value) h.clearDirty(doc.name);
      else if (complete) this.schedule(doc, DEBOUNCE_MS); // edited while this was on its way
      s.attempt = 0;
      s.lastPushDoneAt = Date.now();
      if (!s.dirty.size && !s.conflict) setPhase('saved');
      else if (s.conflict) setPhase('idle');
    } catch (e) {
      this.fail(e);
    } finally {
      s.inflight--;
    }
  }

  /** Another tab (same browser, same localStorage) switched plans, so `housey-plan` now holds that plan: nothing of it may be sent as this tab's plan. */
  private movedAway(): void {
    this.ctx.s.frozen = true;
    setPhase(
      'error',
      'Another tab of this browser opened a different plan. Reload this page to keep working.',
    );
  }

  private fail = (e: unknown): void => {
    const { s, helpers: h } = this.ctx;
    if (e instanceof ConflictError) return h.showConflict(e.server);
    if (e instanceof NetError) {
      setPhase('offline');
      return this.retryLater();
    }
    if (e instanceof ApiError && e.status === 404 && s.planId !== null)
      return void this.checkPlanStillThere(); // a plan another device deleted
    if (e instanceof ApiError) return setPhase('error', e.message);
    console.warn('housey: could not sync', e);
    setPhase('error', 'Saving did not work. Your changes are still on this device.');
  };

  /** Try again after a wait that grows (1 s ... 30 s); a new edit, the browser coming back online or the next poll also try. */
  private retryLater(): void {
    const { s } = this.ctx;
    if (s.retryTimer) return;
    s.retryTimer = setTimeout(() => {
      s.retryTimer = undefined;
      void this.retryAll();
    }, retryDelay(s.attempt++));
  }

  private async retryAll(): Promise<void> {
    const { s, uploads } = this.ctx;
    if (s.frozen) return;
    const waiting = [...s.docs.values()].filter((d) => !d.synced);
    if (waiting.length) {
      try {
        await this.reconcileDocs(waiting);
        this.afterReconcile(waiting);
      } catch (e) {
        return this.fail(e);
      }
    }
    await this.flushDirty();
    await uploads()
      ?.retryPending()
      .catch(() => undefined);
  }

  private flushDirty = (): Promise<void | void[]> => {
    const { s } = this.ctx;
    return Promise.all(
      [...s.docs.values()]
        .filter((d) => s.dirty.has(d.name))
        .map((d) => this.enqueue(() => this.flush(d))),
    ).catch(() => undefined);
  };

  flushNow = async (): Promise<void> => {
    for (const d of this.ctx.s.docs.values()) clearTimeout(d.timer);
    await this.flushDirty();
  };

  /** The page is going away: start the sends now, in a form that outlives it. Anything too big for that stays in the local copy and goes at the next start. */
  private flushOnHide = (): void => {
    const { s } = this.ctx;
    for (const d of s.docs.values()) {
      clearTimeout(d.timer);
      if (s.dirty.has(d.name)) void this.flush(d, true);
    }
  };

  // ---- after reconciling, polling, start ----------------------------------------------------------------------------------------------

  private afterReconcile(list: Doc[]): void {
    const { s, uploads, stash } = this.ctx;
    s.attempt = 0;
    for (const d of list) if (s.dirty.has(d.name)) this.schedule(d, 0);
    const pieces = list.find((d) => d.kind === 'pieces');
    if (pieces && !embedded) {
      const local = takeField(read(pieces.name) ?? '', 'pieces')?.value;
      void uploads()?.syncModels(modelIds(Array.isArray(local) ? local : []));
    }
    if (list.some((d) => d.kind === 'plan')) {
      publish({ status: 'ready' });
      this.startPolling();
    }
    if (!embedded)
      void uploads()
        ?.retryPending()
        .catch(() => undefined); // an embedded view is read-only: models saved while offline are sent by the owner's own tab
    void stash.uploadStashes();
    stash.refreshBanner();
    if (useSync.getState().phase === 'offline') setPhase('idle');
  }

  /** Looks for a plan another device saved. */
  private async poll(): Promise<void> {
    const { s, client, helpers: h } = this.ctx;
    const doc = h.planDoc();
    const id = s.planId;
    if (!doc?.synced || id === null || s.frozen) return;
    const startedAt = Date.now();
    try {
      const answer = await client.fetchDashboardsIfChanged(s.listEtag); // one small conditional request per poll: a 304 when nothing changed anywhere
      if (useSync.getState().phase === 'offline') {
        setPhase('idle');
        void this.retryAll();
      }
      if (answer) h.applyList(answer.list, answer.etag);
      if (!s.planList || s.planId !== id) return;
      const entry = s.planList.dashboards.find((d) => d.id === id);
      if (!entry) return void this.leaveMissingPlan();
      if (entry.rev === s.planRev) return;
      const r = await client.fetchPlan(id, s.planRev ?? undefined);
      if (s.planId !== id || 'unchanged' in r || !('format' in r)) return;
      if (s.conflict) {
        if (s.conflict.server?.rev !== r.rev) h.showConflict(r); // already asking: just offer the newest copy
        return;
      }
      const verdict = decidePoll({
        serverRev: r.rev,
        localRev: s.planRev,
        dirty: s.dirty.has(doc.name),
        busy: s.inflight > 0,
        staleAnswer: s.lastPushDoneAt > startedAt,
      });
      if (verdict === 'apply')
        this.applyServerPlan(r, {
          reason: "before taking another device's change",
          loud: false,
          upload: false,
        });
      else if (verdict === 'conflict') h.showConflict(r);
    } catch (e) {
      if (e instanceof NetError) {
        setPhase('offline');
        this.retryLater();
      }
    }
  }

  private startPolling(): void {
    const { s } = this.ctx;
    if (s.polling) return;
    s.polling = true;
    startPolling(() => this.poll(), POLL_MS, { immediate: false });
  }

  private start(): void {
    const { s, stash, helpers: h } = this.ctx;
    if (s.started || typeof window === 'undefined') return;
    s.started = true;
    window.addEventListener('pagehide', this.flushOnHide);
    window.addEventListener('online', () => void this.retryAll());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') this.flushOnHide(); // the poll (startPolling) resumes by itself when shown
    });
    const st = store();
    const earlier = st ? mirrorLegacy(st) : null; // the older single stash slot is copied (not moved) into the rotating stash
    if (typeof earlier?.slot === 'number') {
      s.stashUp.add(earlier.slot);
      h.saveMeta();
    }
    stash.refreshBanner(); // from localStorage alone: the banner does not wait for the server
    // after the current task, so every store module has registered (they are all imported together)
    setTimeout(() => {
      const all = [...s.docs.values()];
      void this.reconcileDocs(all).then(() => this.afterReconcile(all), this.fail);
    }, 0);
  }
}
