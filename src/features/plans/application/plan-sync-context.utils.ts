import type { DocKind } from '@/core/services/db/document-sync.service.interface';
import type { ServerPlan } from '@/core/services/db/db-http.utils';
import { useSync } from '@/core/services/sync-status.store';
import type { IPendingUploads } from '@/core/services/db/pending-uploads.service.interface';
import type { DashboardList } from '@/features/plans/domain/dashboard.model';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';
import { PLAN_STORE_KEY, SYNC_META_KEY } from '@/features/plans/domain/plan-sync.constants';
import { publish } from '@/features/plans/domain/plan-state.utils';
import { countsOf, planCounts } from '@/features/plans/domain/plan-stash.utils';
import type { IPlansClient } from '@/features/plans/domain/plans.http.repository.interface';
import { read, write } from './local-copy.utils';
import type { PlanStash } from './plan-stash.service';

export type Timer = Parameters<typeof clearTimeout>[0];

/** One persisted store the engine looks after (`dbStorage` registers it). */
export type Doc = {
  name: string;
  kind: DocKind;
  version: number;
  isStarter?: (plan: unknown) => boolean;
  onData: () => void;
  timer: Timer | undefined;
  last: string | null;
  synced: boolean;
};

/** Everything the engine remembers between calls. One instance per engine. */
export type PlanSyncState = {
  docs: Map<string, Doc>;
  /** stores with edits the server has not confirmed */
  dirty: Set<string>;
  /** the revision of the plan on screen that this device last synced */
  planRev: number | null;
  /** which plan the local copy (`housey-plan`) is of: set at start (or from an older build's meta), changed only by a switch */
  planId: number | null;
  /** the plans as last read */
  planList: DashboardList | null;
  listEtag: string | null;
  /** custom piece kinds that were on the server at the last sync */
  basePieces: Set<string>;
  /** custom piece kind -> its JSON as last known on the server */
  onServer: Map<string, string>;
  /** the plan text the server is known to hold */
  lastPlanJson: string | null;
  conflict: { server: ServerPlan | null } | null;
  /** when this device's plan was last changed here */
  editedAt: number | null;
  /** kept plans (stash slots) still waiting to be sent to the server as saved versions */
  stashUp: Set<number>;
  /** the next plan save replaces the server's plan on purpose (the server keeps what it replaces as a version) */
  forceOverwrite: boolean;
  started: boolean;
  polling: boolean;
  /** after a backup import: this device's old copy must not be sent anywhere. An embedded view (`?embed=1`) never sends anything: it is read-only */
  frozen: boolean;
  inflight: number;
  lastPushDoneAt: number;
  attempt: number;
  retryTimer: Timer | undefined;
  chain: Promise<unknown>;
  /** the plan on screen was deleted elsewhere and the screen is moving to the home plan */
  leaving: boolean;
};

export const createPlanSyncState = (frozen: boolean): PlanSyncState => ({
  docs: new Map(),
  dirty: new Set(),
  planRev: null,
  planId: null,
  planList: null,
  listEtag: null,
  basePieces: new Set(),
  onServer: new Map(),
  lastPlanJson: null,
  conflict: null,
  editedAt: null,
  stashUp: new Set(),
  forceOverwrite: false,
  started: false,
  polling: false,
  frozen,
  inflight: 0,
  lastPushDoneAt: 0,
  attempt: 0,
  retryTimer: undefined,
  chain: Promise.resolve(),
  leaving: false,
});

/** The three topics (reconcile at start, plan switching and kept plans, sending and polling) call each other; the engine fills these in once everything exists. */
export type PlanSyncHooks = {
  fail: (e: unknown) => void;
  flushNow: () => Promise<void>;
  retryLater: () => void;
  schedule: (doc: Doc, ms: number) => void;
};

export type PlanSyncContext = {
  s: PlanSyncState;
  client: IPlansClient;
  /** the models waiting to be sent; resolved when used, it may not be bound (an embedded page, a test) */
  uploads: () => IPendingUploads | undefined;
  stash: PlanStash;
  helpers: PlanSyncHelpers;
  hooks: PlanSyncHooks;
};

export interface PlanSyncHelpers {
  loadMeta: () => void;
  saveMeta: () => void;
  /** the plan id another tab of this browser recorded in the shared meta */
  metaPlanId: () => number | null;
  markDirty: (name: string) => void;
  clearDirty: (name: string) => void;
  planDoc: () => Doc | undefined;
  serverKey: (doc: Doc) => string;
  showConflict: (server: ServerPlan | null) => void;
  endConflict: () => void;
  applyList: (list: DashboardList, etag: string | null) => void;
}

/** The pieces of state handling the topics share: the sync meta in localStorage, the dirty marks, the conflict and the plan list. */
export function createHelpers(s: PlanSyncState): PlanSyncHelpers {
  const loadMeta = () => {
    try {
      const m: unknown = JSON.parse(read(SYNC_META_KEY) ?? 'null');
      if (!m || typeof m !== 'object') return;
      if ('rev' in m && typeof m.rev === 'number') s.planRev = m.rev;
      if ('planId' in m && typeof m.planId === 'number') s.planId = m.planId;
      if ('edited' in m && typeof m.edited === 'number') s.editedAt = m.edited;
      if ('dirty' in m && Array.isArray(m.dirty))
        for (const d of m.dirty) if (typeof d === 'string') s.dirty.add(d);
      if ('pieces' in m && Array.isArray(m.pieces))
        s.basePieces = new Set(m.pieces.filter((k): k is string => typeof k === 'string'));
      if ('stashUp' in m && Array.isArray(m.stashUp))
        for (const n of m.stashUp) if (typeof n === 'number') s.stashUp.add(n);
    } catch {
      /* start clean */
    }
  };

  const saveMeta = () =>
    write(
      SYNC_META_KEY,
      JSON.stringify({
        rev: s.planRev,
        planId: s.planId,
        edited: s.editedAt,
        dirty: [...s.dirty],
        pieces: [...s.basePieces],
        stashUp: [...s.stashUp],
      }),
    );

  /** The plan id another tab of this browser recorded in the shared meta. */
  const metaPlanId = (): number | null => {
    try {
      const m: unknown = JSON.parse(read(SYNC_META_KEY) ?? 'null');
      return m && typeof m === 'object' && 'planId' in m && typeof m.planId === 'number'
        ? m.planId
        : null;
    } catch {
      return null;
    }
  };

  const markDirty = (name: string) => {
    if (s.dirty.has(name)) return;
    s.dirty.add(name);
    saveMeta();
  };

  const clearDirty = (name: string) => {
    if (s.dirty.delete(name)) saveMeta();
  };

  const planDoc = () => [...s.docs.values()].find((d) => d.kind === 'plan');

  /** The settings row a store lives under on the server: the plan's own row for the plan store, else its name. */
  const serverKey = (doc: Doc) =>
    doc.kind === 'plan' && s.planId !== null ? planSettingsKey(s.planId) : doc.name;

  const showConflict = (server: ServerPlan | null) => {
    const local = countsOf(read(planDoc()?.name ?? PLAN_STORE_KEY) ?? '') ?? {
      items: 0,
      walls: 0,
      rooms: 0,
    };
    s.conflict = { server };
    useSync.setState({
      conflict: {
        server: { ...planCounts(server?.plan), at: server?.updatedAt ?? null },
        local: { ...local, at: s.editedAt },
      },
      phase: 'idle',
      message: '',
    });
  };

  const endConflict = () => {
    s.conflict = null;
    useSync.setState({ conflict: null });
  };

  const applyList = (list: DashboardList, etag: string | null) => {
    s.planList = list;
    s.listEtag = etag;
    publish({ list: list.dashboards, defaultId: list.defaultId });
  };

  return {
    loadMeta,
    saveMeta,
    metaPlanId,
    markDirty,
    clearDirty,
    planDoc,
    serverKey,
    showConflict,
    endConflict,
    applyList,
  };
}

/** A custom piece as the engine sees it: a JSON object with a `kind` (its id). */
export const hasKind = (p: unknown): p is { kind: string; name?: unknown } =>
  !!p && typeof p === 'object' && 'kind' in p && typeof p.kind === 'string';
