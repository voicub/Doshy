import type { StateStorage } from 'zustand/middleware';

/** How a persisted store lives on the server: `settings` (one JSON row), `plan` (the plan in its own table with revisions, the rest as settings) or `pieces` (each custom piece as a file, the rest as settings). */
export type DocKind = 'settings' | 'plan' | 'pieces';

export type DbStorage = StateStorage & {
  /** Called after the server's data was written into localStorage: the store should re-read it (`store.persist.rehydrate()`). */
  bind: (onData: () => void) => void;
};

/**
 * What every persisted zustand store needs from the browser's sync engine: a `StateStorage` for `createJSONStorage` that keeps the
 * local copy instant and the server's copy current (docs/database.md). Stores call `dbStorage` from `db-storage.utils`, never this directly.
 */
export interface IDocumentSync {
  /** Call once per persisted store with the store's persist `name` and `version`; then `bind` its rehydrate. `isStarter` tells the untouched starter plan from a worked one (plan stores only). */
  storage(
    name: string,
    kind: DocKind,
    version: number,
    isStarter?: (plan: unknown) => boolean,
  ): DbStorage;
}
