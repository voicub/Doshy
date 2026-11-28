import type { DbScope } from '@/core/services/db/database.service.interface';
import type { Home, HomesAnswer, TestResult } from './homes.model';

/**
 * What the routes of /api/db/connections do, one call each. Bodies arrive as read JSON (`unknown`) and are checked here, so a route only reads the request
 * and shapes the reply. Failures are `HttpError`s with the plain sentence to show.
 */
export interface IHomesUseCase {
  /** `{ main, homes, locked }`: the home the server was set up with, every extra home (never with a token) and why homes cannot be added, if so. */
  overview(scope: DbScope): HomesAnswer;
  /** Throws 403 when homes cannot be added or changed on this server (`DOSHY_ALLOW_CUSTOM_HA=0`, a guest-only copy). */
  assertEditable(): void;
  /** `{ name, url, token }`; 400 for a body that is not that or an address that is not allowed, 409 for a name taken or too many homes. */
  add(scope: DbScope, body: unknown): Promise<Home>;
  /** Any of `{ name, url, token }`; a new address needs the token again. 404 for a home that is not set up. */
  update(scope: DbScope, id: string, body: unknown): Promise<Home>;
  /** 409 `in_use` while plans show the home, unless `movePlans`: then they show the main home instead. */
  remove(scope: DbScope, id: string, movePlans: boolean): void;
  /** Tries a new address (`{ url, token }`) or a saved home (`{ id }`, optionally a new `url`, which needs a `token` too). Never throws for an unreachable Home Assistant: the result says why. */
  test(scope: DbScope, body: unknown): Promise<TestResult>;
}
