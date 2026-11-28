/** How long a deleted mobile dashboard can be brought back (and how long the daily purge keeps it). */
export const MOBILE_UNDO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** The biggest request body (a dashboard of 12 tabs and 120 cards with their entity lists fits with room to spare). */
export const MAX_MOBILE_BODY = 512 * 1024;
/** The biggest body of the delete confirmation and of the reorder request. */
export const MAX_CONFIRM_BODY = 1024;
