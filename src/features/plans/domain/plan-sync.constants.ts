/** The plan this device last chose. Deliberately not one of the .housey device keys: another device's plan ids are not ours. */
export const ACTIVE_PLAN_KEY = 'housey-active-plan';

/** The localStorage key of the persisted plan store. */
export const PLAN_STORE_KEY = 'housey-plan';

/** The localStorage key of the sync engine's own notes (revision, plan id, unsent stores, kept pieces). */
export const SYNC_META_KEY = 'housey-db-sync';
