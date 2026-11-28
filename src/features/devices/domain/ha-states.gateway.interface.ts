import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';

/** The reply body (JSON text) of GET /api/ha/states and its validator. */
export type StatesSnapshot = { body: string; etag: string };

/** Home Assistant's entity list, cut down to what the dashboard renders and kept for a second. Server only. */
export interface IHaStatesGateway {
  /**
   * The current entity list of one home, at most a second old; concurrent callers share one fetch from that Home Assistant.
   * The request is only used to tell the Homes list whether an extra home answers. Throws when Home Assistant cannot be asked.
   */
  snapshot(home: HaHome, req: Request): Promise<StatesSnapshot>;
  /** The same shared one-second copy for a caller that reads the list its own way (the guest route); `load` runs only when there is no fresh copy. */
  shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot>;
  /** Something just changed in Home Assistant: the next read must ask it again. Every home's copy goes: asking again is cheap. */
  forget(): void;
}
