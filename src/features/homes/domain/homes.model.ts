import type { Home } from '@/core/services/home-assistant/ha-connections.utils';

export type { Home };

/** What `GET /api/db/connections` answers. There is never a token in it: `hint` is the last 4 characters. */
export type HomesAnswer = {
  main: { name: string; configured: boolean };
  homes: Home[];
  /** why homes cannot be added here, or null */
  locked: string | null;
};

/** What trying an address says: the Home Assistant version and its name, or why not in plain words. */
export type TestResult =
  { ok: true; version: string; locationName: string } | { ok: false; error: string };

export type NewHomeInput = { name: string; url: string; token: string };
export type HomePatchInput = { name?: string; url?: string; token?: string };
/** Try an address (`{ url, token }`) or a saved home (`{ id }`, optionally with a new `url` and `token`). */
export type TestHomeInput = { id?: string; url?: string; token?: string };

/** The name of the home this server was set up with (the server's own wording: src/core/services/home-assistant/ha-connections.utils.ts). */
export const MAIN_NAME = 'Main home';
