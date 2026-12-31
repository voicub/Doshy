// The browser side of the Material Design icons (docs/mdi-icons.md): the Device icons setting, the drawings kept in memory and in a small bounded cache so they show
// offline, the batching loader that asks /api/icons/mdi (one request for every icon asked for within a moment), and the icon search. Pure rules: src/features/mdi-icons/domain/mdi.utils.ts.
// Never asks anything on the guest page: a guest sees the drawings carried by the plan (src/features/mdi-icons/domain/mdi-plan.utils.ts) or the dashboard's own icon.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { getInjection } from '@/core/di/container';
import '@/features/mdi-icons/domain/mdi-icons.module';
import type { IMdiCacheRepository } from '@/features/mdi-icons/domain/mdi-cache.repository.interface';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiClient } from '@/features/mdi-icons/domain/mdi.http.repository.interface';
import {
  MAX_CACHED,
  EMPTY_CACHE,
  ICON_DEFAULTS,
  cacheWith,
  cleanIconSettings,
  isMdiName,
  recentWith,
  type IconSource,
  type MdiCache,
  type MdiIcon,
} from '@/features/mdi-icons/domain/mdi.utils';
import { guestStorage, onGuestPage } from '@/core/lib/guest-mode.utils';

type SettingsState = {
  source: IconSource;
  recent: string[];
  setSource: (s: IconSource) => void;
  remember: (name: string) => void;
};

/** "Device icons": From Home Assistant (default) or Doshy's own, plus the icons chosen lately. Saved on this device. */
export const useIconSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...ICON_DEFAULTS,
      setSource: (source) => set({ source }),
      remember: (name) => set((s) => ({ recent: recentWith(s.recent, name) })),
    }),
    {
      name: 'housey-icons',
      version: 1,
      storage: createJSONStorage(() =>
        onGuestPage() ? guestStorage('housey-icons') : localStorage,
      ),
      partialize: (s) => ({ source: s.source, recent: s.recent }),
      merge: (stored, current) => ({ ...current, ...cleanIconSettings(stored) }),
    },
  ),
);

const BATCH = 24;
const BATCH_DELAY_MS = 40;
const RETRY_FAILED_MS = 60_000;
const RETRY_MISSING_MS = 10 * 60_000;

/** `problem`: "off" = this server has icon downloads switched off (nothing more is asked), "offline" = the last ask failed (asked again after a minute). */
type LoadedData = { icons: Record<string, MdiIcon>; problem: 'off' | 'offline' | null };

type MdiActions = {
  /** Reads the saved icons once (not at import: the server render has no storage). */
  init: () => void;
  /** Forgets what was loaded and stops the loader. */
  destroy: () => void;
  /** Ask for an icon's drawing (batched with the others asked for at the same moment). Nothing happens when it is known already, was asked for lately, or downloads are off. */
  want: (name: string) => void;
};

type MdiState = LoadedData & { actions: MdiActions };

const createStore = (client: IMdiClient, saved: IMdiCacheRepository) =>
  create<MdiState>((set, get) => {
    let cache: MdiCache = EMPTY_CACHE;
    let loaded = false;
    const retryAt = new Map<string, number>();
    const inFlight = new Set<string>();
    let queue: string[] = [];
    let timer: NodeJS.Timeout | undefined;
    let generation = 0; // destroy moves it on: a batch that answers after it writes nothing and saves nothing

    function keep(got: Record<string, MdiIcon>) {
      const next = cacheWith(cache, got);
      if (next === cache) return;
      cache = next;
      set({ icons: cache.icons, problem: null });
      saved.write(cache);
    }

    async function flush() {
      timer = undefined;
      if (onGuestPage() || get().problem === 'off') {
        queue = [];
        return;
      }
      const names = queue.splice(0, BATCH);
      const mine = generation;
      for (const name of names) inFlight.add(name);
      try {
        const { icons: got, off } = await client.fetchBatch(names, onGuestPage());
        if (mine !== generation) return;
        if (off) {
          queue = [];
          set({ problem: 'off' });
          return;
        }
        for (const name of names) if (!got[name]) retryAt.set(name, Date.now() + RETRY_MISSING_MS);
        keep(got);
      } catch {
        if (mine !== generation) return;
        for (const name of names) retryAt.set(name, Date.now() + RETRY_FAILED_MS);
        set({ problem: 'offline' });
      } finally {
        for (const name of names) inFlight.delete(name);
        while (retryAt.size > MAX_CACHED) retryAt.delete(retryAt.keys().next().value as string);
        if (queue.length && !timer) timer = setTimeout(() => void flush(), BATCH_DELAY_MS);
      }
    }

    const actions: MdiActions = {
      init: () => {
        if (loaded || onGuestPage() || typeof window === 'undefined') return;
        loaded = true;
        cache = saved.read();
        if (cache.order.length) set({ icons: cache.icons });
      },

      destroy: () => {
        generation++;
        clearTimeout(timer);
        timer = undefined;
        queue = [];
        retryAt.clear();
        inFlight.clear();
        cache = EMPTY_CACHE;
        loaded = false;
        set({ icons: {}, problem: null });
      },

      want: (name) => {
        if (typeof window === 'undefined' || onGuestPage() || !isMdiName(name)) return;
        actions.init();
        const st = get();
        if (
          st.icons[name] ||
          st.problem === 'off' ||
          (retryAt.get(name) ?? 0) > Date.now() ||
          queue.includes(name) ||
          inFlight.has(name)
        )
          return;
        queue.push(name);
        timer ??= setTimeout(() => void flush(), BATCH_DELAY_MS);
      },
    };

    return { icons: {}, problem: null, actions };
  });

const client = getInjection<IMdiClient>(MDI_TYPES.Client);

/** The icon drawings the browser knows (saved ones and downloaded ones), and why nothing more is asked. */
export const useMdiIcons = createStore(client, getInjection<IMdiCacheRepository>(MDI_TYPES.Cache));

/** Search the icon service: the names that match (best first). Throws a plain sentence on failure. */
export const searchMdi = (term: string, signal?: AbortSignal): Promise<string[]> =>
  client.search(term, onGuestPage(), signal);
