import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import { createRetainer } from '@/core/utils/retainer.utils';
import '@/features/mobile/domain/mobile.module';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import {
  MAX_NAME,
  allCards,
  cleanMobileDashboard,
  type MobileDashboard,
  type MobileSummary,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { MobileConflict } from '@/features/mobile/domain/mobile-dashboards.errors';
import type {
  IMobileDashboardsClient,
  NewMobileBody,
} from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { SmartContext } from '@/features/mobile/domain/mobile-smart.utils';
import { buildTemplate } from '@/features/mobile/domain/mobile-templates.utils';
import {
  diffDraft,
  draftOf,
  emptyHistory,
  recordEdit,
  redoStep,
  undoStep,
  type Draft,
  type History,
} from '@/features/mobile/domain/mobile-history.utils';

/**
 * The browser's copy of the mobile dashboards (docs/mobile.md): the list, the one being viewed or edited (`current`, the DRAFT: it moves with every edit), and the saving.
 * `edit` changes the draft at once and saves it a moment later on top of the revision the server last confirmed (`base`); a revision somebody else moved on is a `conflict` that
 * `reloadAfterConflict` resolves by taking the server's copy. The viewer only reads `current`; the configurator drives the rest. Pure UI state: nothing here is persisted.
 */

export const SAVE_DELAY_MS = 600;
const RETRY_MS = 5000;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'conflict' | 'error';

type MobileData = {
  list: MobileSummary[] | null;
  current: MobileDashboard | null;
  status: SaveStatus;
  /** plain words for the last problem (loading or saving), else null */
  error: string | null;
  canUndo: boolean;
  canRedo: boolean;
  /** the server's copy that a conflict found: what `reloadAfterConflict` takes */
  conflict: MobileDashboard | null;
};

type MobileActions = {
  /** Loads the list of dashboards and starts saving what is pending when the page is left. */
  init: () => Promise<void>;
  /** Forgets everything and stops the timers and listeners. */
  destroy: () => void;
  /** Load dashboard `id` as the draft (clears undo). Resolves false when it cannot be loaded (`error` says why). */
  open: (id: number) => Promise<boolean>;
  close: () => void;
  /** Create from a template. With `smart` (the live states) the new dashboard comes filled with the home's own entities (src/features/mobile/domain/mobile-smart.utils.ts). */
  create: (input: NewMobileBody, smart?: SmartContext) => Promise<MobileDashboard | null>;
  edit: (patch: Partial<Draft>) => void;
  undo: () => void;
  redo: () => void;
  /** Save now instead of after the delay (leaving the screen, tab hidden). */
  flush: (keepalive?: boolean) => Promise<void>;
  reloadAfterConflict: () => void;
  /** Delete; resolves with the id to hand to `undelete`, or null when it failed. */
  remove: (id: number) => Promise<number | null>;
  undelete: (undoId: number) => Promise<MobileDashboard | null>;
  duplicate: (id: number) => Promise<MobileDashboard | null>;
  reorder: (ids: number[]) => Promise<void>;
};

type MobileState = MobileData & { actions: MobileActions };

const IDLE: MobileData = {
  list: null,
  current: null,
  status: 'idle',
  error: null,
  canUndo: false,
  canRedo: false,
  conflict: null,
};

const words = (e: unknown): string =>
  e instanceof NetError
    ? 'The server cannot be reached. Your changes are kept here and saved when it is back.'
    : e instanceof ApiError
      ? e.message
      : 'Something went wrong.';

const createStore = (client: IMobileDashboardsClient) =>
  create<MobileState>((set, get) => {
    // What the server last confirmed for the open dashboard: the base of the next save and of the diff.
    let server: MobileDashboard | null = null;
    let history: History = emptyHistory();
    let timer: number | undefined;
    let inFlight = false;
    // Bumped by destroy: an answer that comes back for an older owner writes nothing (docs/lifecycle-memory.md).
    let generation = 0;

    const publish = () =>
      set({ canUndo: history.past.length > 0, canRedo: history.future.length > 0 });
    const failed = (e: unknown) => set({ error: words(e) });
    const refreshList = () => {
      const mine = generation;
      return client.list().then(
        (list) => mine === generation && set({ list }),
        (e) => mine === generation && failed(e),
      );
    };

    const schedule = (ms = SAVE_DELAY_MS) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => void get().actions.flush(), ms);
    };

    // Edits wait a moment before they are sent: leaving the page must not lose them.
    const leave = () => void get().actions.flush(true);
    const onHidden = () => document.visibilityState === 'hidden' && leave();
    let listening = false;
    const listen = () => {
      if (listening || typeof document === 'undefined') return;
      listening = true;
      document.addEventListener('visibilitychange', onHidden);
      window.addEventListener('pagehide', leave);
    };
    const unlisten = () => {
      if (!listening) return;
      listening = false;
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', leave);
    };

    const actions: MobileActions = {
      init: async () => {
        listen();
        await refreshList();
      },

      destroy: () => {
        generation++;
        clearTimeout(timer);
        unlisten();
        server = null;
        history = emptyHistory();
        inFlight = false;
        set(IDLE);
      },

      open: async (id) => {
        listen();
        clearTimeout(timer);
        const mine = generation;
        try {
          const d = await client.get(id);
          if (mine !== generation) return false;
          server = d;
          history = emptyHistory();
          set({ current: d, status: 'idle', error: null, conflict: null });
          publish();
          return true;
        } catch (e) {
          if (mine !== generation) return false;
          set({
            current: null,
            error:
              e instanceof ApiError && e.status === 404
                ? 'That dashboard does not exist (any more).'
                : words(e),
          });
          return false;
        }
      },

      close: () => {
        clearTimeout(timer);
        server = null;
        history = emptyHistory();
        set({
          current: null,
          status: 'idle',
          error: null,
          conflict: null,
          canUndo: false,
          canRedo: false,
        });
      },

      create: async (input, smart) => {
        try {
          let d = await client.create(input);
          if (smart && input.template) {
            // the server made the template without knowing the home: draw it again with the states, keeping the rooms it linked
            const rooms = (allCards(d).find((c) => c.kind === 'rooms')?.roomIds ?? []).map(
              (id) => ({ id, name: '' }),
            );
            try {
              d = await client.save(d.id, d.rev, {
                tabs: buildTemplate(input.template, rooms, smart).tabs,
              });
            } catch {
              // the dashboard exists and works: its graphs and gauges pick for themselves when drawn (autoFill), so a failed fill is not a failed create
            }
          }
          await refreshList();
          return d;
        } catch (e) {
          failed(e);
          return null;
        }
      },

      edit: (patch) => {
        const cur = get().current;
        if (!cur) return;
        // The name is kept as typed (a trailing space must survive while typing; the server trims it) but never blank: a blank name would be refused.
        const name =
          patch.name === undefined
            ? cur.name
            : patch.name.trim()
              ? patch.name.slice(0, MAX_NAME)
              : cur.name;
        const next = draftOf(cleanMobileDashboard({ ...cur, ...patch, name: 'x' }));
        const draft: Draft = { ...next, name };
        const keys = Object.keys(diffDraft(draftOf(cur), draft));
        if (!keys.length) return;
        history = recordEdit(history, draftOf(cur), keys.join(','), Date.now());
        set({ current: { ...cur, ...draft }, status: 'saving', error: null });
        publish();
        schedule();
      },

      undo: () => {
        const cur = get().current;
        const step = cur && undoStep(history, draftOf(cur));
        if (!cur || !step) return;
        history = step.history;
        set({ current: { ...cur, ...step.draft }, status: 'saving' });
        publish();
        schedule();
      },

      redo: () => {
        const cur = get().current;
        const step = cur && redoStep(history, draftOf(cur));
        if (!cur || !step) return;
        history = step.history;
        set({ current: { ...cur, ...step.draft }, status: 'saving' });
        publish();
        schedule();
      },

      flush: async (keepalive) => {
        clearTimeout(timer);
        const cur = get().current;
        if (!cur || !server || inFlight || get().status === 'conflict') return;
        const patch = diffDraft(draftOf(server), draftOf(cur));
        if (!Object.keys(patch).length) {
          if (get().status === 'saving') set({ status: 'saved' });
          return;
        }
        inFlight = true;
        const mine = generation;
        set({ status: 'saving' });
        try {
          const saved = await client.save(cur.id, server.rev, patch, keepalive);
          if (mine !== generation) return;
          server = saved;
          const now = get().current;
          // keep the draft (edits made while this save was on the way stay), only the revision and stamps move on
          if (now?.id === saved.id)
            set({
              current: { ...now, rev: saved.rev, updatedAt: saved.updatedAt, sort: saved.sort },
              error: null,
            });
          inFlight = false;
          const more = now && Object.keys(diffDraft(draftOf(saved), draftOf(now))).length > 0;
          if (more) schedule(0);
          else set({ status: 'saved' });
          void refreshList();
        } catch (e) {
          if (mine !== generation) return;
          inFlight = false;
          if (e instanceof MobileConflict)
            set({
              status: 'conflict',
              conflict: e.current,
              error: 'Someone else changed this dashboard. Reload to see their version.',
            });
          else {
            set({ status: 'error', error: words(e) });
            if (e instanceof NetError)
              timer = window.setTimeout(() => void get().actions.flush(), RETRY_MS);
          }
        }
      },

      reloadAfterConflict: () => {
        const fresh = get().conflict;
        if (!fresh) return;
        server = fresh;
        history = emptyHistory();
        set({ current: fresh, conflict: null, status: 'idle', error: null });
        publish();
      },

      remove: async (id) => {
        try {
          const { undoId } = await client.remove(id);
          if (get().current?.id === id) get().actions.close();
          await refreshList();
          return undoId;
        } catch (e) {
          failed(e);
          return null;
        }
      },

      undelete: async (undoId) => {
        try {
          const d = await client.undelete(undoId);
          await refreshList();
          return d;
        } catch (e) {
          failed(e);
          return null;
        }
      },

      duplicate: async (id) => {
        try {
          const d = await client.duplicate(id);
          await refreshList();
          return d;
        } catch (e) {
          failed(e);
          return null;
        }
      },

      reorder: async (ids) => {
        const list = get().list;
        if (list)
          set({
            list: [
              ...ids.flatMap((i) => list.filter((d) => d.id === i)),
              ...list.filter((d) => !ids.includes(d.id)),
            ],
          }); // show the new order at once
        try {
          await client.setOrder(ids);
        } catch (e) {
          failed(e);
          await refreshList(); // the server's order is the truth
        }
      },
    };

    return { ...IDLE, actions };
  });

export const useMobile = createStore(
  getInjection<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient),
);

let owned = false;

/**
 * The owner of the store: the configurator, the in-place edit mode and the command palette each retain it while they are on screen,
 * the first one starts it (`init`), the last one to go ends it (the pending edit is sent and its save settles, then `destroy` releases the list and the draft).
 */
export const retainMobileDashboards = createRetainer(
  () => {
    owned = true;
    void useMobile.getState().actions.init();
  },
  () => {
    owned = false;
    const { actions } = useMobile.getState();
    void actions.flush(true); // an edit that waits for its save is sent before the draft goes
    // A save on its way (and edits made meanwhile) must settle first: `destroy` would drop its answer and those edits. A failed or conflicting save
    // keeps the draft and its retry timer, as before, so the owner's edit is never lost; the store is released once the save went through.
    const settled = (status: SaveStatus) =>
      status !== 'saving' && status !== 'error' && status !== 'conflict';
    const ended = () => !owned && actions.destroy();
    if (settled(useMobile.getState().status)) return void ended();
    const off = useMobile.subscribe((s) => {
      if (!settled(s.status)) return;
      off();
      ended();
    });
  },
);
