import type { HAState, ServiceCall } from '@/features/devices/domain/ha-state.model';

/** The browser side of the app's own /api/ha routes: the entity list, a toggle and an allowlisted service call. The Home Assistant token never reaches the browser. */
export interface IHaStatesRepository {
  /**
   * The entity list of the home on screen. When nothing changed since the previous call it is the very same array (same entity
   * objects), so memoised readers of one entity see no change. Rejects with a plain sentence.
   */
  fetchStates(): Promise<HAState[]>;
  /** Toggles one switchable entity. Rejects while a history replay shows or on a guest page, and with the server's sentence when it refuses. */
  toggleEntity(entityId: string): Promise<void>;
  /** Calls an allowlisted service through our server (src/core/services/home-assistant/ha-service-call.utils.ts says what is accepted). Same rejections as `toggleEntity`. */
  callService(call: ServiceCall): Promise<void>;
}
