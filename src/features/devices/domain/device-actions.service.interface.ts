import type { HAState, ServiceCall } from './ha-state.model';

/** What a device control does: show the change at once, send the service call, refresh the states a moment later. Browser side. */
export interface IDeviceActionsService {
  /** Calls a service; resolves to a plain sentence about what went wrong (null on success, never the raw runtime text) and refreshes the states shortly after. Never rejects. */
  runService(call: ServiceCall): Promise<string | null>;
  /** Shows a change right away: merges attributes (and optionally the state) into the cached entity until the next poll confirms it. */
  patchState(entityId: string, attributes: Partial<HAState['attributes']>, state?: string): void;
}
