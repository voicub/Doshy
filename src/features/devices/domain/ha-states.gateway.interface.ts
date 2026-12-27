import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';

/** The reply body (JSON text) of GET /api/ha/states and its validator. `staleAt` (epoch ms of the last good read) is only there while Home Assistant did not answer and this is the last list it gave. */
export type StatesSnapshot = { body: string; etag: string; staleAt?: number };

/** Home Assistant's entity list, cut down to what the dashboard renders and kept for a second. Server only. */
export interface IHaStatesGateway {
  /**
   * The current entity list of one home, at most a second old: from the live copy kept by events when there is one, else from one REST fetch that concurrent callers share.
   * When Home Assistant does not answer the last good list is served for up to 5 minutes (with `staleAt`), and after repeated failures it is left alone for a while.
   * The request is only used to tell the Homes list whether an extra home answers. Throws when Home Assistant cannot be asked and there is no list younger than 5 minutes.
   */
  snapshot(home: HaHome, req: Request): Promise<StatesSnapshot>;
  /** The same shared one-second copy for a caller that reads the list its own way (the guest route); `load` runs only when there is no fresh copy; the same stale and circuit breaker protection applies. */
  shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot>;
  /** Something just changed in Home Assistant: the next read must ask it again. Every home's copy goes: asking again is cheap. */
  forget(): void;
}
