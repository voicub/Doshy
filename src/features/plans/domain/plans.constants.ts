import { MAX_PLANS } from '@/features/plans/domain/plan-identity.utils';

export const MAX_DASHBOARDS = MAX_PLANS;
export const UNDO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_THUMB_BYTES = 64 * 1024;

/** Any setting key that belongs to a plan: the bare legacy `housey-plan` (refused since migration 4) or `housey-plan.<id>`. */
export const PLAN_SETTINGS_KEY = /^housey-plan(?:\.([1-9]\d*))?$/;

/** At most one automatic version per this long of editing. */
export const SNAPSHOT_EVERY_MS = 5 * 60 * 1000;
/** Versions kept PER PLAN: the newest this many automatic ones, and separately the newest this many the user saved on purpose. */
export const KEEP_VERSIONS = 30;

/** Largest request bodies the routes read, in bytes. A plan body adds room for its envelope to MAX_PLAN_BYTES. */
export const MAX_IDENTITY_BODY = 4096;
export const MAX_ORDER_BODY = 4096;
export const MAX_ID_BODY = 1024;
