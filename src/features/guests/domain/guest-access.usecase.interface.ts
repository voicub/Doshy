import type { DbScope } from '@/core/services/db/database.service.interface';
import type { GuestState } from './guest-plan.utils';

/** Who is asking, as the HTTP layer saw it: the address behind the proxy, the Cookie header and whether the page came over https. */
export type GuestCaller = { address: string; cookie: string | null; secure: boolean };

/** A stored file of the shared plan (a 3D model or a texture). */
export type GuestFile = { data: Uint8Array; mime: string; size: number };

/**
 * What a person holding a guest link may ask for. Every method answers a link that does not exist, was revoked, has expired or belongs to a deleted plan with the same
 * 404, so an address cannot be probed for which of those it is. Nothing here reads or changes anything but its own link. `now` is the clock (tests pass theirs).
 */
export interface IGuestAccessUseCase {
  /** Does this link ask for a PIN, and has this browser already entered it? */
  sessionStatus(
    scope: DbScope,
    token: string,
    caller: GuestCaller,
    now?: number,
  ): { pin: boolean; unlocked: boolean };
  /**
   * Tries a PIN. 5 wrong PINs from one address for this link, or 25 from anywhere, lock it for 15 minutes (a try during the lockout is refused even with the right
   * PIN). A try is counted BEFORE the slow check, so a burst of parallel requests cannot get more tries than the limit. The right PIN gives the session cookie to
   * set (it lasts 8 hours or until the link expires). `readBody` is only called for a link that has a PIN.
   */
  enterPin(
    scope: DbScope,
    token: string,
    caller: GuestCaller,
    readBody: () => Promise<unknown>,
    now?: number,
  ): Promise<{ pin: false } | { pin: true; cookie: string }>;
  /** The JSON text of `{ v, name, rev, live, location, environment, cutaway, plan, pieces, models }` with everything private taken out. */
  plan(scope: DbScope, token: string, caller: GuestCaller, now?: number): Promise<string>;
  /** Only for a link made with live states: the made-up ids of the plan to a state word or number each. */
  states(
    scope: DbScope,
    token: string,
    caller: GuestCaller,
    now?: number,
  ): Promise<Record<string, GuestState>>;
  /** A 3D model file that a piece of THIS plan uses, or a Poly Haven texture that a surface of THIS plan wears. Any other id is the same 404. */
  resource(
    scope: DbScope,
    token: string,
    id: string,
    caller: GuestCaller,
    now?: number,
  ): Promise<GuestFile>;
}
